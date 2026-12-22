// Пять живых моделей. У каждой: фон, размер, части (имя, точка подписи, откуда смотреть) и своё движение.
import * as THREE from 'three';

const { sin, cos, PI, exp, max, min, floor } = Math;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), ease = t => t * t * (3 - 2 * t);
const V = (...p) => new THREE.Vector3(...p);
const path = pts => new THREE.CatmullRomCurve3(pts.map(p => V(...p)));

/* ---------- сердце ---------- */
// Один удар: толчок желудочков и расслабление. phase 0…1 → сила сжатия 0…1
export const squeeze = p => { const g = (c, w) => exp(-(((p - c) / w) ** 2)); return clamp(g(0.24, 0.085) + 0.32 * g(0.42, 0.09)); };

const heart = {
  name: 'Сердце', bg: '#FFD23F', radius: 1.62, floor: 1.0, view: { yaw: -0.12, pitch: 0.06, at: [0, 0.22, 0] },
  async make({ vinyl, baked, small }) {
    const uBeat = { value: 0 };
    const pieces = await baked('heart', { key: 'heart', uniforms: { uBeat }, head: 'attribute float aW; uniform float uBeat;',
      vertex: `{ vec3 c = vec3(0.12, -0.1, 0.02); float k = aW * uBeat; vec3 d = transformed - c; float a = k * 0.16; d.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * d.xz;
        transformed = c + d * vec3(1.0 - 0.11 * k, 1.0 - 0.055 * k, 1.0 - 0.11 * k) + vec3(0.0, 0.035 * k, 0.0) - normal * (1.0 - aW) * uBeat * 0.0; }` });
    const group = new THREE.Group(), lid = new THREE.Group(); lid.add(pieces.front); group.add(pieces.back, lid);
    // красные кровяные клетки: диск с ямкой, плывёт по кругу «тело → лёгкие → тело»
    const disc = new THREE.LatheGeometry([[0, 0.012], [0.03, 0.016], [0.055, 0.026], [0.072, 0.02], [0.078, 0], [0.072, -0.02], [0.055, -0.026], [0.03, -0.016], [0, -0.012]].map(p => new THREE.Vector2(...p)), 14);
    const right = path([[-0.56, 1.45, 0.04], [-0.6, 0.95, 0.06], [-0.62, 0.5, 0.12], [-0.46, 0.14, 0.13], [-0.24, -0.15, 0.13], [0.0, -0.45, 0.14], [-0.08, -0.1, 0.16], [0.08, 0.22, 0.17], [0.22, 0.6, 0.16], [0.36, 0.9, 0.1], [0.65, 1.0, -0.02], [1.0, 1.0, -0.1]]);
    const left = path([[1.15, 0.66, -0.24], [0.8, 0.56, -0.12], [0.45, 0.52, 0.06], [0.4, 0.2, 0.08], [0.42, -0.2, 0.08], [0.46, -0.55, 0.1], [0.36, -0.1, 0.1], [0.14, 0.32, 0.07], [0.0, 0.75, 0.08], [-0.05, 1.12, 0.06], [0.1, 1.4, -0.06], [0.38, 1.4, -0.26]]);
    const N = small ? 22 : 30, flow = [[right, '#4F7DF5', 'blood-blue'], [left, '#FF4B52', 'blood-red']].map(([curve, color]) => {
      const mesh = new THREE.InstancedMesh(disc, vinyl(color, { key: 'blood', rough: 0.35, rim: 0.6 }), N); mesh.castShadow = false; mesh.userData.shadow = false; mesh.frustumCulled = false; group.add(mesh);
      return { curve, mesh, seeds: Array.from({ length: N }, (_, i) => ({ o: i / N, r: Math.random() * 6.28, s: 0.7 + Math.random() * 0.5, j: V(Math.random() - 0.5, Math.random() - 0.5, (Math.random() - 0.5) * 0.5).multiplyScalar(0.11) })) };
    });
    // створки клапанов: открыты, пока сердце отдыхает, и закрываются в момент удара
    const leaf = new THREE.SphereGeometry(1, 20, 12); leaf.scale(0.085, 0.02, 0.13); leaf.translate(0.085, 0, 0);
    const flaps = [[-0.35, 0.235, -0.01, 2.44, 0.98], [-0.6, 0.03, -0.01, -0.7, -0.98], [0.265, 0.225, -0.05, -0.14, -1.25], [0.545, 0.195, -0.05, 3.0, 1.25]].map(([x, y, z, shut, swing]) => {
      const mesh = new THREE.Mesh(leaf, vinyl('#FFE9BE', { key: 'leaf', rough: 0.35 })); mesh.position.set(x, y, z); mesh.userData.part = 'valve'; mesh.castShadow = true; group.add(mesh); return { mesh, shut, swing };
    });
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), p = V();
    let phase = 0, bpm = 76, bpmNow = 76, travel = 0;
    const m = {
      group, alias: { wallR: 'rv', wallL: 'lv' },
      parts: {
        muscle: { name: 'Сердечная мышца', with: ['coronary'], at: [0.55, -0.45, 0.55], zoom: 1.25, yaw: -0.25, pitch: 0.05, open: 0 },
        ventricles: { name: 'Две половины сердца', at: [0.21, -0.3, 0.12], look: [0, 0.1, 0], zoom: 1.15, open: 1, with: '*' },
        coronary: { name: 'Сосуды сердца', at: [0.24, -0.2, 0.75], zoom: 1.5, open: 0 },
        ra: { name: 'Правое предсердие', at: [-0.66, 0.44, -0.12], zoom: 1.5, open: 1, yaw: 0.1 },
        rv: { name: 'Правый желудочек', at: [-0.2, -0.25, -0.1], zoom: 1.5, open: 1, yaw: 0.05, with: ['valve', 'wallR'] },
        la: { name: 'Левое предсердие', at: [0.46, 0.52, -0.2], zoom: 1.5, open: 1, yaw: -0.1 },
        lv: { name: 'Левый желудочек', at: [0.44, -0.35, -0.12], zoom: 1.5, open: 1, yaw: -0.05, with: ['valve', 'wallL'] },
        valve: { name: 'Клапаны', at: [-0.4, 0.06, 0.02], look: [0, 0.05, 0], zoom: 1.55, open: 1 },
        aorta: { name: 'Аорта', at: [0.0, 1.35, 0.1], zoom: 1.35, open: 0, pull: 0.6 },
        pulm: { name: 'Лёгочная артерия', at: [0.35, 0.85, 0.3], zoom: 1.35, open: 0, pull: 0.6 },
        vein: { name: 'Полая вена', at: [-0.58, 1.2, 0.1], zoom: 1.35, open: 0, pull: 0.6, yaw: 0.25 },
        pveins: { name: 'Лёгочные вены', at: [1.0, 0.5, -0.24], zoom: 1.35, open: 0, pull: 0.6, yaw: -0.5 }
      },
      set(k, v) { if (k === 'bpm') bpm = clamp(v, 40, 200); }, get(k) { return k === 'bpm' ? bpm : k === 'beat' ? uBeat.value : undefined; },
      update({ dt, open, calm, near }) {
        bpmNow = lerp(bpmNow, bpm, 1 - exp(-dt * 1.5)); const was = phase; phase = (phase + dt * bpmNow / 60) % 1;
        if (phase < was) m.onBeat?.();
        uBeat.value = squeeze(phase) * (calm ? 0.45 : 1);
        lid.position.set(-0.3 * open, 0.05 * open, 1.5 * open); lid.rotation.y = -1.1 * open;
        lid.traverse(o => { if (o.material) o.userData.fade = clamp(1.35 - open * 1.75); }); lid.visible = open < 0.8;
        const shutNow = clamp(uBeat.value * 2.2); for (const f of flaps) { f.mesh.rotation.z = f.shut + f.swing * (1 - shutNow); f.mesh.visible = open > 0.02; }
        travel += dt * (0.045 + 0.32 * uBeat.value * bpmNow / 76) * 0.5;
        for (const f of flow) {
          f.mesh.visible = open > 0.25; f.mesh.userData.fade = clamp(open * 1.6 - 0.4); if (!f.mesh.visible) continue;
          f.seeds.forEach((s, i) => { const u = (s.o + travel) % 1; f.curve.getPointAt(u, p); p.addScaledVector(s.j, u < 0.08 || u > 0.8 ? 0.5 : 1); p.z += 0.05;
            E.set(s.r + travel * 9, s.r * 2 + travel * 6, 0); M.compose(p, Q.setFromEuler(E), V(1, 1, 1).multiplyScalar(s.s * min(1, u * 12, (1 - u) * 12))); f.mesh.setMatrixAt(i, M); });
          f.mesh.instanceMatrix.needsUpdate = true;
        }
      }
    };
    return m;
  }
};

/* ---------- лёгкие ---------- */
const lungs = {
  name: 'Лёгкие', bg: '#7CC4FF', radius: 1.62, floor: 1.02, view: { pitch: 0.05, at: [0, 0.18, 0] },
  async make({ vinyl, baked, small }) {
    const uAir = { value: 0 };
    const pieces = await baked('lungs', { key: 'lungs', uniforms: { uAir }, head: 'attribute float aW; uniform float uAir;',
      vertex: '{ vec3 c = vec3(sign(transformed.x) * 0.3, 0.5, 0.0); float k = aW * uAir; transformed = c + (transformed - c) * vec3(1.0 + 0.1 * k, 1.0 + 0.1 * k, 1.0 + 0.2 * k); }' });
    const { meta } = pieces, group = new THREE.Group(), lid = new THREE.Group(); lid.add(pieces.front); group.add(pieces.back, pieces.tree, lid);
    const swell = (v, k) => { const c = v.x < 0 ? -0.3 : 0.3, w = clamp((0.75 - v.y) / 0.4) * k; return v.set(c + (v.x - c) * (1 + 0.1 * w), 0.5 + (v.y - 0.5) * (1 + 0.1 * w), v.z * (1 + 0.2 * w)); };
    // диафрагма — мышца-купол: опускается, и лёгкие втягивают воздух
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 16, 0, PI * 2, 0, PI * 0.42), vinyl('#E8505F', { key: 'dome', double: true, rough: 0.5 }));
    dome.scale.set(1.32, 0.62, 0.72); dome.userData.part = 'diaphragm'; dome.receiveShadow = true; group.add(dome);
    // альвеолы — гроздья пузырьков на концах трубочек
    const ball = new THREE.SphereGeometry(1, 12, 9), per = 6, alv = new THREE.InstancedMesh(ball, vinyl('#FF6C93', { key: 'alv', rough: 0.3, rim: 0.6 }), meta.tips.length * per); alv.userData.part = 'alveoli'; alv.frustumCulled = false; group.add(alv);
    const grapes = meta.tips.flatMap(t => Array.from({ length: per }, (_, i) => { const a = i * 2.4, h = (i / per - 0.5) * 1.5; return { p: V(t[0] + cos(a) * 0.045, t[1] + h * 0.055, t[2] + 0.03 + sin(a) * 0.045), r: 0.036 + 0.012 * ((i * 7) % 5) / 5 }; }));
    // воздух: голубые шарики — кислород внутрь, розовые — углекислый газ наружу
    const N = small ? 60 : 90, air = new THREE.InstancedMesh(ball, vinyl('#FFFFFF', { key: 'air', rough: 0.2, rim: 0.9 }), N); air.frustumCulled = false; air.userData.shadow = false; group.add(air);
    const ways = meta.routes.map(path), bits = Array.from({ length: N }, (_, i) => ({ w: ways[i % ways.length], o: Math.random(), s: 0.7 + Math.random() * 0.6, j: V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.09) }));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), p = V(), o2 = new THREE.Color('#2E7BFF'), co2 = new THREE.Color('#FFFFFF');
    let b = 0, last = 0, hold = null, flow = 0;
    return {
      group, alias: { inside: 'lung' },
      parts: {
        trachea: { name: 'Трахея', at: [0, 1.2, 0.14], zoom: 1.5, pull: 0.85 },
        bronchi: { name: 'Бронхи', at: [-0.42, 0.36, 0.1], zoom: 1.6, open: 1 },
        alveoli: { name: 'Альвеолы', at: [...(meta.tips.find(t => t[0] > 0.6 && t[1] < 0 && t[2] > -0.1) || meta.tips[0])], zoom: 2.4, open: 1, pull: 1 },
        lung: { name: 'Лёгкие', at: [-0.8, -0.1, 0.5], zoom: 1.2, open: 0, yaw: 0.2 },
        diaphragm: { name: 'Диафрагма', at: [0, -0.98, 0.62], zoom: 1.35, pitch: 0.22 }
      },
      set(k, v) { if (k === 'breath') hold = v === null ? null : clamp(v); }, get: k => k === 'breath' ? b : undefined,
      update({ t, dt, open, calm }) {
        const T = calm ? 7 : 5.2, x = (t % T) / T, auto = x < 0.42 ? ease(x / 0.42) : x < 0.5 ? 1 : x < 0.94 ? 1 - ease((x - 0.5) / 0.44) : 0;
        b = lerp(b, hold ?? auto, 1 - exp(-dt * (hold === null ? 12 : 5))); const v = b - last; last = b; uAir.value = b;
        dome.position.y = -1.36 - 0.13 * b; dome.scale.y = 0.62 - 0.2 * b;
        lid.position.set(0, 0, 1.3 * open); lid.traverse(o => { if (o.material) o.userData.fade = clamp(1.3 - open * 1.7); }); lid.visible = open < 0.78;
        alv.visible = air.visible = open > 0.12; if (!alv.visible) return;
        alv.userData.fade = air.userData.fade = clamp(open * 1.5 - 0.2);
        grapes.forEach((g, i) => { M.compose(swell(p.copy(g.p), b), Q, V(1, 1, 1).multiplyScalar(g.r * (0.85 + 0.4 * b))); alv.setMatrixAt(i, M); }); alv.instanceMatrix.needsUpdate = true;
        flow += v * 0.9; const inward = v >= 0;
        bits.forEach((s, i) => { const u = (((s.o + flow) % 1) + 1) % 1; s.w.getPoint(u, p); p.addScaledVector(s.j, 1 - u * 0.8); swell(p, b); p.z += 0.11 * (1 - u * 0.4);
          M.compose(p, Q, V(1, 1, 1).multiplyScalar(0.03 * s.s * min(1, u * 14, (1 - u) * 9))); air.setMatrixAt(i, M); air.setColorAt(i, inward ? o2 : co2); });
        air.instanceMatrix.needsUpdate = true; air.instanceColor.needsUpdate = true;
      }
    };
  }
};

/* ---------- глаз ---------- */
const paint = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const eye = {
  name: 'Глаз', bg: '#FF9DC2', radius: 1.5, floor: 0.98, view: { yaw: 0, pitch: 0 },
  async make({ vinyl, small }) {
    const group = new THREE.Group(), look = new THREE.Group(), cut = { value: 2 }; group.add(look);
    const add = (geo, mat, part, parent = look) => { const m = new THREE.Mesh(geo, mat); m.userData.part = part; m.castShadow = m.receiveShadow = !mat.transparent; if (mat.transparent) m.userData.shadow = false; parent.add(m); return m; };
    const HOLE = 0.5, seg = small ? 72 : 96;
    // оболочка: вращение профиля вокруг оси взгляда (z)
    const shell = (r1, r2, from = HOLE) => { const pts = [], n = 40; for (let i = 0; i <= n; i++) { const a = lerp(from, PI, i / n); pts.push(new THREE.Vector2(max(0, sin(a) * r1), cos(a) * r1)); } for (let i = n; i >= 0; i--) { const a = lerp(from, PI, i / n); pts.push(new THREE.Vector2(max(0, sin(a) * r2), cos(a) * r2)); } pts.push(pts[0].clone()); const g = new THREE.LatheGeometry(pts, seg); g.rotateX(PI / 2); return g; };
    const veins = paint(1024, 512, (c, w, h) => { c.fillStyle = '#FFFDF8'; c.fillRect(0, 0, w, h); c.lineCap = 'round'; for (let i = 0; i < 46; i++) { let x = Math.random() * w, y = h * (0.42 + Math.random() * 0.12), a = -PI / 2 + (Math.random() - 0.5), l = 3.2; c.strokeStyle = `rgba(233,86,92,${0.25 + Math.random() * 0.3})`; for (let k = 0; k < 26 && y > h * 0.13; k++) { c.lineWidth = l; c.beginPath(); c.moveTo(x, y); a += (Math.random() - 0.5) * 0.7; a = lerp(a, -PI / 2, 0.12); x += cos(a) * 9; y += sin(a) * 9; c.lineTo(x, y); c.stroke(); l *= 0.94; } } });
    const outside = new THREE.SphereGeometry(1.152, seg, 48, 0, PI * 2, HOLE, PI - HOLE); outside.rotateX(PI / 2);
    add(shell(1.15, 1.07), vinyl('#FFF6EA', { cut, double: true, rough: 0.35 }), 'sclera');
    add(outside, vinyl('#FFFFFF', { cut, map: veins, rough: 0.22, coat: 0.9 }), 'sclera');
    add(shell(1.068, 1.03), vinyl('#A3264A', { cut, double: true, rough: 0.6 }), 'choroid');
    add(shell(1.028, 0.98, 0.95), vinyl('#FFA24D', { cut, double: true, rough: 0.55 }), 'retina');
    // роговица — прозрачный купол
    const dome = new THREE.SphereGeometry(0.72, 48, 24, 0, PI * 2, 0, 0.87); dome.rotateX(PI / 2); dome.translate(0, 0, 0.545);
    add(dome, vinyl('#DDF3FF', { cut, transparent: true, opacity: 0.17, depthWrite: false, rough: 0.05, coat: 1, coatRough: 0.02, env: 1.4, rim: 1.4 }), 'cornea').renderOrder = 5;
    // радужка: волокна сжимаются и растягиваются вместе со зрачком
    const fibres = paint(1024, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0E4C63'); g.addColorStop(0.16, '#129BA6'); g.addColorStop(0.62, '#4FE0C4'); g.addColorStop(0.86, '#FFC94A'); g.addColorStop(1, '#C2611D'); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let i = 0; i < 620; i++) { const x = Math.random() * w, y = Math.random() * h * 0.5; c.strokeStyle = Math.random() < 0.5 ? `rgba(255,255,255,${Math.random() * 0.4})` : `rgba(4,58,76,${Math.random() * 0.5})`; c.lineWidth = 1 + Math.random() * 2.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (Math.random() - 0.5) * 12, y + h * (0.3 + Math.random() * 0.6)); c.stroke(); } });
    fibres.wrapS = THREE.RepeatWrapping;
    const irisGeo = new THREE.PlaneGeometry(1, 1, seg, 8), iu = irisGeo.attributes.uv, ip = irisGeo.attributes.position;
    const shapeIris = r => { for (let i = 0; i < ip.count; i++) { const a = iu.getX(i) * PI * 2, k = iu.getY(i), q = lerp(0.575, r, k); ip.setXYZ(i, cos(a) * q, sin(a) * q, 0.93 + 0.05 * sin(k * PI) - 0.03 * k); } ip.needsUpdate = true; irisGeo.computeVertexNormals(); };
    add(irisGeo, vinyl('#FFFFFF', { cut, map: fibres, double: true, rough: 0.5, coat: 0.2, rim: 0.1 }), 'iris');
    const dark = add(new THREE.CircleGeometry(0.5, 48), vinyl('#0B0A14', { cut, rough: 0.9, coat: 0, env: 0, rim: 0 }), 'pupil'); dark.position.z = 0.88; dark.castShadow = false;
    // хрусталик и мышца вокруг него
    const lens = add(new THREE.SphereGeometry(1, 40, 28), vinyl('#CFEFFF', { transparent: true, opacity: 0.72, rough: 0.05, coat: 1, coatRough: 0.03, env: 1.5, rim: 0.9 }), 'lens'); lens.scale.set(0.4, 0.4, 0.19); lens.position.z = 0.68; lens.renderOrder = 3;
    add(new THREE.TorusGeometry(0.62, 0.085, 14, 64), vinyl('#D2405C', { cut, double: true }), 'ciliary').position.z = 0.7;
    // зрительный нерв и сосуды сетчатки
    add(new THREE.TubeGeometry(path([[0, -0.12, -1.02], [0, -0.2, -1.3], [0, -0.36, -1.62], [0, -0.6, -1.92]]), 24, 0.15, 18), vinyl('#FFD23F', { rough: 0.5 }), 'nerve');
    add(new THREE.CircleGeometry(0.15, 28), vinyl('#FFE9A6', {}), 'nerve').position.set(0, -0.12, -0.965);
    for (const [a, l] of [[1.9, 1.5], [2.5, 1.25], [3.2, 1.1], [3.9, 1.3], [4.5, 1.5]]) { const pts = []; for (let i = 0; i <= 12; i++) { const s = i / 12 * l, w = a + 0.25 * sin(i * 0.9), y = -0.12 + sin(w) * s, x = min(-0.012, cos(w) * s), z = -Math.sqrt(max(0.05, 0.955 - x * x * 0.98 - y * y * 0.98)); const k = 0.972 / Math.hypot(x, y, z); pts.push([x * k, y * k, z * k]); } add(new THREE.TubeGeometry(path(pts), 30, 0.013, 7), vinyl('#D92A3E', {}), 'retina'); }
    // мышцы, которые поворачивают глаз
    for (const s of [1, -1]) { const g = new THREE.TubeGeometry(path([[0, 1.1 * s, 0.34], [0, 1.2 * s, -0.1], [0, 1.08 * s, -0.75], [0, 0.72 * s, -1.4], [0, 0.5 * s, -1.75]]), 32, 0.1, 14); g.scale(2.1, 1, 1); add(g, vinyl('#F0566A', { cut, double: true, rough: 0.5 }), 'muscles'); }
    // свет: тюльпан снаружи и его перевёрнутая картинка на сетчатке
    const pic = paint(128, 128, c => { c.lineJoin = 'round'; c.lineWidth = 7; c.strokeStyle = '#17171F'; c.beginPath(); c.moveTo(64, 74); c.lineTo(64, 118); c.stroke(); c.strokeStyle = '#17A34A'; c.lineWidth = 9; c.beginPath(); c.moveTo(64, 112); c.quadraticCurveTo(88, 104, 92, 82); c.stroke(); c.fillStyle = '#FF3B5C'; c.strokeStyle = '#17171F'; c.lineWidth = 6; c.beginPath(); c.moveTo(34, 18); c.lineTo(50, 36); c.lineTo(64, 12); c.lineTo(78, 36); c.lineTo(94, 18); c.quadraticCurveTo(100, 76, 64, 78); c.quadraticCurveTo(28, 76, 34, 18); c.fill(); c.stroke(); });
    const sign = (h, z, x, flip) => { const m = add(new THREE.PlaneGeometry(h, h), vinyl('#FFFFFF', { map: pic, transparent: true, double: true, depthWrite: false, env: 0.9, rim: 0 }), 'light', group); m.rotation.y = PI / 2; if (flip) m.rotation.x = PI; m.position.set(x, 0, z); m.renderOrder = 6; return m; };
    const optics = [sign(0.86, 2.05, 0.02), sign(0.36, -0.83, 0.03, true)];
    const beam = (a, b, color) => { const d = V(...b).sub(V(...a)), g = new THREE.CylinderGeometry(0.014, 0.014, d.length(), 8), m = add(g, vinyl(color, { rim: 0.6 }), 'light', group); m.position.copy(V(...a).addScaledVector(d, 0.5)); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); m.userData.shadow = false; return m; };
    for (const [y, color] of [[0.36, '#FF4766'], [-0.36, '#17A34A']]) optics.push(beam([0.05, y, 1.95], [0.05, 0, 0.68], color), beam([0.05, 0, 0.68], [0.05, -y * 0.42, -0.86], color));
    let light = 0.5, now = 0.5, gx = 0, gy = 0, side = 0;
    const V1 = [0, 0, 0.9], inView = { open: 1, yaw: -1.3, pitch: 0.1 };
    return {
      group, alias: { ciliary: 'lens' },
      parts: {
        cornea: { name: 'Роговица', at: [0, 0.2, 1.25], zoom: 1.7, yaw: -0.75, pitch: 0.05, open: 0, pull: 0.85 },
        iris: { name: 'Радужка', at: [0.36, 0.24, 0.97], zoom: 2, open: 0, pull: 0.4 },
        pupil: { name: 'Зрачок', at: [0, 0, 0.9], zoom: 2, open: 0, pull: 0.4 },
        sclera: { name: 'Белок глаза', at: [0.95, 0.35, 0.45], zoom: 1.4, open: 0, yaw: -0.5 },
        lens: { name: 'Хрусталик', at: [0.1, 0.12, 0.68], zoom: 1.7, ...inView },
        retina: { name: 'Сетчатка', at: [0, 0.62, -0.76], zoom: 1.5, ...inView, with: ['light'] },
        nerve: { name: 'Зрительный нерв', at: [0.1, -0.4, -1.66], zoom: 1.35, ...inView, pull: 0.6 },
        muscles: { name: 'Мышцы глаза', at: [0.1, 1.14, -0.5], zoom: 1.2, yaw: -1.2, pitch: 0.25, open: 0 },
        light: { name: 'Лучи света', at: [0.05, 0.42, 2.05], look: [0, 0, 0.12], pull: 1, zoom: 0.74, ...inView, with: '*' }
      },
      opened: { yaw: -1.3, pitch: 0.1, at: [0, 0, 0.3], zoom: 0.8 },
      set(k, v) { if (k === 'light') light = clamp(v); }, get: k => k === 'light' ? light : undefined,
      update({ t, dt, open, calm, gaze, home, focus }) {
        now = lerp(now, light, 1 - exp(-dt * 4)); const wob = calm ? 0 : 0.006 * sin(t * 2.1) + 0.004 * sin(t * 3.7), r = lerp(0.4, 0.12, now) + wob; shapeIris(r); dark.scale.setScalar((r + 0.05) / 0.5);
        cut.value = open < 0.01 ? 2 : lerp(1.3, 0.0, ease(clamp(open * 1.05)));
        const free = clamp(1 - open * 3) * (focus ? 0 : 1), auto = calm ? { x: 0, y: 0 } : { x: 0.55 * sin(t * 0.5) * (sin(t * 0.23) > 0 ? 1 : 0.3), y: 0.25 * sin(t * 0.37) }, g = gaze || auto;
        gx = lerp(gx, g.x * 0.5 * free, 1 - exp(-dt * 6)); gy = lerp(gy, g.y * 0.38 * free, 1 - exp(-dt * 6)); look.rotation.set(gy, gx, 0);
        for (const o of optics) { o.userData.fade = clamp(open * 3 - 2); o.visible = open > 0.67; }
      }
    };
  }
};

/* ---------- клетка: животного и растения ---------- */
const cell = {
  name: 'Клетка', bg: '#BBA8FF', homeOpen: 1, radius: 1.5, floor: 1.0, view: { yaw: -0.3, pitch: 0.24 },
  async make({ vinyl, baked, small }) {
    const group = new THREE.Group(), kinds = {};
    const build = async (name, spots, lidUp) => {
      const pieces = await baked(name, { key: 'cell' }), root = new THREE.Group(), lid = new THREE.Group(); lid.add(pieces.front); root.add(pieces.back, lid);
      const mitos = spots.map(([x, y, a, s = 1], i) => { const g = new THREE.Group(); for (const c of pieces.mito.children) { const m = new THREE.Mesh(c.geometry, vinyl('#ffffff', { vertexColors: true })); m.castShadow = m.receiveShadow = true; m.userData.part = 'mito'; g.add(m); } g.position.set(x, y, 0.02); g.rotation.z = a; g.scale.setScalar(s); g.userData = { x, y, a, i }; root.add(g); return g; });
      group.add(root); return { root, lid, mitos, lidUp };
    };
    [kinds.animal, kinds.plant] = await Promise.all([build('cell', [[0.6, 0.72, -0.6, 1.05], [-0.02, -0.82, 0.25, 1.1], [0.96, 0.33, 1.15, 0.85], [-0.62, -0.82, -0.7, 0.8]], 1), build('plantcell', [[-1.0, -0.06, 1.35, 0.8], [0.1, 0.45, 0.2, 0.0001]], 1)]);
    // рибосомы — точки на складках ЭПС и в цитоплазме; пузырьки едут от аппарата Гольджи к оболочке
    const dot = new THREE.SphereGeometry(1, 10, 8), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), p = V();
    const ribs = new THREE.InstancedMesh(dot, vinyl('#3B2A8C', { key: 'rib' }), 120); ribs.userData.part = 'ribosome'; ribs.castShadow = false; ribs.userData.shadow = false; ribs.frustumCulled = false; kinds.animal.root.add(ribs);
    for (let i = 0; i < 120; i++) { const k = i % 3, a = -2.45 + 0.1 * k + (((i * 0.618) % 1) - 0.5) * 1.75, r = 0.575 + 0.1 * k + 0.022 * sin(6 * a + k * 1.3), free = i > 98; free ? p.set(0.15 + 0.7 * cos(i * 2.4) * 0.9, 0.05 + 0.75 * sin(i * 2.4), -0.05) : p.set(-0.24 + cos(a) * r, 0.2 + sin(a) * r, 0.19 + 0.008 * (i % 2)); ribs.setMatrixAt(i, M.compose(p, Q, V(1, 1, 1).multiplyScalar(0.02))); }
    const sacs = new THREE.InstancedMesh(dot, vinyl('#FFC928', { key: 'sac', rim: 0.6 }), 9); sacs.userData.part = 'golgi'; sacs.frustumCulled = false; kinds.animal.root.add(sacs);
    let plant = 0;
    const m = {
      group, alias: {},
      parts: {
        membrane: { name: 'Мембрана', at: [0.86, 0.92, 0.0], zoom: 1.7, open: 1, yaw: -0.2, with: ['skin'] },
        cytoplasm: { name: 'Цитоплазма', at: [0.24, -0.45, -0.05], zoom: 1.2, open: 1 },
        nucleus: { name: 'Ядро', at: [-0.36, 0.36, 0.4], zoom: 1.75, open: 1, yaw: -0.35, with: ['nucleolus'] },
        nucleolus: { name: 'Ядрышко', at: [-0.09, 0.15, 0.2], zoom: 2.3, open: 1, yaw: -0.35, with: ['nucleus'] },
        mito: { name: 'Митохондрия', at: [0.0, -0.82, 0.08], zoom: 2.3, open: 1, set: { plant: 0 } },
        er: { name: 'Эндоплазматическая сеть', at: [-0.72, -0.28, 0.2], zoom: 1.8, open: 1, set: { plant: 0 }, with: ['ribosome'] },
        ribosome: { name: 'Рибосомы', at: [-0.62, -0.42, 0.21], zoom: 2.6, open: 1, set: { plant: 0 } },
        golgi: { name: 'Аппарат Гольджи', at: [0.62, -0.4, 0.18], zoom: 1.9, open: 1, set: { plant: 0 } },
        lysosome: { name: 'Лизосома', at: [0.12, 0.98, 0.16], zoom: 2.1, open: 1, set: { plant: 0 } },
        wall: { name: 'Клеточная стенка', at: [1.28, 0.6, 0.0], zoom: 1.4, open: 1, set: { plant: 1 } },
        chloroplast: { name: 'Хлоропласт', at: [-0.12, 0.68, 0.12], zoom: 2, open: 1, set: { plant: 1 } },
        vacuole: { name: 'Вакуоль', at: [0.3, 0.0, 0.26], zoom: 1.5, open: 1, set: { plant: 1 } }
      },
      set(k, v) { if (k !== 'plant') return; plant = v ? 1 : 0; const P = m.parts; P.membrane.at = plant ? [1.2, -0.5, -0.02] : [0.86, 0.92, 0.0]; P.cytoplasm.at = plant ? [-0.42, 0.06, -0.05] : [0.24, -0.45, -0.05]; P.nucleus.at = plant ? [-0.88, 0.5, 0.28] : [-0.36, 0.36, 0.4]; P.nucleolus.at = plant ? [-0.68, 0.37, 0.14] : [-0.09, 0.15, 0.2]; },
      get: k => k === 'plant' ? plant : undefined, reset() { m.set('plant', 0); },
      update({ t, dt, open, calm }) {
        for (const [k, on] of [['animal', !plant], ['plant', plant]]) { const K = kinds[k]; K.now = lerp(K.now ?? (on ? 1 : 0), on ? 1 : 0, 1 - exp(-dt * 7)); K.root.visible = K.now > 0.03; K.root.scale.setScalar(0.6 + 0.4 * K.now); if (!K.root.visible) continue;
          K.root.traverse(o => { if (o.material) o.userData.fade = clamp(K.now * 1.5 - 0.4); });
          K.lid.position.set(0.25 * open, 0.75 * open, 1.5 * open); K.lid.rotation.x = -0.9 * open; K.lid.visible = open < 0.8; K.lid.traverse(o => { if (o.material) o.userData.fade *= clamp(1.35 - open * 1.75); });
          if (!calm) { const w = 0.012 * sin(t * 1.3); K.root.scale.x *= 1 + w; K.root.scale.y *= 1 - w; for (const g of K.mitos) { const u = g.userData; g.position.set(u.x + 0.02 * sin(t * 0.7 + u.i * 2), u.y + 0.02 * cos(t * 0.6 + u.i), 0.02 + 0.012 * sin(t * 0.9 + u.i)); g.rotation.z = u.a + 0.08 * sin(t * 0.5 + u.i * 1.7); } } }
        for (let i = 0; i < 9; i++) { const u = calm ? i / 9 : (i / 9 + t * 0.06) % 1, a = -0.95 + 0.9 * ((i * 0.37) % 1); p.set(lerp(0.78, 1.13 * cos(a), u), lerp(-0.4, 1.13 * sin(a), u), 0.05 + 0.08 * sin(u * PI)); sacs.setMatrixAt(i, M.compose(p, Q, V(1, 1, 1).multiplyScalar(0.05 * min(1, u * 7, (1 - u) * 7)))); } sacs.instanceMatrix.needsUpdate = true;
      }
    };
    return m;
  }
};

/* ---------- тюльпан: растёт из луковицы ---------- */
const tulip = {
  name: 'Тюльпан', bg: '#74E3B5', radius: 1.72, floor: 1.0, blob: 1, view: { yaw: -0.18, pitch: 0.12 },
  async make({ vinyl, small }) {
    const { RoundedBoxGeometry } = await import('three/addons/geometries/RoundedBoxGeometry.js');
    const group = new THREE.Group(), top = new THREE.Group(); group.add(top);
    const add = (geo, mat, part, parent = group) => { const m = new THREE.Mesh(geo, mat); m.userData.part = part; m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
    // земля в разрезе
    const F = 0.42, soilTex = paint(512, 256, (c, w, h) => { c.fillStyle = '#8A5236'; c.fillRect(0, 0, w, h); for (let i = 0; i < 420; i++) { c.fillStyle = ['#6E3D27', '#A66B48', '#5E3220', '#B97F58'][i % 4]; c.globalAlpha = 0.55; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 2 + Math.random() * 7, 2 + Math.random() * 5, Math.random() * 3, 0, 7); c.fill(); } });
    const soil = add(new RoundedBoxGeometry(2.1, 0.92, 1.0, 5, 0.13), vinyl('#FFFFFF', { map: soilTex, rough: 0.85, coat: 0.12 }), 'soil'); soil.position.set(0, -1.16, F - 0.5);
    const lawn = add(new RoundedBoxGeometry(2.16, 0.17, 1.06, 5, 0.08), vinyl('#3FBF5B', { rough: 0.7, coat: 0.2 }), 'soil'); lawn.position.set(0, -0.7, F - 0.5);
    const tuft = new THREE.ConeGeometry(0.022, 0.17, 5); tuft.translate(0, 0.08, 0); const grass = new THREE.InstancedMesh(tuft, vinyl('#2FA64B', { key: 'grass', rough: 0.7 }), 70); grass.userData.part = 'soil'; group.add(grass);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), p = V(), one = V(1, 1, 1);
    for (let i = 0; i < 70; i++) { const x = ((i * 0.618) % 1 - 0.5) * 1.95, z = F - 0.5 + ((i * 0.381) % 1 - 0.5) * 0.86; grass.setMatrixAt(i, M.compose(p.set(x, -0.63, z), Q.setFromEuler(E.set(((i * 7) % 5 - 2) * 0.12, 0, ((i * 3) % 5 - 2) * 0.12)), V(1, 0.7 + ((i * 5) % 7) / 8, 1))); }
    // луковица и корни у передней стенки
    const skin = paint(256, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#FFE9C2'); g.addColorStop(0.35, '#E59A4C'); g.addColorStop(1, '#B4602B'); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { c.strokeStyle = `rgba(110,52,20,${Math.random() * 0.4})`; c.lineWidth = 1 + Math.random() * 2; const x = Math.random() * w; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } });
    const bulbY = -1.1, bulb = add(new THREE.LatheGeometry([[0, -0.24], [0.1, -0.235], [0.2, -0.16], [0.255, -0.03], [0.23, 0.1], [0.14, 0.22], [0.07, 0.31], [0.05, 0.38]].map(q => new THREE.Vector2(...q)), 36), vinyl('#FFFFFF', { map: skin, rough: 0.4 }), 'bulb'); bulb.position.set(0, bulbY, F);
    const rootPaths = Array.from({ length: 9 }, (_, i) => { const a = (i - 4) / 4; return path([[a * 0.1, bulbY - 0.2, F + 0.01], [a * 0.3, bulbY - 0.28 - 0.03 * (i % 3), F + 0.05], [a * 0.62, bulbY - 0.33 - 0.05 * (i % 2), F + 0.035], [a * 0.92, bulbY - 0.3 - 0.09 * ((i * 2) % 3), F + 0.02]]); });
    const roots = rootPaths.map((r, i) => add(new THREE.TubeGeometry(r, 20, 0.021, 8), vinyl('#FFF1D6', { rough: 0.5 }), 'roots'));
    // стебель, листья, цветок — считаются заново при росте
    const base = [0, bulbY + 0.32, F], stemPts = g => [base, [0.0, -0.45, F - 0.03], [0.03, lerp(-0.4, 0.05, g), F - 0.1], [0.0, lerp(-0.35, 0.5, g), F - 0.22]].map(q => V(...q));
    const stem = add(new THREE.BufferGeometry(), vinyl('#36B04E', { rough: 0.45 }), 'stem', top);
    const sheet = (nu, nv) => { const g = new THREE.PlaneGeometry(1, 1, nu, nv); g.userData.uv = g.attributes.uv; return g; };
    const bend = (g, f) => { const pos = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < pos.count; i++) { const q = f(uv.getX(i) * 2 - 1, uv.getY(i)); pos.setXYZ(i, q[0], q[1], q[2]); } pos.needsUpdate = true; g.computeVertexNormals(); };
    const leafTex = paint(128, 256, (c, w, h) => { c.fillStyle = '#4CC463'; c.fillRect(0, 0, w, h); for (let i = -9; i <= 9; i++) { c.strokeStyle = i % 2 ? 'rgba(20,110,50,.45)' : 'rgba(170,240,160,.5)'; c.lineWidth = i ? 2 : 6; c.beginPath(); c.moveTo(w / 2 + i * 7, h); c.quadraticCurveTo(w / 2 + i * 8, h / 2, w / 2 + i * 2, 0); c.stroke(); } });
    const leaves = [[0.35, 1.25, 0.2, 1.0], [2.75, 1.1, 0.18, 0.85], [-1.45, 0.85, 0.16, 1.15]].map(([a, L, w, lean]) => ({ a, L, w, lean, mesh: add(sheet(8, 26), vinyl('#FFFFFF', { map: leafTex, double: true, rough: 0.45 }), 'leaf', top) }));
    const petalTex = paint(256, 256, (c, w, h) => { const g = c.createLinearGradient(0, h, 0, 0); g.addColorStop(0, '#FFD23F'); g.addColorStop(0.16, '#FF8A2B'); g.addColorStop(0.4, '#FF3A3D'); g.addColorStop(1, '#F01F4F'); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const x = Math.random() * w; c.strokeStyle = Math.random() < 0.5 ? 'rgba(255,190,150,.22)' : 'rgba(150,0,40,.2)'; c.lineWidth = 1 + Math.random() * 2; c.beginPath(); c.moveTo(lerp(w / 2, x, 0.5), h); c.quadraticCurveTo(x, h * 0.5, lerp(w / 2, x, 0.8), 0); c.stroke(); } });
    const head = new THREE.Group(); top.add(head);
    const petals = Array.from({ length: 6 }, (_, i) => ({ i, a: i * PI / 3 + (i % 2) * 0.02, inner: i % 2, mesh: add(sheet(10, 22), vinyl('#FFFFFF', { map: petalTex, double: true, rough: 0.38, rim: 0.5 }), 'petal', head) }));
    const pistil = add(new THREE.CylinderGeometry(0.06, 0.075, 0.34, 18), vinyl('#9BE36B', {}), 'pistil', head); pistil.position.y = 0.2;
    for (let i = 0; i < 3; i++) { const s = add(new THREE.SphereGeometry(0.06, 16, 12), vinyl('#FFE06B', {}), 'pistil', head); s.position.set(cos(i * 2.09) * 0.05, 0.39, sin(i * 2.09) * 0.05); }
    const stamens = Array.from({ length: 6 }, (_, i) => { const g = new THREE.Group(), a = i * PI / 3 + PI / 6, f = add(new THREE.CylinderGeometry(0.014, 0.018, 0.26, 8), vinyl('#FFD23F', {}), 'stamen', g), h = add(new THREE.CapsuleGeometry(0.03, 0.12, 6, 12), vinyl('#4A2147', {}), 'stamen', g); f.position.y = 0.13; h.position.y = 0.32; g.position.set(cos(a) * 0.07, 0.03, sin(a) * 0.07); g.rotation.set(sin(a) * 0.42, 0, -cos(a) * 0.42); head.add(g); return g; });
    const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), vinyl('#2E8BFF', { key: 'drop', rough: 0.12, rim: 0.9 }), 36); drops.userData.part = 'water'; drops.userData.shadow = false; drops.frustumCulled = false; group.add(drops);
    let grow = 1, now = 1, done = -1, doneBloom = -1, curveNow = null;
    function rebuild(g, bloom) {
      const s = clamp((g - 0.12) / 0.6), stemG = ease(s); curveNow = new THREE.CatmullRomCurve3(stemPts(stemG)); stem.geometry.dispose(); stem.geometry = new THREE.TubeGeometry(curveNow, 40, 0.028 + 0.022 * stemG, 14); stem.visible = g > 0.05;
      const lg = ease(clamp((g - 0.1) / 0.55));
      for (const l of leaves) { l.mesh.visible = lg > 0.03; const L = l.L * (0.12 + 0.88 * lg), W = l.w * (0.3 + 0.7 * lg), ca = cos(l.a), sa = sin(l.a), y0 = -0.62;
        bend(l.mesh.geometry, (u, v) => { const lean = l.lean * lg * (0.12 + 0.95 * v * v), r = 0.045 + sin(lean) * L * v * 0.62, y = y0 + L * v * (1 - 0.32 * lean * v), w = W * sin(PI * (0.1 + 0.9 * v) ** 0.8) * (1 - 0.15 * v), k = (1 - v * 0.7) * W * 0.75 * u * u; return [ca * (r - 0.0 + k) - sa * u * w, y, F - 0.08 + sa * (r + k) + ca * u * w]; }); }
      const f = ease(clamp((g - 0.42) / 0.4)), green = 1 - clamp((g - 0.62) / 0.2); head.visible = f > 0.02; head.position.copy(curveNow.getPoint(1)); head.scale.setScalar(max(0.01, f * 1.3));
      const tan = curveNow.getTangent(1); head.quaternion.setFromUnitVectors(V(0, 1, 0), tan);
      for (const t of petals) {
        const H = t.inner ? 0.8 : 0.84, ca = cos(t.a), sa = sin(t.a), n = 24, prof = [[0.02, 0]]; let r = 0.02, y = 0;
        for (let i = 1; i <= n; i++) { const v = i / n, shut = lerp(1.42, -0.42, Math.pow(v, 0.55)), wide = lerp(1.5, v > 0.75 ? 1.2 : 0.85, v), al = lerp(shut, wide, bloom); r += sin(al) * H / n; y += cos(al) * H / n; prof.push([max(0.012, r), y]); }
        bend(t.mesh.geometry, (u, v) => { const q = v * n, i = min(n - 1, floor(q)), rr = lerp(prof[i][0], prof[i + 1][0], q - i) + (t.inner ? 0 : 0.012), yy = lerp(prof[i][1], prof[i + 1][1], q - i), w = 0.31 * Math.pow(sin(PI * Math.pow(0.06 + 0.94 * v, 0.72)), 0.62) * (v > 0.85 ? 1 - (v - 0.85) * 1.2 : 1), k = clamp(w / max(rr, 0.12), 0, 1.25), a = t.a + u * k * 0.98, R = rr + 0.02 * bloom * u * u; return [cos(a) * R, yy - 0.05 * u * u * v, sin(a) * R]; });
        t.mesh.material.color.set('#FFFFFF').lerp(new THREE.Color('#5FD45F'), green);
      }
      const inside = f > 0.5 && bloom > 0.12; pistil.visible = inside; for (const s of stamens) s.visible = inside; head.children.forEach(o => { if (o.userData.part === 'pistil') o.visible = inside; });
      const rg = ease(clamp(g / 0.25)); roots.forEach(m => { m.geometry.setDrawRange(0, floor(m.geometry.index.count * max(0.06, rg) / 48) * 48); });
    }
    return {
      group,
      parts: {
        soil: { name: 'Почва', at: [0.8, -1.2, F + 0.02], zoom: 1.5 },
        roots: { name: 'Корни', at: [-0.5, -1.42, F + 0.05], look: [0, -1.4, F], zoom: 1.9, with: ['water'], set: { grow: 1 } },
        bulb: { name: 'Луковица', at: [0.12, -1.05, F + 0.2], look: [0, -1.05, F], zoom: 2, pull: 0.9 },
        stem: { name: 'Стебель', at: [0.05, 0.1, F - 0.05], zoom: 1.4, with: ['water'], set: { grow: 1 } },
        leaf: { name: 'Лист', at: [0.62, 0.05, F + 0.12], zoom: 1.4, set: { grow: 1 } },
        petal: { name: 'Лепестки', at: [0.24, 1.0, F + 0.05], look: [0, 1.0, 0], zoom: 1.7, open: 0, pull: 0.9, set: { grow: 1 } },
        stamen: { name: 'Тычинки', at: [0.2, 0.98, F - 0.05], look: [0, 0.95, 0.1], zoom: 2.1, open: 1, pitch: 0.75, pull: 0.95, with: ['petal', 'pistil'], set: { grow: 1 } },
        pistil: { name: 'Пестик', at: [0, 1.04, F - 0.12], look: [0, 0.95, 0.1], zoom: 2.1, open: 1, pitch: 0.75, pull: 0.95, with: ['petal', 'stamen'], set: { grow: 1 } },
        water: { name: 'Вода', at: [0.06, -0.3, F + 0.02], zoom: 1.1, with: ['roots', 'stem', 'bulb'], set: { grow: 1 } }
      },
      set(k, v) { if (k === 'grow') grow = clamp(v); if (k === 'growNow') now = grow = clamp(v); }, get: k => k === 'grow' ? grow : undefined, reset() { grow = 1; },
      update({ t, dt, open, calm }) {
        now = lerp(now, grow, 1 - exp(-dt * 2.6)); const bloom = clamp(ease(clamp((now - 0.8) / 0.2)) * (0.2 + (calm ? 0 : 0.03 * sin(t * 0.8))) + 0.62 * open * (now > 0.8 ? 1 : 0));
        if (Math.abs(now - done) > 0.0015 || Math.abs(bloom - doneBloom) > 0.004) { rebuild(now, bloom); done = now; doneBloom = bloom; }
        const sway = calm ? 0 : 0.028 * sin(t * 0.9) + 0.012 * sin(t * 2.1); top.rotation.z = sway; top.position.x = -sway * 0.6;
        for (let i = 0; i < 36; i++) { const s = (i * 0.618 + t * 0.09) % 1, path = rootPaths[i % 9], half = 0.45; if (s < half) path.getPoint(1 - s / half, p), p.z += 0.03; else { const k = (s - half) / (1 - half); curveNow.getPoint(k * min(1, 0.98), p); p.z += 0.055; p.x += 0.018 * sin(i * 3); } const vis = now > 0.18 && !(calm && i % 2); drops.setMatrixAt(i, M.compose(p, Q.identity(), V(1, 1, 1).multiplyScalar(vis ? 0.026 * min(1, s * 10, (1 - s) * 10, 0.35 + Math.abs(s - half) * 8) : 0.0001))); }
        drops.instanceMatrix.needsUpdate = true;
      }
    };
  }
};

// Порядок — как у микроскопа: от того, что видно глазом, до клетки
export const MODELS = { tulip, lungs, heart, eye, cell };
