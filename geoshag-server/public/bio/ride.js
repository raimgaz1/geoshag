// Полёт внутри сердца: ребёнок — клетка крови. Один туннель: вена → сердце → лёгкие → сердце → аорта → мозг, рука или нога.
// Вперёд клетку толкают только удары сердца, поэтому ритм полёта — это ритм пульса.
//   const trip = createRide(stage, { bpm, el, on: { beat, door, move, got } });
//   await trip.go(1)          — долететь до остановки
//   trip.take()               — взять ближайший шарик кислорода; await trip.full — собраны все четыре
//   await trip.deliver()      — отдать кислород клеткам тела
//   trip.stop()               — убрать за собой и вернуть экран обычной модели
import * as THREE from 'three';
import { vinyl } from './stage.js';
import { squeeze } from './models.js';

const { sin, cos, PI, exp, max, min, floor, abs, sqrt } = Math, TAU = PI * 2;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = t => t * t * (3 - 2 * t), damp = (a, b, k, dt) => lerp(a, b, 1 - exp(-k * dt));
const V = (...p) => new THREE.Vector3(...p);

/* ---------- карта пути: s — расстояние от начала ---------- */
const span = (keys, s) => { let i = 0; while (i < keys.length - 2 && s > keys[i + 1][0]) i++; return [keys[i], keys[i + 1], smooth(clamp((s - keys[i][0]) / (keys[i + 1][0] - keys[i][0])))]; };
const track = keys => s => { const [a, b, t] = span(keys, s); return lerp(a[1], b[1], t); };
const paints = keys => { const list = keys.map(([s, c]) => [s, new THREE.Color(c)]); return (s, out) => { const [a, b, t] = span(list, s); return out.copy(a[1]).lerp(b[1], t); }; };

const END = 98, STOPS = [4.5, 14.6, 22, 42, 57.6, 65, 80, 92.3];
const VALVES = [{ s: 18, room: true }, { s: 26 }, { s: 61, room: true }, { s: 69 }];      // room: дверь между комнатами сердца, остальные — на выходе
const radius = track([[0, 1.2], [10, 1.15], [13, 2.1], [16.4, 2.1], [18, 1.05], [20, 2.3], [24, 2.2], [26, 1.05], [28, 1.1], [35, 1.0], [38.5, 2.0], [46, 2.0], [49, 1.05], [53, 1.05], [56, 2.1], [59.4, 2.1], [61, 1.05], [63.4, 2.4], [67, 2.25], [69, 1.1], [71.5, 1.45], [82, 1.4], [86, 1.0], [88.5, 1.05], [92, 2.7], [96, 2.7], [END, 0.05]]);
const yaw = track([[0, 0], [8, 0.5], [16, 0.12], [24, -0.4], [33, -0.75], [42, 0], [52, 0.65], [60, 0.2], [68, -0.1], [76, -0.35], [85, 0.3], [91, 0], [END, 0]]);
const pitch = track([[0, 0], [9, -0.25], [15, 0], [24, 0.08], [31, 0.45], [38, 0.12], [44, 0], [52, -0.22], [59, 0], [66, 0.08], [72, 0.75], [78, 0.1], [84, -0.6], [90, -0.05], [END, 0]]);
const muscle = track([[18.4, 0], [20, 1], [24.4, 1], [26, 0], [61.4, 0], [63.4, 1], [67, 1], [68.8, 0]]);   // желудочки: толстая стенка, сильный удар
const bubbly = track([[35.5, 0], [38.5, 1], [46, 1], [48.5, 0]]);                                            // лёгкие: стенки из пузырьков
const wallColor = paints([[0, '#3F6FF2'], [11, '#4B78F5'], [14, '#7C86FA'], [18, '#4F63EC'], [24, '#4457E4'], [28, '#3F6FF2'], [35, '#5B86F7'], [39, '#FF9DC2'], [46, '#FF93B4'], [50, '#FF5358'], [57, '#FF7D6E'], [61, '#F03E50'], [67, '#E22B45'], [72, '#FF454C'], [83, '#FF5A48'], [90, '#FF8F55'], [END, '#FFB36B']]);
const deepColor = paints([[0, '#2446C4'], [18, '#3342C2'], [35, '#2F54D2'], [39, '#E8588E'], [46, '#EA5580'], [50, '#C41F3B'], [67, '#A5123A'], [72, '#C81F38'], [90, '#E0552F'], [END, '#F08A3C']]);
const airColor = paints([[0, '#9DBBFF'], [20, '#A6B4FF'], [34, '#B9CDFF'], [40, '#FFE4F0'], [46, '#FFDCE6'], [52, '#FFB9A8'], [66, '#FF9A94'], [73, '#FFCF9A'], [86, '#FFC08A'], [93, '#FFE6B0'], [END, '#FFE6B0']]);
const BLUE = new THREE.Color('#5B86FF'), RED = new THREE.Color('#FF3B45'), O2 = '#1E9BFF';

const STEP = 0.1, COUNT = floor(END / STEP) + 1, UP = V(0, 1, 0);
const rail = (() => { const pos = [], dir = [], p = V(); for (let i = 0; i < COUNT; i++) { const s = i * STEP, y = yaw(s), x = pitch(s), d = V(-sin(y) * cos(x), sin(x), -cos(y) * cos(x)); pos.push(p.clone()); dir.push(d); p.addScaledVector(d, STEP); } return { pos, dir }; })();
// точка на пути и три направления: вперёд, вправо, вверх. Горизонт не заваливается — так меньше укачивает
function at(s, o = { p: V(), f: V(), r: V(), u: V() }) { const q = clamp(s, 0, END - STEP * 1.01) / STEP, i = floor(q), k = q - i; o.p.lerpVectors(rail.pos[i], rail.pos[i + 1], k); o.f.lerpVectors(rail.dir[i], rail.dir[i + 1], k).normalize(); if (s < 0) o.p.addScaledVector(o.f, s); o.r.crossVectors(o.f, UP).normalize(); o.u.crossVectors(o.r, o.f); return o; }
const put = (o, x, y, z, out) => out.copy(o.p).addScaledVector(o.r, x).addScaledVector(o.u, y).addScaledVector(o.f, z);

/* ---------- рисованные картинки: лица, буквы ---------- */
function canvasMap(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.lineCap = g.lineJoin = 'round'; draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const INK = '#17171F';
const face = mood => canvasMap(256, 256, g => {
  g.strokeStyle = g.fillStyle = INK;
  for (const x of [84, 172]) {
    if (mood === 'sleep') { g.lineWidth = 11; g.beginPath(); g.arc(x, 100, 24, 0.15 * PI, 0.85 * PI); g.stroke(); continue; }
    g.fillStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.ellipse(x, 104, 29, 35, 0, 0, TAU); g.fill(); g.stroke(); g.fillStyle = INK; g.beginPath(); g.arc(x + (x < 128 ? 4 : -4), 108, 16, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + (x < 128 ? 9 : 1), 101, 5.5, 0, TAU); g.fill();
  }
  g.lineWidth = 11; g.fillStyle = INK; g.beginPath();
  if (mood === 'wow') { g.ellipse(128, 176, 18, 22, 0, 0, TAU); g.fill(); } else if (mood === 'sleep') { g.arc(128, 166, 14, 0, PI); g.stroke(); } else { g.arc(128, 150, 36, 0.12 * PI, 0.88 * PI); g.stroke(); }
});
const letters = (text, size, color, edge) => canvasMap(1024, 256, (g, w, h) => { let px = size; const font = () => { g.font = `900 ${px}px Unbounded, "Arial Black", sans-serif`; }; font(); px = min(px, px * (w - 70) / g.measureText(text).width); font(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = edge; g.strokeStyle = g.fillStyle = INK; g.strokeText(text, w / 2 + edge * 0.35, h / 2 + edge * 0.4); g.strokeText(text, w / 2, h / 2); g.fillStyle = color; g.fillText(text, w / 2, h / 2); });

export function createRide(stage, { bpm = 80, el, signs = {}, on = {} }) {
  const { renderer } = stage, S = stage.state, small = min(innerWidth, innerHeight) < 600;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.04, 90), air = new THREE.Color(); scene.fog = new THREE.FogExp2('#9DBBFF', 0.052); scene.background = air; scene.environment = stage.studio('#ffffff');
  const sky = new THREE.HemisphereLight('#ffffff', '#ffffff', 0.75), lamp = new THREE.PointLight('#fff3e2', 7, 14, 1.35); scene.add(sky, lamp);
  const flat = (map, o = {}) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, fog: false, ...o });

  /* ---------- стенки ---------- */
  const uBeat = { value: 0 };
  {
    const across = small ? 72 : 112, step = small ? 0.17 : 0.12, rings = floor((END - 0.1) / step) + 1, n = across + 1, pos = new Float32Array(rings * n * 3), col = new Float32Array(rings * n * 3), aW = new Float32Array(rings * n), idx = new Uint32Array((rings - 1) * across * 6), o = at(0), p = V(), a1 = new THREE.Color(), a2 = new THREE.Color();
    for (let i = 0, k = 0; i < rings; i++) {
      const s = i * step, R = i === rings - 1 ? 0.01 : s > 95.5 ? 2.7 * sqrt(max(0, 1 - ((s - 95.5) / 2.45) ** 2)) : radius(s), M = muscle(s), B = bubbly(s); at(s, o); wallColor(s, a1); deepColor(s, a2);
      for (let j = 0; j < n; j++, k++) {
        const a = j / across * TAU; let inn = 0.018 * sin(s * 5.2), low = 0.22 + 0.2 * sin(s * 5.2);                      // сосуд: мягкие кольца
        if (M > 0) { const w = 0.5 + 0.5 * sin(a * 7 + 1.7 * sin(s * 0.95) + s * 0.55), x = 0.5 + 0.5 * sin(a * 4 - s * 1.5 + 1.2 * sin(s * 0.6 + a)), rope = max(w ** 2.2, 0.75 * x ** 5); inn = lerp(inn, 0.34 * rope, M); low = lerp(low, 0.95 - rope * 1.05, M); }   // желудочек: мышечные тяжи
        if (B > 0) { const row = (s - 36) / 0.98, r0 = Math.round(row); let d = 9; for (let r = r0 - 1; r <= r0 + 1; r++) { const shift = abs(r % 2) * 0.5, c = a / TAU * 8 - shift, dc = (c - Math.round(c)) / 8 * TAU * 1.9; d = min(d, Math.hypot((row - r) * 0.98, dc)); } const ball = sqrt(max(0, 1 - (d / 0.84) ** 2)); inn = lerp(inn, 0.62 * ball - 0.1, B); low = lerp(low, 0.95 - ball * 1.1, B); }   // лёгкие: пузырьки
        put(o, cos(a) * (R - inn), sin(a) * (R - inn), 0, p); pos.set([p.x, p.y, p.z], k * 3); const t = clamp(low); col.set([lerp(a1.r, a2.r, t), lerp(a1.g, a2.g, t), lerp(a1.b, a2.b, t)], k * 3); aW[k] = 0.42 * M + 0.045;
      }
    }
    for (let i = 0, q = 0; i < rings - 1; i++) for (let j = 0; j < across; j++, q += 6) { const v = i * n + j; idx.set([v, v + 1, v + n, v + 1, v + n + 1, v + n], q); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aW', new THREE.BufferAttribute(aW, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    const N = g.attributes.normal, m = V(); for (let i = 0; i < rings; i++) { const a = i * n, b = a + across; m.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, m.x, m.y, m.z); N.setXYZ(b, m.x, m.y, m.z); }   // шов не виден
    const tube = new THREE.Mesh(g, vinyl('#ffffff', { vertexColors: true, key: 'ride', rough: 0.42, coat: 0.35, coatRough: 0.4, rim: 0, env: 0.26, uniforms: { uBeat }, head: 'attribute float aW; uniform float uBeat;', vertex: 'transformed += normal * aW * uBeat;' })); tube.frustumCulled = false; scene.add(tube);
  }

  /* ---------- клапаны: три створки, кончики сходятся в середине ---------- */
  const doors = VALVES.map(v => {
    const o = at(v.s), R = radius(v.s) * 1.02, nu = 14, nv = 10, mat = vinyl('#ffffff', { vertexColors: true, double: true, key: 'door', rough: 0.34, rim: 0.12 }), g = new THREE.BufferGeometry(), pos = new Float32Array(3 * (nu + 1) * (nv + 1) * 3), col = new Float32Array(pos.length), idx = [];
    const light = new THREE.Color('#FFF1D2'), edge = new THREE.Color('#F0A070'), c = new THREE.Color();
    for (let l = 0, k = 0; l < 3; l++) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) { const u = abs(i / nu * 2 - 1); c.copy(light).lerp(edge, max(u ** 7, (j / nv) ** 9 * 0.6, (1 - j / nv) ** 6 * 0.6)); col.set([c.r, c.g, c.b], k * 3); if (i < nu && j < nv) idx.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; scene.add(mesh);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.1, 14, 56), vinyl('#FFE0B0', { rough: 0.35, rim: 0.1 })); ring.position.copy(o.p); ring.quaternion.setFromUnitVectors(V(0, 0, 1), o.f); scene.add(ring);
    const p = V(), d = { ...v, open: 0, shown: -1, shape(open) {
      if (abs(open - d.shown) < 0.004) return; d.shown = open; const th = lerp(0.12, 1.38, open), ct = cos(th), st = sin(th);
      for (let l = 0, k = 0; l < 3; l++) for (let j = 0; j <= nv; j++) { const t = j / nv, r = R * (1 - t * ct), half = PI / 3 * (1 - t) / max(0.02, 1 - t * ct) * 0.99, z = R * t * st + 0.16 * sin(PI * t) * (1 - open); for (let i = 0; i <= nu; i++, k++) { const u = i / nu * 2 - 1, a = PI / 2 + l * TAU / 3 + u * half; put(o, cos(a) * r, sin(a) * r, z - 0.05 * u * u * t, p); pos.set([p.x, p.y, p.z], k * 3); } }
      g.attributes.position.needsUpdate = true; g.computeVertexNormals(); } };
    return d;
  });

  /* ---------- клетки крови вокруг ---------- */
  const profile = [[0, 0.13], [0.3, 0.15], [0.55, 0.26], [0.75, 0.33], [0.9, 0.27], [0.98, 0.14], [1, 0]], discGeo = seg => new THREE.LatheGeometry([...profile.map(([x, y]) => [x, -y]), ...profile.slice(0, -1).reverse()].map(p => new THREE.Vector2(...p)), seg);
  const N = small ? 46 : 80, crowd = new THREE.InstancedMesh(discGeo(small ? 18 : 26), vinyl('#ffffff', { key: 'crowd', rough: 0.34, rim: 0.35, env: 0.6 }), N); crowd.frustumCulled = false; scene.add(crowd);
  const others = Array.from({ length: N }, (_, i) => ({ s: i / N * 30 - 3, a: i * 2.4, r: 0.6 + 0.2 * ((i * 0.618) % 1), k: 0.75 + 0.5 * ((i * 0.381) % 1), size: 0.13 + 0.07 * ((i * 0.77) % 1), spin: i * 1.7 }));

  /* ---------- герой ---------- */
  const hero = new THREE.Group(), body = new THREE.Mesh(discGeo(56), vinyl('#ffffff', { rough: 0.28, coat: 0.9, rim: 0.45 })); body.rotation.x = PI / 2; body.material.color.copy(BLUE); hero.add(body);
  const moods = { happy: face('happy'), wow: face('wow'), sleep: face('sleep') }, look = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.36), flat(moods.happy, { depthTest: true })); look.position.z = 0.36; look.renderOrder = 4; hero.add(look); hero.scale.setScalar(0.44); scene.add(hero);
  const slots = [[-0.86, 0.62], [0.86, 0.62], [-0.86, -0.62], [0.86, -0.62]].map(([x, y]) => V(x, y, 0.3));

  /* ---------- шарики кислорода ---------- */
  const ballGeo = new THREE.SphereGeometry(1, 28, 20), o2map = canvasMap(256, 256, g => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = g.strokeStyle = INK; for (const [text, px, x, y] of [['O', 128, 106, 126], ['2', 74, 190, 172]]) { g.font = `900 ${px}px Unbounded, "Arial Black", sans-serif`; g.lineWidth = 24; g.strokeText(text, x, y); g.fillStyle = '#fff'; g.fillText(text, x, y); g.fillStyle = INK; } }), balls = Array.from({ length: 9 }, (_, i) => {
    const g = new THREE.Group(), m = new THREE.Mesh(ballGeo, vinyl(O2, { key: 'o2', rough: 0.12, coat: 1, coatRough: 0.05, rim: 0.7, env: 1 })), t = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), flat(o2map)); t.position.z = 1.02; t.renderOrder = 5; g.add(m, t); scene.add(g);
    const o = at(43.2 + (i % 3) * 0.75), a = i * 0.698 + 0.25, r = 0.78 + 0.3 * ((i * 0.618) % 1), home = put(o, cos(a) * r, sin(a) * r * 0.86, 0, V()); return { i, g, home, size: 0.17 + 0.02 * (i % 3), state: 'free', t: 0, from: V(), slot: -1, cell: null };
  });
  let taken = 0, fullUp; const full = new Promise(r => { fullUp = r; });

  /* ---------- клетки тела в конце пути ---------- */
  const bodyCells = [[-0.62, 1.08, 0.56], [0.62, 1.1, 0.56], [-1.42, 0.34, 0.54], [1.42, 0.36, 0.54], [0, 1.98, 0.46], [-1.5, -0.72, 0.5], [1.5, -0.7, 0.5]].map(([x, y, r], i) => {
    const g = new THREE.Group(), m = new THREE.Mesh(ballGeo, vinyl('#C9C3D6', { rough: 0.4, rim: 0.3 })), f = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), flat(moods.sleep)); f.position.z = 1.0; f.renderOrder = 4; g.add(m, f); const o = at(95.1 + 0.3 * (i % 2)); put(o, x, y, 0, g.position); g.scale.setScalar(r); scene.add(g); return { g, m, f, r, awake: 0, wake: Infinity };
  });
  const bright = new THREE.Color('#BBA8FF'), pale = new THREE.Color('#C9C3D6');

  /* ---------- слова прямо в туннеле ---------- */
  const words = []; const sign = (text, s) => { const w = radius(s) * 1.75, m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), flat(letters(text, 150, '#ffffff', 26))), o = at(s); m.position.copy(o.p).addScaledVector(o.u, radius(s) * 0.42); m.renderOrder = 3; scene.add(m); words.push({ m, s }); };
  for (const [s, text] of Object.entries(signs)) sign(text, +s);

  /* ---------- движение ---------- */
  let s = STOPS[0] - 2.2, v = 0, target = STOPS[0], hold = null, arrive = null, phase = 0, t = 0, turn = { x: 0, y: 0, tx: 0, ty: 0 }, pad = 0, padTo = 0, kick = 0, dead = false, redness = 0, give = null;
  const A = at(0), B = at(0), C = at(0), q = V(), w = V(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), one = V(1, 1, 1), tint = new THREE.Color(), basis = new THREE.Matrix4();
  const strong = () => muscle(s) > 0.5 || (s > 25 && s < 29) || (s > 68 && s < 73);

  function tick(dt) {
    const calm = S.calm; t += dt; const was = phase; phase = (phase + dt * bpm / 60) % 1; const wrap = phase < was; if (wrap) on.beat?.(); const force = squeeze(phase); uBeat.value = force * (calm ? 0.4 : 1);
    // ждём нужного момента: между комнатами — пока дверь открыта, из желудочка — удара
    if (hold && (hold === 'beat' ? wrap : phase > 0.55 && phase < 0.7)) { if (hold === 'beat') { kick = 1; on.push?.(); } hold = null; }
    const left = target - s, want = hold || left <= 0 ? 0 : 2.5 * (0.34 + 2.1 * force) * (1 + 1.5 * kick) * clamp(left / 2.2, 0.1, 1); kick = damp(kick, 0, 0.8, dt); v = damp(v, want, want > v ? 7 : 3.2, dt);
    if (!calm) s = min(target, s + v * dt); if (arrive && (calm || left < 0.03)) { const f = arrive; arrive = hold = null; s = target; v = 0; f(); }   // спокойный режим могли включить и в полёте
    const sc = s - 2.7; on.move?.(s);

    /* камера: на середине туннеля, позади героя; можно оглядеться пальцем */
    turn.x = damp(turn.x, turn.tx, 6, dt); turn.y = damp(turn.y, turn.ty, 6, dt); if (!turn.held) { turn.tx = damp(turn.tx, 0, 1.4, dt); turn.ty = damp(turn.ty, 0, 1.4, dt); } pad = damp(pad, padTo, 4, dt);
    at(sc, A); at(s, B); at(s + 1.6, C); const sway = calm ? 0 : 1, W = innerWidth, H = innerHeight, tall = W / H < 0.8;
    put(A, 0.05 * sin(t * 0.7) * sway, 0.16 + 0.04 * sin(t * 0.9) * sway, 0, camera.position); w.lerpVectors(B.p, C.p, 0.55); basis.lookAt(camera.position, w, A.u); camera.quaternion.setFromRotationMatrix(basis); E.set(turn.y, turn.x, -clamp((yaw(s + 2) - yaw(sc)) * 0.22, -0.12, 0.12) * sway, 'YXZ'); camera.quaternion.multiply(Q.setFromEuler(E));
    camera.fov = damp(camera.fov, (tall ? 76 : 60) + clamp(v - 3, 0, 5) * 1.7 * sway, 5, dt); camera.aspect = W / H; camera.setViewOffset(W, H, 0, pad / 2, W, H); camera.updateMatrixWorld();
    airColor(s + 3, air); scene.fog.color.copy(air); sky.groundColor.copy(air); put(B, 0, 0.55, 0.4, lamp.position);

    /* герой: плывёт на ударе вперёд, на остановке поворачивается лицом */
    const go = clamp(v / 3), bob = calm ? 0 : 1; put(B, 0.1 * sin(t * 1.1) * bob, -0.3 + 0.05 * sin(t * 1.7) * bob, 0, hero.position); hero.quaternion.copy(camera.quaternion); E.set(-0.5 * go + 0.08 * sin(t * 1.3) * bob, 0.3 * sin(t * 0.8) * bob * (0.4 + go), 0.12 * sin(t * 0.9) * bob + clamp((yaw(s + 2) - yaw(s)) * 0.9, -0.5, 0.5), 'XYZ'); hero.quaternion.multiply(Q.setFromEuler(E));
    const stretch = 0.44 * (1 + 0.07 * force * (0.3 + go) * bob); hero.scale.set(stretch, stretch * (1 - 0.1 * go * force * bob), stretch); redness = damp(redness, taken / 4 * (give ? 0 : 1), 3, dt); body.material.color.copy(BLUE).lerp(RED, redness); look.material.map = v > 4.2 || (give && t < give + 1.2) ? moods.wow : moods.happy; hero.updateMatrixWorld();

    /* двери */
    for (const d of doors) { const free = d.room ? 1 - clamp(force * 2.4) : clamp(force * 2.6 - 0.35), near = s > d.s - 1.4 && sc < d.s + 1.2 && !hold && target > d.s ? 1 : 0; d.open = damp(d.open, max(free, near), near ? 11 : 16, dt); d.shape(clamp(d.open)); if (near) d.used = true; else if (d.used && sc > d.s) { d.used = false; on.door?.(); } }

    /* соседние клетки плывут рядом и заворачивают к началу, когда остались позади */
    others.forEach((c, i) => {
      c.s += dt * (0.25 + (0.3 + 1.5 * force) * c.k * (calm ? 0.3 : 1) + v * 0.35); if (c.s > sc + 28) c.s -= 30; if (c.s < sc - 2) c.s += 30; const cs = clamp(c.s, 0, 94), lung = bubbly(cs), R = radius(cs) - 0.36 * max(muscle(cs), lung) - 0.1, near = clamp((c.s - sc - 0.6) / 1.6), out = c.s > 93.5 || c.s < 0 ? 0 : 1; at(cs, C); put(C, cos(c.a) * R * c.r, sin(c.a) * R * c.r, 0, q);
      E.set(c.spin + t * 0.5 * bob, c.spin * 2 + t * 0.35 * bob, 0); M4.compose(q, Q.setFromEuler(E), one.setScalar(max(0.0001, c.size * near * out * (1 - 0.5 * lung) * words.reduce((k, x) => min(k, clamp(abs(c.s - x.s + 0.9) / 1.8)), 1)))); crowd.setMatrixAt(i, M4); crowd.setColorAt(i, tint.copy(BLUE).lerp(RED, clamp((cs - 40) / 5)));
    }); crowd.instanceMatrix.needsUpdate = crowd.instanceColor.needsUpdate = true;

    /* кислород: висит, летит к герою, едет на нём, уходит к клеткам тела */
    for (const b of balls) {
      const g = b.g; let k = b.size;
      if (b.state === 'free') { g.position.copy(b.home); g.position.y += 0.07 * sin(t * 1.4 + b.i * 1.9) * bob; k *= abs(s - 42) < 1 ? 1 + 0.08 * sin(t * 3 + b.i) * bob : 1; g.visible = abs(sc - 41) < 14; }
      else { b.t = min(1, b.t + dt / (calm ? 0.05 : 0.65)); const e = smooth(b.t); if (b.state === 'mine') { hero.localToWorld(q.copy(slots[b.slot])); k = lerp(b.size, 0.125, e); } else { b.cell.g.getWorldPosition(q); q.addScaledVector(B.f, -b.cell.r * 0.9); k = lerp(0.125, 0.02, e ** 4); } g.position.lerpVectors(b.from, q, e); g.position.addScaledVector(A.u, sin(PI * e) * 0.3); g.visible = b.state === 'mine' || b.t < 1; }
      g.scale.setScalar(k); g.lookAt(camera.position);
    }
    for (const c of bodyCells) { c.awake = damp(c.awake, t > c.wake ? 1 : 0, 6, dt); c.m.material.color.copy(pale).lerp(bright, c.awake); if (t > c.wake) c.f.material.map = moods.happy; c.g.lookAt(camera.position); const hop = t > c.wake && !calm ? abs(sin((t - c.wake) * 5)) * exp(-(t - c.wake) * 1.1) : 0; c.g.scale.setScalar(c.r * (1 + 0.16 * hop + 0.015 * sin(t * 1.6 + c.r * 40) * bob)); c.g.visible = sc > 80; }
    for (const x of words) { x.m.quaternion.copy(camera.quaternion); const d = x.s - sc; x.m.material.opacity = clamp((d - 0.7) / 1.4) * clamp((12 - d) / 3); x.m.visible = d > 0.5 && d < 12; }
    renderer.render(scene, camera);
  }

  /* ---------- пальцы: нажать на шарик, оглядеться ---------- */
  const spot = p => { w.copy(p).project(camera); return { x: (w.x + 1) / 2 * innerWidth, y: (1 - w.y) / 2 * innerHeight }; };
  let press = null;
  const down = e => { press = { x: e.clientX, y: e.clientY, tx: turn.tx, ty: turn.ty, far: 0 }; turn.held = true; };
  const drag = e => { if (!press) return; const dx = e.clientX - press.x, dy = e.clientY - press.y; press.far = max(press.far, Math.hypot(dx, dy)); turn.tx = clamp(press.tx + dx * 0.003, -0.7, 0.7); turn.ty = clamp(press.ty + dy * 0.002, -0.4, 0.4); };
  const up = e => { const p = press; press = null; turn.held = false; if (!p || p.far > 10 || e.type !== 'pointerup') return; let bestBall = null, bestD = 1e9; for (const b of balls) if (b.state === 'free' && b.g.visible) { const c = spot(b.g.position), d = Math.hypot(c.x - e.clientX, c.y - e.clientY); if (d < bestD) { bestD = d; bestBall = b; } } if (bestBall && bestD < (small ? 46 : 64)) take(bestBall); };
  const wires = { pointerdown: down, pointermove: drag, pointerup: up, pointercancel: up }; for (const [k, f] of Object.entries(wires)) el?.addEventListener(k, f);

  // запас на палец большой: попасть нетрудно и тем, кому тяжело целиться
  function take(ball) {
    if (taken >= 4 || abs(s - STOPS[3]) > 0.6) return false; const b = ball || balls.filter(x => x.state === 'free').sort((a, c) => a.home.distanceTo(hero.position) - c.home.distanceTo(hero.position))[0]; if (!b) return false;
    b.state = 'mine'; b.slot = taken++; b.t = 0; b.from.copy(b.g.position); on.got?.(taken); if (taken === 4) setTimeout(fullUp, S.calm ? 100 : 900); return true;
  }
  const canvas = renderer.domElement, blink = async f => { canvas.style.transition = 'opacity .35s'; canvas.style.opacity = 0; await new Promise(r => setTimeout(r, 360)); if (!dead) f(); canvas.style.opacity = 1; await new Promise(r => setTimeout(r, 360)); };

  stage.state.over = tick;
  return {
    full, take, where: () => s,
    // спокойный режим: вместо полёта экран мягко гаснет и показывает следующее место
    async go(i) { target = STOPS[i]; if (S.calm) return blink(() => { s = target; v = 0; }); hold = s > STOPS[1] - 0.5 && s < STOPS[1] + 0.5 || abs(s - STOPS[4]) < 0.5 ? 'door' : abs(s - STOPS[2]) < 0.5 || abs(s - STOPS[5]) < 0.5 ? 'beat' : null; return new Promise(r => { arrive = r; }); },
    aim(text, color) { bright.set(color); sign(text, 88.5); },
    async deliver() { give = t; const mine = balls.filter(b => b.state === 'mine'); mine.forEach((b, i) => setTimeout(() => { if (dead) return; b.state = 'gone'; b.t = 0; b.from.copy(b.g.position); b.cell = bodyCells[i]; b.cell.wake = t + 0.6; on.got?.(4 - i); }, i * (S.calm ? 60 : 380))); bodyCells.slice(4).forEach((c, i) => { c.wake = t + (S.calm ? 0.8 : 2.1 + i * 0.16); }); await new Promise(r => setTimeout(r, S.calm ? 1500 : 2600)); },
    pad(px) { padTo = px; }, bpm(x) { bpm = clamp(x, 45, 170); },
    stop() { dead = true; if (stage.state.over === tick) stage.state.over = null; canvas.style.opacity = canvas.style.transition = ''; for (const [k, f] of Object.entries(wires)) el?.removeEventListener(k, f); scene.traverse(o => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); Object.values(moods).forEach(m => m.dispose()); crowd.dispose(); }
  };
}
