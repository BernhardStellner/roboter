<?php
/**
 * Admin-Schnittstelle des ROTH Mähroboter-Planers (PHP, World4you-Webspace).
 *
 * Speichert NUR Stammdaten von ROTH als Dateien im Ordner /daten/:
 *   einstellungen.json  Preisregeln, Logo
 *   produkte.json       Produktpflege (Preise, Verfügbarkeit …) und eigene Modelle
 *   bilder/, logo.*     hochgeladene Fotos und Logo
 *   zugang.php          Passwort-Hash (per .htaccess gesperrt)
 * Keine Kundendaten, keine Datenbank.
 *
 * Ersteinrichtung: per FTP eine leere Datei /daten/EINRICHTEN anlegen, dann /admin/ öffnen und das Passwort festlegen.
 */

declare(strict_types=1);

const DATA_DIR = __DIR__ . '/../daten';
const ACCESS_FILE = DATA_DIR . '/zugang.php';
const SETUP_FLAG = DATA_DIR . '/EINRICHTEN';
const LOCK_FILE = DATA_DIR . '/anmeldeversuche.php';
const MAX_JSON = 1_000_000;
const MAX_UPLOAD = 5 * 1024 * 1024;
const PBKDF2_ITER = 210000;

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

session_name('roth_admin');
session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => !empty($_SERVER['HTTPS']), 'httponly' => true, 'samesite' => 'Strict']);
session_start();

function out(array $data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function fail(string $msg, int $code = 400): void { out(['error' => $msg], $code); }

function body_json(): array {
    $raw = file_get_contents('php://input', false, null, 0, MAX_JSON + 1);
    if ($raw === false || strlen($raw) > MAX_JSON) fail('Die Daten sind zu groß.');
    $d = json_decode($raw, true);
    if (!is_array($d)) fail('Ungültige Daten.');
    return $d;
}

function ensure_data_dir(): void {
    if (!is_dir(DATA_DIR) && !@mkdir(DATA_DIR, 0755, true)) fail('Der Ordner /daten/ fehlt oder ist nicht beschreibbar.', 500);
    $ht = DATA_DIR . '/.htaccess';
    if (!file_exists($ht)) {
        @file_put_contents($ht, "Options -Indexes\n<FilesMatch \"\\.(php|phtml|phar|pl|py|cgi|sh)$\">\n  Require all denied\n</FilesMatch>\n<Files \"EINRICHTEN\">\n  Require all denied\n</Files>\n");
    }
}

/** atomar schreiben */
function write_file(string $path, string $content): void {
    ensure_data_dir();
    $tmp = $path . '.' . bin2hex(random_bytes(4)) . '.tmp';
    if (@file_put_contents($tmp, $content, LOCK_EX) === false || !@rename($tmp, $path)) {
        @unlink($tmp);
        fail('Speichern nicht möglich: /daten/ ist nicht beschreibbar.', 500);
    }
}
function read_json(string $name): array {
    $p = DATA_DIR . '/' . $name;
    if (!is_file($p)) return [];
    $d = json_decode((string)file_get_contents($p), true);
    return is_array($d) ? $d : [];
}
function write_json(string $name, array $data): void {
    write_file(DATA_DIR . '/' . $name, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
}

function stored_hash(): ?string {
    if (!is_file(ACCESS_FILE)) return null;
    $c = include ACCESS_FILE;
    return is_array($c) && isset($c['hash']) && is_string($c['hash']) ? $c['hash'] : null;
}
function make_hash(string $pw): string {
    $salt = bin2hex(random_bytes(16));
    return 'pbkdf2:sha256:' . PBKDF2_ITER . ':' . $salt . ':' . hash_pbkdf2('sha256', $pw, $salt, PBKDF2_ITER, 64);
}
function check_hash(string $pw, string $stored): bool {
    $p = explode(':', $stored);
    if (count($p) !== 5 || $p[0] !== 'pbkdf2' || $p[1] !== 'sha256') return false;
    return hash_equals($p[4], hash_pbkdf2('sha256', $pw, $p[3], (int)$p[2], 64));
}

/** einfache Sperre gegen Durchprobieren: max. 5 Fehlversuche je 15 Minuten */
function attempts(): array {
    if (!is_file(LOCK_FILE)) return [];
    $c = include LOCK_FILE;
    return is_array($c) ? array_filter($c, fn($t) => $t > time() - 900) : [];
}
function save_attempts(array $a): void {
    write_file(LOCK_FILE, '<?php return ' . var_export(array_values($a), true) . ';');
}

function require_admin(): void {
    if (empty($_SESSION['admin']) || ($_SESSION['until'] ?? 0) < time()) fail('Bitte anmelden.', 401);
    $_SESSION['until'] = time() + 8 * 3600;
}

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

// gegen CSRF: schreibende Aufrufe nur von der eigenen Seite und mit eigenem Header
if ($method !== 'GET') {
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $host = $_SERVER['HTTP_HOST'] ?? '';
    if ($origin !== '' && parse_url($origin, PHP_URL_HOST) !== explode(':', $host)[0]) fail('Nicht erlaubt.', 403);
    if (($_SERVER['HTTP_X_ROTH_ADMIN'] ?? '') !== '1') fail('Nicht erlaubt.', 403);
}

switch ($action) {
    case 'session':
        out([
            'loggedIn' => !empty($_SESSION['admin']) && ($_SESSION['until'] ?? 0) >= time(),
            'configured' => stored_hash() !== null,
            'setupAllowed' => stored_hash() === null && is_file(SETUP_FLAG),
        ]);

    case 'setup':
        if ($method !== 'POST') fail('method', 405);
        if (stored_hash() !== null) fail('Das Passwort ist bereits eingerichtet.', 409);
        if (!is_file(SETUP_FLAG)) fail('Zum Einrichten per FTP eine leere Datei /daten/EINRICHTEN anlegen.', 403);
        $pw = (string)(body_json()['password'] ?? '');
        if (strlen($pw) < 10) fail('Bitte mindestens 10 Zeichen verwenden.');
        write_file(ACCESS_FILE, '<?php return ' . var_export(['hash' => make_hash($pw)], true) . ';');
        @unlink(SETUP_FLAG);
        session_regenerate_id(true);
        $_SESSION['admin'] = true;
        $_SESSION['until'] = time() + 8 * 3600;
        out(['ok' => true]);

    case 'login':
        if ($method !== 'POST') fail('method', 405);
        $hash = stored_hash();
        if ($hash === null) fail('Der Zugang ist noch nicht eingerichtet.', 503);
        $a = attempts();
        if (count($a) >= 5) fail('Zu viele Fehlversuche. Bitte 15 Minuten warten.', 429);
        $pw = (string)(body_json()['password'] ?? '');
        if (!check_hash($pw, $hash)) {
            $a[] = time();
            save_attempts($a);
            sleep(1);
            fail('Passwort falsch.', 401);
        }
        session_regenerate_id(true);
        $_SESSION['admin'] = true;
        $_SESSION['until'] = time() + 8 * 3600;
        out(['ok' => true]);

    case 'logout':
        $_SESSION = [];
        session_destroy();
        out(['ok' => true]);

    case 'password':
        require_admin();
        $pw = (string)(body_json()['password'] ?? '');
        if (strlen($pw) < 10) fail('Bitte mindestens 10 Zeichen verwenden.');
        write_file(ACCESS_FILE, '<?php return ' . var_export(['hash' => make_hash($pw)], true) . ';');
        out(['ok' => true]);

    case 'settings':
        require_admin();
        $d = body_json();
        $num = fn($v, float $min, float $max): bool => (is_int($v) || is_float($v)) && $v >= $min && $v <= $max;
        $i = $d['installation'] ?? null;
        $t = $d['travel'] ?? null;
        if (!is_array($i) || !$num($i['minutes'] ?? null, 0, 2000) || !$num($i['centsPerMinute'] ?? null, 0, 100000)) fail('Installation ungültig.');
        if (!is_array($t) || !$num($t['ratePerKmCents'] ?? null, 0, 10000) || !$num($t['minimumCents'] ?? null, 0, 1000000)) fail('Anfahrt ungültig.');
        $maxKm = is_array($t) ? ($t['maxOneWayKm'] ?? null) : null;
        if (!($maxKm === null || $num($maxKm, 0, 1000))) fail('Einsatzgebiet ungültig.');
        if (!in_array($t['rounding'] ?? '', ['cent', '10cent', '50cent', 'euro'], true) || !in_array($t['kmRounding'] ?? 'none', ['none', 'ceil_0_1', 'ceil_1'], true)) fail('Rundung ungültig.');
        if (!$num($d['reserveBasePercent'] ?? null, 25, 100)) fail('Reserve: mindestens 25 %.');
        $byBrand = [];
        foreach (($d['reserveByBrand'] ?? []) as $brand => $pct) {
            if (!is_string($brand) || strlen($brand) > 60 || count($byBrand) >= 30) fail('Reserve je Marke ungültig.');
            if ($pct === null || $pct === '') continue;
            if (!$num($pct, 0, 100)) fail('Reserve je Marke: 0 bis 100 %.');
            $byBrand[$brand] = (int)$pct;
        }
        $cur = read_json('einstellungen.json');
        $new = [
            'installation' => ['minutes' => (int)$i['minutes'], 'centsPerMinute' => (int)$i['centsPerMinute']],
            'travel' => [
                'ratePerKmCents' => (int)$t['ratePerKmCents'], 'minimumCents' => (int)$t['minimumCents'],
                'maxOneWayKm' => $maxKm === null ? null : (float)$maxKm,
                'rounding' => $t['rounding'], 'kmRounding' => $t['kmRounding'] ?? 'none', 'freeTravel' => !empty($t['freeTravel']),
            ],
            'reserveBasePercent' => (int)$d['reserveBasePercent'],
            'reserveByBrand' => $byBrand,
            'logo' => $cur['logo'] ?? null,
            'legal' => $cur['legal'] ?? new stdClass(),
        ];
        write_json('einstellungen.json', $new);
        out($new);

    case 'legal':
        require_admin();
        $d = body_json();
        $keys = ['phone', 'management', 'companyRegister', 'registerCourt', 'vatId', 'business', 'chamber', 'authority', 'tradeLaw'];
        $legal = [];
        foreach ($keys as $k) {
            $v = $d[$k] ?? '';
            if (!is_string($v) || strlen($v) > 300) fail('Impressum: Angabe zu lang.');
            $legal[$k] = trim(strip_tags($v));
        }
        $cur = read_json('einstellungen.json');
        $cur['legal'] = $legal;
        write_json('einstellungen.json', $cur);
        out(['ok' => true, 'legal' => $legal]);

    case 'products':
        require_admin();
        $d = body_json();
        $ov = $d['overrides'] ?? null;
        $custom = $d['custom'] ?? null;
        if (!is_array($ov) || !is_array($custom) || count($ov) > 1000 || count($custom) > 300) fail('Ungültige Produktdaten.');
        $allowed = ['active', 'salesPriority', 'salesMode', 'priceCents', 'installationCents', 'articleNumber', 'areaPerHourM2', 'maxSlopePercent', 'maxEdgeSlopePercent', 'image', 'imageCredit', 'deleted'];
        $clean = [];
        foreach ($ov as $id => $o) {
            if (!is_string($id) || !preg_match('/^[a-z0-9-]{1,120}$/', $id) || !is_array($o)) continue;
            $clean[$id] = array_intersect_key($o, array_flip($allowed));
        }
        $cur = read_json('produkte.json');
        // hochgeladene Bilder bleiben erhalten, auch wenn die Seite einen älteren Stand schickt
        foreach (($cur['overrides'] ?? []) as $id => $o) {
            if (isset($o['image']) && !array_key_exists('image', $clean[$id] ?? [])) $clean[$id]['image'] = $o['image'];
        }
        write_json('produkte.json', ['overrides' => $clean, 'custom' => array_values($custom)]);
        out(['ok' => true]);

    case 'upload':
        require_admin();
        $kind = $_POST['kind'] ?? '';
        $f = $_FILES['file'] ?? null;
        if (!$f || $f['error'] !== UPLOAD_ERR_OK || $f['size'] <= 0) fail('Datei fehlt.');
        if ($f['size'] > MAX_UPLOAD) fail('Die Datei ist größer als 5 MB.');
        $head = (string)file_get_contents($f['tmp_name'], false, null, 0, 16);
        $ext = null;
        if (strncmp($head, "\xFF\xD8\xFF", 3) === 0) $ext = 'jpg';
        elseif (strncmp($head, "\x89PNG", 4) === 0) $ext = 'png';
        elseif (substr($head, 0, 4) === 'RIFF' && substr($head, 8, 4) === 'WEBP') $ext = 'webp';
        if ($ext === null || @getimagesize($f['tmp_name']) === false) fail('Bitte PNG, JPG oder WebP hochladen.');
        ensure_data_dir();
        $v = base_convert((string)time(), 10, 36);
        if ($kind === 'logo') {
            foreach (['jpg', 'png', 'webp'] as $e) @unlink(DATA_DIR . "/logo.$e");
            if (!move_uploaded_file($f['tmp_name'], DATA_DIR . "/logo.$ext")) fail('Speichern nicht möglich.', 500);
            $s = read_json('einstellungen.json');
            $s['logo'] = "/daten/logo.$ext?v=$v";
            write_json('einstellungen.json', $s);
            out(['ok' => true, 'src' => $s['logo']]);
        }
        if ($kind === 'product') {
            $id = (string)($_POST['id'] ?? '');
            if (!preg_match('/^[a-z0-9-]{1,120}$/', $id)) fail('Produkt unbekannt.');
            $dir = DATA_DIR . '/bilder';
            if (!is_dir($dir) && !@mkdir($dir, 0755, true)) fail('Speichern nicht möglich.', 500);
            foreach (['jpg', 'png', 'webp'] as $e) @unlink("$dir/$id.$e");
            if (!move_uploaded_file($f['tmp_name'], "$dir/$id.$ext")) fail('Speichern nicht möglich.', 500);
            $p = read_json('produkte.json');
            $p['overrides'] = $p['overrides'] ?? [];
            $p['custom'] = $p['custom'] ?? [];
            $p['overrides'][$id]['image'] = "/daten/bilder/$id.$ext?v=$v";
            $p['overrides'][$id]['imageCredit'] = null;
            write_json('produkte.json', $p);
            out(['ok' => true, 'src' => $p['overrides'][$id]['image']]);
        }
        fail('Unbekannte Art.');

    case 'remove-image':
        require_admin();
        $id = (string)(body_json()['id'] ?? '');
        if (!preg_match('/^[a-z0-9-]{1,120}$/', $id)) fail('Produkt unbekannt.');
        foreach (['jpg', 'png', 'webp'] as $e) @unlink(DATA_DIR . "/bilder/$id.$e");
        $p = read_json('produkte.json');
        unset($p['overrides'][$id]['image'], $p['overrides'][$id]['imageCredit']);
        write_json('produkte.json', ['overrides' => $p['overrides'] ?? [], 'custom' => $p['custom'] ?? []]);
        out(['ok' => true]);

    default:
        fail('Unbekannte Aktion.', 404);
}
