// Сцена с живыми 3D-моделями: одна на весь сайт, лежит под страницей.
//   const stage = await createStage(canvas);
//   stage.frame(element)      — где на экране должна стоять модель
//   stage.show('heart')       — нырнуть к другой модели (как ручка увеличения у микроскопа)
//   stage.focus('aorta')      — подлететь к части, остальное приглушить; focus(null) — вернуться
//   stage.pick = part => …    — что делать, когда ребёнок нажал на часть модели
import * as THREE from 'three';
import { MODELS } from './models.js';

const FOV = 28, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/* ---------- материал «виниловая модель»: блеск, мягкий светящийся край, растворение и приглушение частей ---------- */
export function vinyl(color, o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: o.rough ?? 0.42, metalness: 0, clearcoat: o.coat ?? 0.55, clearcoatRoughness: o.coatRough ?? 0.28,
    vertexColors: !!o.vertexColors, side: o.double ? THREE.DoubleSide : THREE.FrontSide, map: o.map || null, transparent: !!o.transparent, opacity: o.opacity ?? 1, depthWrite: o.depthWrite ?? true });
  m.envMapIntensity = o.env ?? 0.62; m.userData.cut = o.cut;
  const u = m.userData.u = { uFade: { value: 1 }, uDim: { value: 0 }, uGlow: { value: 0 }, uDimColor: { value: new THREE.Color('#ffffff') }, uRim: { value: o.rim ?? 0.35 }, ...(o.uniforms || {}) };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    if (o.vertex) s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${o.head || ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vertex}`);
    if (o.cut) {   // o.cut = { value: x } — всё, что правее плоскости x, срезано
      s.uniforms.uCut = o.cut;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCutX;').replace('#include <project_vertex>', '#include <project_vertex>\nvCutX = transformed.x;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCutX; uniform float uCut;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vCutX > uCut) discard;');
    }
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFade, uDim, uGlow, uRim; uniform vec3 uDimColor;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (uFade < 0.995 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uFade) discard;`)
      .replace('#include <opaque_fragment>', `
        float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);
        outgoingLight += diffuseColor.rgb * (rimF * uRim + uGlow);
        float luma = dot(outgoingLight, vec3(0.3, 0.55, 0.15));
        outgoingLight = mix(outgoingLight, uDimColor * (0.55 + 0.6 * luma), uDim);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `vinyl${o.key || ''}${o.cut ? '-cut' : ''}`;
  return m;
}

/* ---------- файл модели: см. models/sdf.mjs, save() ---------- */
const cache = new Map();
export function loadBin(name) {
  if (!cache.has(name)) cache.set(name, fetch(`/models/${name}.bin`).then(r => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); }).then(buf => {
    const len = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))), o = 4 + len;
    const list = head.chunks.map(c => {
      const g = new THREE.BufferGeometry(), q = new Int16Array(buf, o + c.pos, c.n * 3), pos = new Float32Array(c.n * 3), w = new Float32Array(c.n);
      for (let i = 0; i < pos.length; i++) pos[i] = q[i] / 32767 * head.scale;
      const rgbw = new Uint8Array(buf, o + c.col, c.n * 4), col = new Float32Array(c.n * 3), k = new THREE.Color();
      for (let i = 0; i < c.n; i++) { k.setRGB(rgbw[i * 4] / 255, rgbw[i * 4 + 1] / 255, rgbw[i * 4 + 2] / 255, THREE.SRGBColorSpace); col.set([k.r, k.g, k.b], i * 3); w[i] = rgbw[i * 4 + 3] / 255; }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, o + c.nor, c.n * 3), 3, true));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setAttribute('aW', new THREE.BufferAttribute(w, 1));
      g.setIndex(new THREE.BufferAttribute(c.wide ? new Uint32Array(buf, o + c.idx, c.t) : new Uint16Array(buf, o + c.idx, c.t), 1));
      return { piece: c.piece, part: c.part, geometry: g };
    });
    list.meta = head.meta; return list;
  }));
  return cache.get(name);
}
export async function baked(name, opts = {}) {
  const pieces = {}, list = await loadBin(name); if (list.meta) pieces.meta = list.meta;
  for (const c of list) {
    const mesh = new THREE.Mesh(c.geometry, vinyl('#ffffff', { vertexColors: true, ...opts }));
    mesh.castShadow = mesh.receiveShadow = true; mesh.userData.part = c.part;
    (pieces[c.piece] ||= new THREE.Group()).add(mesh);
  }
  return pieces;
}
export const tint = (group, uniform, value) => group.traverse(m => { if (m.material?.userData.u) m.material.userData.u[uniform].value = value; });

/* ---------- студийный свет: мягкие панели и отсвет цвета фона ---------- */
function studio(renderer, bg) {
  const s = new THREE.Scene(), add = (geo, color, k, p, look) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...p); if (look) m.lookAt(0, 0, 0); s.add(m); };
  add(new THREE.SphereGeometry(20, 32, 16), new THREE.Color(bg).lerp(new THREE.Color('#ffffff'), 0.55), 0.8, [0, 0, 0]);
  add(new THREE.PlaneGeometry(12, 7), '#ffffff', 9, [-4, 11, 7], true);
  add(new THREE.PlaneGeometry(4, 12), '#ffffff', 6, [12, 3, 4], true);
  add(new THREE.PlaneGeometry(5, 9), '#ffffff', 3, [-13, 1, -2], true);
  add(new THREE.CircleGeometry(9, 32), bg, 0.45, [0, -9, 0], true);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.03).texture; p.dispose(); return t;
}

export async function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  const small = Math.min(innerWidth, innerHeight) < 600;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.75 : 2));
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 200);
  const key = new THREE.DirectionalLight('#fff6ea', 2.5); key.position.set(-3.2, 5, 5.5); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 16 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.022; key.shadow.radius = 5;
  scene.add(key);
  const back = new THREE.DirectionalLight('#ffffff', 1.1); back.position.set(4, 2, -5); scene.add(back);

  // мягкая тень-пятно под моделью
  const sc = document.createElement('canvas'); sc.width = sc.height = 128; const sg = sc.getContext('2d'), gr = sg.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(23,23,31,.42)'); gr.addColorStop(0.5, 'rgba(23,23,31,.16)'); gr.addColorStop(1, 'rgba(23,23,31,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 128, 128);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, toneMapped: false }));
  blob.rotation.x = -Math.PI / 2; blob.renderOrder = -1; scene.add(blob);

  const S = { id: null, model: null, from: null, dive: 1, dir: 1, rect: null, frameEl: null, focus: null, calm: false, open: 0, openTo: 0, t: 0, pointer: { x: 0, y: 0, on: false },
    yaw: 0, pitch: 0, yawTo: 0, pitchTo: 0, spinYaw: 0, spinPitch: 0, vy: 0, vp: 0, zoom: 1, zoomTo: 1, userZoom: 1, at: new THREE.Vector3(), atTo: new THREE.Vector3(), wake: 0, paused: false };
  const models = new Map(), envs = new Map();

  async function load(id) {
    if (!models.has(id)) models.set(id, (async () => {
      const def = MODELS[id], m = await def.make({ THREE, vinyl, baked, tint, small });
      m.id = id; m.def = def; m.root = new THREE.Group(); m.root.add(m.group); m.root.visible = false; scene.add(m.root);
      m.mats = []; m.group.traverse(o => { if (o.material?.userData.u) { m.mats.push(o.material); o.material.userData.u.uDimColor.value.set(def.bg); o.userData.fade ??= 1; } });
      return m;
    })());
    return models.get(id);
  }

  function rectNow() {
    const el = S.frameEl; if (!el || !el.isConnected) return S.rect || { x: 0, y: 0, w: innerWidth, h: innerHeight };
    const r = el.getBoundingClientRect(); return S.rect = { x: r.left, y: r.top + (S.pin ? scrollY : 0), w: r.width, h: r.height };
  }
  function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();

  /* ---------- вращение пальцем, щипок, нажатие на часть ---------- */
  const ray = new THREE.Raycaster(), touches = new Map(); let moved = 0, pinch = 0;
  function hit(x, y) {
    if (!S.model) return null;
    ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
    const list = []; S.model.group.traverseVisible(o => { if (o.isMesh && o.userData.part && (o.userData.fadeNow ?? 1) > 0.5) list.push(o); });
    // срезанная половина не нарисована — нажатие проходит сквозь неё
    const h = ray.intersectObjects(list, false).find(k => { const c = k.object.material.userData.cut; return !c || k.object.worldToLocal(k.point.clone()).x <= c.value; }); return h ? S.model.alias?.[h.object.userData.part] || h.object.userData.part : null;
  }
  function attach(el) {
    el.addEventListener('pointerdown', e => { touches.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; el.setPointerCapture?.(e.pointerId); S.wake = 3; });
    el.addEventListener('pointermove', e => {
      S.pointer.x = e.clientX; S.pointer.y = e.clientY; S.pointer.on = true;
      const p = touches.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse' && S.pick) el.style.cursor = hit(e.clientX, e.clientY) ? 'pointer' : 'grab'; return; }
      const dx = e.clientX - p[0], dy = e.clientY - p[1]; touches.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
      if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) S.userZoom = clamp(S.userZoom * d / pinch, 0.8, 2.6); pinch = d; return; }
      S.spinYaw += dx * 0.008; S.spinPitch = clamp(S.spinPitch + dy * 0.005, -0.9, 0.9); S.vy = dx * 0.008 * 40; S.wake = 3;
    });
    const up = e => { const was = touches.delete(e.pointerId); pinch = 0; if (was && e.type === 'pointerup' && moved < 8 && S.pick) S.pick(hit(e.clientX, e.clientY), e.clientX, e.clientY); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', () => { S.pointer.on = false; });
  }

  /* ---------- кадр ---------- */
  const v3 = new THREE.Vector3(), q = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'XYZ');
  function pose(m, scale, fade, target) {
    m.root.visible = fade > 0.01; if (!m.root.visible) return;
    m.root.scale.setScalar(scale); m.root.quaternion.copy(q);
    m.root.position.copy(target).applyQuaternion(q).multiplyScalar(-scale);
    m.group.traverse(o => { const u = o.material?.userData.u; if (!u) return; const f = fade * o.userData.fade; o.userData.fadeNow = f; u.uFade.value = f; o.castShadow = o.userData.shadow !== false && f > 0.6; });
  }
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (document.hidden || S.paused) return;
    if (S.over) return S.over(dt);   // экран занят полётом внутри сердца, см. ride.js
    if (!S.model) return;
    S.t += dt;
    const m = S.model, W = innerWidth, H = innerHeight, r = rectNow();
    // подъезд камеры
    const k = S.calm ? 60 : 4.2;
    S.yaw = damp(S.yaw, S.yawTo, k, dt); S.pitch = damp(S.pitch, S.pitchTo, k, dt); S.zoom = damp(S.zoom, S.zoomTo * S.userZoom, k, dt); S.at.lerp(S.atTo, 1 - Math.exp(-k * dt)); S.open = damp(S.open, S.openTo, S.calm ? 60 : 3.2, dt);
    S.wake = Math.max(0, S.wake - dt);
    if (!touches.size) { S.spinYaw += S.vy * dt; S.vy = damp(S.vy, 0, 3.5, dt); if (!S.wake && S.home) { S.spinYaw = damp(S.spinYaw, Math.round(S.spinYaw / (2 * Math.PI)) * 2 * Math.PI, 1.2, dt); S.spinPitch = damp(S.spinPitch, 0, 1.2, dt); } }
    const idle = S.calm ? 0 : Math.sin(S.t * 0.45) * (S.focus ? 0.05 : 0.16);
    eul.set(S.pitch + S.spinPitch, S.yaw + S.spinYaw + idle, 0); q.setFromEuler(eul);
    // камера: модель должна вписаться в отведённое место
    const size = Math.max(60, Math.min(r.w, r.h * (m.def.tall || 1)) * (m.def.fit || 0.86)), dist = (m.def.radius * H) / (size * Math.tan(FOV * Math.PI / 360)) / S.zoom;
    camera.position.set(0, 0, dist); camera.lookAt(0, 0, 0);
    camera.setViewOffset(W, H, W / 2 - (r.x + r.w / 2), H / 2 - (r.y + r.h / 2) + (S.pin ? scrollY : 0), W, H);
    camera.updateMatrixWorld();
    // погружение: старая модель растёт и растворяется, новая вырастает из точки
    S.dive = Math.min(1, S.dive + dt / (S.calm ? 0.01 : 1.15));
    const e = S.dive < 0.5 ? 4 * S.dive ** 3 : 1 - (-2 * S.dive + 2) ** 3 / 2, inn = S.dir > 0;
    if (S.from) {
      pose(S.from, inn ? Math.exp(e * 2.3) : Math.exp(-e * 3), clamp(1 - e * 1.6, 0, 1), S.atFrom);
      if (S.dive >= 1) { S.from.root.visible = false; S.from = null; }
    }
    pose(m, inn ? Math.exp((e - 1) * 3) : Math.exp((1 - e) * 2.3), clamp(e * 1.8 - 0.5, 0, 1), S.at);
    const near = S.dive >= 1 ? 1 : clamp(e * 2 - 1, 0, 1);
    blob.visible = !S.focus && near > 0.02 && m.def.blob !== 0; blob.scale.setScalar(m.def.radius * 2.1 * near); blob.position.set(0, -m.def.radius * (m.def.floor ?? 1.08), 0); blob.material.opacity = near;
    m.update?.({ t: S.t, dt, open: S.open, calm: S.calm, focus: S.focus, home: S.home, gaze: gaze(r), near });
    for (const mat of m.mats) { const u = mat.userData.u; if (u.dimTo !== undefined) u.uDim.value = damp(u.uDim.value, u.dimTo, 6, dt); if (u.glowTo !== undefined) u.uGlow.value = damp(u.uGlow.value, u.glowTo * (S.calm ? 1 : 0.75 + 0.35 * Math.sin(S.t * 4)), 6, dt); }
    renderer.render(scene, camera);
    if (S.onFrame) S.onFrame();
  }
  // куда смотреть глазу: положение указателя относительно модели, −1…1
  function gaze(r) { return S.pointer.on ? { x: clamp((S.pointer.x - (r.x + r.w / 2)) / (r.w / 2), -1, 1), y: clamp((S.pointer.y - (r.y + r.h / 2)) / (r.h / 2), -1, 1) } : null; }

  const api = {
    state: S, attach, load, renderer, studio: bg => studio(renderer, bg),
    defs: MODELS,
    frame(el, pin = false) { S.frameEl = el; S.pin = pin; },
    async show(id, { instant = false, dir } = {}) {
      if (S.id === id) return S.model;
      S.id = id; const m = await load(id); if (S.id !== id) return m;
      if (!envs.has(id)) envs.set(id, studio(renderer, m.def.bg)); scene.environment = envs.get(id);
      if (S.from && S.from !== m) S.from.root.visible = false;
      S.from = instant || !S.model ? null : S.model; if (S.model && !S.from) S.model.root.visible = false; S.atFrom = S.at.clone();
      const order = Object.keys(MODELS), prev = S.model; S.dir = dir ?? (prev && order.indexOf(prev.id) > order.indexOf(id) ? -1 : 1);
      S.model = m; S.dive = instant ? 1 : 0; S.at.set(0, 0, 0); S.spinYaw = S.spinPitch = S.vy = 0; S.userZoom = 1; S.open = 0;
      api.focus(null, true); api.open(0); m.reset?.();
      return m;
    },
    focus(part, now) {
      const m = S.model; if (!m) return; S.focus = part && m.parts[part] ? part : null; const p = S.focus ? m.parts[part] : null, home = m.def.view || {};
      S.yawTo = p?.yaw ?? home.yaw ?? 0; S.pitchTo = p?.pitch ?? home.pitch ?? 0; S.zoomTo = p?.zoom ? (innerWidth < 860 ? 1 + (p.zoom - 1) * 0.7 : p.zoom) : 1; S.userZoom = 1; S.spinYaw = S.spinPitch = S.vy = 0;
      S.atTo.set(...(p ? (p.look || p.at).map(v => v * (p.pull ?? 0.75)) : home.at || [0, 0, 0]));
      if (p && p.open !== undefined) S.openTo = p.open; if (p?.set) for (const [k, v] of Object.entries(p.set)) m.set?.(k, v);
      m.group.traverse(o => { const u = o.material?.userData.u; if (!u) return; const a = m.alias?.[o.userData.part] || o.userData.part, on = !p || a === part || p.with === '*' || p.with?.includes(o.userData.part) || !o.userData.part; u.dimTo = on ? 0 : 0.62; u.glowTo = p && a === part ? 0.16 : 0; });
      if (now) { S.yaw = S.yawTo; S.pitch = S.pitchTo; S.zoom = S.zoomTo; S.at.copy(S.atTo); }
    },
    open(v) { S.openTo = v; },
    set(name, v) { S.model?.set?.(name, v); },
    get(name) { return S.model?.get?.(name); },
    // точка части на экране — для подписи
    where(part) {
      const p = S.model?.parts[part]; if (!p) return null;
      v3.set(...p.at).applyMatrix4(S.model.root.matrixWorld).project(camera);
      return { x: (v3.x + 1) / 2 * innerWidth, y: (1 - v3.y) / 2 * innerHeight, front: v3.z < 1 };
    },
    // попадание с запасом на палец: мелкие части (клапаны) засчитываются, если нажали рядом
    near(part, x, y, r = 26) { for (const k of [0.5, 1]) for (let i = 0; i < 8; i++) if (hit(x + Math.cos(i * 0.785) * r * k, y + Math.sin(i * 0.785) * r * k) === part) return true; return false; },
    calm(on) { S.calm = on; }, pause(on) { S.paused = on; last = performance.now(); },
    set pick(f) { S.pick = f; }, set onFrame(f) { S.onFrame = f; }, set home(v) { S.home = v; }
  };
  requestAnimationFrame(frame);
  return api;
}
