<?php
/**
 * Mail-Skript für den ROTH Mähroboter-Planer (World4you-Webspace, per FTP hochladen).
 *
 * Nimmt vom Planer-Server die fertige Anfrage (Text, HTML, PDF) entgegen und verschickt sie mit der
 * eingebauten Mailfunktion des Hostings an das Büro. Kein SMTP-Konto, keine Speicherung, kein Log mit Kundendaten.
 *
 * Einrichtung:
 *  1. Unten RELAY_SECRET auf denselben zufälligen Wert setzen wie MAIL_RELAY_SECRET beim Planer (mind. 32 Zeichen).
 *  2. Datei z. B. als /planer-mail/anfrage-mail.php hochladen.
 *  3. Beim Planer MAIL_RELAY_URL=https://www.roth-wt.com/planer-mail/anfrage-mail.php setzen.
 */

const RELAY_SECRET = 'HIER_DEN_GEHEIMEN_WERT_EINTRAGEN';
const MAIL_TO = 'office@roth-wt.com';                 // fest: das Skript schickt nur an ROTH
const MAIL_FROM = 'LET\'S DOIT ROTH Planer <noreply@roth-wt.com>';
const MAX_PDF_BYTES = 12 * 1024 * 1024;

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function fail(int $code, string $msg): void {
    http_response_code($code);
    echo json_encode(['error' => $msg]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail(405, 'method');
if (strlen(RELAY_SECRET) < 32 || RELAY_SECRET === 'HIER_DEN_GEHEIMEN_WERT_EINTRAGEN') fail(503, 'not_configured');
$token = $_SERVER['HTTP_X_RELAY_TOKEN'] ?? '';
if (!is_string($token) || !hash_equals(RELAY_SECRET, $token)) fail(403, 'forbidden');

$noBreaks = fn(string $s): string => trim(str_replace(["\r", "\n"], ' ', $s));
$subject = $noBreaks((string)($_POST['subject'] ?? ''));
$replyTo = $noBreaks((string)($_POST['replyTo'] ?? ''));
$text = (string)($_POST['text'] ?? '');
$html = (string)($_POST['html'] ?? '');
if ($subject === '' || strlen($subject) > 300 || strlen($text) > 50000 || strlen($html) > 100000) fail(400, 'invalid');
// Antwortadresse muss genau eine gültige Adresse enthalten
if (!preg_match('/<([^<>\s]+@[^<>\s]+)>$/', $replyTo, $m) || !filter_var($m[1], FILTER_VALIDATE_EMAIL)) $replyTo = '';

$pdf = $_FILES['pdf'] ?? null;
if (!$pdf || $pdf['error'] !== UPLOAD_ERR_OK || $pdf['size'] <= 0 || $pdf['size'] > MAX_PDF_BYTES) fail(400, 'pdf');
$pdfData = file_get_contents($pdf['tmp_name']);
if ($pdfData === false || strncmp($pdfData, '%PDF-', 5) !== 0) fail(400, 'pdf');
$filename = preg_replace('/[^A-Za-z0-9._-]/', '_', basename((string)$pdf['name'])) ?: 'Planung.pdf';

$mixed = 'mixed_' . bin2hex(random_bytes(12));
$alt = 'alt_' . bin2hex(random_bytes(12));
$headers = [
    'MIME-Version: 1.0',
    'From: ' . MAIL_FROM,
    "Content-Type: multipart/mixed; boundary=\"$mixed\"",
];
if ($replyTo !== '') $headers[] = 'Reply-To: ' . $replyTo;

$body = "--$mixed\r\n"
    . "Content-Type: multipart/alternative; boundary=\"$alt\"\r\n\r\n"
    . "--$alt\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
    . chunk_split(base64_encode($text))
    . "--$alt\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
    . chunk_split(base64_encode($html))
    . "--$alt--\r\n"
    . "--$mixed\r\nContent-Type: application/pdf; name=\"$filename\"\r\nContent-Transfer-Encoding: base64\r\n"
    . "Content-Disposition: attachment; filename=\"$filename\"\r\n\r\n"
    . chunk_split(base64_encode($pdfData))
    . "--$mixed--\r\n";

$encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
$ok = mail(MAIL_TO, $encodedSubject, $body, implode("\r\n", $headers), '-f noreply@roth-wt.com');
if (!$ok) fail(502, 'mail_failed');
echo json_encode(['ok' => true]);
