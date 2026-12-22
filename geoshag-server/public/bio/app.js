// Игра БиоШаг: главная → рассмотреть модель → урок → задания → результат.
// Названия событий журнала менять нельзя: по ним панель учителя сопоставляет урок с пульсом.
const root = document.documentElement, body = document.body, app = $('#app'), wait = ms => new Promise(r => setTimeout(r, ms));
const hms = d => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`, ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ic = d => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const UI = { next: ic('<path d="M5 12h14M13 6l6 6-6 6"/>'), back: ic('<path d="M19 12H5M11 6l-6 6 6 6"/>'), close: ic('<path d="M6 6l12 12M18 6L6 18"/>'), say: ic('<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M17 9a4 4 0 0 1 0 6"/>'),
  bulb: ic('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.900c.6.5 1 1.2 1 2.100h5c0-.9.4-1.6 1-2.100A6 6 0 0 0 12 3z"/>'), eye: ic('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>'), easy: ic('<path d="M4 7h16M4 12h11M4 17h7"/>'), fly: ic('<path d="M4 13l16-8-5 15-3.500-6z"/>'.replace('.500', '.5')), heart: ic('<path d="M12 20S4 15 4 9.500A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.500C20 15 12 20 12 20z"/>'),
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--good)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>', no: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--bad)" stroke-width="4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>' };
const PLAIN = ['#BBA8FF', '#7CC4FF', '#74E3B5', '#FF9DC2', '#FFD23F'];

let TOPICS = [], CUSTOM = [], S3 = null, now = null, view = 'home', part = null;
const prefs = { big: false, voice: false, ai: true, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, sound: false, ...store.get('geoshag-prefs', {}) };
const best = store.get('geoshag-best', {});
const st = { code: store.get('geoshag-code', ''), topic: null, card: 0, q: 0, tasks: [], opts: [], tries: 0, first: 0, hints: 0, mistakes: 0, started: 0, events: [], mood: null, good: [], done: [], hintShown: false };
const starsFor = (n, all) => n === all ? 3 : n >= Math.ceil(all / 2) ? 2 : n > 0 ? 1 : 0, bestFor = id => (best[st.code] || {})[id] || 0;
const colorOf = t => t.model && S3 ? S3.defs[t.model].bg : { tulip: '#74E3B5', lungs: '#7CC4FF', heart: '#FFD23F', eye: '#FF9DC2', cell: '#BBA8FF' }[t.model] || PLAIN[Math.max(0, CUSTOM.indexOf(t)) % 5];

/* ---------- журнал и отправка на сервер ---------- */
let allLog = store.get('geoshag-log', []);
const outbox = store.get('geoshag-outbox', []);
async function flushOutbox() {
  if (flushOutbox.busy) return; flushOutbox.busy = true;
  while (outbox.length) {
    const item = outbox[0];
    try { const res = await fetch('/api/events', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...item, age: Date.now() - item.at }) }); if (!res.ok && res.status !== 400) break; } catch (e) { break; }
    outbox.shift(); store.set('geoshag-outbox', outbox);
  }
  flushOutbox.busy = false;
}
setInterval(flushOutbox, 5000);
function log(event, detail = '') {
  const d = new Date(), title = st.topic ? st.topic.title : '', row = { date: ymd(d), time: hms(d), code: st.code || '—', topic: title || '—', event, detail };
  st.events.push(row); allLog.push(row); store.set('geoshag-log', allLog);
  if (st.code) { outbox.push({ at: d.getTime(), student: st.code, topic: title, event, detail, mode: prefs.ai ? 'с ИИ' : 'без ИИ' }); store.set('geoshag-outbox', outbox); flushOutbox(); }
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, 2800); }
const hush = () => { try { speechSynthesis.cancel(); } catch (e) {} };
const read = (text, manual) => { if (manual && !window.speechSynthesis) toast('Озвучка недоступна в этом браузере'); else if (manual || prefs.voice) speak(text); };

/* ---------- тихие звуки (выключены, пока их не включат) ---------- */
let AC = null;
function tone(f, t = 0.12, vol = 0.12, type = 'sine', at = 0, to = f) {
  if (!prefs.sound) return; AC ||= new (window.AudioContext || window.webkitAudioContext)();
  const o = AC.createOscillator(), g = AC.createGain(), s = AC.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(to, s + t); g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.0001, s + t); o.connect(g).connect(AC.destination); o.start(s); o.stop(s + t);
}
const lub = () => { tone(72, 0.16, 0.5, 'sine', 0, 44); tone(92, 0.12, 0.3, 'sine', 0.24, 58); }, chime = () => [523, 659, 784].forEach((f, i) => tone(f, 0.3, 0.1, 'triangle', i * 0.09));

/* ---------- Клетик и ИИ ---------- */
const bubble = (text, mood) => `<div class="guide"><div class="m" id="gm">${mascot(mood)}</div><div class="bubble" id="gb" aria-live="polite"><span class="who" id="gwho">Клетик</span><span class="txt" id="gtxt">${esc(text)}</span></div></div>`;
function say(text, mood = 'happy', who = 'Клетик') { const b = $('#gb'); if (!b) return; $('#gtxt').textContent = text; $('#gwho').textContent = who; $('#gm').innerHTML = mascot(mood); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); b.scrollIntoView({ block: 'nearest' }); }
const aiReady = fetch('/api/ai/status').then(r => r.json()).then(s => !!s.enabled).catch(() => false);
let aiCtl = null;
const stopAI = () => { aiCtl?.abort(); aiCtl = null; };
async function aiSay(prompt, o) {
  say('Думаю…', 'think', o.who); log(o.event, o.detail); stopAI(); const ctl = aiCtl = new AbortController();
  const give = (text, mood, who) => { say(text, mood, who); read(text); return text; };
  let code = 'no_key', text = '';
  if (await aiReady) try { const res = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt }), signal: ctl.signal }), out = await res.json(); text = res.ok && out.text; code = out.error || 'upstream'; } catch (e) { code = 'upstream'; }
  if (ctl.signal.aborted) return null;
  if (text) { log('ИИ ответил', o.detail); return give(text, o.mood || 'happy', o.who); }
  log(code === 'no_key' ? 'ИИ недоступен' : 'ИИ ошибка', o.detail);
  return o.fallback ? give(o.fallback, o.mood || 'happy', 'Клетик') : (say(code === 'rate_limited' ? 'Я немного устал. Попробуй чуть позже.' : 'Я пока не могу ответить. Спроси учителя.', 'oops'), null);
}

/* ---------- сцена ---------- */
function word(text, up) { const box = $('#words'), old = box.lastElementChild; if (old?.textContent === text) return; const b = document.createElement('b'); b.textContent = text; b.style.setProperty('--n', Math.max(4, text.length)); box.classList.toggle('up', !!up); if (old) { b.className = 'in'; old.classList.add('out'); setTimeout(() => old.remove(), 900); } box.append(b); void b.offsetWidth; b.className = ''; }
const poster = t => { const p = $('#poster'); p.hidden = !!S3 && !!t.model || !t.model; if (t.model) p.src = `/bio/poster/${t.model}.webp`; };
async function dive(t, up) { now = t; body.style.setProperty('--bg', colorOf(t)); $('meta[name=theme-color]').content = colorOf(t); body.classList.toggle('flat', !t.model); poster(t); if (view === 'home') word(t.title, up); if (S3 && t.model) { const m = await S3.show(t.model, { dir: up ? -1 : 1 }).catch(() => null); if (m && t.model === 'heart') m.onBeat = lub; } }
function look(p, open) { part = p && S3?.state.model?.parts[p] ? p : null; if (!S3) return; S3.focus(part); const need = part && S3.state.model.parts[part].open; S3.open(open ?? need ?? (part ? S3.state.openTo : 0)); syncCtl(); const tag = $('#tag'); tag.hidden = !part; if (part) tag.lastElementChild.textContent = S3.state.model.parts[part].name; }
function drawTag() {
  if (!part) return; const p = S3.where(part), t = $('#tag'); if (!p) return; const f = $('#frame').getBoundingClientRect(), k = innerWidth < 860 ? 0.62 : 1, w = t.lastElementChild.offsetWidth, gap = 58 * k;
  // подпись справа от точки; если не помещается — слева, а длинная прижимается к краю экрана
  const right = p.x + gap + w <= innerWidth - 10, x = Math.max(10, Math.min(innerWidth - w - 10, right ? p.x + gap : p.x - gap - w)), near = Math.max(x + 14, Math.min(x + w - 14, p.x)), dx = right ? gap : near - p.x, dy = (p.y < f.top + 90 ? 58 : -66) * k;
  t.style.transform = `translate(${p.x}px,${p.y}px)`; t.style.setProperty('--tx', `${x - p.x}px`); t.style.setProperty('--ty', `${dy}px`); t.style.setProperty('--shift', '0'); t.style.setProperty('--len', `${Math.hypot(dx, dy)}px`); t.style.setProperty('--ang', `${Math.atan2(dy, dx)}rad`);
}
function show(v, html) { if (v !== 'ride') land(); view = v; body.dataset.view = v; delete body.dataset.breath; app.innerHTML = html; if (S3) { S3.home = v === 'home'; S3.pick = null; } if (v !== 'home') $('#words').replaceChildren(); $('#stars').hidden = v !== 'quiz' && v !== 'lesson'; const n = st.topic ? st.first : 0; $('#stars').innerHTML = `${star(true).replace('<svg', '<svg class="i"')} ${n}`; clearInterval(pulseTimer); }

/* ---------- живое управление моделью ---------- */
let pulseTimer = 0, myPulse = 0;   // myPulse — последний пульс ребёнка: измерил сам или пришёл с браслета
const slider = (id, label, lo, hi, step, val, out = '') => `<div class="ctl"><div class="lab"><label for="${id}">${label}</label><output id="${id}-o">${out}</output></div><input type="range" id="${id}" min="${lo}" max="${hi}" step="${step}" value="${val}"></div>`;
const fill = r => r.style.setProperty('--v', `${(r.value - r.min) / (r.max - r.min) * 100}%`);
function control(t) {
  if (!S3 || !t.model) return '';
  return { heart: () => slider('c-bpm', 'Скорость сердца', 50, 170, 1, 80, '80') + `<button class="btn small sun" type="button" id="measure">${UI.heart} Измерить мой пульс</button>`,
    lungs: () => `<button class="btn sun" type="button" id="c-breath" aria-pressed="false">Подышать вместе</button>`,
    eye: () => slider('c-light', 'Свет', 0, 1, 0.01, 0.5, 'обычный'),
    cell: () => `<div class="seg" role="group" aria-label="Чья клетка"><button type="button" data-plant="0" aria-pressed="true">Животное</button><button type="button" data-plant="1" aria-pressed="false">Растение</button></div>`,
    tulip: () => slider('c-grow', 'Рост цветка', 0, 1, 0.01, 1, 'цветёт') + `<button class="btn small sun" type="button" id="c-plant">Вырастить с начала</button>` }[t.model]();
}
const lightWord = v => v < 0.3 ? 'темно' : v < 0.7 ? 'обычный' : 'ярко', growWord = v => v < 0.12 ? 'спит' : v < 0.45 ? 'росток' : v < 0.8 ? 'бутон' : 'цветёт';
function syncCtl() { if (!S3) return; document.querySelectorAll('[data-plant]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.plant === (S3.get('plant') || 0))); const s = $('#cut'); if (s && document.activeElement !== s) { s.value = S3.state.openTo; fill(s); } }
function wireControl() {
  const on = (id, f) => { const r = $(id); if (r) { fill(r); r.oninput = () => { fill(r); f(+r.value, $(`${id}-o`)); }; } };
  on('#c-bpm', (v, o) => { S3.set('bpm', v); o.textContent = v; }); on('#c-light', (v, o) => { if (S3.state.openTo) look(null, 0); S3.set('light', v); o.textContent = lightWord(v); }); on('#c-grow', (v, o) => { S3.set('grow', v); o.textContent = growWord(v); });
  if ($('#c-bpm')) { S3.set('bpm', 80); bracelet(); }
  if ($('#measure')) $('#measure').onclick = measure;
  if ($('#c-plant')) $('#c-plant').onclick = async () => { const r = $('#c-grow'); look(null, 0); S3.set('growNow', 0); for (let i = 0; i <= 100; i++) { if (!r.isConnected) return; r.value = i / 100; r.oninput(); await wait(prefs.calm ? 25 : 60); } };
  document.querySelectorAll('[data-plant]').forEach(b => b.onclick = () => { look(null, 1); S3.set('plant', +b.dataset.plant); syncCtl(); });
  if ($('#c-breath')) $('#c-breath').onclick = e => breathe(e.currentTarget);
}
async function breathe(btn) {
  if (body.dataset.breath) { delete body.dataset.breath; return; }
  body.dataset.breath = 1; btn.setAttribute('aria-pressed', 'true'); btn.textContent = 'Хватит'; look(null, 0); if (st.topic) log('дыхание', 'начало');
  const alive = () => body.dataset.breath && btn.isConnected;
  for (let n = 0; n < 8 && alive(); n++) { $('#words').replaceChildren(); word('Вдох'); read('Вдох'); for (let i = 0; i <= 80 && alive(); i++) { S3.set('breath', i / 80); await wait(50); } if (!alive()) break; $('#words').replaceChildren(); word('Выдох'); read('Выдох'); for (let i = 0; i <= 120 && alive(); i++) { S3.set('breath', 1 - i / 120); await wait(50); } }
  S3.set('breath', null); if (st.topic) log('дыхание', 'конец'); if (btn.isConnected) { delete body.dataset.breath; $('#words').replaceChildren(); btn.setAttribute('aria-pressed', 'false'); btn.textContent = 'Подышать вместе'; }
}
// пульс с браслета приходит, только если учитель разрешил его показывать
function followPulse(give) {
  clearInterval(pulseTimer); if (!st.code) return; const me = pulseTimer = setInterval(ask, 3000); ask();
  async function ask() { try { const r = await (await fetch(`/api/pulse?student=${encodeURIComponent(st.code)}`)).json(); if (me !== pulseTimer) return; if (r.bpm) give(myPulse = r.bpm); else if (r.off) clearInterval(me); } catch (e) {} }
}
function bracelet() {
  followPulse(v => { const o = $('#c-bpm'); if (!o) return; o.value = v; o.oninput(); $('label[for=c-bpm]').textContent = 'Твоё сердце сейчас'; });
}
function measure() {
  const hits = []; let val = 0; const d = $('#dlg');
  d.innerHTML = `<h2>Измерь свой пульс</h2><p>Приложи два пальца к запястью или к шее. Почувствуй стук. Нажимай кнопку на каждый удар.</p><button class="tap" type="button">Тук!</button><div class="bpm" aria-live="polite">—</div><button class="btn main" type="button" id="done" disabled>Готово</button><button class="btn" type="button" id="x">Закрыть</button>`;
  d.showModal(); $('.tap').onclick = () => {
    const t = performance.now(); if (hits.length && t - hits.at(-1) > 2500) hits.length = 0; hits.push(t); if (hits.length > 12) hits.shift(); lub();
    if (hits.length < 5) { $('.bpm').textContent = `ещё ${5 - hits.length}`; return; } const gaps = hits.slice(1).map((v, i) => v - hits[i]).sort((a, b) => a - b); val = Math.round(60000 / gaps[gaps.length >> 1]); $('.bpm').textContent = val; $('#done').disabled = val < 40 || val > 200; };
  $('#x').onclick = () => d.close(); $('#done').onclick = () => { d.close(); myPulse = val; const r = $('#c-bpm'); if (r) { clearInterval(pulseTimer); r.value = val; r.oninput(); $('label[for=c-bpm]').textContent = 'Твоё сердце'; } if (st.topic) log('пульс измерил сам', `${val}`); toast(`Модель бьётся как твоё сердце: ${val} ударов в минуту`); };
}

/* ---------- главная ---------- */
const threeStars = t => `<span class="stars" aria-label="Звёзд: ${bestFor(t.id)} из 3">${[0, 1, 2].map(k => star(k < bestFor(t.id))).join('')}</span>`;
function home(t = now && now.model ? now : TOPICS.find(x => x.id === 'heart') || TOPICS[0]) {
  hush(); stopAI(); st.topic = null; look(null, 0);
  show('home', `<section class="hero"><div class="card" id="info"></div></section>
    <nav class="scale" aria-label="Темы: от большого к маленькому">${TOPICS.map(x => `<button class="stop" type="button" data-id="${x.id}" style="--ic:${colorOf(x)}" aria-label="${x.title}, размер ${x.size}"><span>${x.title} · ${x.size}</span><i>${ICONS[x.icon]}</i></button>`).join('')}</nav>
    ${CUSTOM.length ? `<button class="pill sun more" type="button" id="more">Уроки учителя: ${CUSTOM.length}</button>` : ''}`);
  $('#words').replaceChildren(); pickTopic(t);
  app.querySelectorAll('.stop').forEach(b => b.onclick = () => pickTopic(TOPICS.find(x => x.id === b.dataset.id)));
  if ($('#more')) $('#more').onclick = customList;
}
function pickTopic(t) {
  const up = now && TOPICS.indexOf(now) > TOPICS.indexOf(t); dive(t, up).then(() => { if (view === 'home' && now === t && S3) { const o = S3.defs[t.model].homeOpen; if (o) wait(prefs.calm ? 0 : 900).then(() => view === 'home' && now === t && S3.open(o)); } }); look(null, 0); history.replaceState(null, '', `#${t.id}`);
  app.querySelectorAll('.stop').forEach(b => b.setAttribute('aria-current', b.dataset.id === t.id));
  $('#info').innerHTML = `<h1>${t.title}${threeStars(t)}</h1><p>${t.hook}</p><div class="btns${S3 && t.ride ? ' three' : ''}"><button class="btn main" type="button" id="go">Начать урок ${UI.next}</button><button class="btn" type="button" id="see">${UI.eye} Рассмотреть</button>${flyBtn(t, 'Полёт внутри')}</div>`;
  wireFly(t, () => home(t)); $('#go').onclick = () => begin(t); $('#see').onclick = () => explore(t); if (S3) S3.pick = p => p && explore(t, p);
  const i = TOPICS.indexOf(t); if (S3) wait(1600).then(() => [TOPICS[i + 1], TOPICS[i - 1]].forEach(x => x && S3.load(x.model).catch(() => {})));
}
function customList() { const d = $('#dlg'); d.innerHTML = `<h2>Уроки учителя</h2><div class="list">${CUSTOM.map((t, i) => `<button type="button" data-i="${i}">${ICONS[t.icon] || ICONS.book}<span>${esc(t.title)}</span></button>`).join('')}</div><button class="btn" type="button" id="x">Закрыть</button>`; d.showModal(); $('#x').onclick = () => d.close(); d.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { d.close(); begin(CUSTOM[+b.dataset.i]); }); }
function begin(t) { if (st.code || begin.guest) return startTopic(t); codeDialog(() => startTopic(t)); }
function codeDialog(then) {
  const d = $('#dlg'); d.innerHTML = `<form method="dialog" style="display:grid;gap:14px"><h2>Твой код</h2><p>Код даёт учитель. По нему урок попадёт в журнал класса.</p><input class="field" id="code" autocomplete="off" maxlength="24" placeholder="Р01" value="${esc(st.code)}" aria-label="Код ученика"><button class="btn main" id="ok">Готово</button><button class="btn" type="button" id="guest">Играть без кода</button></form>`;
  d.showModal(); $('#code').select(); $('#ok').onclick = e => { const v = $('#code').value.trim(); if (!v) { e.preventDefault(); $('#code').focus(); $('#code').classList.remove('shake'); void $('#code').offsetWidth; $('#code').classList.add('shake'); return; } st.code = v; store.set('geoshag-code', v); drawCode(); then?.(); };
  $('#guest').onclick = () => { begin.guest = true; st.code = ''; store.set('geoshag-code', ''); drawCode(); d.close(); then?.(); };
}
const drawCode = () => { $('#code-btn').textContent = st.code || 'Мой код'; };

/* ---------- рассмотреть модель ---------- */
function explore(t, first) {
  hush(); if (!S3) return toast('Этому браузеру не хватает 3D. Урок работает и без него.'); if (now !== t) dive(t); const P = S3.state.model.parts, ids = Object.keys(t.about || {}).filter(k => P[k]);
  show('explore', `<div class="side"><section class="card"><div class="row"><h2>${esc(t.title)}</h2><span class="sp"></span><button class="btn small" type="button" id="home">${UI.back} Темы</button></div>
      <p class="txt-big" id="about">Крути модель и нажимай на части.</p>
      ${t.model === 'tulip' ? '' : `<div class="ctl"><div class="lab"><label for="cut">Заглянуть внутрь</label></div><input type="range" id="cut" min="0" max="1" step="0.01" value="0"></div>`}
      ${flyBtn(t)}${control(t)}<div class="chips">${ids.map(k => `<button type="button" data-p="${k}" aria-pressed="false">${P[k].name}</button>`).join('')}</div></section>
      <div class="nav"><button class="btn main" type="button" id="go">Начать урок ${UI.next}</button></div></div>`);
  const pick = p => { if (!p || !t.about[p]) { look(null, S3.state.openTo); $('#about').textContent = 'Крути модель и нажимай на части.'; } else { look(p); $('#about').innerHTML = `<b>${P[p].name}.</b> ${t.about[p]}`; read(`${P[p].name}. ${t.about[p]}`); $('.side .card').scrollTo({ top: 0 }); tone(520, 0.1, 0.08, 'triangle', 0, 700); } app.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === p)); };
  S3.pick = pick; app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => pick(b.dataset.p));
  const cut = $('#cut'); if (cut) { fill(cut); cut.oninput = () => { fill(cut); if (part) look(null, +cut.value); S3.open(+cut.value); openedView(); }; }
  wireControl(); wireFly(t, () => explore(t)); $('#home').onclick = () => home(t); $('#go').onclick = () => begin(t); look(null, 0); if (first) pick(first);
}
// у глаза разрез виден сбоку — поворачиваем модель вместе с ползунком
function openedView() { const v = S3.state.model.opened; if (v && !part) { const h = S3.state.model.def.view || {}, k = Math.min(1, S3.state.openTo * 1.4); S3.state.yawTo = (h.yaw || 0) + (v.yaw - (h.yaw || 0)) * k; S3.state.pitchTo = (v.pitch || 0) * k; if (v.at) S3.state.atTo.set(...v.at.map(x => x * k)); S3.state.zoomTo = 1 + ((v.zoom || 1) - 1) * k; } }

/* ---------- полёт внутри сердца: ребёнок — клетка крови, см. ride.js ---------- */
let trip = null;
const land = () => { trip?.stop?.(); trip = null; delete body.dataset.dive; };
const flyBtn = (t, label = 'Полёт внутри сердца') => S3 && t.ride ? `<button class="btn sun" type="button" id="fly">${UI.fly} ${label}</button>` : '';
function wireFly(t, back) { if ($('#fly')) $('#fly').onclick = () => ride(t, back); }
// карта: слева путь к лёгким, справа путь к телу. pct — доля пути для каждой остановки
const MAP = { d: 'M60 158C16 158 14 118 44 96C14 78 18 26 60 26C102 26 106 78 76 96C106 118 104 158 60 158', at: [[0, 0.03], [14.6, 0.2], [26, 0.27], [42, 0.5], [57.6, 0.7], [69, 0.78], [80, 0.88], [92.3, 0.985]] };
const mapHtml = `<svg viewBox="0 0 120 184" aria-hidden="true"><path d="${MAP.d}" fill="none" stroke="var(--ink)" stroke-width="15" stroke-linecap="round"/><path d="${MAP.d}" id="way" fill="none" stroke="#FF4B52" stroke-width="9" stroke-linecap="round"/><path d="${MAP.d}" id="way-blue" fill="none" stroke="#5B86FF" stroke-width="9" stroke-linecap="round"/><image href="/bio/poster/lungs.webp" x="35" y="2" width="50" height="50"/><image href="/bio/poster/heart.webp" x="33" y="68" width="54" height="54"/><g transform="translate(60 158)" stroke="var(--ink)" stroke-width="3"><circle r="19" fill="#fff"/><circle cy="-7" r="5" fill="var(--sun)"/><path d="M-9 11c0-7 4-10 9-10s9 3 9 10z" fill="var(--sun)" stroke-linejoin="round"/></g><circle id="dot" r="9.500" stroke="var(--ink)" stroke-width="3.500" fill="#fff"/></svg>`.replaceAll('.500', '.5');
async function ride(t, back) {
  const R = t.ride, me = trip = {}, on = () => trip === me && view === 'ride', calm = prefs.calm, note = (e, d) => { if (st.topic) log(e, d); };
  stopAI(); hush(); note('путешествие', `начало${myPulse ? `, пульс ${myPulse}` : ''}`);
  show('ride', `<button class="btn small ride-x" type="button" id="home">${UI.close} Выйти</button><div class="ride-map" id="map" role="img" aria-label="Карта пути крови">${mapHtml}</div><div class="tuk" id="tuk" aria-hidden="true">ТУК!</div><section class="card ride-card" id="rc" aria-live="polite" hidden></section>`);
  $('#home').onclick = () => { note('путешествие', 'вышел раньше'); back(); };
  const way = $('#way'), len = way.getTotalLength(); $('#way-blue').style.strokeDasharray = `${len / 2} ${len}`;
  const move = s => { const m = $('#dot'); if (!m) return; let i = 0; while (i < MAP.at.length - 2 && s > MAP.at[i + 1][0]) i++; const [a, b] = [MAP.at[i], MAP.at[i + 1]], p = way.getPointAtLength(len * (a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (s - a[0]) / (b[0] - a[0]))))); m.setAttribute('cx', p.x); m.setAttribute('cy', p.y); m.setAttribute('fill', s < 42 ? '#5B86FF' : '#FF4B52'); }; move(0);
  // камера ныряет в открытую вену сверху сердца, экран заливает её цветом — и мы уже внутри
  const mod = import('./ride.js'); if (!calm) { S3.focus('vein'); Object.assign(S3.state, { pitchTo: 1.12, yawTo: 0, zoomTo: 5.5 }); S3.state.atTo.set(-0.58, 1.42, 0.04); await wait(650); } if (!on()) return; body.dataset.dive = 1; await wait(calm ? 200 : 520);
  let g; try { g = (await mod).createRide(S3, { bpm: myPulse || 76, el: $('#touch'), signs: R.signs, on: { beat: lub, move, door: () => tone(150, 0.14, 0.3, 'triangle', 0, 70), got: n => { tone(500 + n * 110, 0.16, 0.12, 'triangle'); const c = $('#o2'); if (c) c.innerHTML = o2(n); }, push: () => { const k = $('#tuk'); if (!k || prefs.calm) return; k.classList.remove('go'); void k.offsetWidth; k.classList.add('go'); } } }); } catch (e) { console.warn('Полёт недоступен:', e); toast('Полёт сейчас не открылся. Попробуй ещё раз.'); return back(); }
  if (!on()) return g.stop(); Object.assign(me, g); followPulse(v => on() && me.bpm(v)); await wait(60); delete body.dataset.dive;
  const o2 = n => [0, 1, 2, 3].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
  // карточка с одной кнопкой; ответ — что нажали
  const ask = (c, buttons, extra = '') => new Promise(r => { if (!on()) return; const box = $('#rc'); box.innerHTML = `<h2>${esc(c.h)}</h2><p class="txt-big">${esc(c.t)}</p>${extra}<div class="btns">${buttons.map((b, i) => `<button class="btn ${b.cls ?? 'main'}" type="button" data-b="${i}">${b.html}</button>`).join('')}</div>`; box.hidden = false; box.classList.remove('up'); void box.offsetWidth; box.classList.add('up'); me.pad(box.offsetHeight * (innerWidth < 861 ? 1 : 0.75)); read(`${c.h}. ${c.t}`); box.querySelectorAll('[data-b]').forEach(b => b.onclick = () => r(+b.dataset.b)); box.querySelector('[data-b]').focus({ preventScroll: true }); });
  const next = c => [{ html: `${esc(c.b)} ${UI.next}` }], fly = async i => { hush(); $('#rc').hidden = true; me.pad(0); await me.go(i); };
  for (let i = 0; i < R.stops.length; i++) {
    const c = R.stops[i]; await fly(i); if (!on()) return;
    if (i === 3) { ask(c, [{ html: esc(c.b), cls: 'sun' }], `<div class="o2" id="o2" aria-hidden="true">${o2(0)}</div>`); $('[data-b]').onclick = () => me.take(); await me.full; if (!on()) return; chime(); note('путешествие', 'кислород собран'); await ask(R.full, next(R.full)); }
    else if (i === 6) { const k = await ask(c, R.to.map((x, n) => ({ html: esc(x.to), cls: ['lilac', 'sun', 'mint'][n] }))); if (!on()) return; me.aim(R.to[k].sign, R.to[k].color); me.goal = R.to[k]; }
    else await ask(c, next(c));
    if (!on()) return;
  }
  await fly(7); if (!on()) return; await me.deliver(); if (!on()) return; confetti(); chime(); note('путешествие', `конец: ${me.goal.id === 'brain' ? 'мозг' : me.goal.id === 'hand' ? 'рука' : 'нога'}`);
  const again = await ask({ h: 'Кислород доставлен!', t: `${me.goal.t} ${R.fact}` }, [{ html: st.topic ? `К уроку ${UI.next}` : `Готово ${UI.next}` }, { html: 'Ещё раз', cls: '' }]); if (!on()) return; again ? ride(t, back) : back();
}

/* ---------- урок ---------- */
const steps = (n, cur, good, done) => `<div class="steps"><button class="btn small" type="button" id="home" aria-label="К темам">${UI.close}</button><div class="segs" role="img" aria-label="Шаг ${cur + 1} из ${n}">${Array.from({ length: n }, (_, i) => `<i class="${good?.[i] ? 'good' : (done ? done[i] : i < cur) ? 'on' : i === cur ? 'now' : ''}"></i>`).join('')}</div></div>`;
const weave = t => { const q = t.quiz.map(x => ({ ...x })), f = S3 && t.model ? (t.find || []).map(x => ({ ...x, find: true })) : []; f.forEach((x, i) => q.splice(2 + i * 3, 0, x)); return q; };
function startTopic(t) {
  Object.assign(st, { topic: t, card: 0, q: 0, tasks: weave(t), tries: 0, first: 0, hints: 0, mistakes: 0, started: Date.now(), events: [], mood: null, good: [], done: [] });
  if (now !== t) dive(t); log('начало темы', `${prefs.ai ? 'с ИИ' : 'без ИИ'}${prefs.calm ? ', спокойный режим' : ''}`); lesson();
}
function lesson() {
  stopAI(); hush(); const t = st.topic, c = t.cards[st.card], last = st.card === t.cards.length - 1, n = `карточка ${st.card + 1}`; let extra = '', again = false; log('карточка', `${st.card + 1}. ${c.h}`);
  show('lesson', `<div class="side">${steps(t.cards.length, st.card)}
    <article class="card"><h2>${esc(c.h)}</h2><p class="txt-big">${esc(c.t)}</p>${c.ctl ? control(t) : ''}${c.fly ? flyBtn(t) : ''}
      <div class="row"><button class="btn small" type="button" id="listen">${UI.say} Прослушать</button><button class="btn small sun" type="button" id="simpler">${UI.easy} Объясни проще</button>${prefs.ai ? `<button class="btn small" type="button" id="askme">Спросить</button>` : ''}</div>
      <form class="ask" id="ask" hidden><input class="field" id="ask-in" maxlength="200" autocomplete="off" placeholder="Что непонятно?" aria-label="Вопрос Клетику"><button class="btn small main">Спросить</button></form>
      <div id="talk"></div></article>
    <div class="nav"><button class="btn" type="button" id="back" ${st.card ? '' : 'disabled'} aria-label="Назад">${UI.back}<span class="word"> Назад</span></button><button class="btn main" type="button" id="next">${last ? 'К заданиям' : 'Дальше'} ${UI.next}</button></div></div>`);
  const talk = () => { if (!$('#gb')) $('#talk').innerHTML = bubble('', 'think'); };
  look(c.look); wireControl(); wireFly(t, lesson); if (S3) S3.pick = p => { if (p && t.about?.[p]) { look(p); talk(); say(`${S3.state.model.parts[p].name}. ${t.about[p]}`); } };
  read(`${c.h}. ${c.t}`); $('#home').onclick = () => home(t.model ? t : undefined);
  $('#listen').onclick = () => { log('озвучка', n); read(`${c.h}. ${c.t} ${extra}`, true); };
  $('#simpler').onclick = async () => {
    talk(); if (!prefs.ai) { log('объясни проще', n); say(c.s); extra = c.s; read(c.s); return; }
    const text = await aiSay(`Тема урока: «${t.title}». Текст карточки: «${c.h}. ${c.t}»\n\n${again ? 'Объясни это по-другому, на примере из жизни ребёнка в Казахстане.' : 'Объясни этот текст ещё проще.'}`, { fallback: c.s, event: again ? 'ИИ: объясни по-другому' : 'ИИ: объясни проще', detail: n, who: 'Клетик' }); again = true; if (text) extra = text; };
  if (prefs.ai) { $('#askme').onclick = () => { $('#ask').hidden = false; $('#askme').hidden = true; $('#ask-in').focus(); }; $('#ask').onsubmit = e => { e.preventDefault(); const q = $('#ask-in').value.trim(); if (!q) return $('#ask-in').focus(); $('#ask-in').value = ''; talk(); aiSay(`Тема урока: «${t.title}». Материал урока:\n${t.cards.map(k => `${k.h}. ${k.t}`).join('\n')}\n\nРебёнок спрашивает: «${q}»\n\nОтветь на вопрос ребёнка. Если вопрос не про биологию и не про урок, мягко верни ребёнка к теме урока. Не спрашивай и не повторяй личные данные.`, { event: 'ИИ: вопрос ребёнка', detail: q.slice(0, 80), who: 'Клетик отвечает' }); }; }
  $('#back').onclick = () => { st.card--; lesson(); }; $('#next').onclick = () => { if (last) { log('начало проверки'); st.q = 0; question(); } else { st.card++; lesson(); } };
}

/* ---------- задания: вопрос с вариантами или «найди на модели» ---------- */
const shuffle = a => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
function question() {
  stopAI(); hush(); const t = st.topic, item = st.tasks[st.q], all = st.tasks.length, lastQ = st.q === all - 1; st.tries = 0; st.hintShown = false;
  const P = S3?.state.model?.parts || {}, names = item.find ? shuffle([item.part, ...shuffle(Object.keys(t.about).filter(k => k !== item.part && P[k])).slice(0, 2)]) : null; st.opts = item.find ? names : shuffle(item.o); log('вопрос', `${st.q + 1}. ${item.q}`);
  const buttons = () => `<div class="answers">${st.opts.map((o, i) => `<button class="ans" type="button" data-i="${i}"><span class="sh">${SHAPES[i]}</span>${esc(item.find ? P[o].name : o)}</button>`).join('')}</div>`;
  show('quiz', `<div class="side">${steps(all, st.q, st.good, st.done)}<article class="card"><div class="q">${esc(item.q)}${item.find ? ' и нажми на модель' : ''}</div><div id="opts">${item.find ? '' : buttons()}</div>
      <div class="row"><button class="btn small" type="button" id="listen">${UI.say} Прослушать</button><button class="btn small sun" type="button" id="hint">${UI.bulb} Подсказка</button></div><div id="talk"></div></article>
      <div class="nav"><button class="btn main" type="button" id="next" hidden>${lastQ ? 'Узнать результат' : 'Дальше'} ${UI.next}</button></div></div>`);
  body.dataset.view = 'lesson'; look(null, item.find ? 1 : 0); if (item.find) { S3.set('plant', 0); openedView(); }
  const talk = (text, mood, who) => { if (!$('#gb')) $('#talk').innerHTML = bubble('', mood); say(text, mood, who); }, n = `вопрос ${st.q + 1}`, words = () => `${item.q}${item.find ? ' на модели.' : ` Варианты: ${st.opts.join(', ')}.`}`;
  const right = item.find ? item.part : item.o[0], rightName = item.find ? P[item.part].name : right, label = v => item.find ? P[v]?.name || v : v;
  const settle = () => { st.done[st.q] = true; $('.side .card').classList.add('settled'); app.querySelectorAll('.ans').forEach(b => { b.disabled = true; const v = st.opts[+b.dataset.i]; if (v === right) { b.classList.add('right'); b.querySelector('.sh').innerHTML = UI.ok; } else if (!b.classList.contains('wrong')) b.classList.add('dim'); }); $('#hint').disabled = true; $('#next').hidden = false; $('#next').focus({ preventScroll: true }); if (S3) S3.pick = null; look(item.find ? item.part : item.look); };
  const hint = () => { if (st.hintShown) return; st.hintShown = true; st.hints++; log('подсказка', n); $('#hint').disabled = true; talk(item.h, 'think', 'Подсказка'); read(`Подсказка. ${item.h}`); if (item.find) { $('#opts').innerHTML = buttons(); wire(); } };
  const answer = (v, btn) => {
    st.tries++; if (v === right) {
      stopAI(); log('верно', `${n}, попытка ${st.tries}`); if (st.tries === 1) { st.first++; st.good[st.q] = true; confetti(); const s = $('#stars'); s.innerHTML = `${star(true).replace('<svg', '<svg class="i"')} ${st.first}`; s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); app.querySelectorAll('.segs i')[st.q].className = 'good'; }
      chime(); btn?.classList.add('pop'); settle(); talk(st.tries === 1 ? 'Верно! Держи звезду!' : 'Верно! Получилось!', 'wow'); read('Верно!'); return; }
    st.mistakes++; log('ошибка', `${n}: «${label(v)}»`); if (btn) { btn.classList.add('wrong', 'shake'); btn.disabled = true; btn.querySelector('.sh').innerHTML = UI.no; }
    if (st.tries >= 2) { log('показан ответ', n); settle(); const calm = `Правильный ответ: ${rightName}. Ничего страшного, запомним!`; talk(calm); if (prefs.ai && !item.find) aiSay(`Вопрос теста: «${item.q}». Правильный ответ: «${rightName}». Ребёнок ошибся два раза. Объясни, почему правильный ответ именно такой, и подбодри ребёнка.`, { fallback: calm, event: 'ИИ: объяснение ответа', detail: n, who: 'Клетик объясняет' }); else read(calm); return; }
    if (item.find) { talk(`Это ${label(v)}. Поищи ещё!`, 'think'); read(`Это ${label(v)}. Поищи ещё.`); }
    else if (prefs.ai) { talk('Думаю…', 'think'); aiSay(`Вопрос теста: «${item.q}». Варианты: ${item.o.join(', ')}. Ребёнок выбрал «${v}», это неверно. Правильный ответ «${right}» — его НЕ называй. Мягко скажи, почему выбранный ответ не подходит, и дай маленькую подсказку.`, { fallback: `Пока не так. ${item.h}`, event: 'ИИ: разбор ошибки', detail: n, who: 'Клетик подсказывает', mood: 'think' }); }
    else { talk('Пока не так. Попробуй ещё раз!', 'oops'); read('Пока не так. Попробуй ещё раз.'); setTimeout(() => { if (st.tries === 1 && $('#hint') && !$('#hint').disabled) hint(); }, 1200); } };
  const wire = () => app.querySelectorAll('.ans').forEach(b => b.onclick = () => answer(st.opts[+b.dataset.i], b)); wire();
  const same = { nucleolus: 'nucleus', ventricles: 'muscle' }; let seen = null;
  if (item.find) S3.pick = (p, x, y) => { if (p !== item.part && (same[p] === item.part || S3.near(item.part, x, y))) p = item.part; if (!p || p === seen) return; seen = p; answer(p); };
  read(words()); $('#listen').onclick = () => { log('озвучка', n); read(words(), true); }; $('#hint').onclick = hint; $('#home').onclick = () => home(t.model ? t : undefined); $('#next').onclick = () => { if (lastQ) finish(); else { st.q++; question(); } };
}

/* ---------- результат ---------- */
const MOODS = ['очень плохо', 'плохо', 'нормально', 'хорошо', 'отлично'];
const face = i => `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20" fill="${['var(--lilac)', 'var(--sky)', 'var(--paper)', 'var(--mint)', 'var(--sun)'][i]}" stroke="var(--ink)" stroke-width="3"/><circle cx="17.5" cy="20" r="2.6" fill="var(--ink)"/><circle cx="30.5" cy="20" r="2.6" fill="var(--ink)"/><path d="M15 31Q24 ${31 + [-8, -4, 0, 5, 9][i]} 33 31" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/></svg>`;
function finish() {
  stopAI(); hush(); const t = st.topic, all = st.tasks.length, secs = Math.round((Date.now() - st.started) / 1000), got = starsFor(st.first, all); log('конец проверки', `с первой попытки ${st.first} из ${all}`);
  const mine = best[st.code] ||= {}, record = got > (mine[t.id] || 0); if (record) { mine[t.id] = got; store.set('geoshag-best', best); }
  const cheer = got === 3 ? 'Идеально! Всё с первой попытки!' : got === 2 ? 'Отличная работа! Ещё чуть-чуть — и будет три звезды.' : 'Ты прошёл весь урок! Попробуй ещё раз — звёзд станет больше.', i = TOPICS.indexOf(t), nextT = TOPICS[(i + 1) % TOPICS.length];
  show('finish', `<div class="side"><section class="card result"><div class="big-stars pop" role="img" aria-label="Звёзд: ${got} из 3">${[0, 1, 2].map(k => star(k < got)).join('')}</div><h2>Тема пройдена!</h2><p>${cheer}${record && got ? ' Это твой новый рекорд!' : ''}</p>
      <div class="nums"><div><b>${st.first}/${all}</b><span>с первой попытки</span></div><div><b>${st.hints}</b><span>подсказок</span></div><div><b>${Math.floor(secs / 60)}:${pad(secs % 60)}</b><span>время</span></div></div>
      <h3 style="font-size:1.05em">Как тебе было на уроке?</h3><div class="moods">${MOODS.map((m, k) => `<button class="mood" type="button" data-i="${k}" aria-pressed="false">${face(k)}${m}</button>`).join('')}</div></section>
      <div class="nav"><button class="btn" type="button" id="retry">Ещё раз</button><button class="btn main" type="button" id="again">${t.model ? `Дальше: ${nextT.title}` : 'К темам'} ${UI.next}</button></div></div>`);
  look(null, 0); if (got) { confetti(); chime(); } read(`Тема пройдена! ${cheer} Как тебе было на уроке?`);
  app.querySelectorAll('.mood').forEach(b => b.onclick = () => { app.querySelectorAll('.mood').forEach(x => x.setAttribute('aria-pressed', x === b)); if (st.mood !== null) { const k = st.events.findIndex(e => e.event === 'самочувствие'); allLog.splice(allLog.lastIndexOf(st.events[k]), 1); st.events.splice(k, 1); } st.mood = +b.dataset.i; log('самочувствие', `${st.mood + 1} из 5 (${MOODS[st.mood]})`); toast('Спасибо, что рассказал!'); });
  $('#retry').onclick = () => startTopic(t); $('#again').onclick = () => home(t.model ? nextT : undefined);
}

/* ---------- журнал ---------- */
function copyRows(rows) {
  const text = ['Дата\tВремя\tКод\tТема\tСобытие\tДетали', ...rows.map(r => [r.date, r.time, r.code, r.topic, r.event, r.detail].join('\t'))].join('\n');
  navigator.clipboard.writeText(text).then(() => toast('Скопировано. Вставьте в Google Таблицы или Excel'), () => toast('Не удалось скопировать: выделите таблицу вручную'));
}
function journal() {
  hush(); stopAI(); st.topic = null; const has = allLog.length > 0; show('journal', `<section class="page"><h1>Журнал уроков</h1><p>Записей в этом браузере: ${allLog.length}. По времени записи урок сопоставляется с пульсом.</p>
    <div class="row"><button class="btn" type="button" id="home">${UI.back} К темам</button><button class="btn main" type="button" id="copy" ${has ? '' : 'disabled'}>Скопировать для таблицы</button><button class="btn" type="button" id="clear" ${has ? '' : 'disabled'}>Очистить</button></div>
    ${has ? `<div class="logbox"><table><thead><tr><th>Дата</th><th>Время</th><th>Код</th><th>Тема</th><th>Событие</th><th>Детали</th></tr></thead><tbody>${allLog.slice().reverse().map(r => `<tr><td class="t">${r.date}</td><td class="t">${r.time}</td><td>${esc(r.code)}</td><td>${esc(r.topic)}</td><td>${esc(r.event)}</td><td>${esc(r.detail)}</td></tr>`).join('')}</tbody></table></div>` : '<p>Журнал пуст. Пройдите любую тему, и здесь появятся записи.</p>'}</section>`);
  $('#home').onclick = () => home(); $('#copy').onclick = () => copyRows(allLog);
  $('#clear').onclick = e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = `Удалить все ${allLog.length}?`; return; } allLog = []; store.set('geoshag-log', allLog); journal(); toast('Журнал очищен'); };
}

/* ---------- настройки ---------- */
const TOGGLES = { voice: ['Читать вслух', 'Тексты будут читаться вслух', 'Чтение вслух выключено'], big: ['Крупный текст'], calm: ['Спокойный режим', 'Без лишнего движения и конфетти', 'Движение включено'], sound: ['Звуки', 'Звуки включены', 'Звуки выключены'], ai: ['ИИ-помощник', 'Клетик отвечает с помощью ИИ', 'Только готовые объяснения'] };
function applyPrefs() { root.classList.toggle('big', prefs.big); root.classList.toggle('calm', prefs.calm); S3?.calm(prefs.calm); store.set('geoshag-prefs', prefs); }
function settings(open) {
  const box = $('#settings'); box.hidden = !open; $('#gear').setAttribute('aria-expanded', open); if (!open) return;
  box.innerHTML = `${Object.entries(TOGGLES).map(([k, v]) => `<button type="button" data-k="${k}" aria-pressed="${prefs[k]}">${v[0]}</button>`).join('')}<hr><button type="button" id="s-code">Код ученика: ${esc(st.code || 'нет')}</button><button type="button" id="s-log">Журнал уроков</button><a href="/teacher.html">Панель учителя</a><a href="/band/">Браслет для пульса</a>`;
  box.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const k = b.dataset.k; prefs[k] = !prefs[k]; b.setAttribute('aria-pressed', prefs[k]); applyPrefs(); if (k === 'voice' && !prefs.voice) hush(); if (k === 'ai') { stopAI(); } if (st.topic && k === 'ai') log('режим', prefs.ai ? 'с ИИ' : 'без ИИ'); if (st.topic && k === 'calm') log('спокойный режим', prefs.calm ? 'вкл' : 'выкл'); const m = TOGGLES[k][prefs[k] ? 1 : 2]; if (m) toast(m); });
  $('#s-code').onclick = () => { settings(false); codeDialog(() => view === 'home' && home()); }; $('#s-log').onclick = () => { settings(false); journal(); };
}
$('#gear').onclick = e => { e.stopPropagation(); settings($('#settings').hidden); };
document.addEventListener('pointerdown', e => { if (!$('#settings').hidden && !e.target.closest('#settings, #gear')) settings(false); }, true);
$('#code-btn').onclick = () => codeDialog(() => view === 'home' && home());
$('#logo').onclick = e => { e.preventDefault(); home(); };
$('#dlg').onclick = e => { if (e.target === e.currentTarget) e.currentTarget.close(); };
addEventListener('keydown', e => { if (e.key === 'Escape') settings(false); if (view === 'home' && !$('#dlg').open && ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(e.key)) { const i = TOPICS.indexOf(now) + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1); if (TOPICS[i]) pickTopic(TOPICS[i]); } });
// колесо мыши на главной — как ручка увеличения у микроскопа
let wheel = 0; $('#touch').addEventListener('wheel', e => { if (view === 'home') { const t = Date.now(); if (t - wheel < 900 || Math.abs(e.deltaY) < 12) return; wheel = t; const x = TOPICS[TOPICS.indexOf(now) + Math.sign(e.deltaY)]; if (x) pickTopic(x); } else if (S3) S3.state.userZoom = Math.min(2.6, Math.max(0.8, S3.state.userZoom * Math.exp(-e.deltaY * 0.0012))); }, { passive: true });

/* ---------- запуск ---------- */
$('#logo').innerHTML = LOGO; drawCode(); applyPrefs();
const get = u => fetch(u).then(r => r.ok ? r.json() : []).catch(() => []);
const [builtin, custom] = await Promise.all([get('/lessons.json'), get('/api/lessons')]); TOPICS = builtin; CUSTOM = custom;
home(TOPICS.find(t => t.id === location.hash.slice(1)));
try {
  const { createStage } = await import('./stage.js'); const s = await createStage($('#stage')); s.frame($('#frame')); s.attach($('#touch')); s.onFrame = drawTag; s.calm(prefs.calm); s.home = view === 'home';
  const id = now.model; if (id) await s.show(id, { instant: true }); S3 = s; if (now.model && now.model !== id) await s.show(now.model); $('#poster').hidden = true;
  if (view === 'home') pickTopic(now); if (now.model === 'heart') s.state.model.onBeat = lub; window.stage = s;
} catch (e) { console.warn('3D недоступно:', e); }
window.__ready = true;
