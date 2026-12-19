// Prozedurale, kachelbare Texturen (Normal-Maps, Board-Grafik) – keine Bilddateien nötig.
import * as THREE from 'three';

const TAU = Math.PI * 2;
function rng(seed) { let s = seed >>> 0 || 1; return () => (s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 >>> 0) / 4294967296; }

// Höhenfeld aus Sinuswellen mit ganzzahligen Frequenzen -> nahtlos kachelbar
function waveField(N, waves) {
  const h = new Float32Array(N * N);
  for (const w of waves) {
    const { kx, ky, a, p } = w;
    // separabel berechnen: sin(A+B) = sinA cosB + cosA sinB
    const sx = new Float32Array(N), cx = new Float32Array(N), sy = new Float32Array(N), cy = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      sx[i] = Math.sin(TAU * kx * i / N + p); cx[i] = Math.cos(TAU * kx * i / N + p);
      sy[i] = Math.sin(TAU * ky * i / N); cy[i] = Math.cos(TAU * ky * i / N);
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] += a * (sx[x] * cy[y] + cx[x] * sy[y]);
  }
  return h;
}
// periodisches Value-Noise (fbm)
function noiseField(N, cells, oct, seed, stretchX = 1) {
  const h = new Float32Array(N * N);
  let amp = 1;
  for (let o = 0; o < oct; o++) {
    const C = cells << o, r = rng(seed + o * 977);
    const g = new Float32Array(C * C).map(() => r() * 2 - 1);
    for (let y = 0; y < N; y++) {
      const fy = y / N * C, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < N; x++) {
        const fx = (x / N * C * stretchX) % C, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx);
        const a = g[(iy % C) * C + ix % C], b = g[(iy % C) * C + (ix + 1) % C];
        const c = g[((iy + 1) % C) * C + ix % C], d = g[((iy + 1) % C) * C + (ix + 1) % C];
        h[y * N + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
    }
    amp *= 0.5;
  }
  return h;
}
function toNormalTex(h, N, strength) {
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(N, N), d = img.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (h[y * N + (x + 1) % N] - h[y * N + (x - 1 + N) % N]) * strength;
    const dy = (h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x]) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
    d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (-dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

export function waterNormal(N = 512) {
  // Kräuselwellen, grob in Windrichtung (+y der Textur), viele Richtungen
  const r = rng(11), waves = [];
  for (let i = 0; i < 70; i++) {
    const ang = (r() - 0.5) * 2.4 + (r() < 0.2 ? Math.PI : 0);
    const f = 3 + Math.floor(r() ** 1.6 * 40);
    const kx = Math.round(Math.sin(ang) * f), ky = Math.round(Math.cos(ang) * f);
    if (!kx && !ky) continue;
    waves.push({ kx, ky, a: 1 / Math.pow(Math.hypot(kx, ky), 1.25), p: r() * TAU });
  }
  return toNormalTex(waveField(N, waves), N, N / 6);
}
export function snowNormal(N = 512) {
  const a = noiseField(N, 8, 5, 3), b = noiseField(N, 4, 3, 7, 1);   // Körnung + weiche Dünen
  const c = noiseField(N, 16, 2, 9);                                 // Windgangeln
  for (let i = 0; i < a.length; i++) a[i] = a[i] * 0.35 + b[i] * 0.9 + Math.abs(c[i]) * 0.5;
  return toNormalTex(a, N, 4.5);
}
export function sandNormal(N = 512) {
  const warp = noiseField(N, 4, 2, 21);
  const h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const w = warp[y * N + x];
    h[y * N + x] = Math.sin(TAU * (12 * y / N) + w * 2.2) * 0.6 + Math.sin(TAU * (5 * x / N + 17 * y / N) + w) * 0.2;
  }
  const g = noiseField(N, 32, 2, 5);
  for (let i = 0; i < h.length; i++) h[i] += g[i] * 0.25;
  return toNormalTex(h, N, 3.2);
}
// Board-Grafik (Twintip-Oberseite)
export function boardGraphic(base = '#15a6c9') {
  const W = 1024, H = 320, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, '#0c3d63'); g.addColorStop(0.5, base); g.addColorStop(1, '#0c3d63');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,.9)';
  for (let i = 0; i < 7; i++) { c.save(); c.translate(W * 0.5 + (i - 3) * 46, H / 2); c.rotate(-0.5); c.fillRect(-6, -H, 12 - i * 0.8, H * 2); c.restore(); }
  c.fillStyle = '#e8412c';
  c.beginPath(); c.moveTo(80, H / 2); c.lineTo(250, 40); c.lineTo(250, H - 40); c.fill();
  c.beginPath(); c.moveTo(W - 80, H / 2); c.lineTo(W - 250, 40); c.lineTo(W - 250, H - 40); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 3;
  for (let y = 18; y < H; y += 26) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y + 8); c.stroke(); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// Planare UVs für Meshes ohne UVs (Board, Kite)
export function planarUV(geo, ax = 'x', ay = 'z', scaleX = 1, scaleY = 1, offX = 0, offY = 0) {
  const pos = geo.attributes.position, uv = new Float32Array(pos.count * 2);
  const gx = { x: 'getX', y: 'getY', z: 'getZ' };
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos[gx[ax]](i) * scaleX + offX;
    uv[i * 2 + 1] = pos[gx[ay]](i) * scaleY + offY;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// Wolkenschicht (prozeduraler Shader)
export function makeClouds(coverage) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uCover: { value: coverage }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uOff: { value: new THREE.Vector2() } },
    vertexShader: `varying vec3 vW; varying vec2 vP; uniform vec2 uOff;
      void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vP = w.xz + uOff; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vW; varying vec2 vP; uniform float uTime; uniform float uCover; uniform vec3 uSun;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<6;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
      void main(){
        vec2 p = vP/2600.0 + vec2(0.0, uTime*0.004);
        float d = fbm(p);
        float c = smoothstep(1.0-uCover, 1.0-uCover+0.28, d);
        float thick = smoothstep(1.0-uCover, 1.0, fbm(p*1.7+3.0));
        vec3 dir = normalize(vW - cameraPosition);
        float horizon = smoothstep(0.02, 0.18, dir.y);
        float sunF = pow(max(dot(dir,uSun),0.0),8.0);
        vec3 col = mix(vec3(1.0,0.99,0.97)*1.6, vec3(0.62,0.68,0.76), thick*0.75) + vec3(1.0,0.85,0.6)*sunF*0.8;
        gl_FragColor = vec4(col, c*horizon*0.92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2), mat);
  m.frustumCulled = false;
  m.renderOrder = -1;
  return m;
}
