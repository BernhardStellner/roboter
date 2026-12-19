// Kite & Snowkite – Rendering, Steuerung, HUD. Physik in physics.js, Modelle aus Blender (assets.glb).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Sky } from 'three/addons/objects/Sky.js';
import * as P from './physics.js';
import * as TX from './textures.js';

{
const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerpAng = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const tv = (v) => new THREE.Vector3(v.x, v.y, v.z);

// ------------------------------------------------------------ Einstellungen
const settings = { spot: 'water', wind: 22, size: 12, ctl: 'auto', q: 1.5, waves: 1.4, tilt: false, v: 2 };
try { const o = JSON.parse(localStorage.getItem('kite-settings') || '{}'); if ((o.v || 1) < 2) { o.ctl = 'auto'; o.v = 2; } Object.assign(settings, o); } catch (e) {}
const saveSettings = () => { try { localStorage.setItem('kite-settings', JSON.stringify(settings)); } catch (e) {} };

// ------------------------------------------------------------ Renderer
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.55;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(63, 1, 0.1, 12000);
function resize() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.q));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ------------------------------------------------------------ Himmel, Licht
const sky = new Sky();
sky.scale.setScalar(30000);
const skyScene = new THREE.Scene();
const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
const cubeCam = new THREE.CubeCamera(1, 40000, cubeRT);
const pmrem = new THREE.PMREMGenerator(renderer);
let envRT = null;
const sunDir = new THREE.Vector3();
const sun = new THREE.DirectionalLight(0xfff1dc, 3.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 260 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const clouds = TX.makeClouds(0.45), cloudsRefl = new THREE.Mesh(clouds.geometry, clouds.material);
clouds.position.y = 1500; cloudsRefl.position.y = 1500;
scene.add(clouds);
const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x8a8070, 0.6);
scene.add(hemi);
const fogColor = new THREE.Color();
scene.fog = new THREE.FogExp2(0xbfd8ee, 0.0006);

function setSky(mode) {
  const u = sky.material.uniforms;
  const snow = mode === 'snow';
  u.turbidity.value = snow ? 2.2 : 4.5;
  u.rayleigh.value = snow ? 1.2 : 1.8;
  u.mieCoefficient.value = snow ? 0.003 : 0.005;
  u.mieDirectionalG.value = 0.8;
  const elev = snow ? 24 : 32, azi = snow ? 150 : 205;
  sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elev), THREE.MathUtils.degToRad(azi));
  u.sunPosition.value.copy(sunDir);
  clouds.material.uniforms.uCover.value = snow ? 0.32 : 0.46;
  clouds.material.uniforms.uSun.value.copy(sunDir);
  skyScene.add(sky, cloudsRefl);
  cubeCam.update(renderer, skyScene);
  if (envRT) envRT.dispose();
  envRT = pmrem.fromScene(skyScene, 0.02);
  scene.environment = envRT.texture;
  scene.add(sky);
  renderer.toneMappingExposure = snow ? 0.5 : 0.58;
  fogColor.set(snow ? 0xc9d9ea : 0xb7d2ec);
  scene.fog.color.copy(fogColor);
  scene.fog.density = snow ? 0.00045 : 0.0005;
  sun.color.set(snow ? 0xfff6ea : 0xffefd6);
  sun.intensity = snow ? 3.0 : 3.4;
  hemi.groundColor.set(snow ? 0xdfe8f2 : 0x8a8070);
  scene.environmentIntensity = snow ? 0.8 : 0.9;
}

// ------------------------------------------------------------ Wasser-Shader
const WAVES_N = 5;
const waterUniforms = {
  uTime: { value: 0 },
  uW: { value: Array.from({ length: WAVES_N }, () => new THREE.Vector4()) },
  uW2: { value: Array.from({ length: WAVES_N }, () => new THREE.Vector4()) },
  uIsland: { value: new THREE.Vector4(P.ISLAND.cx, P.ISLAND.cz, P.ISLAND.rx, P.ISLAND.rz) },
  uEnv: { value: cubeRT.texture },
  uSun: { value: sunDir },
  uFog: { value: fogColor },
  uFogD: { value: 0.0005 },
  uAmp: { value: 1 },
  uNormal: { value: TX.waterNormal() },
};
const waterVS = `
uniform float uTime; uniform vec4 uW[${WAVES_N}]; uniform vec4 uW2[${WAVES_N}]; uniform vec4 uIsland;
varying vec3 vWorld; varying float vH; varying float vAtt;
float att(vec2 p){ vec2 d=(p-uIsland.xy)/uIsland.zw; return 0.12+0.88*smoothstep(1.05,2.6,length(d)); }
void main(){
  vec4 wp = modelMatrix*vec4(position,1.0);
  float h=0.0;
  for(int i=0;i<${WAVES_N};i++){ h += uW[i].w*sin(uW[i].z*dot(uW[i].xy,wp.xz)-uW2[i].x*uTime+uW2[i].y); }
  float fade = 1.0-smoothstep(700.0,2600.0,length(wp.xz-cameraPosition.xz));
  float a = att(wp.xz);
  h *= a; vH = h; h *= fade; vAtt = a*fade;
  wp.y += h; vWorld = wp.xyz;
  gl_Position = projectionMatrix*viewMatrix*wp;
}`;
const waterFS = `
uniform float uTime; uniform vec4 uW[${WAVES_N}]; uniform vec4 uW2[${WAVES_N}]; uniform vec4 uIsland;
uniform samplerCube uEnv; uniform vec3 uSun; uniform vec3 uFog; uniform float uFogD; uniform float uAmp; uniform sampler2D uNormal;
varying vec3 vWorld; varying float vH; varying float vAtt;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec2 p = vWorld.xz;
  float dist = length(cameraPosition - vWorld);
  vec2 g = vec2(0.0);
  for(int i=0;i<${WAVES_N};i++){
    float ph = uW[i].z*dot(uW[i].xy,p)-uW2[i].x*uTime+uW2[i].y;
    g += uW[i].w*uW[i].z*cos(ph)*uW[i].xy;
  }
  g *= vAtt;
  // feine Kräuselung: kachelbare Normal-Map in drei Maßstäben, mit dem Wind wandernd
  float df = 1.0-smoothstep(60.0,700.0,dist);
  vec2 n1 = texture2D(uNormal, p/13.0 + vec2(0.011,0.035)*uTime).xy*2.0-1.0;
  vec2 n2 = texture2D(uNormal, vec2(p.y,-p.x)/37.0 + vec2(-0.017,0.021)*uTime).xy*2.0-1.0;
  vec2 n3 = texture2D(uNormal, p/4.3 + vec2(0.06,0.09)*uTime).xy*2.0-1.0;
  vec2 gd = n1*0.55 + n2*0.45 + n3*0.35*(1.0-smoothstep(10.0,80.0,dist));
  g += gd*(0.15+0.85*df)*(0.075+0.035*min(uAmp,2.0));
  vec3 N = normalize(vec3(-g.x,1.0,-g.y));
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 R = reflect(-V,N); R.y = abs(R.y);
  vec3 env = textureCube(uEnv,R).rgb;
  float ndv = max(dot(N,V),0.0);
  float fres = 0.02+0.98*pow(1.0-ndv,5.0);
  vec2 dI = (p-uIsland.xy)/uIsland.zw; float r = length(dI);
  float shallow = 1.0-smoothstep(1.12,2.3,r);
  vec3 deep = vec3(0.004,0.045,0.075);
  vec3 lagoon = vec3(0.03,0.30,0.30);
  vec3 sand = vec3(0.42,0.40,0.28);
  vec3 body = mix(deep,lagoon,shallow);
  body = mix(body,sand,smoothstep(1.55,1.22,r)*0.55);
  float sss = clamp(vH*0.9+0.3,0.0,1.0)*pow(max(dot(-V,uSun)*0.5+0.5,0.0),2.0);
  body += vec3(0.0,0.07,0.06)*sss*(1.0-shallow*0.5);
  body *= 0.35+0.65*max(uSun.y,0.0);
  vec3 col = mix(body,env,fres);
  vec3 H = normalize(uSun+V);
  float spec = pow(max(dot(N,H),0.0),900.0)*60.0 + pow(max(dot(N,H),0.0),80.0)*0.8;
  col += vec3(1.0,0.93,0.82)*spec;
  // Schaum: Wellenkämme und Brandung an der Insel
  float n = noise(p*0.35+uTime*0.05)*0.6+noise(p*1.3-uTime*0.1)*0.4;
  float crest = smoothstep(0.45,0.9,vH/(0.75*uAmp+0.0001)+n*0.35-0.2)*(1.0-smoothstep(150.0,900.0,dist));
  float surf = smoothstep(0.1,0.0,abs(r-1.27+0.03*sin(uTime*0.8+p.x*0.05)))*(0.5+0.5*n);
  float foam = clamp(max(crest*0.75,surf),0.0,1.0);
  col = mix(col, vec3(0.92,0.95,0.97)*(0.55+0.45*max(uSun.y,0.0)), foam);
  float f = 1.0-exp(-dist*uFogD);
  col = mix(col,uFog,f);
  gl_FragColor = vec4(col,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function waterGeometry() {
  const N = 220, A = 160, B = 4200;
  const pos = new Float32Array((N + 1) * (N + 1) * 3);
  let k = 0;
  const m = u => u * A + Math.sign(u) * Math.abs(u) ** 3 * B;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    pos[k++] = m(-1 + 2 * i / N); pos[k++] = 0; pos[k++] = m(-1 + 2 * j / N);
  }
  const idx = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  return g;
}
const water = new THREE.Mesh(waterGeometry(), new THREE.ShaderMaterial({ uniforms: waterUniforms, vertexShader: waterVS, fragmentShader: waterFS }));
water.frustumCulled = false;

// ------------------------------------------------------------ Welten
const waterWorld = new THREE.Group();
const snowWorld = new THREE.Group();
scene.add(waterWorld, snowWorld);
waterWorld.add(water);

let A = null; // Assets aus Blender

function instancedFrom(root, mats) {
  const g = new THREE.Group();
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  root.traverse(o => {
    if (!o.isMesh) return;
    const local = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const im = new THREE.InstancedMesh(o.geometry, o.material, mats.length);
    const t = new THREE.Matrix4();
    mats.forEach((m, i) => im.setMatrixAt(i, t.multiplyMatrices(m, local)));
    im.castShadow = true; im.receiveShadow = true;
    im.computeBoundingSphere();
    g.add(im);
  });
  return g;
}
const rnd = (() => { let s = 12345; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

function buildIsland() {
  const W = 470, H = 330, NX = 150, NZ = 105;
  const g = new THREE.PlaneGeometry(W, H, NX, NZ);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + P.ISLAND.cx, z = pos.getZ(i) + P.ISLAND.cz;
    const h = P.islandH(x, z);
    pos.setXYZ(i, x, h, z);
    if (h < 0.25) c.setRGB(0.55, 0.47, 0.33);
    else if (h < 1.6) c.setRGB(0.86, 0.77, 0.58);
    else c.setRGB(0.62, 0.62, 0.38).lerp(new THREE.Color(0.86, 0.77, 0.58), clamp((2.4 - h) / 0.8, 0, 1));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const sandN = TX.sandNormal(); sandN.repeat.set(W / 4, H / 4);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, normalMap: sandN, normalScale: new THREE.Vector2(0.7, 0.7) }));
  m.receiveShadow = true;
  waterWorld.add(m);
  // Palmen
  const mats = [];
  for (let n = 0; n < 400 && mats.length < 34; n++) {
    const x = P.ISLAND.cx + (rnd() - 0.5) * 260, z = P.ISLAND.cz + (rnd() - 0.5) * 170;
    const h = P.islandH(x, z);
    if (h < 1.0) continue;
    const s = 0.8 + rnd() * 0.5;
    mats.push(new THREE.Matrix4().compose(new THREE.Vector3(x, h - 0.2, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 6.28, 0)), new THREE.Vector3(s, s, s)));
  }
  waterWorld.add(instancedFrom(A.palm, mats));
  // Bojen-Slalom
  waterWorld.userData.buoys = [];
  for (let i = 0; i < 7; i++) {
    const b = A.buoy.clone();
    b.position.set(40 + i * 55, 0, -25 + (i % 2) * 18);
    b.traverse(o => { if (o.isMesh) o.castShadow = true; });
    waterWorld.add(b);
    waterWorld.userData.buoys.push(b);
  }
}

let terrainNear = null, terrainCenter = new THREE.Vector2(1e9, 1e9);
function addSparkle(mat) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSpW = (modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpW;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
      { vec3 cell = floor(vSpW*10.0); float r = fract(sin(dot(cell, vec3(12.9898,78.233,37.719)))*43758.5453);
        vec3 vd = normalize(cameraPosition - vSpW);
        float tw = fract(r*13.7 + dot(vd, vec3(6.1,4.7,5.3))*1.3);
        float gl = step(0.982, r) * smoothstep(0.8, 1.0, tw);
        float fd = 1.0 - smoothstep(12.0, 60.0, length(cameraPosition - vSpW));
        gl_FragColor.rgb += vec3(gl * fd * 1.4); }`);
  };
}
const snowNrm = TX.snowNormal();
snowNrm.repeat.set(200, 200);                       // 5-m-Kacheln, weltfest (Mesh-Zentren auf 40-m-Raster)
const snowMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, normalMap: snowNrm, normalScale: new THREE.Vector2(0.55, 0.55) });
addSparkle(snowMat);
const snowNrmFar = snowNrm.clone(); snowNrmFar.repeat.set(1800, 1800);
const snowMatFar = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, normalMap: snowNrmFar, normalScale: new THREE.Vector2(0.45, 0.45) });
function colorTerrain(g) {
  const pos = g.attributes.position, nor = g.attributes.normal;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const ny = nor.getY(i), h = pos.getY(i);
    const rock = clamp((0.8 - ny) / 0.22, 0, 1) * clamp((h - 20) / 30, 0, 1) + clamp((0.6 - ny) / 0.2, 0, 1) * 0.6;
    const r = clamp(rock, 0, 1);
    const blue = clamp(-h / 8, 0, 0.15);
    col[i * 3] = (0.93 - blue) * (1 - r) + 0.33 * r;
    col[i * 3 + 1] = (0.955 - blue * 0.5) * (1 - r) + 0.31 * r;
    col[i * 3 + 2] = 1.0 * (1 - r) + 0.30 * r;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
function terrainGeo(size, n, cx, cz, off) {
  const g = new THREE.PlaneGeometry(size, size, n, n);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + cx, z = pos.getZ(i) + cz;
    pos.setXYZ(i, x, P.terrainH(x, z) + off, z);
  }
  g.computeVertexNormals();
  colorTerrain(g);
  g.computeBoundingSphere();
  return g;
}
function updateTerrain(x, z, force) {
  if (!force && Math.hypot(x - terrainCenter.x, z - terrainCenter.y) < 240) return;
  const cx = Math.round(x / 40) * 40, cz = Math.round(z / 40) * 40;
  terrainCenter.set(cx, cz);
  const g = terrainGeo(1000, 250, cx, cz, 0);
  if (terrainNear) { terrainNear.geometry.dispose(); terrainNear.geometry = g; }
  else { terrainNear = new THREE.Mesh(g, snowMat); terrainNear.receiveShadow = true; snowWorld.add(terrainNear); }
}
function buildSnow() {
  const far = new THREE.Mesh(terrainGeo(9000, 200, 0, 0, -4), snowMatFar);
  far.receiveShadow = true;
  snowWorld.add(far);
  updateTerrain(0, 0, true);
  const mats = [];
  for (let n = 0; n < 4000 && mats.length < 520; n++) {
    const a = rnd() * 6.283, r = 140 + rnd() ** 0.7 * 1250;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (P.KICKERS.some(([kx, kz, , kr]) => Math.hypot(x - kx, z - kz) < kr * 2)) continue;
    const h = P.terrainH(x, z);
    const e = 2.5;
    const slope = Math.hypot(P.terrainH(x + e, z) - P.terrainH(x - e, z), P.terrainH(x, z + e) - P.terrainH(x, z - e)) / (2 * e);
    if (slope > 0.55 || h > 140) continue;
    const s = 0.7 + rnd() * 0.8;
    // Kiefern in Gruppen
    if (rnd() < 0.35 && r < 400) continue;
    mats.push(new THREE.Matrix4().compose(new THREE.Vector3(x, h - 0.3, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 6.28, 0)), new THREE.Vector3(s, s * (0.9 + rnd() * 0.4), s)));
  }
  snowWorld.add(instancedFrom(A.pine, mats));
  const rocks = [];
  for (let n = 0; n < 90; n++) {
    const a = rnd() * 6.283, r = 220 + rnd() * 900;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const s = 0.8 + rnd() * 2.5;
    rocks.push(new THREE.Matrix4().compose(new THREE.Vector3(x, P.terrainH(x, z) - 0.4 * s, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(), rnd() * 6.28, rnd() * 0.4)), new THREE.Vector3(s, s, s)));
  }
  snowWorld.add(instancedFrom(A.rock, rocks));
  // Fähnchen auf den Wechten
  const poleG = new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), flagG = new THREE.BufferGeometry();
  flagG.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.05, 0, 0.75, 0.85, 0, 0, 0.6, 0], 3));
  flagG.computeVertexNormals();
  const poleM = new THREE.MeshStandardMaterial({ color: 0x333333 }), flagM = new THREE.MeshStandardMaterial({ color: 0xf26a1b, side: THREE.DoubleSide });
  for (const [kx, kz, kh] of P.KICKERS) {
    const f = new THREE.Group();
    f.add(new THREE.Mesh(poleG, poleM), new THREE.Mesh(flagG, flagM));
    f.position.set(kx + 4, P.terrainH(kx + 4, kz) + 1.1, kz);
    f.children.forEach(c => c.castShadow = true);
    snowWorld.add(f);
  }
}

// ------------------------------------------------------------ Spray, Spuren, Leinen
const SPRAY_N = 700;
const spray = (() => {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(SPRAY_N * 3), life = new Float32Array(SPRAY_N), size = new Float32Array(SPRAY_N);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('life', new THREE.BufferAttribute(life, 1));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uPR: { value: 1 }, uCol: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: `attribute float life; attribute float size; varying float vL; uniform float uPR;
      void main(){ vL=life; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv;
      gl_PointSize = life>0.0 ? size*uPR*(320.0/-mv.z)*(1.4-life*0.6) : 0.0; }`,
    fragmentShader: `varying float vL; uniform vec3 uCol; void main(){ vec2 c=gl_PointCoord-0.5; float d=length(c);
      if(d>0.5) discard; float a=smoothstep(0.5,0.1,d)*clamp(vL,0.0,1.0)*0.75; gl_FragColor=vec4(uCol,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  scene.add(pts);
  const vel = new Float32Array(SPRAY_N * 3);
  let next = 0;
  return {
    m,
    emit(p, v, s) {
      const i = next; next = (next + 1) % SPRAY_N;
      pos.set([p.x, p.y, p.z], i * 3); vel.set([v.x, v.y, v.z], i * 3); life[i] = 1; size[i] = s;
    },
    update(dt) {
      for (let i = 0; i < SPRAY_N; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt * 1.1;
        vel[i * 3 + 1] -= 9.81 * dt * 0.8;
        for (let k = 0; k < 3; k++) { vel[i * 3 + k] *= 1 - dt * 0.9; pos[i * 3 + k] += vel[i * 3 + k] * dt; }
      }
      g.attributes.position.needsUpdate = true; g.attributes.life.needsUpdate = true; g.attributes.size.needsUpdate = true;
    },
    clear() { life.fill(0); },
  };
})();

const TRAIL_N = 900;
const trail = (() => {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(TRAIL_N * 2 * 3), alpha = new Float32Array(TRAIL_N * 2);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
  const idx = [];
  for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { uCol: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: `attribute float alpha; varying float vA; void main(){ vA=alpha; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `varying float vA; uniform vec3 uCol; void main(){ gl_FragColor=vec4(uCol,vA);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const pts = []; // {x,z,y,lx,lz,on,t}
  return {
    m, pts,
    add(p, l, on, y, t) { pts.push({ x: p.x, z: p.z, y, lx: l.x, lz: l.z, on, t }); if (pts.length > TRAIL_N) pts.shift(); },
    reset() { pts.length = 0; },
    update(sim, isWater) {
      const n = pts.length;
      for (let i = 0; i < TRAIL_N; i++) {
        const q = pts[Math.min(i, n - 1)];
        if (!q || i >= n) { alpha[i * 2] = alpha[i * 2 + 1] = 0; continue; }
        const age = sim.t - q.t;
        let w, a;
        if (isWater) { w = Math.min(0.16 + age * 0.12, 1.1); a = q.on ? clamp(0.32 - age * 0.035, 0, 0.32) * clamp(i / 6, 0, 1) : 0; }
        else { w = 0.17; a = q.on ? 0.42 * clamp((i) / 40, 0, 1) : 0; }
        const y = isWater ? P.waterH(sim.waves, q.x, q.z, sim.t) + 0.04 : q.y + 0.04;
        pos.set([q.x - q.lx * w, y, q.z - q.lz * w, q.x + q.lx * w, y, q.z + q.lz * w], i * 6);
        alpha[i * 2] = alpha[i * 2 + 1] = a;
      }
      g.attributes.position.needsUpdate = true; g.attributes.alpha.needsUpdate = true;
    },
  };
})();

const targetRing = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.12, 8, 40),
  new THREE.MeshBasicMaterial({ color: 0xe8412c, transparent: true, opacity: 0.7, depthWrite: false, fog: false }));
targetRing.visible = false;
scene.add(targetRing);
const lineGeo = new THREE.BufferGeometry();
lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 3), 3));
const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0x2a2f36, transparent: true, opacity: 0.85 }));
lines.frustumCulled = false;
scene.add(lines);

// ------------------------------------------------------------ Fahrer & Kite
const avatar = new THREE.Group(), trick = new THREE.Group(), inner = new THREE.Group(), riderPivot = new THREE.Group();
avatar.add(trick); trick.position.y = 1.0; trick.add(inner); inner.position.y = -1.0;
trick.rotation.order = 'YXZ';
riderPivot.rotation.order = 'YXZ';
scene.add(avatar);
let J = {}, kiteObj, kitePts = {}, barObj, barPts = {}, boardW, boardS;

function setupAssets(gltf) {
  const root = gltf.scene;
  const get = n => root.getObjectByName(n);
  A = { kite: get('kite'), twin: get('twintip'), snowb: get('snowboard'), rider: get('rider'), bar: get('bar'),
        palm: get('palm'), pine: get('pine'), rock: get('rock'), buoy: get('buoy') };
  A.mats = {};
  root.traverse(o => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => A.mats[m.name] = m); } });
  for (const k of ['kite', 'twin', 'snowb', 'rider', 'bar']) A[k].removeFromParent();
  const shadow = o => o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  [A.kite, A.twin, A.snowb, A.rider, A.bar].forEach(shadow);
  A.rider.traverse(o => { if (o.name.startsWith('j_')) J[o.name.slice(2)] = o; });
  riderPivot.add(A.rider);
  inner.add(riderPivot);
  boardW = A.twin; boardS = A.snowb;
  inner.add(boardW, boardS);
  kiteObj = A.kite; scene.add(kiteObj);
  for (const n of ['le_l', 'le_r', 'te_l', 'te_r']) kitePts[n] = get('kite_' + n) || kiteObj.getObjectByName('kite_' + n);
  barObj = A.bar; scene.add(barObj);
  for (const n of ['end_l', 'end_r', 'center']) barPts[n] = barObj.getObjectByName('bar_' + n);
  // Board-Grafiken auf die Oberseiten
  boardW.traverse(o => { if (o.isMesh) TX.planarUV(o.geometry, 'x', 'z', 1 / 1.38, 1 / 0.42, 0.5, 0.5); });
  boardS.traverse(o => { if (o.isMesh) TX.planarUV(o.geometry, 'x', 'z', 1 / 1.55, 1 / 0.3, 0.5, 0.5); });
  if (A.mats.board_top) { A.mats.board_top.map = TX.boardGraphic('#15a6c9'); A.mats.board_top.color.set(0xffffff); A.mats.board_top.needsUpdate = true; }
  if (A.mats.snowb_top) { A.mats.snowb_top.map = TX.boardGraphic('#e0a614'); A.mats.snowb_top.color.set(0xffffff); A.mats.snowb_top.needsUpdate = true; }
  // Kite-Tuch etwas durchscheinend vom Licht
  if (A.mats.kite_main) A.mats.kite_main.side = THREE.DoubleSide;
}

function themeFor(mode) {
  const m = A.mats, snow = mode === 'snow';
  m.kite_main && m.kite_main.color.set(snow ? 0x1f7bd6 : 0xe8412c);
  m.kite_dark && m.kite_dark.color.set(snow ? 0xf0c419 : 0x1d2733);
  m.wetsuit && m.wetsuit.color.set(snow ? 0x2b3440 : 0x1c2026);
  m.accent && m.accent.color.set(snow ? 0xe8412c : 0x15a6c9);
  m.wetsuit && (m.wetsuit.roughness = snow ? 0.85 : 0.55);
}

// ------------------------------------------------------------ Posen (Gelenk-Hierarchie aus Blender)
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const DOWN = new THREE.Vector3(0, -1, 0);
function aimWorld(joint, dirWorld) {
  joint.parent.getWorldQuaternion(_q2).invert();
  const local = _v2.copy(dirWorld).applyQuaternion(_q2).normalize();
  joint.quaternion.setFromUnitVectors(DOWN, local);
  joint.updateMatrixWorld(true);
}
function solveArm(side, target, pole) {
  const sh = J['shoulder_' + side], el = J['elbow_' + side];
  const S = sh.getWorldPosition(new THREE.Vector3());
  const a = 0.29, b = 0.31;
  const toT = new THREE.Vector3().subVectors(target, S);
  const d = clamp(toT.length(), 0.08, a + b - 0.002);
  const dir = toT.normalize();
  const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
  const perp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  const E = S.clone().add(dir.clone().multiplyScalar(cosA * a)).add(perp.multiplyScalar(sinA * a));
  aimWorld(sh, E.clone().sub(S));
  const T = S.clone().add(dir.multiplyScalar(d));
  aimWorld(el, T.sub(E));
}
function poseLegs(bend, splay, tuck) {
  for (const [s, sg] of [['l', -1], ['r', 1]]) {
    J['hip_' + s].rotation.set(bend + tuck, 0, sg * splay);
    J['knee_' + s].rotation.set(-(2 * bend + tuck * 1.6), 0, 0);
    J['ankle_' + s].rotation.set(bend + tuck * 0.6, 0, -sg * splay);
  }
  J.pelvis.position.y = 0.12 + 0.86 * Math.cos(bend) * Math.cos(splay) - tuck * 0.25;
}

// ------------------------------------------------------------ Steuerung
const input = { kx: 0, ky: 0, bx: 0, by: 0, jump: false, relaunch: false };
const sticks = { L: { id: null, x: 0, y: 0, el: $('stL') }, R: { id: null, x: 0, y: 0, el: $('stR') } };
const keys = new Set();
const touchEl = $('touch');
const RAD = 58;
touchEl.addEventListener('pointerdown', e => {
  if (e.target.closest('button')) return;
  const st = settings.ctl === 'auto' ? sticks.R : e.clientX < innerWidth / 2 ? sticks.L : sticks.R;
  if (st.id !== null) return;
  st.id = e.pointerId; st.cx = e.clientX; st.cy = e.clientY; st.x = st.y = 0;
  st.el.style.left = e.clientX + 'px'; st.el.style.top = e.clientY + 'px';
  st.el.querySelector('i').style.transform = '';
  try { touchEl.setPointerCapture(e.pointerId); } catch (err) {}
  e.preventDefault();
});
touchEl.addEventListener('pointermove', e => {
  for (const st of [sticks.L, sticks.R]) if (st.id === e.pointerId) {
    let dx = e.clientX - st.cx, dy = e.clientY - st.cy;
    const l = Math.hypot(dx, dy);
    if (l > RAD) { dx *= RAD / l; dy *= RAD / l; }
    st.x = dx / RAD; st.y = -dy / RAD;
    st.el.querySelector('i').style.transform = `translate(${dx}px,${dy}px)`;
  }
});
const endStick = e => {
  for (const st of [sticks.L, sticks.R]) if (st.id === e.pointerId) {
    st.id = null; st.x = st.y = 0; st.el.querySelector('i').style.transform = '';
  }
};
touchEl.addEventListener('pointerup', endStick);
touchEl.addEventListener('pointercancel', endStick);
let jumpQueued = false, relaunchQueued = false;
$('bjump').addEventListener('pointerdown', e => { e.preventDefault(); jumpQueued = true; audioKick(); });
$('brel').addEventListener('pointerdown', e => { e.preventDefault(); relaunchQueued = true; });
addEventListener('keydown', e => {
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Space') { jumpQueued = true; e.preventDefault(); }
  if (e.code === 'KeyR') relaunchQueued = true;
  if (e.code === 'KeyC') cycleCam();
  if (e.code === 'Escape') toggleMenu(true);
});
addEventListener('keyup', e => keys.delete(e.code));
// Neigen wie ein Lenkrad (iPad quer); iOS fragt beim Start einmal um Erlaubnis
const tilt = { on: false, x: 0 };
function startTilt() {
  const listen = () => {
    if (tilt.listening) return; tilt.listening = true;
    addEventListener('deviceorientation', e => {
      if (e.beta == null) return;
      const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
      const raw = ang === 90 ? e.beta : (ang === -90 || ang === 270) ? -e.beta : e.gamma;
      const v = clamp(raw / 28, -1, 1);
      tilt.x = Math.abs(v) < 0.08 ? 0 : v; tilt.on = true;
    });
  };
  try {
    const DOE = window.DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission === 'function') DOE.requestPermission().then(r => { if (r === 'granted') listen(); }).catch(() => {});
    else if (DOE) listen();
  } catch (e) {}
}
function readInput() {
  const k = c => keys.has(c) ? 1 : 0;
  const dz = v => Math.abs(v) < 0.08 ? 0 : v;
  input.kx = clamp(dz(sticks.L.x) + k('KeyD') - k('KeyA'), -1, 1);
  input.ky = clamp(dz(sticks.L.y) + k('KeyW') - k('KeyS'), -1, 1);
  input.bx = clamp(dz(sticks.R.x) + k('ArrowRight') - k('ArrowLeft'), -1, 1);
  input.by = clamp(dz(sticks.R.y) + k('ArrowUp') - k('ArrowDown'), -1, 1);
  if (settings.tilt && tilt.on && sticks.R.id === null && !k('ArrowLeft') && !k('ArrowRight')) input.bx = tilt.x;
  input.auto = settings.ctl === 'auto';
  if (input.auto) { input.kx = 0; input.ky = 0; }
  input.jump = jumpQueued; input.relaunch = relaunchQueued;
  // Einfach-Modus: Stickposition = Kiteposition im Windfenster (so wie man es auf dem Bildschirm sieht)
  input.kTarget = null;
  if (sim && sim.assist && !input.auto) {
    const ax = input.kx, ay = input.ky;
    const active = sticks.L.id !== null ? Math.hypot(ax, ay) > 0.12 : (ax !== 0 || ay !== 0);
    if (active) {
      const sg = windowScreenSign();
      input.kTarget = { phi: clamp(sg * ax * 82, -82, 82), eps: clamp(40 + ay * 44, 8, 86) };
    }
  }
}
// +1, wenn die linke Fensterseite (vom Fahrer aus) auf dem Bildschirm rechts erscheint
const _cr = new THREE.Vector3(), _cu = new THREE.Vector3(), _cf = new THREE.Vector3();
function windowScreenSign() {
  const D = sim.dApp;
  camera.matrixWorld.extractBasis(_cr, _cu, _cf);
  return (D.z * _cr.x - D.x * _cr.z) >= 0 ? 1 : -1;
}

// ------------------------------------------------------------ Audio (Wind, Wasser)
let AC = null, windGain, windFilt, hissGain, hissFilt;
function initAudio() {
  if (AC) { AC.resume && AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    const buf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
    const d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = b * 6 + w * 0.15; }
    const mk = (type, f, q) => { const s = AC.createBufferSource(); s.buffer = buf; s.loop = true; const fl = AC.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = AC.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(AC.destination); s.start(0, Math.random() * 2); return [g, fl]; };
    [windGain, windFilt] = mk('bandpass', 500, 0.6);
    [hissGain, hissFilt] = mk('highpass', 1800, 0.5);
  } catch (e) { AC = null; }
}
function audioKick() { initAudio(); }
function audioUpdate(sim, dt) {
  if (!AC) return;
  const t = AC.currentTime;
  const wa = sim.wApp;
  windGain.gain.setTargetAtTime(clamp((wa - 3) / 30, 0, 0.5) * 0.35, t, 0.2);
  windFilt.frequency.setTargetAtTime(250 + wa * 28, t, 0.2);
  const sp = Math.hypot(sim.vel.x, sim.vel.z);
  const on = sim.grounded && !sim.crashed ? 1 : 0;
  hissGain.gain.setTargetAtTime(on * clamp(sp / 14, 0, 1) * (sim.mode === 'snow' ? 0.14 : 0.22), t, 0.08);
  hissFilt.frequency.setTargetAtTime(sim.mode === 'snow' ? 2600 : 1400 + sp * 40, t, 0.2);
}
function audioThump(strength) {
  if (!AC) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.frequency.setValueAtTime(110, AC.currentTime); o.frequency.exponentialRampToValueAtTime(40, AC.currentTime + 0.25);
  g.gain.setValueAtTime(0.35 * strength, AC.currentTime); g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.3);
  o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + 0.32);
}

// ------------------------------------------------------------ HUD
const winCtx = $('winwin').getContext('2d');
function drawWindow(sim) {
  const c = winCtx, W = 150, H = 82, cx = W / 2, cy = H - 6, R = 70;
  c.clearRect(0, 0, W, H);
  const gr = c.createRadialGradient(cx, cy, 4, cx, cy, R);
  gr.addColorStop(0, 'rgba(232,65,44,.55)'); gr.addColorStop(0.55, 'rgba(240,196,25,.35)'); gr.addColorStop(1, 'rgba(21,166,201,.15)');
  c.fillStyle = gr; c.beginPath(); c.arc(cx, cy, R, Math.PI, 0); c.closePath(); c.fill();
  c.strokeStyle = '#1a4f8a'; c.lineWidth = 1.5; c.stroke();
  c.strokeStyle = 'rgba(26,79,138,.35)'; c.beginPath(); c.arc(cx, cy, R * 0.5, Math.PI, 0); c.stroke();
  // Kite: Azimut gegenüber scheinbarem Wind, Elevation
  const u = sim.kiteU, D = sim.dApp;
  const S = { x: D.z, z: -D.x }; // links vom Fahrer (wie in der Physik)
  const along = u.x * D.x + u.z * D.z, side = u.x * S.x + u.z * S.z;
  const az = Math.atan2(side, along); // + = links
  const el = Math.asin(clamp(u.y, -1, 1));
  const r = R * (1 - el / (Math.PI / 2));
  const x = cx - Math.sin(az) * r, y = cy - Math.cos(clamp(az, -1.6, 1.6)) * r * 0.0 - (R - r) * 0 - Math.max(0, Math.cos(az)) * 0;
  // Projektion: Fenster von hinten gesehen, Halbkreis
  const sg = windowScreenSign();
  const px = cx + sg * Math.sin(az) * Math.cos(el) * R, py = cy - Math.sin(el) * R;
  if (input.kTarget) {
    const tp = input.kTarget.phi * Math.PI / 180, te = input.kTarget.eps * Math.PI / 180;
    const tx = cx + sg * Math.sin(tp) * Math.cos(te) * R, ty = cy - Math.sin(te) * R;
    c.strokeStyle = '#e8412c'; c.lineWidth = 2; c.beginPath(); c.arc(tx, ty, 7, 0, 7); c.stroke();
  }
  c.fillStyle = sim.kiteDown ? '#c43424' : '#0f2238';
  c.beginPath(); c.arc(px, py, 5, 0, 7); c.fill();
  c.fillStyle = '#0f2238'; c.font = '10px Arial'; c.fillText('Fenster', 2, 10);
  void x; void y;
}
let toastT = 0;
function toast(html, bad) {
  const t = $('toast'); t.innerHTML = html; t.className = bad ? 'bad' : ''; t.style.opacity = 1; toastT = 2.6;
}
const fmt = (x, d = 1) => x.toLocaleString('de-AT', { minimumFractionDigits: d, maximumFractionDigits: d });
function hudUpdate(sim, dt) {
  const sp = Math.hypot(sim.vel.x, sim.vel.z);
  $('spd').textContent = Math.round(sp * 3.6);
  $('spdu').textContent = `km/h · ${fmt(sp * 1.944, 0)} kn`;
  const kg = sim.tension / 9.81;
  $('pkg').textContent = Math.round(kg) + ' kg';
  $('pbar').style.width = clamp(kg / 220 * 100, 0, 100) + '%';
  const st = sim.stats;
  const air = sim.air ? `<b>${fmt(Math.max(0, sim.air.maxH))} m</b> · ${fmt(sim.air.t)} s<br>` : '';
  $('stats').innerHTML = `${air}Wind <b>${Math.round(sim.windMs * 1.944)} kn</b> · Kite ${sim.area} m²<br>Punkte <b>${st.score}</b> · Sprünge ${st.jumps}<br>Höchster <b>${fmt(st.maxHeight)} m</b> · Top ${Math.round(st.maxSpeed * 3.6)} km/h`;
  // Windpfeil relativ zur Kamera
  camera.getWorldDirection(_v);
  const ang = Math.atan2(sim.windDir.x, sim.windDir.z) - Math.atan2(_v.x, _v.z);
  $('warr').setAttribute('transform', `rotate(${(-ang * 180 / Math.PI) + 180})`);
  drawWindow(sim);
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.opacity = 0; }
  $('brel').style.display = sim.kiteDown ? 'block' : 'none';
}

// ------------------------------------------------------------ Kamera
let camMode = 0;
const camNames = ['Fenster', 'Verfolger', 'Seite'];
function cycleCam() { camMode = (camMode + 1) % 3; $('bcam').textContent = camNames[camMode]; }
$('bcam').addEventListener('click', cycleCam);
const camPos = new THREE.Vector3(-10, 4, -10), camLook = new THREE.Vector3(), camFwd = new THREE.Vector3(1, 0, 0);
function updateCamera(sim, dt, kitePos) {
  const p = tv(sim.pos);
  const v = new THREE.Vector3(sim.vel.x, 0, sim.vel.z);
  const sp = v.length();
  const want = sp > 2.5 ? v.normalize() : tv(sim.heading);
  camFwd.lerp(want, 1 - Math.exp(-dt * 1.6)).normalize();
  let target, look;
  if (camMode === 0) {
    // schräg von Luv hinter dem Fahrer: Fahrer, Fahrtrichtung und das ganze Windfenster im Bild
    const D = tv(sim.windDir);
    target = p.clone().addScaledVector(camFwd, -7).addScaledVector(D, -9).add(new THREE.Vector3(0, 3.6, 0));
    look = p.clone().add(new THREE.Vector3(0, 1.5, 0)).addScaledVector(camFwd, 4).lerp(kitePos, 0.3);
  } else if (camMode === 1) {
    target = p.clone().addScaledVector(camFwd, -9.5).add(new THREE.Vector3(0, 3.4, 0));
    look = p.clone().addScaledVector(camFwd, 5).add(new THREE.Vector3(0, 1.6, 0)).lerp(kitePos, 0.2);
  } else {
    const side = new THREE.Vector3(-camFwd.z, 0, camFwd.x);
    target = p.clone().addScaledVector(side, 13).add(new THREE.Vector3(0, 2.5, 0)).addScaledVector(camFwd, 2);
    look = p.clone().add(new THREE.Vector3(0, 1.4, 0));
  }
  const k = 1 - Math.exp(-dt * 4);
  camPos.lerp(target, k);
  const ground = P.surfaceH(sim, camPos.x, camPos.z).h;
  camPos.y = Math.max(camPos.y, ground + 1.2);
  camLook.lerp(look, k);
  camera.position.copy(camPos);
  camera.lookAt(camLook);
}

// ------------------------------------------------------------ Spielzustand
let sim = null, running = false, menuOpen = true;
const lastEvents = [];
function newSim() {
  sim = P.createSim({ mode: settings.spot === 'snow' ? 'snow' : 'water', windKn: settings.wind, area: settings.size, assist: settings.ctl !== 'pro', waves: settings.waves });
  const w = sim.waves;
  for (let i = 0; i < WAVES_N; i++) {
    waterUniforms.uW.value[i].set(w[i].dx, w[i].dz, w[i].k, w[i].a);
    waterUniforms.uW2.value[i].set(w[i].w, w[i].p, 0, 0);
  }
  waterUniforms.uAmp.value = w.reduce((s, x) => s + x.a, 0);
  waterWorld.visible = sim.mode === 'water';
  snowWorld.visible = sim.mode === 'snow';
  boardW.visible = sim.mode === 'water';
  boardS.visible = sim.mode === 'snow';
  kiteObj.scale.setScalar(Math.sqrt(settings.size / 12));
  themeFor(sim.mode);
  setSky(sim.mode);
  waterUniforms.uFogD.value = scene.fog.density;
  trail.reset(); spray.clear();
  trail.m.uniforms.uCol.value.set(sim.mode === 'snow' ? 0x8fa6c4 : 0xffffff);
  if (sim.mode === 'snow') updateTerrain(0, 0, true);
  camFwd.set(1, 0, 0);
  camPos.set(-10, 4, -6);
}

// Visualisierung pro Frame
let riderYaw = 0, lean = 0, normalS = new THREE.Vector3(0, 1, 0), crouch = 0.5, crashAnim = 0, lastTrail = new THREE.Vector3(1e9, 0, 0);
const basis = new THREE.Matrix4();
function updateVisuals(dt) {
  const s = sim;
  const p = tv(s.pos);
  // Board-Ausrichtung
  const n = s.grounded ? tv(s.normal) : new THREE.Vector3(0, 1, 0);
  normalS.lerp(n, 1 - Math.exp(-dt * 8)).normalize();
  const h = tv(s.heading);
  const x = h.clone().sub(normalS.clone().multiplyScalar(h.dot(normalS))).normalize();
  const z = new THREE.Vector3().crossVectors(x, normalS).normalize();
  basis.makeBasis(x, normalS, z);
  avatar.position.copy(p);
  avatar.quaternion.setFromRotationMatrix(basis);
  // Fahrer schaut zur Kiteseite
  const u = tv(s.kiteU);
  const sideSign = Math.sign(u.x * z.x + u.z * z.z) || 1;
  riderYaw = lerpAng(riderYaw, sideSign > 0 ? Math.PI : 0, 1 - Math.exp(-dt * 5));
  // Rücklage gegen den Leinenzug
  const fperp = Math.abs((u.x * z.x + u.z * z.z) * s.tension);
  const wantLean = s.crashed ? 1.35 : clamp(Math.atan2(fperp, s.mass * 9.81) * 0.8, 0, 0.75);
  lean += (wantLean - lean) * (1 - Math.exp(-dt * (s.crashed ? 6 : 3)));
  const edgeRoll = s.grounded && !s.crashed ? -sideSign * lean * 0.4 : 0;
  inner.rotation.x += (edgeRoll - inner.rotation.x) * (1 - Math.exp(-dt * 5));
  riderPivot.rotation.set(lean * 0.75, riderYaw, 0);
  boardW.rotation.y = boardS.rotation.y = riderYaw;
  // Tricks
  trick.rotation.y = s.air ? s.spin : trick.rotation.y * Math.exp(-dt * 12);
  trick.rotation.x = s.air ? s.flip : trick.rotation.x * Math.exp(-dt * 12);
  // Beine
  const wantCrouch = s.crashed ? 0.9 : s.air ? 0.65 : 0.38 + clamp(s.tension / 2500, 0, 0.25);
  crouch += (wantCrouch - crouch) * (1 - Math.exp(-dt * 6));
  poseLegs(crouch, 0.21, s.air ? 0.35 : 0);
  J.spine.rotation.set(-0.22 - crouch * 0.2, 0, 0);
  J.neck.rotation.set(-0.15, 0, 0);
  avatar.updateMatrixWorld(true);

  // Kite
  const H = new THREE.Vector3(); J.pelvis.getWorldPosition(H);
  const K = p.clone().add(new THREE.Vector3(0, 1.0, 0)).addScaledVector(u, s.L);
  if (s.kiteDown) K.y = Math.max(P.surfaceH(s, K.x, K.z).h + 0.6, K.y);
  kiteObj.position.copy(K);
  const T = tv(s.kiteT);
  const kz = T.clone().negate();
  const kx = new THREE.Vector3().crossVectors(u, kz).normalize();
  const kz2 = new THREE.Vector3().crossVectors(kx, u);
  basis.makeBasis(kx, u, kz2);
  kiteObj.quaternion.setFromRotationMatrix(basis);
  kiteObj.rotateZ(-s.steer * 0.25);
  kiteObj.updateMatrixWorld(true);

  // Bar vor dem Trapez, Achse quer zur Kite-Richtung
  const barPos = H.clone().add(new THREE.Vector3(0, 0.08, 0)).addScaledVector(u, 0.48);
  const bx = new THREE.Vector3().crossVectors(u, new THREE.Vector3(0, 1, 0));
  if (bx.lengthSq() < 1e-4) bx.copy(kx); bx.normalize();
  bx.applyAxisAngle(u, -s.steer * 0.35);
  const bz = new THREE.Vector3().crossVectors(bx, u);
  basis.makeBasis(bx, u, bz);
  barObj.position.copy(barPos);
  barObj.quaternion.setFromRotationMatrix(basis);
  barObj.updateMatrixWorld(true);
  const bl = barPts.end_l.getWorldPosition(new THREE.Vector3()), br = barPts.end_r.getWorldPosition(new THREE.Vector3());
  const bc = barPts.center.getWorldPosition(new THREE.Vector3());
  // Hände: welche Bar-Seite ist links vom Fahrer?
  const riderRight = new THREE.Vector3(1, 0, 0).applyQuaternion(J.pelvis.getWorldQuaternion(_q));
  const leftEnd = bl.clone().sub(barPos).dot(riderRight) < 0 ? bl : br, rightEnd = leftEnd === bl ? br : bl;
  const pole = new THREE.Vector3(0, -1, 0).addScaledVector(u, -0.6).normalize();
  if (!s.crashed) {
    solveArm('l', leftEnd, pole.clone().addScaledVector(riderRight, -0.8).normalize());
    solveArm('r', rightEnd, pole.clone().addScaledVector(riderRight, 0.8).normalize());
  } else {
    J.shoulder_l.rotation.set(-2.2, 0, -0.4); J.shoulder_r.rotation.set(-2.2, 0, 0.4);
    J.elbow_l.rotation.set(-0.4, 0, 0); J.elbow_r.rotation.set(-0.4, 0, 0);
  }
  // Leinen: Front zur Leading Edge, Steuerleinen zu den Enden
  const kp = {}; for (const k in kitePts) kp[k] = kitePts[k].getWorldPosition(new THREE.Vector3());
  const kRight = kp.le_r.clone().sub(K).dot(bx) > 0;
  const le1 = kRight ? kp.le_r : kp.le_l, le0 = kRight ? kp.le_l : kp.le_r;
  const te1 = kRight ? kp.te_r : kp.te_l, te0 = kRight ? kp.te_l : kp.te_r;
  const brx = br.clone().sub(barPos).dot(bx) > 0 ? br : bl, blx = brx === br ? bl : br;
  const la = lineGeo.attributes.position;
  [bc, le0, bc, le1, blx, te0, brx, te1].forEach((v, i) => la.setXYZ(i, v.x, v.y, v.z));
  la.needsUpdate = true;

  // Zielmarker der Daumensteuerung
  if (input.kTarget && !menuOpen) {
    const D = s.dApp, Sx = D.z, Sz = -D.x;
    const tp = input.kTarget.phi * Math.PI / 180, te = input.kTarget.eps * Math.PI / 180;
    const d = new THREE.Vector3((Math.sin(tp) * Sx + Math.cos(tp) * D.x) * Math.cos(te), Math.sin(te), (Math.sin(tp) * Sz + Math.cos(tp) * D.z) * Math.cos(te));
    targetRing.position.copy(p).add(new THREE.Vector3(0, 1, 0)).addScaledVector(d, s.L);
    targetRing.lookAt(p.clone().add(new THREE.Vector3(0, 1, 0)));
    targetRing.visible = true;
  } else targetRing.visible = false;

  // Spray & Spur
  const sp = Math.hypot(s.vel.x, s.vel.z);
  const l = new THREE.Vector3(-s.heading.z, 0, s.heading.x);
  if (s.grounded && !s.crashed && sp > 3) {
    const rate = clamp(sp * (s.mode === 'snow' ? 3 : 2.2), 0, 60) * dt;
    const nE = Math.floor(rate) + (Math.random() < rate % 1 ? 1 : 0);
    const upw = -sideSign;
    for (let i = 0; i < nE; i++) {
      const o = p.clone().addScaledVector(h, -0.5 + Math.random() * 0.4).addScaledVector(z, upw * 0.2);
      o.y += 0.05;
      const v = new THREE.Vector3((Math.random() - 0.5) * 1.5, 1.2 + Math.random() * 2.2 * Math.min(1, lean * 1.5), (Math.random() - 0.5) * 1.5)
        .addScaledVector(z, upw * (1.5 + Math.random() * 2.5)).addScaledVector(h, sp * 0.25);
      spray.emit(o, v, s.mode === 'snow' ? 0.22 + Math.random() * 0.25 : 0.18 + Math.random() * 0.22);
    }
  }
  if (s.crashed && s.grounded && Math.random() < 0.3) spray.emit(p.clone().add(new THREE.Vector3(0, 0.4, 0)), new THREE.Vector3((Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3), 0.3);
  if (p.distanceTo(lastTrail) > 0.6) {
    trail.add(p, l, s.grounded && sp > 1.5, s.mode === 'snow' ? P.terrainH(p.x, p.z) : 0, s.t);
    lastTrail.copy(p);
  }
  trail.update(s, s.mode === 'water');
  spray.update(dt);
  spray.m.uniforms.uPR.value = renderer.getPixelRatio();

  // Welt folgt
  if (s.mode === 'water') {
    water.position.set(Math.round(p.x / 10) * 10, 0, Math.round(p.z / 10) * 10);
    waterUniforms.uTime.value = s.t;
    for (const b of waterWorld.userData.buoys) {
      b.position.y = P.waterH(s.waves, b.position.x, b.position.z, s.t) - 0.1;
      b.rotation.z = Math.sin(s.t * 1.3 + b.position.x) * 0.08;
    }
  } else updateTerrain(p.x, p.z, false);
  sun.position.copy(p).addScaledVector(sunDir, 120);
  sun.target.position.copy(p);
  return K;
}

function handleEvents() {
  while (sim.events.length) {
    const e = sim.events.shift();
    if (e.type === 'land') {
      if (e.ok && e.score > 0) {
        const tr = [e.rots ? `${e.rots}°` : '', e.flips ? `${e.flips}× ${e.flips > 1 ? 'Loops' : 'Backroll'}` : ''].filter(Boolean).join(' + ');
        toast(`${tr || 'Sprung'} · +${e.score}<small>${fmt(e.height)} m hoch · ${fmt(e.airtime)} s Airtime · ${Math.round(e.dist)} m weit</small>`);
        audioThump(0.6);
      } else if (!e.ok) { toast(`Abflug!<small>${e.reason === 'hart' ? 'Zu harte Landung' : 'Landung verdreht'} · kurz durchschnaufen</small>`, true); audioThump(1); }
    } else if (e.type === 'kitedown') toast('Kite im ' + (sim.mode === 'snow' ? 'Schnee' : 'Wasser') + '<small>Relaunch automatisch oder Button drücken</small>', true);
    else if (e.type === 'relaunch') toast('Kite wieder in der Luft');
  }
}

// ------------------------------------------------------------ Menü
const helpText = () => settings.ctl === 'auto'
  ? '<b>Automatik:</b> Der Kite fliegt ganz von selbst – Höhe, Seite und Zug regelt er so, dass du flott fährst. Du lenkst nur das Board: Daumen irgendwo hinlegen und nach links/rechts schieben' + (settings.tilt ? ' oder das iPad wie ein Lenkrad neigen' : '') + '. Zum Wenden einfach weiter drehen, der Kite wechselt mit. <b>SPRUNG</b> drücken zum Springen; in der Luft Daumen links/rechts = Drehung, hoch/runter = Backroll.<br>Tastatur: Pfeile lenken · Leertaste Sprung · C Kamera.'
  : settings.ctl === 'assist'
  ? '<b>Einfach:</b> Mit dem linken Daumen zeigst du, wo der Kite stehen soll – so wie du ihn am Bildschirm siehst: oben = Zenit (wenig Zug), seitlich tief = viel Zug. Loslassen: der Kite fliegt automatisch richtig. Rechter Stick = Board lenken. <b>SPRUNG</b> schickt den Kite hoch und poppt ab; in der Luft rechter Stick = Drehung/Backroll.<br>Tastatur: WASD Kite · Pfeile Board · Leertaste Sprung · C Kamera.'
  : '<b>Profi:</b> Linker Stick links/rechts = Bar ziehen (Kite lenken), hoch = depowern, runter = Bar ran. Rechter Stick: links/rechts = Board drehen, runter = Kante. Springen: Kante setzen, Kite Richtung Zenit lenken, SPRUNG für den Pop, danach Kite zurücklenken.<br>Tastatur: A/D lenken · W/S Power · Pfeile Board · Leertaste Pop.';
function syncMenu() {
  $('spot-water').setAttribute('aria-pressed', settings.spot === 'water');
  $('spot-snow').setAttribute('aria-pressed', settings.spot === 'snow');
  $('wind').value = settings.wind; $('windo').textContent = settings.wind + ' kn';
  $('size').value = settings.size; $('sizeo').textContent = settings.size + ' m²';
  $('waves').value = settings.waves;
  $('waveso').textContent = settings.waves < 0.6 ? 'Flach' : settings.waves < 1.1 ? 'Mittel' : settings.waves < 1.8 ? 'Groß' : 'Riesig';
  for (const b of $('ctl').children) b.setAttribute('aria-pressed', b.dataset.v === settings.ctl);
  for (const b of $('tiltseg').children) b.setAttribute('aria-pressed', (b.dataset.v === '1') === !!settings.tilt);
  for (const b of $('qual').children) b.setAttribute('aria-pressed', +b.dataset.v === settings.q);
  $('helptxt').innerHTML = helpText();
}
function previewSpot() { if (A) { newSim(); running = false; } }
$('spot-water').onclick = () => { settings.spot = 'water'; syncMenu(); saveSettings(); previewSpot(); };
$('spot-snow').onclick = () => { settings.spot = 'snow'; syncMenu(); saveSettings(); previewSpot(); };
$('wind').oninput = e => { settings.wind = +e.target.value; syncMenu(); saveSettings(); };
$('size').oninput = e => { settings.size = +e.target.value; syncMenu(); saveSettings(); };
$('waves').oninput = e => { settings.waves = +e.target.value; syncMenu(); saveSettings(); };
$('waves').onchange = () => previewSpot();
$('tiltseg').onclick = e => { const b = e.target.closest('button'); if (b) { settings.tilt = b.dataset.v === '1'; syncMenu(); saveSettings(); } };
$('ctl').onclick = e => { const b = e.target.closest('button'); if (b) { settings.ctl = b.dataset.v; syncMenu(); saveSettings(); } };
$('qual').onclick = e => { const b = e.target.closest('button'); if (b) { settings.q = +b.dataset.v; syncMenu(); saveSettings(); resize(); } };
$('start').onclick = () => { initAudio(); if (settings.tilt) startTilt(); newSim(); toggleMenu(false); running = true; toast(sim.mode === 'snow' ? 'Hochplateau · los!' : 'Lagune · los!'); };
$('bmenu').onclick = () => toggleMenu(true);
$('bfs').onclick = () => {
  const d = document, el = d.documentElement;
  try {
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else (el.requestFullscreen || el.webkitRequestFullscreen).call(el).catch?.(() => {});
  } catch (e) {}
};
function toggleMenu(open) {
  menuOpen = open;
  $('menu').classList.toggle('hide', !open);
  $('hud').classList.toggle('on', !open);
  $('touch').classList.toggle('on', !open);
  $('touch').classList.toggle('one', settings.ctl === 'auto');
  if (!open) { const r = $('stR').style; if (settings.ctl === 'auto') { r.left = '50%'; r.top = '78%'; } else { r.left = 'calc(100% - 150px)'; r.top = '75%'; } }
  $('stR').querySelector('span').textContent = settings.ctl === 'auto' ? (settings.tilt ? 'LENKEN (oder neigen)' : 'LENKEN') : 'BOARD';
  if (open && AC) { windGain.gain.value = 0; hissGain.gain.value = 0; }
  $('start').textContent = open && running ? 'Neu starten' : 'Los geht’s';
}
syncMenu();
document.addEventListener('visibilitychange', () => { if (document.hidden && !menuOpen) toggleMenu(true); });

// ------------------------------------------------------------ Schleife
let last = performance.now(), acc = 0, menuAng = 0;
const STEP = 1 / 120;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!sim) return;
  if (!menuOpen && running) {
    readInput();
    acc += dt;
    let first = true;
    while (acc >= STEP) {
      P.step(sim, first ? input : { ...input, jump: false, relaunch: false }, STEP);
      if (first) { jumpQueued = false; relaunchQueued = false; first = false; }
      acc -= STEP;
    }
    handleEvents();
    const K = updateVisuals(dt);
    updateCamera(sim, dt, K);
    hudUpdate(sim, dt);
    audioUpdate(sim, dt);
  } else {
    // Menü: Szene läuft im Leerlauf, Kamera kreist
    P.step(sim, { kx: 0, ky: 0, bx: 0, by: 0 }, Math.min(dt, 1 / 30));
    sim.vel.x *= 0.98; sim.vel.z *= 0.98;
    sim.events.length = 0;
    const K = updateVisuals(dt);
    menuAng += dt * 0.12;
    const p = tv(sim.pos);
    camera.position.set(p.x + Math.cos(menuAng) * 14, p.y + 4 + Math.sin(menuAng * 0.7), p.z + Math.sin(menuAng) * 14);
    camera.lookAt(p.clone().lerp(K, 0.35));
  }
  clouds.position.x = camera.position.x; clouds.position.z = camera.position.z;
  clouds.material.uniforms.uTime.value = now / 1000;
  renderer.render(scene, camera);
}

// ------------------------------------------------------------ Laden
const loader = new GLTFLoader();
// glTF liegt als JSON mit eingebettetem Puffer vor; daraus wird im Speicher ein GLB gebaut
async function loadAssets() {
  const res = await fetch('./assets.json');
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const total = +res.headers.get('content-length') || 0;
  const reader = res.body.getReader();
  const parts = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    if (total) $('loadbar').style.width = Math.min(100, got / total * 100) + '%';
    $('loadtxt').textContent = `3D-Modelle aus Blender: ${Math.round(got / 1024)} KB`;
  }
  const doc = JSON.parse(new TextDecoder().decode(await new Blob(parts).arrayBuffer()));
  const bin = Uint8Array.from(atob(doc.buffers[0].uri.split(',')[1]), c => c.charCodeAt(0));
  delete doc.buffers[0].uri;
  const pad = n => (n + 3) & ~3;
  const js = new TextEncoder().encode(JSON.stringify(doc));
  const jl = pad(js.length), bl = pad(bin.length);
  const out = new Uint8Array(28 + jl + bl);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, 0x4E4F534A, true);
  out.fill(0x20, 20, 20 + jl); out.set(js, 20);
  dv.setUint32(20 + jl, bl, true); dv.setUint32(24 + jl, 0x004E4942, true);
  out.set(bin, 28 + jl);
  return new Promise((ok, bad) => loader.parse(out.buffer, './', ok, bad));
}
// Vercel: Modelle als quantisierte Zahlenlisten in Textstücken (models-*.txt); sonst JSON-Variante
async function loadNumeric() {
  const idx = await fetch('./models-index.json');
  if (!idx.ok) throw new Error('no index');
  const { n } = await idx.json();
  let txt = '';
  for (let i = 0; i < n; i++) {
    const r = await fetch(`./models-${i}.txt`);
    if (!r.ok) throw new Error('chunk ' + i);
    txt += await r.text();
    $('loadbar').style.width = ((i + 1) / n * 100) + '%';
    $('loadtxt').textContent = `3D-Modelle aus Blender: ${Math.round(txt.length / 1024)} KB`;
  }
  const { doc, arr } = JSON.parse(txt);
  const T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const parts = []; let off = 0;
  doc.bufferViews = [];
  doc.accessors.forEach((a, i) => {
    const ta = new T[a.componentType](arr[i]);
    const bytes = new Uint8Array(ta.buffer);
    doc.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: bytes.length });
    a.bufferView = i;
    parts.push(bytes); off += bytes.length;
    const pad = (4 - off % 4) % 4; if (pad) { parts.push(new Uint8Array(pad)); off += pad; }
  });
  doc.buffers = [{ byteLength: off }];
  const bin = new Uint8Array(off); let o = 0; for (const p of parts) { bin.set(p, o); o += p.length; }
  const js = new TextEncoder().encode(JSON.stringify(doc));
  const jl = (js.length + 3) & ~3;
  const out = new Uint8Array(28 + jl + off);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, 0x4E4F534A, true);
  out.fill(0x20, 20, 20 + jl); out.set(js, 20);
  dv.setUint32(20 + jl, off, true); dv.setUint32(24 + jl, 0x004E4942, true);
  out.set(bin, 28 + jl);
  return new Promise((ok, bad) => loader.parse(out.buffer, './', ok, bad));
}
loadNumeric().catch(() => loadAssets()).then(gltf => {
  setupAssets(gltf);
  buildIsland();
  buildSnow();
  newSim();
  $('load').style.opacity = 0;
  setTimeout(() => $('load').remove(), 450);
  requestAnimationFrame(frame);
  window.__kite = { sim: () => sim, scene, camera, renderer, P, step: frame };
}).catch(err => { $('loadtxt').textContent = 'Modelle konnten nicht geladen werden: ' + (err && err.message || err); });
window.claude?.hot?.snapshot?.(() => ({ settings }));
}
