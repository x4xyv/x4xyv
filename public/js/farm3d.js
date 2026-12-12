// المزرعة ثلاثية الأبعاد: مشهد مرسوم بالكود بالكامل (دون نماذج أو صور خارجية) بألوان هوية مدار.
// حقل من ثماني قطع محروثة جاهزة للزراعة، وحولها حظيرة وطاحونة وبئر وبركة وأشجار على جزيرة.
// يُحمَّل فقط في صفحة المزرعة وعلى جهاز يدعم WebGL2، وإلا تظهر القائمة العادية.
import * as T from '../vendor/three/three.min.js';

const SKY = 0xcfe8f2;
const C = {
  grass: 0x9bc46a, grass2: 0x8cb85c, edge: 0xd8c9a6, soil: 0x7b4b2d, furrow: 0x8e5a37, path: 0xe9dcc3, sand: 0xf4efe6,
  night: 0x172029, green: 0x0b7a45, neon: 0x3dff8b, wood: 0xa8784a, woodD: 0x7d5434, water: 0x4fa9c4, sea: 0x6cc0d6,
  stone: 0xbab3a7, leaf: 0x4f9a46, leaf2: 0x3d8441, white: 0xffffff,
};
// القطعة 1 يميناً (اتجاه القراءة)، صفان من أربع قطع
const PLOTS = [[6.9, -0.6], [2.3, -0.6], [-2.3, -0.6], [-6.9, -0.6], [6.9, 4.6], [2.3, 4.6], [-2.3, 4.6], [-6.9, 4.6]];
const TOP = 0.36; // سطح التربة
const HEIGHT = { wheat: 1.5, tomato: 1.5, rose: 1.2, palm: 4.2, pomegranate: 3.2 };
export const PLACES = [
  ['field', 'الحقل', [0, 0, 2], [0, 14, 18]],
  ['barn', 'الحظيرة', [-15, 2, -13], [9, 5, 12]],
  ['mill', 'الطاحونة', [15, 4, -13], [-9, 3, 13]],
  ['well', 'البئر', [-11, 1, 11], [7, 5, 8]],
  ['pond', 'البركة', [12, 0, 11], [-6, 7, 10]],
  ['sky', 'من الأعلى', [0, 0, 1], [0, 62, 0.01]],
];
// مظهر السماء: لون الخلفية والضباب، وضوء السماء والأرض، والشمس (أو القمر) بلونها وقوتها وموضعها، ولون البحر والغيوم والنجوم
export const SKIES = [['day', 'صباح'], ['sunset', 'غروب'], ['night', 'ليل'], ['dawn', 'فجر']];
const SKY_LOOK = {
  day: { bg: SKY, fog: [75, 160], hemi: [0xeaf6ff, 0x8a7a55, 1.25], sun: [0xfff2dc, 2.1, 20, 34, 16], sea: 0x6cc0d6, cloud: 0xffffff, stars: 0 },
  sunset: { bg: 0xf3b27f, fog: [70, 165], hemi: [0xffd3ae, 0x6b4b3c, 1.0], sun: [0xff9550, 1.9, 36, 11, 4], sea: 0x5d8fb0, cloud: 0xffd9c2, stars: 0 },
  night: { bg: 0x0d1828, fog: [60, 150], hemi: [0x5d76ab, 0x1b2130, 0.62], sun: [0xbcd0ff, 0.7, -18, 30, -10], sea: 0x1d3954, cloud: 0x3b4a63, stars: 1 },
  dawn: { bg: 0xe6c3d4, fog: [70, 160], hemi: [0xf4d6e8, 0x6a5e6e, 0.95], sun: [0xffc59e, 1.35, -32, 9, 14], sea: 0x77a4c2, cloud: 0xfbe6ee, stars: 0.35 },
};
export const stageOf = g => (g >= 1 ? 4 : g >= 0.75 ? 3 : g >= 0.4 ? 2 : g >= 0.15 ? 1 : 0);

const rng = seed => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function createFarm(host, { onPlot, reduce = false } = {}) {
  const mats = new Map(), geos = new Map(), texes = [];
  const M = (c, { basic, ...o } = {}) => { const k = c + (basic ? 'b' : '') + JSON.stringify(o); if (!mats.has(k)) mats.set(k, basic ? new T.MeshBasicMaterial({ color: c, ...o }) : new T.MeshLambertMaterial({ color: c, flatShading: true, ...o })); return mats.get(k); };
  const G = (k, make) => { if (!geos.has(k)) geos.set(k, make()); return geos.get(k); };
  const box = (w, h, d) => G(`b${w},${h},${d}`, () => new T.BoxGeometry(w, h, d));
  const cyl = (a, b, h, s = 8) => G(`c${a},${b},${h},${s}`, () => new T.CylinderGeometry(a, b, h, s));
  const ico = (r, d = 0) => G(`i${r},${d}`, () => new T.IcosahedronGeometry(r, d));
  const mesh = (geo, mat, x = 0, y = 0, z = 0, shadow = true) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; return m; };
  const R = rng(20260);

  // ---- المحرك ----
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.domElement.className = 'f3-gl';
  host.prepend(renderer.domElement);
  const scene = new T.Scene();
  scene.background = new T.Color(SKY);
  scene.fog = new T.Fog(SKY, 75, 160);
  const camera = new T.PerspectiveCamera(42, 1, 0.5, 400);
  camera.position.set(0, 14, 20);
  const controls = new T.OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 6, maxDistance: 78, maxPolarAngle: 1.36, screenSpacePanning: false, autoRotateSpeed: 0.6 });
  controls.target.set(0, 0, 2);
  controls.update();

  const hemi = new T.HemisphereLight(0xeaf6ff, 0x8a7a55, 1.25);
  scene.add(hemi);
  const sun = new T.DirectionalLight(0xfff2dc, 2.1);
  sun.position.set(20, 34, 16);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 90 });
  sun.shadow.bias = -0.0006;
  scene.add(sun);

  // نجوم الليل والفجر: حبات صغيرة على قبة بعيدة لا يحجبها الضباب.
  // نسخة three.js المختصرة بلا Points، فهي مجسمات صغيرة مكررة في رسمة واحدة
  const starMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false, depthWrite: false });
  const stars = new T.InstancedMesh(G('star', () => new T.IcosahedronGeometry(0.3, 0)), starMat, 700), so = new T.Object3D();
  for (let i = 0, r2 = rng(777); i < 700; i++) {
    const a = r2() * Math.PI * 2, e = 0.08 + r2() * 1.25, R0 = 190;
    so.position.set(R0 * Math.cos(e) * Math.cos(a), R0 * Math.sin(e), R0 * Math.cos(e) * Math.sin(a)); so.scale.setScalar(0.7 + r2() * 0.6); so.updateMatrix();
    stars.setMatrixAt(i, so.matrix);
  }
  stars.frustumCulled = false; stars.visible = false; scene.add(stars);
  mats.set('stars', starMat);

  // ---- الأرض والماء ----
  const sea = mesh(G('sea', () => new T.CircleGeometry(220, 48)), M(C.sea), 0, -0.7, 0, false);
  sea.rotation.x = -Math.PI / 2; scene.add(sea);
  scene.add(mesh(cyl(39.5, 41, 1.4, 56), M(C.edge), 0, -0.75, 0, false));
  scene.add(mesh(cyl(36, 37.5, 1.2, 56), M(C.grass), 0, -0.6, 0, false));

  // ---- الحقل: ثماني قطع، كل واحدة مجموعة تُحدَّث وحدها ----
  const lockMat = new T.MeshBasicMaterial({ map: lockTex() });
  const plots = PLOTS.map(([x, z], i) => {
    const g = new T.Group(); g.position.set(x, 0, z); scene.add(g);
    const bed = mesh(box(4, TOP, 4), M(C.soil), 0, TOP / 2, 0); bed.userData.plot = i + 1; g.add(bed);
    for (const [w, d, px, pz] of [[4.3, 0.22, 0, 2.04], [4.3, 0.22, 0, -2.04], [0.22, 3.9, 2.04, 0], [0.22, 3.9, -2.04, 0]]) g.add(mesh(box(w, 0.46, d), M(C.wood), px, 0.23, pz));
    const furrows = new T.Group(); g.add(furrows);
    for (let k = 0; k < 5; k++) furrows.add(mesh(box(3.6, 0.12, 0.34), M(C.furrow), 0, TOP + 0.04, -1.4 + k * 0.7));
    const lock = new T.Group(); g.add(lock);
    lock.add(mesh(box(3.9, 0.1, 3.9), M(C.grass2), 0, TOP + 0.05, 0));
    lock.add(mesh(box(0.12, 1.1, 0.12), M(C.woodD), 0, TOP + 0.55, 1.4));
    const lb = mesh(box(1.1, 0.7, 0.08), M(C.night), 0, TOP + 1.15, 1.42); lock.add(lb);
    lock.add(mesh(G('lockface', () => new T.PlaneGeometry(1, 0.6)), lockMat, 0, TOP + 1.15, 1.47, false));
    const sel = new T.Group(); sel.visible = false; g.add(sel);
    for (const [w, d, px, pz] of [[4.5, 0.12, 0, 2.2], [4.5, 0.12, 0, -2.2], [0.12, 4.5, 2.2, 0], [0.12, 4.5, -2.2, 0]]) sel.add(mesh(box(w, 0.08, d), M(C.neon, { basic: true }), px, 0.5, pz, false));
    const ring = mesh(G('ring', () => new T.RingGeometry(2.25, 2.45, 48)), new T.MeshBasicMaterial({ color: C.neon, transparent: true, opacity: 0.8, side: T.DoubleSide, depthWrite: false }), 0, 0.5, 0, false);
    ring.rotation.x = -Math.PI / 2; ring.visible = false; g.add(ring);
    const crop = new T.Group(); g.add(crop);
    return { g, bed, furrows, lock, sel, ring, crop, key: '', y: 1.4 };
  });

  // سياج حول الحقل وبوابة شمالية
  const fence = new T.Group(); scene.add(fence);
  const X0 = -9.8, X1 = 9.8, Z0 = -3.4, Z1 = 7.4;
  const side = (ax, az, bx, bz, gap) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 1.4);
    for (let k = 0; k <= n; k++) {
      const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (gap && Math.abs(x) < 1.3) continue;
      fence.add(mesh(box(0.16, 1, 0.16), M(C.wood), x, 0.5, z));
    }
    const rail = (y, a, b) => { const l = b - a; if (l <= 0) return; const r2 = mesh(box(az === bz ? l : 0.08, 0.1, az === bz ? 0.08 : l), M(C.woodD), az === bz ? (a + b) / 2 : ax, y, az === bz ? az : (a + b) / 2); fence.add(r2); };
    for (const y of [0.42, 0.8]) {
      if (az === bz && gap) { rail(y, Math.min(ax, bx), -1.3); rail(y, 1.3, Math.max(ax, bx)); } else if (az === bz) rail(y, Math.min(ax, bx), Math.max(ax, bx)); else rail(y, Math.min(az, bz), Math.max(az, bz));
    }
  };
  side(X0, Z0, X1, Z0, true); side(X0, Z1, X1, Z1, false); side(X0, Z0, X0, Z1, false); side(X1, Z0, X1, Z1, false);
  for (const x of [-1.4, 1.4]) fence.add(mesh(box(0.24, 1.6, 0.24), M(C.green), x, 0.8, Z0));
  fence.add(mesh(box(3.1, 0.22, 0.24), M(C.green), 0, 1.65, Z0));

  // الممرات
  scene.add(mesh(box(2.4, 0.06, 4.6), M(C.path), 0, 0.03, -5.8, false));
  scene.add(mesh(box(29, 0.06, 2.4), M(C.path), 0, 0.03, -8.4, false));
  scene.add(mesh(box(2.4, 0.06, 3), M(C.path), -15, 0.03, -10, false));
  scene.add(mesh(box(2.4, 0.06, 3), M(C.path), 15, 0.03, -10, false));
  const stones = (pts) => pts.forEach(([x, z]) => scene.add(mesh(cyl(0.45, 0.5, 0.08, 7), M(C.stone), x, 0.04, z, false)));
  stones([[-1.5, 9.8], [-3.2, 10.6], [-5, 11.2], [-6.8, 11.5], [-8.5, 11.4], [1.5, 9.8], [3.2, 10.6], [5, 11.2], [6.7, 11.4]]);

  // لافتة المزرعة بهوية مدار
  const sign = new T.Group(); sign.position.set(0, 0, 9.4); scene.add(sign);
  for (const x of [-1.5, 1.5]) sign.add(mesh(box(0.18, 1.9, 0.18), M(C.woodD), x, 0.95, 0));
  sign.add(mesh(box(3.6, 1.4, 0.14), M(C.night), 0, 1.6, 0));
  sign.add(mesh(G('signface', () => new T.PlaneGeometry(3.4, 1.25)), new T.MeshBasicMaterial({ map: signTex() }), 0, 1.6, 0.08, false));

  // الحظيرة
  const barn = new T.Group(); barn.position.set(-15, 0, -13); scene.add(barn);
  barn.add(mesh(box(7.4, 0.3, 5.9), M(C.stone), 0, 0.15, 0));
  barn.add(mesh(box(7, 3.6, 5.5), M(C.sand), 0, 2.1, 0));
  const th = Math.atan(2.3 / 3.5), roofL = 3.5 / Math.cos(th) + 0.5;
  for (const s of [1, -1]) { const r2 = mesh(box(roofL, 0.24, 6.3), M(C.night), s * 1.75, 3.9 + 1.15 + 0.1, 0); r2.rotation.z = -s * th; barn.add(r2); }
  const gable = new T.Shape(); gable.moveTo(-3.5, 0); gable.lineTo(3.5, 0); gable.lineTo(0, 2.3); gable.closePath();
  const gg = G('gable', () => new T.ExtrudeGeometry(gable, { depth: 0.12, bevelEnabled: false }));
  for (const z of [2.64, -2.76]) barn.add(mesh(gg, M(C.sand), 0, 3.9, z));
  barn.add(mesh(box(2.3, 2.7, 0.12), M(C.green), 0, 1.65, 2.8));
  for (const s of [1, -1]) { const x2 = mesh(box(3.2, 0.16, 0.06), M(C.sand), 0, 1.65, 2.88); x2.rotation.z = s * 0.86; barn.add(x2); }
  barn.add(mesh(box(2.6, 0.18, 0.14), M(C.sand), 0, 3.08, 2.82));
  for (const x of [-2.6, 2.6]) { barn.add(mesh(box(1, 1, 0.1), M(C.night), x, 2.4, 2.8)); barn.add(mesh(box(1.2, 0.12, 0.14), M(C.sand), x, 1.86, 2.84)); }
  barn.add(mesh(G('emb', () => new T.CircleGeometry(0.75, 32)), new T.MeshBasicMaterial({ map: logoTex() }), 0, 4.75, 2.79, false));
  for (let k = 0; k < 3; k++) barn.add(mesh(cyl(0.45, 0.45, 0.9, 10), M(0xe2c46e), 4.3, 0.45 + (k === 2 ? 0.9 : 0), 1.5 - (k === 2 ? 0.5 : k)));

  // الطاحونة: تدور أذرعها ببطء (تتوقف مع تقليل الحركة)
  const mill = new T.Group(); mill.position.set(15, 0, -13); scene.add(mill);
  mill.add(mesh(cyl(1.9, 2, 0.4, 10), M(C.stone), 0, 0.2, 0));
  mill.add(mesh(cyl(1.05, 1.7, 7.4, 10), M(C.sand), 0, 4.1, 0));
  mill.add(mesh(G('cap', () => new T.ConeGeometry(1.55, 1.9, 10)), M(C.night), 0, 8.75, 0));
  mill.add(mesh(box(0.9, 1.7, 0.12), M(C.green), 0, 1.25, 1.62));
  mill.add(mesh(box(0.7, 0.7, 0.1), M(C.night), 0, 4.6, 1.38));
  const hub = new T.Group(); hub.position.set(0, 7.5, 1.35); mill.add(hub);
  const axle = mesh(cyl(0.28, 0.28, 0.5, 10), M(C.green)); axle.rotation.x = Math.PI / 2; hub.add(axle);
  for (let k = 0; k < 4; k++) {
    const arm = new T.Group(); arm.rotation.z = (k * Math.PI) / 2; hub.add(arm);
    arm.add(mesh(box(0.14, 4.2, 0.1), M(C.woodD), 0, 2.1, 0.2));
    arm.add(mesh(box(0.95, 3.1, 0.05), M(k % 2 ? C.green : C.sand), 0.55, 2.55, 0.2));
  }

  // البئر
  const well = new T.Group(); well.position.set(-11, 0, 11); scene.add(well);
  well.add(mesh(cyl(1.15, 1.25, 0.95, 14), M(C.stone), 0, 0.47, 0));
  const wt = mesh(G('wtop', () => new T.CircleGeometry(0.92, 20)), M(0x2d5d72), 0, 0.9, 0, false); wt.rotation.x = -Math.PI / 2; well.add(wt);
  for (const x of [-1.05, 1.05]) well.add(mesh(box(0.15, 2.3, 0.15), M(C.woodD), x, 1.6, 0));
  const bar2 = mesh(cyl(0.07, 0.07, 2.2, 8), M(C.wood), 0, 2.25, 0); bar2.rotation.z = Math.PI / 2; well.add(bar2);
  const wr = mesh(G('wroof', () => new T.ConeGeometry(1.75, 1, 4)), M(C.night), 0, 3.2, 0); wr.rotation.y = Math.PI / 4; well.add(wr);
  well.add(mesh(cyl(0.2, 0.16, 0.3, 10), M(C.wood), 0.3, 1.55, 0));

  // البركة
  const pond = new T.Group(); pond.position.set(12, 0, 11); scene.add(pond);
  const rim = mesh(G('rim', () => new T.RingGeometry(4.1, 4.8, 40)), M(C.path), 0, 0.03, 0, false); rim.rotation.x = -Math.PI / 2; pond.add(rim);
  const wat = mesh(G('pw', () => new T.CircleGeometry(4.15, 40)), new T.MeshStandardMaterial({ color: C.water, roughness: 0.15, metalness: 0.1 }), 0, 0.05, 0, false); wat.rotation.x = -Math.PI / 2; pond.add(wat);
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2 + R() * 0.3, s = 0.3 + R() * 0.3, st = mesh(G('rock', () => new T.DodecahedronGeometry(1, 0)), M(C.stone), Math.cos(a) * 4.9, s * 0.4, Math.sin(a) * 4.9); st.scale.set(s, s * 0.7, s); pond.add(st); }
  for (const [x, z] of [[-1.5, 0.8], [1.2, -1.4], [0.4, 1.9], [2.1, 0.6], [-0.6, -2]]) { pond.add(mesh(cyl(0.38, 0.38, 0.03, 12), M(C.leaf), x, 0.08, z, false)); }
  pond.add(mesh(ico(0.13), M(0xf6a6c1), 0.4, 0.17, 1.9));
  for (let k = 0; k < 14; k++) { const a = 3.6 + R() * 1.1, r2 = 3.6 + R() * 0.6, h = 0.8 + R() * 0.8, rd = mesh(cyl(0.03, 0.04, h, 5), M(C.leaf2), Math.cos(a) * r2, h / 2, Math.sin(a) * r2); rd.rotation.z = (R() - 0.5) * 0.3; pond.add(rd); }

  // أشجار وصخور وعشب وزهور، بعيداً عن الحقل والمباني والممرات
  const busy = (x, z, pad = 0) => (x > X0 - 2 - pad && x < X1 + 2 + pad && z > Z0 - 6 - pad && z < Z1 + 3.4 + pad) || Math.hypot(x + 15, z + 13) < 6.5 + pad || Math.hypot(x - 15, z + 13) < 4.5 + pad || Math.hypot(x + 11, z - 11) < 3 + pad || Math.hypot(x - 12, z - 11) < 5.8 + pad || (Math.abs(z + 8.4) < 2 + pad && Math.abs(x) < 16);
  const spot = (r0, r1, pad) => { for (let k = 0; k < 60; k++) { const a = R() * Math.PI * 2, r2 = r0 + R() * (r1 - r0), x = Math.cos(a) * r2, z = Math.sin(a) * r2; if (!busy(x, z, pad)) return [x, z]; } return null; };
  for (let k = 0; k < 38; k++) {
    const p = spot(13, 33, 1.5); if (!p) continue;
    const t = new T.Group(), s = 0.8 + R() * 0.7; t.position.set(p[0], 0, p[1]); t.scale.setScalar(s); t.rotation.y = R() * 6; scene.add(t);
    t.add(mesh(cyl(0.18, 0.26, 1.6, 6), M(C.woodD), 0, 0.8, 0));
    if (R() < 0.45) { for (let j = 0; j < 3; j++) t.add(mesh(G(`pine${j}`, () => new T.ConeGeometry(1.4 - j * 0.35, 1.6, 7)), M(j % 2 ? C.leaf2 : C.leaf), 0, 1.7 + j * 0.85, 0)); }
    else { t.add(mesh(ico(1.25), M(R() < 0.5 ? C.leaf : C.leaf2), 0, 2.4, 0)); t.add(mesh(ico(0.85), M(C.leaf), 0.6, 2.9, 0.3)); }
  }
  for (let k = 0; k < 16; k++) { const p = spot(8, 34, 0.5); if (!p) continue; const s = 0.3 + R() * 0.6, r2 = mesh(G('rock', () => new T.DodecahedronGeometry(1, 0)), M(C.stone), p[0], s * 0.3, p[1]); r2.scale.set(s, s * 0.65, s * (0.8 + R() * 0.4)); r2.rotation.y = R() * 6; scene.add(r2); }
  const scatter = (n, geo, color, y, sMin, sMax, pad) => {
    const im = new T.InstancedMesh(geo, M(color), n), d = new T.Object3D(); let c = 0;
    for (let k = 0; k < n * 2 && c < n; k++) { const p = spot(3, 35, pad); if (!p) continue; const s = sMin + R() * (sMax - sMin); d.position.set(p[0], y * s, p[1]); d.scale.setScalar(s); d.rotation.y = R() * 6; d.updateMatrix(); im.setMatrixAt(c++, d.matrix); }
    im.count = c; im.receiveShadow = true; scene.add(im);
  };
  scatter(320, G('tuft', () => new T.ConeGeometry(0.09, 0.42, 3)), C.leaf2, 0.2, 0.8, 1.6, 0.2);
  scatter(60, ico(0.09), 0xffffff, 0.12, 0.8, 1.3, 0.2);
  scatter(50, ico(0.09), 0xf2c14e, 0.12, 0.8, 1.3, 0.2);
  scatter(40, ico(0.09), 0xf38fb1, 0.12, 0.8, 1.3, 0.2);

  // غيوم تمر ببطء، وتتلاشى حين ترتفع الكاميرا فوقها حتى لا تحجب الحقل
  const clouds = [], cloudMat = M(0xffffff, { transparent: true, opacity: 1 });
  for (let k = 0; k < 7; k++) {
    const c = new T.Group(); c.position.set(-60 + R() * 120, 17 + R() * 6, -45 + R() * 75); scene.add(c); clouds.push(c);
    for (let j = 0; j < 4; j++) { const p = mesh(ico(1.6 + R() * 1.4, 1), cloudMat, j * 2 - 3, R() * 0.8, R() * 1.6, false); p.scale.y = 0.7; c.add(p); }
  }

  // ---- المحاصيل: تُبنى من أشكال بسيطة، وتكبر مع النمو ----
  const tmp = new T.Object3D();
  const inst = (geo, mat, items) => { const im = new T.InstancedMesh(geo, mat, items.length); items.forEach(([x, y, z, sx, sy, sz, ry = 0, rz = 0], k) => { tmp.position.set(x, y, z); tmp.scale.set(sx, sy ?? sx, sz ?? sx); tmp.rotation.set(0, ry, rz); tmp.updateMatrix(); im.setMatrixAt(k, tmp.matrix); }); im.castShadow = true; im.receiveShadow = true; return im; };
  const grid = (n, span = 1.5) => { const out = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out.push([-span + (2 * span * i) / (n - 1), -span + (2 * span * j) / (n - 1)]); return out; };
  // شكل بوحدة قياس واحدة مكبّراً، حتى لا تُنشأ هندسة جديدة مع كل مرحلة نمو
  const sized = (geo, mat, x, y, z, sx, sy = sx, sz = sx) => { const m = mesh(geo, mat, x, y, z); m.scale.set(sx, sy, sz); return m; };
  const UC = () => cyl(1, 1, 1, 7), UI = () => ico(1, 1);
  function crop(kind, g, hue, seed) {
    const grp = new T.Group(), st = stageOf(g), r = rng(seed), s = Math.max(0.15, g), ripe = st === 4;
    // وتد صغير بلون المحصول عند مقدمة القطعة
    grp.add(mesh(box(0.08, 0.7, 0.08), M(C.woodD), 1.65, TOP + 0.35, 1.65));
    grp.add(mesh(box(0.5, 0.32, 0.05), M(new T.Color(`hsl(${hue}, 70%, 52%)`).getHex()), 1.65, TOP + 0.72, 1.68));
    const spots = kind === 'wheat' ? grid(5, 1.45) : kind === 'palm' || kind === 'pomegranate' ? [[0, 0]] : grid(2, 0.8);
    if (st === 0) { grp.add(inst(ico(0.13), M(0x4a2b17), spots.map(([x, z]) => [x, TOP + 0.02, z, 1, 0.5, 1]))); return grp; }
    if (st === 1) {
      grp.add(inst(G('stem', () => new T.CylinderGeometry(0.025, 0.03, 1, 5)), M(0x6aa84f), spots.map(([x, z]) => [x, TOP + 0.15, z, 1, 0.3, 1])));
      grp.add(inst(G('leafl', () => new T.SphereGeometry(0.12, 6, 4)), M(0x7cc25a), spots.flatMap(([x, z]) => [[x + 0.08, TOP + 0.3, z, 1, 0.25, 0.55, 0.3], [x - 0.08, TOP + 0.3, z, 1, 0.25, 0.55, -0.3]])));
      return grp;
    }
    const k2 = (st - 2) / 2 + 0.5; // 0.5..1.5 تقريباً
    if (kind === 'wheat') {
      const pts = spots.map(([x, z]) => [x + (r() - 0.5) * 0.2, z + (r() - 0.5) * 0.2]);
      const h = 0.4 + 1.0 * s;
      grp.add(inst(G('stem', () => new T.CylinderGeometry(0.025, 0.03, 1, 5)), M(ripe ? 0xd9b44a : 0x8dbf4f), pts.map(([x, z]) => [x, TOP + h / 2, z, 1.3, h, 1.3, 0, (r() - 0.5) * 0.12])));
      grp.add(inst(G('head', () => new T.SphereGeometry(0.1, 6, 5)), M(ripe ? 0xe8b93c : st === 3 ? 0xc9c46a : 0x9ccc5c), pts.map(([x, z]) => [x, TOP + h + 0.12, z, 0.8, 2.4 * Math.min(1, k2), 0.8])));
    } else if (kind === 'tomato' || kind === 'rose') {
      const tom = kind === 'tomato', fol = tom ? C.leaf : 0x3c7a3a;
      for (const [x, z] of spots) {
        const h = (tom ? 1.1 : 0.85) * s;
        if (tom) grp.add(sized(UC(), M(C.wood), x, TOP + (h + 0.4) / 2, z, 0.03, h + 0.4, 0.03));
        grp.add(sized(ico(1), M(fol), x, TOP + h * 0.45, z, 0.22 + 0.32 * s));
        grp.add(sized(ico(1), M(fol), x + 0.15, TOP + h * 0.8, z - 0.1, 0.16 + 0.24 * s));
        if (st >= 3) {
          const col = tom ? (ripe ? 0xe3402f : 0xf0a040) : ripe ? 0xd9325e : 0xf6a6c1, rad = tom ? 0.1 : ripe ? 0.13 : 0.08;
          for (let j = 0; j < 5; j++) { const a = j * 1.26 + r(), rr = 0.28 + 0.2 * s; grp.add(mesh(ico(rad, 1), M(col), x + Math.cos(a) * rr, TOP + h * (0.35 + r() * 0.55), z + Math.sin(a) * rr)); }
        }
      }
    } else if (kind === 'palm') {
      let y = TOP, x = 0;
      const seg = 0.18 + 0.62 * s;
      for (let j = 0; j < 5; j++) { grp.add(sized(UC(), M(j % 2 ? C.woodD : 0x8f6440), x, y + seg / 2, 0, 0.18 - j * 0.015, seg, 0.18 - j * 0.015)); y += seg; x += 0.04 * s; }
      const len = 0.5 + 1.7 * s;
      for (let j = 0; j < 9; j++) {
        const fr = new T.Group(); fr.position.set(x, y, 0); fr.rotation.y = (j / 9) * Math.PI * 2; grp.add(fr);
        const lf = mesh(G('frond', () => new T.BoxGeometry(1, 0.04, 0.34)), M(j % 2 ? C.leaf : 0x5aa84e), len / 2, -0.15 * s, 0); lf.scale.x = len; lf.rotation.z = -0.42; fr.add(lf);
      }
      if (st >= 3) for (let j = 0; j < 12; j++) { const a = j * 0.52; grp.add(mesh(ico(0.08, 1), M(ripe ? 0x8b4a1b : 0xd9a441), x + Math.cos(a) * 0.25, y - 0.25 - (j % 3) * 0.1, Math.sin(a) * 0.25)); }
    } else {
      const h = 0.45 + 1.05 * s, cr = 0.45 + 1.0 * s;
      grp.add(sized(UC(), M(C.woodD), 0, TOP + h / 2, 0, 0.13, h, 0.13));
      grp.add(sized(UI(), M(0x4c8f3f), 0, TOP + h + cr * 0.6, 0, cr));
      grp.add(sized(UI(), M(0x5aa14a), cr * 0.5, TOP + h + cr * 0.95, cr * 0.2, cr * 0.7));
      if (st >= 3) for (let j = 0; j < 10; j++) { const a = j * 0.63 + r() * 0.3, b = 0.3 + r() * 0.9; grp.add(mesh(ico(ripe ? 0.15 : 0.11, 1), M(ripe ? 0xc8203a : 0xe39a6b), Math.cos(a) * cr * Math.cos(b - 0.6) * 0.98, TOP + h + cr * 0.6 + Math.sin(b - 0.6) * cr * 0.9, Math.sin(a) * cr * Math.cos(b - 0.6) * 0.98)); }
    }
    return grp;
  }
  const clear = g => { for (const c of [...g.children]) { g.remove(c); if (c.isInstancedMesh) c.dispose(); } };

  // ---- البطاقات فوق القطع (أزرار حقيقية: تُلمس وتصلها لوحة المفاتيح) ----
  const tagLayer = document.createElement('div'); tagLayer.className = 'f3-tags'; host.append(tagLayer);
  const tags = plots.map((_, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'f3-tag'; b.dataset.plot = i + 1; b.onclick = () => onPlot?.(i + 1); tagLayer.append(b); return b; });

  // ---- التفاعل: لمسة قصيرة على القطعة تفتحها ----
  const ray = new T.Raycaster(), ptr = new T.Vector2(), beds = plots.map(p => p.bed);
  let down = null, hover = 0, selected = 0;
  const pick = e => { const r2 = renderer.domElement.getBoundingClientRect(); ptr.set(((e.clientX - r2.left) / r2.width) * 2 - 1, -((e.clientY - r2.top) / r2.height) * 2 + 1); ray.setFromCamera(ptr, camera); return ray.intersectObjects(beds, false)[0]?.object.userData.plot || 0; };
  const el = renderer.domElement;
  const onDown = e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; tween = null; moved = true; stopTour(); };
  const onUp = e => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && performance.now() - down.t < 600) { const n = pick(e); if (n) { select(n); onPlot?.(n); } } down = null; };
  const onMove = e => { if (e.pointerType !== 'mouse' || down) return; const n = pick(e); if (n !== hover) { hover = n; el.style.cursor = n ? 'pointer' : ''; paintSel(); } };
  el.addEventListener('pointerdown', onDown); el.addEventListener('pointerup', onUp); el.addEventListener('pointermove', onMove);
  const paintSel = () => plots.forEach((p, i) => { p.sel.visible = i + 1 === hover || i + 1 === selected; });
  function select(n) { selected = n; paintSel(); }

  // ---- حركة الكاميرا بين الأماكن ----
  let tween = null, moved = false;
  // منظر الحقل كاملاً: المسافة تُحسب من عرض الشاشة وارتفاعها حتى تظهر القطع الثماني في الهاتف العمودي أيضاً
  function fieldView() {
    const hh = Math.tan(T.MathUtils.degToRad(camera.fov / 2)), hw = hh * camera.aspect;
    const d = T.MathUtils.clamp(Math.max(11.2 / hw, 9 / hh) * 1.04, 20, 66);
    const t = new T.Vector3(0, 0, 2.2);
    return [t.toArray(), new T.Vector3(0, 0.66, 0.75).normalize().multiplyScalar(d).add(t).toArray()];
  }
  const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function fly(target, pos, ms = 900) {
    const t0 = controls.target.clone(), p0 = camera.position.clone(), t1 = new T.Vector3(...target), p1 = new T.Vector3(...pos);
    if (reduce) { controls.target.copy(t1); camera.position.copy(p1); controls.update(); return; }
    tween = { t0, p0, t1, p1, start: performance.now(), ms };
  }
  const go = id => { const p = PLACES.find(x => x[0] === id); if (!p) return; moved = true; stopTour(); if (id === 'field') { fly(...fieldView()); return; } const [tx, ty, tz] = p[2], [ox, oy, oz] = p[3]; fly(p[2], [tx + ox, ty + oy, tz + oz]); };
  const zoom = k => { moved = true; const off = camera.position.clone().sub(controls.target), d = T.MathUtils.clamp(off.length() * k, controls.minDistance, controls.maxDistance); fly(controls.target.toArray(), controls.target.clone().add(off.setLength(d)).toArray(), 450); };
  const turn = deg => { moved = true; const off = camera.position.clone().sub(controls.target); off.applyAxisAngle(new T.Vector3(0, 1, 0), (deg * Math.PI) / 180); fly(controls.target.toArray(), controls.target.clone().add(off).toArray(), 550); };
  const focusPlot = n => { moved = true; const [x, z] = PLOTS[n - 1]; fly([x, 0.6, z], [x + 3, 7.5, z + 9], 700); };
  let touring = false;
  const tour = on => { touring = on ?? !touring; controls.autoRotate = touring; return touring; };
  function stopTour() { if (touring) { touring = false; controls.autoRotate = false; host.dispatchEvent(new CustomEvent('tour', { detail: false })); } }

  // ---- خريطة صغيرة: أين أنت وإلى أين تنظر ----
  const mm = host.querySelector('.f3-map svg'), mark = mm?.querySelector('.me');
  let lastMark = '';
  const mapXY = (x, z) => [50 + x * 1.25, 50 + z * 1.25];

  // ---- الحلقة ----
  let raf = 0, last = performance.now(), on = true;
  const v = new T.Vector3();
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (tween) {
      const k = Math.min(1, (t - tween.start) / tween.ms), e = ease(k);
      controls.target.lerpVectors(tween.t0, tween.t1, e); camera.position.lerpVectors(tween.p0, tween.p1, e);
      if (k >= 1) tween = null;
    }
    controls.update();
    // لا تخرج الكاميرا من الجزيرة
    const tx = controls.target.x, tz = controls.target.z, rr = Math.hypot(tx, tz);
    if (rr > 30) { const f = 30 / rr, dx = tx * f - tx, dz = tz * f - tz; controls.target.x += dx; controls.target.z += dz; camera.position.x += dx; camera.position.z += dz; }
    const fade = T.MathUtils.clamp(1 - (camera.position.y - 13) / 5, 0, 1);
    if (cloudMat.opacity !== fade) { cloudMat.opacity = fade; cloudMat.depthWrite = fade > 0.98; for (const c of clouds) c.visible = fade > 0.02; }
    if (!reduce) {
      hub.rotation.z -= dt * 0.55;
      for (const c of clouds) { c.position.x += dt * 0.8; if (c.position.x > 70) c.position.x = -70; }
      const pulse = 0.55 + 0.35 * Math.sin(t / 380);
      for (const p of plots) if (p.ring.visible) { p.ring.material.opacity = pulse; p.ring.scale.setScalar(1 + 0.03 * Math.sin(t / 380)); }
    }
    renderer.render(scene, camera);
    // البطاقات
    const w = el.clientWidth, h = el.clientHeight;
    plots.forEach((p, i) => {
      v.set(p.g.position.x, p.y, p.g.position.z).project(camera);
      const dist = camera.position.distanceTo(p.g.position), hide = v.z > 1 || dist > 60 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1;
      tags[i].style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -100%) scale(${T.MathUtils.clamp(26 / dist, 0.7, 1.1).toFixed(2)})`;
      tags[i].classList.toggle('off', hide);
    });
    if (mark) {
      const [mx, my] = mapXY(controls.target.x, controls.target.z), az = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z) * 180 / Math.PI;
      const key = `${mx.toFixed(1)},${my.toFixed(1)},${az.toFixed(0)}`;
      if (key !== lastMark) { lastMark = key; mark.setAttribute('transform', `translate(${mx} ${my}) rotate(${-az})`); }
    }
  }
  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    if (!moved) { const [t, p] = fieldView(); controls.target.set(...t); camera.position.set(...p); controls.update(); }
  };
  const ro = new ResizeObserver(resize); ro.observe(host); resize();
  const vis = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', vis);
  raf = requestAnimationFrame(frame);

  /** يغيّر مظهر السماء: صباح أو غروب أو ليل أو فجر */
  function sky(k) {
    const L = SKY_LOOK[k] || SKY_LOOK.day;
    scene.background.set(L.bg); scene.fog.color.set(L.bg); [scene.fog.near, scene.fog.far] = L.fog;
    hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2];
    sun.color.set(L.sun[0]); sun.intensity = L.sun[1]; sun.position.set(L.sun[2], L.sun[3], L.sun[4]);
    sea.material.color.set(L.sea); cloudMat.color.set(L.cloud);
    starMat.opacity = L.stars; stars.visible = L.stars > 0;
    return SKY_LOOK[k] ? k : 'day';
  }

  return {
    go, zoom, turn, tour, focusPlot, select, sky,
    /** list: [{ lock, crop, g, hue, label, cls }] لكل قطعة بالترتيب */
    update(list) {
      list.forEach((s, i) => {
        const p = plots[i], key = s.lock ? 'lock' : s.crop ? `${s.crop}:${stageOf(s.g)}:${Math.round(s.g * 12)}` : 'empty';
        tags[i].textContent = s.label; tags[i].className = `f3-tag ${s.cls || ''}`; tags[i].setAttribute('aria-label', `القطعة ${i + 1}: ${s.label}`);
        p.ring.visible = !!s.crop && s.g >= 1;
        if (key === p.key) return;
        p.key = key; clear(p.crop);
        p.lock.visible = s.lock; p.furrows.visible = !s.lock && !s.crop;
        p.bed.material = M(s.lock ? C.grass2 : C.soil);
        if (s.crop) p.crop.add(crop(s.crop, s.g, s.hue, i * 977 + 13));
        p.y = s.lock ? 2.1 : s.crop ? 0.9 + HEIGHT[s.crop] * Math.max(0.3, s.g) : 1.2;
      });
    },
    dispose() {
      on = false; cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', vis);
      el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointerup', onUp); el.removeEventListener('pointermove', onMove);
      controls.dispose();
      scene.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
      for (const g of geos.values()) g.dispose();
      for (const m of mats.values()) m.dispose();
      const cached = new Set(mats.values()); scene.traverse(o => { if (o.material && !cached.has(o.material)) o.material.dispose?.(); });
      texes.forEach(t => t.dispose());
      renderer.dispose(); renderer.forceContextLoss?.();
      el.remove(); tagLayer.remove();
    },
  };

  // ---- رسوم اللافتات (Canvas) ----
  function tex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; texes.push(t); return t; }
  function orbit(x, cx, cy, r, lw) { // قوس المدار المفتوح والقمر
    x.lineWidth = lw; x.lineCap = 'round'; x.strokeStyle = '#3DFF8B';
    x.beginPath(); x.arc(cx, cy, r, Math.PI * 0.62, Math.PI * 2.35); x.stroke();
    x.fillStyle = '#3DFF8B'; x.beginPath(); x.arc(cx + Math.cos(Math.PI * 0.4) * r, cy + Math.sin(Math.PI * 0.4) * r, lw * 1.15, 0, 7); x.fill();
  }
  function signTex() {
    return tex(1024, 380, (x, w, h) => {
      x.fillStyle = '#172029'; x.fillRect(0, 0, w, h);
      orbit(x, w - 175, h / 2, 95, 20);
      x.fillStyle = '#F4EFE6'; x.direction = 'rtl'; x.textAlign = 'right'; x.textBaseline = 'middle';
      x.font = '700 104px Alexandria, "IBM Plex Sans Arabic", sans-serif'; x.fillText('مزرعة مدار', w - 320, h / 2 - 30);
      x.fillStyle = '#3DFF8B'; x.font = '500 50px "IBM Plex Sans Arabic", sans-serif'; x.fillText('تنمو بساعات دراستك', w - 320, h / 2 + 72);
    });
  }
  function logoTex() { return tex(256, 256, (x, w, h) => { x.fillStyle = '#172029'; x.beginPath(); x.arc(w / 2, h / 2, w / 2, 0, 7); x.fill(); orbit(x, w / 2, h / 2, 72, 16); }); }
  function lockTex() {
    return tex(256, 154, (x, w, h) => {
      x.fillStyle = '#172029'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#3DFF8B'; x.lineWidth = 9; x.beginPath(); x.arc(w / 2, 62, 24, Math.PI, 0); x.stroke();
      x.fillStyle = '#3DFF8B'; x.fillRect(w / 2 - 36, 60, 72, 54);
      x.fillStyle = '#172029'; x.beginPath(); x.arc(w / 2, 84, 8, 0, 7); x.fill(); x.fillRect(w / 2 - 3, 86, 6, 16);
    });
  }
}
