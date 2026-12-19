// Kite-Physik: Windfenster, Leinenzug, Board auf Wasser/Schnee, Sprünge, Tricks.
// Keine Abhängigkeiten, damit es auch in Node getestet werden kann.
// Achsen: Y oben. Wind weht in Richtung +Z (Lee = +Z).

export const G = 9.81;
const UP = { x: 0, y: 1, z: 0 };
const V = (x = 0, y = 0, z = 0) => ({ x, y, z });
const add = (a, b) => V(a.x + b.x, a.y + b.y, a.z + b.z);
const sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z);
const mul = (a, s) => V(a.x * s, a.y * s, a.z * s);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const len = a => Math.hypot(a.x, a.y, a.z);
const norm = a => { const l = len(a) || 1; return V(a.x / l, a.y / l, a.z / l); };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
function rotAxis(v, k, a) { // Rodrigues
  const c = Math.cos(a), s = Math.sin(a);
  return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)));
}
export const vec = { V, add, sub, mul, dot, cross, len, norm, clamp, smooth, rotAxis };

// ------------------------------------------------------------------ Wasser
export const ISLAND = { cx: -230, cz: 150, rx: 150, rz: 95 };
export function islandD(x, z) {
  const dx = (x - ISLAND.cx) / ISLAND.rx, dz = (z - ISLAND.cz) / ISLAND.rz;
  return Math.sqrt(dx * dx + dz * dz);
}
export function waveAtten(x, z) { return 0.12 + 0.88 * smooth(1.05, 2.6, islandD(x, z)); }
export function makeWaves(windMs, waveScale = 1) {
  // Windsee wächst mit dem Wind, Dünung mit der Wellen-Einstellung; Laufrichtung grob mit dem Wind (+Z)
  const s = clamp(windMs / 10, 0.5, 2.0);
  const spec = [ // Richtung (deg), Wellenlänge m, Amplitude m, Phase, Anteil Dünung (1) / Windsee (0)
    [3, 72, 0.55, 0.9, 1], [8, 38, 0.38, 0.0, 0.5], [-22, 23, 0.22, 1.7, 0], [35, 15, 0.12, 4.1, 0], [-5, 9, 0.06, 2.3, 0],
  ];
  return spec.map(([deg, lam, a, p, sw]) => {
    const r = deg * Math.PI / 180, k = 2 * Math.PI / lam;
    const amp = a * (sw * waveScale + (1 - sw) * s * (0.6 + 0.4 * waveScale));
    return { dx: Math.sin(r), dz: Math.cos(r), k, a: amp, w: Math.sqrt(G * k), p };
  });
}
export function waterH(waves, x, z, t) {
  let h = 0;
  for (const w of waves) h += w.a * Math.sin(w.k * (w.dx * x + w.dz * z) - w.w * t + w.p);
  return h * waveAtten(x, z);
}
export function islandH(x, z) {
  const d = islandD(x, z);
  let h = -3 + 5.6 * smooth(1.3, 0.3, d);
  h += 0.7 * Math.sin(x * 0.045 + 1) * Math.sin(z * 0.06) * smooth(1.0, 0.5, d);
  return h;
}

// ------------------------------------------------------------------ Schnee
function hash(i, j) {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
function fbm(x, z, o = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let k = 0; k < o; k++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; }
  return s;
}
export const KICKERS = [ // Schneewechten zum Springen: x, z, Höhe, Radius
  [60, 40, 2.6, 14], [-70, 90, 3.2, 16], [140, -60, 2.2, 12], [-150, -40, 3.6, 18],
  [30, 190, 2.8, 15], [210, 120, 3.0, 16], [-40, -170, 2.4, 13], [-230, 180, 3.4, 18],
];
export function terrainH(x, z) {
  const r = Math.hypot(x, z);
  const flat = 0.25 + 0.75 * smooth(30, 160, r);
  let h = 7 * fbm(x / 210 + 3.1, z / 210 - 1.7, 4) * flat + 1.6 * fbm(x / 55, z / 55, 3) * flat;
  for (const [kx, kz, kh, kr] of KICKERS) {
    const d2 = ((x - kx) ** 2 + (z - kz) ** 2) / (kr * kr);
    h += kh * Math.exp(-d2 * 2.2);
  }
  const m = smooth(520, 1500, r);
  if (m > 0) {
    const ridge = 1 - Math.abs(fbm(x / 420 + 9, z / 420 + 4, 5));
    h += m * (90 + 300 * ridge * ridge);
  }
  return h;
}

// ------------------------------------------------------------------ Simulation
export function createSim(o) {
  const windMs = o.windKn * 0.5144;
  const s = {
    mode: o.mode, assist: o.assist !== false, area: o.area || 12, L: o.lineLen || 22,
    windMs, windDir: V(0, 0, 1), waves: makeWaves(windMs, o.waves ?? 1), rho: o.mode === 'snow' ? 1.3 : 1.2,
    t: 0, mass: 80,
    pos: V(0, 0, 0), vel: V(0, 0, 0), heading: V(1, 0, 0), normal: V(0, 1, 0),
    grounded: true, surface: o.mode === 'snow' ? 'snow' : 'water',
    kiteU: null, kiteT: null, kiteV: 0, kiteDown: false, downTimer: 0,
    power: 0.85, tension: 0, wApp: windMs, dApp: V(0, 0, 1), steer: 0,
    crashed: false, crashTimer: 0, jumpT: 0, popDone: true,
    air: null, spin: 0, flip: 0, edge: 1, events: [],
    stats: { maxSpeed: 0, maxHeight: 0, jumps: 0, score: 0, dist: 0 },
  };
  s.pos.y = surfaceH(s, 0, 0).h;
  setKite(s, 62, 38);
  return s;
}

function windowFrame(s) {
  const D = s.dApp;
  const S = norm(cross(UP, D)); // links (vom Fahrer aus gesehen)
  return { D, S };
}
function dirFromAngles(s, phiDeg, epsDeg) {
  const { D, S } = windowFrame(s);
  const p = phiDeg * Math.PI / 180, e = epsDeg * Math.PI / 180;
  return norm(add(mul(add(mul(S, Math.sin(p)), mul(D, Math.cos(p))), Math.cos(e)), mul(UP, Math.sin(e))));
}
function setKite(s, phiDeg, epsDeg) {
  const side = Math.sign(dot(s.heading, windowFrame(s).S)) || 1;
  s.kiteU = dirFromAngles(s, side * phiDeg, epsDeg);
  s.kiteT = norm(sub(UP, mul(s.kiteU, s.kiteU.y)));
  s.kiteV = 0;
}

export function surfaceH(s, x, z) {
  if (s.mode === 'snow') return { h: terrainH(x, z), type: 'snow' };
  const w = waterH(s.waves, x, z, s.t), ih = islandH(x, z);
  return ih > w ? { h: ih, type: 'sand' } : { h: w, type: 'water' };
}
function surfNormal(s, x, z) {
  const e = 0.8;
  const hx = surfaceH(s, x + e, z).h - surfaceH(s, x - e, z).h;
  const hz = surfaceH(s, x, z + e).h - surfaceH(s, x, z - e).h;
  return norm(V(-hx / (2 * e), 1, -hz / (2 * e)));
}

export function kiteWorld(s) {
  const H = add(s.pos, V(0, 1.0, 0));
  return add(H, mul(s.kiteU, s.L));
}

// inp: {kx, ky, bx, by, jump, relaunch} Stick-Werte -1..1, y nach oben positiv
export function step(s, inp, dt) {
  s.t += dt;
  s.autoMode = !!inp.auto;
  const gust = 1 + 0.11 * Math.sin(s.t * 0.31) + 0.07 * Math.sin(s.t * 1.07 + 1.3) + 0.04 * Math.sin(s.t * 2.9);
  const W = s.windMs * gust;
  const vh = V(s.vel.x, 0, s.vel.z);
  const appV = sub(mul(s.windDir, W), vh);
  s.wApp = Math.max(1, len(appV));
  s.dApp = norm(appV);
  const { D, S } = windowFrame(s);
  const speed = len(vh);

  // ---------------------------------------------- Kite
  if (s.kiteDown) {
    s.tension = 0;
    s.downTimer -= dt;
    if (s.downTimer <= 0 || (inp.relaunch && s.downTimer < 1.5)) {
      s.kiteDown = false;
      setKite(s, 84, 12);
      s.events.push({ type: 'relaunch' });
    }
  } else {
    let u = s.kiteU, T = s.kiteT;
    const turnR = 3.2 * Math.sqrt(s.area / 12);            // Wenderadius ~ halbe Spannweite
    const turnRate = Math.max(1.4, s.kiteV / turnR);
    let steer, powerTarget;
    if (s.assist) {
      const sideSign = Math.sign(dot(s.heading, S)) || 1;
      let eps = clamp(36 + inp.ky * 34, 14, 80);
      if (inp.auto) {   // Automatik: Kitehöhe regelt das Tempo, Spieler lenkt nur das Board
        const vStar = clamp(s.windMs * 1.05, 7, 13);
        s.autoEps = (s.autoEps ?? 38) + (clamp(38 + (speed - vStar) * 5, 16, 72) - (s.autoEps ?? 38)) * Math.min(1, dt * 0.8);
        eps = s.autoEps;
      }
      let phi = sideSign * 64;
      if (s.jumpT > 0) eps = 88;
      else if (speed < 5 && !s.crashed && s.grounded) { // Kite "sinusen", um Fahrt aufzunehmen
        eps = 28 + 14 * Math.sin(s.t * 2.0);
        phi = sideSign * (46 + 12 * Math.cos(s.t * 2.0));
      }
      // Direktsteuerung: Daumenposition = Zielposition im Windfenster
      const tgt = inp.kTarget && s.jumpT <= 0 && !s.crashed ? inp.kTarget : null;
      let side = sideSign;
      if (tgt) { phi = tgt.phi; eps = tgt.eps; side = Math.sign(phi) || sideSign; }
      if (s.crashed) { eps = 75; }
      const onSide = dot(u, S) * side;
      if (onSide < -0.12 && Math.abs(phi) > 12) eps = Math.max(eps, 84);   // über den Zenit auf die neue Seite
      s.kiteTarget = { phi, eps };
      const ut = dirFromAngles(s, phi, eps);
      let Td = sub(ut, mul(u, dot(u, ut)));
      if (len(Td) < 1e-4) Td = T; else Td = norm(Td);
      if (u.y < 0.26 && T.y < 0.2) Td = norm(sub(UP, mul(u, u.y)));   // Sicherheit: nie in den Boden lenken
      const ang = Math.atan2(dot(u, cross(T, Td)), dot(T, Td));
      steer = clamp(ang * 2.6, -1, 1);
      // nahe am Ziel bremst der Kite ab und "steht" dort (spielerische Vereinfachung)
      s.hold = tgt ? smooth(3, 14, Math.acos(clamp(dot(u, ut), -1, 1)) * 180 / Math.PI) : 1;
      // automatisches Depowern: begrenzt den Dauerzug, beim Sprung mehr erlaubt
      const cap = !s.grounded ? 0.6 * s.mass * G / Math.max(u.y, 0.4) : s.jumpT > 0 ? 2000 : 1150;   // in der Luft: Gleitflug statt Raketenstart
      powerTarget = clamp(cap / Math.max(1, s.tensionRaw || 1), 0.3, 1);
    } else {
      steer = clamp(inp.kx, -1, 1);
      powerTarget = clamp(0.7 - 0.3 * inp.ky, 0.35, 1);
    }
    s.steer = steer;
    s.power += (powerTarget - s.power) * Math.min(1, dt * (s.assist && !s.grounded ? 12 : 4));
    T = rotAxis(T, u, steer * turnRate * dt);

    let cosA = dot(u, D);
    const vTarget = s.wApp * (0.22 + 3.1 * Math.max(cosA, 0)) * (0.55 + 0.45 * s.power) * (s.assist ? 0.3 + 0.7 * (s.hold ?? 1) : 1);
    const vFloor = s.assist && (s.hold ?? 1) > 0.5 && s.jumpT <= 0 && s.grounded ? s.wApp * 1.1 : 0;   // Einfach-Modus: zügig ans Ziel, auch über den Zenit
    s.kiteV += (Math.max(vTarget, vFloor) - s.kiteV) * Math.min(1, dt * 2.5);
    u = norm(add(u, mul(T, s.kiteV / s.L * dt)));
    T = norm(sub(T, mul(u, dot(u, T))));
    // Rand des Windfensters
    cosA = dot(u, D);
    const edge = 0.03;
    if (cosA < edge) {
      u = norm(add(u, mul(D, edge - cosA)));
      cosA = dot(u, D);
      const Dt = norm(sub(D, mul(u, cosA)));
      const into = dot(T, Dt);
      if (into < 0) T = norm(sub(T, mul(Dt, into)));
      const eUp = norm(sub(UP, mul(u, u.y)));
      T = norm(add(T, mul(eUp, dt * 1.2)));
      s.kiteV *= 1 - Math.min(1, dt * 1.5);
    }
    if (u.y > 0.995) { u = norm(V(u.x, 0.995, u.z)); }
    s.kiteU = u; s.kiteT = norm(sub(T, mul(u, dot(u, T))));
    const q = 0.5 * s.rho * s.wApp * s.wApp;
    const coef = 0.3 + 2.9 * Math.max(cosA, 0) ** 2 + 0.2 * (s.kiteV / s.wApp) ** 2;
    s.tensionRaw = q * s.area * 0.9 * coef;
    s.tension = s.tensionRaw * s.power;
    if (u.y < 0.035) { // Kite im Wasser / Schnee
      s.kiteDown = true; s.downTimer = 3.0; s.tension = 0; s.kiteV = 0;
      s.kiteU = norm(V(u.x, 0.0, u.z));
      s.events.push({ type: 'kitedown' });
    }
  }
  if (s.jumpT > 0) s.jumpT -= dt;

  // ---------------------------------------------- Fahrer
  const Fline = mul(s.kiteU, s.tension);
  const m = s.mass;
  let acc = V(Fline.x / m, Fline.y / m - G, Fline.z / m);
  const sf = surfaceH(s, s.pos.x, s.pos.z);
  s.surface = sf.type;

  if (s.crashed) {
    s.crashTimer -= dt;
    if (s.crashTimer <= 0) { s.crashed = false; s.events.push({ type: 'recover' }); }
  }

  if (s.grounded) {
    let h = s.heading;
    if (!s.crashed) h = norm(rotAxis(h, UP, -inp.bx * 1.35 * dt));
    s.heading = h;
    s.edge = s.assist ? 1 : clamp(0.75 - 0.45 * inp.by, 0.25, 1.25);
    const l = V(-h.z, 0, h.x);
    const va = dot(vh, h), vl = dot(vh, l);
    let cd, cr, kl, maxLat;
    if (s.crashed) { cd = 14; cr = 260; kl = 260; maxLat = 3000; }
    else if (sf.type === 'water') {
      cd = 3.0 + 1.2 * s.edge; cr = 8 + 70 * (1 - smooth(1.5, 5, speed)); kl = (90 + 75 * speed) * s.edge; maxLat = 1500 * s.edge + 400;
    } else if (sf.type === 'snow') {
      cd = 1.2 + 0.6 * s.edge; cr = 22; kl = (160 + 90 * speed) * s.edge; maxLat = 1700 * s.edge + 500;
    } else { cd = 18; cr = 520; kl = 900; maxLat = 4000; }
    let Flat = -kl * vl;
    Flat = clamp(Flat, -maxLat, maxLat);
    const Fa = -(cd * va * Math.abs(va) + cr * va);
    acc = add(acc, V((h.x * Fa + l.x * Flat) / m, 0, (h.z * Fa + l.z * Flat) / m));
    if (s.mode === 'snow') { // Hangabtrieb
      const n = surfNormal(s, s.pos.x, s.pos.z);
      acc = add(acc, V(n.x * G * 0.9, 0, n.z * G * 0.9));
      s.normal = n;
    } else s.normal = sf.type === 'water' ? surfNormal(s, s.pos.x, s.pos.z) : V(0, 1, 0);

    // Absprung (Pop) – im Assist-Modus schickt der Button zuerst den Kite nach oben
    if (inp.jump && !s.crashed && !s.kiteDown) {
      if (s.assist) { s.jumpT = 1.25; s.popDone = false; }
      else { s.popDone = false; s.jumpT = 0.01; }
    }
    let pop = 0;
    if (!s.popDone && (s.jumpT < (s.assist ? 0.6 : 0.02))) {
      s.popDone = true;
      if (speed > 4) pop = clamp(1.6 + speed * 0.2, 1.6, 4.2) * 1;
    }

    const nx = s.pos.x + (s.vel.x + acc.x * dt) * dt, nz = s.pos.z + (s.vel.z + acc.z * dt) * dt;
    const nh = surfaceH(s, nx, nz).h;
    const vySurf = (nh - s.pos.y) / dt;
    const freeVy = s.vel.y + (Fline.y / m - G) * dt + pop;
    s.vel.x += acc.x * dt; s.vel.z += acc.z * dt;
    if (freeVy > vySurf + 0.15 && (Fline.y > m * G * 0.95 || pop > 0 || vySurf < s.vel.y - G * dt * 1.05)) {
      s.grounded = false;                 // abheben: Kite-Lift, Pop oder Welle/Kicker
      s.vel.y = Math.max(freeVy, s.vel.y);
      s.air = { t: 0, maxH: 0, x0: s.pos.x, z0: s.pos.z, spinMax: 0 };
      s.spin = 0; s.flip = 0;
      s.pos.x = nx; s.pos.z = nz; s.pos.y += s.vel.y * dt;
    } else {
      s.vel.y = clamp(vySurf, -8, 8);
      s.pos.x = nx; s.pos.z = nz; s.pos.y = nh;
    }
  } else {
    // Luft
    const sp = len(s.vel);
    acc = add(acc, mul(s.vel, -0.35 * sp / m));
    // Kite-Gleitflug: bei hoher Kiteposition zusätzlicher Auftrieb (Hangtime)
    if (s.kiteU.y > 0.6) acc.y += (s.kiteU.y - 0.55) * 8 * Math.min(1, s.tension / 400);
    if (s.assist && s.vel.y < -4) acc.y += (-s.vel.y - 4) * 3;   // Einfach-Modus: Kite federt die Landung ab
    s.vel = add(s.vel, mul(acc, dt));
    if (s.assist && s.vel.y > 7.5) s.vel.y = 7.5;   // Einfach-Modus: Sprunghöhe bleibt beherrschbar
    s.pos = add(s.pos, mul(s.vel, dt));
    s.spin += inp.bx * 6.5 * dt;
    s.flip += inp.by * 4.6 * dt;
    if (s.autoMode) {   // Automatik: angefangene Drehungen sauber zu Ende bringen
      if (Math.abs(inp.bx) < 0.1) s.spin += (Math.round(s.spin / Math.PI) * Math.PI - s.spin) * Math.min(1, dt * 5);
      if (Math.abs(inp.by) < 0.1) s.flip += (Math.round(s.flip / (2 * Math.PI)) * 2 * Math.PI - s.flip) * Math.min(1, dt * 4);
    }
    s.air.t += dt;
    const hs = surfaceH(s, s.pos.x, s.pos.z).h;
    s.air.maxH = Math.max(s.air.maxH, s.pos.y - hs);
    if (s.pos.y <= hs && s.vel.y < 0) land(s, hs);
  }

  // Statistik
  const sp2 = Math.hypot(s.vel.x, s.vel.z);
  s.stats.maxSpeed = Math.max(s.stats.maxSpeed, sp2);
  s.stats.dist += sp2 * dt;
}

function land(s, hs) {
  const a = s.air;
  const spinErr = Math.abs(wrapPi(s.spin * 2) / 2);   // 180°-Landungen sind beim Twintip ok
  const flipErr = Math.abs(wrapPi(s.flip));
  const impact = -s.vel.y;
  const rots = Math.round(Math.abs(s.spin) / Math.PI) * 180;
  const flips = Math.round(Math.abs(s.flip) / (2 * Math.PI));
  s.pos.y = hs; s.grounded = true;
  const hardLim = s.autoMode ? 18 : s.assist ? 12 : 10.5;
  const ok = (s.autoMode || (spinErr < 0.85 && flipErr < 0.8)) && impact < hardLim;
  const dist = Math.hypot(s.pos.x - a.x0, s.pos.z - a.z0);
  let ev;
  if (ok && a.t < 0.35 && a.maxH < 0.4) { s.vel.y = 0; s.spin = 0; s.flip = 0; s.air = null; return; }
  if (ok) {
    const h = a.maxH;
    let pts = Math.round(h * 12 + a.t * 25 + rots / 180 * 60 + flips * 250);
    if (h < 0.6 && rots === 0 && flips === 0) pts = 0;
    const soft = impact < 5 ? 1 : 0.75;
    pts = Math.round(pts * soft);
    s.vel.x *= 0.93 * soft + 0.05; s.vel.z *= 0.93 * soft + 0.05;
    ev = { type: 'land', ok: true, height: h, airtime: a.t, dist, rots, flips, score: pts };
    if (pts > 0) { s.stats.jumps++; s.stats.score += pts; s.stats.maxHeight = Math.max(s.stats.maxHeight, h); }
    // Bei 180°-Landung fährt der Fahrer "switch": Blickrichtung bleibt, Board ist symmetrisch
  } else {
    s.crashed = true; s.crashTimer = 2.2;
    s.vel.x *= 0.3; s.vel.z *= 0.3;
    ev = { type: 'land', ok: false, height: a.maxH, airtime: a.t, reason: impact >= hardLim ? 'hart' : 'Rotation' };
  }
  s.vel.y = 0; s.spin = 0; s.flip = 0; s.air = null;
  s.events.push(ev);
}
