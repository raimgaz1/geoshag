// Fake bracelets for testing without hardware.
//   node simulator.js [--url http://localhost:3000] [--devices 10] [--key dev-device-key] [--teacher teacher]
// Each bracelet sends beats every 2 s like the real firmware. If --teacher is given, the simulator listens to the
// lesson events: a mistake makes that student's pulse jump, a correct answer calms it a little.

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const URL_ = arg('url', 'http://localhost:3000');
const COUNT = Number(arg('devices', 10));
const KEY = arg('key', process.env.DEVICE_KEY || 'dev-device-key');
const TEACHER = arg('teacher', process.env.TEACHER_KEY || 'teacher');

const bands = Array.from({ length: COUNT }, (_, i) => ({
  device: `B${String(i + 1).padStart(2, '0')}`,
  base: 78 + Math.random() * 16,   // resting pulse
  stress: 0,                       // extra bpm that decays over time
  boot: Date.now() - Math.floor(Math.random() * 3600000), // own clock: millis since "boot"
  next: 0
}));
const clock = b => Date.now() - b.boot;
let assignments = [];

function tick(b) {
  const beats = [];
  const end = clock(b);
  if (!b.next) b.next = end - 2000;
  while (b.next < end) {
    b.stress *= 0.985;
    if (Math.random() < 0.002) b.stress += 6 + Math.random() * 6; // spontaneous excitement
    const bpm = b.base + b.stress + Math.sin(b.next / 4000) * 3 + (Math.random() - 0.5) * 4;
    const ibi = Math.round(60000 / bpm);
    beats.push({ t: b.next, ibi });
    b.next += ibi;
  }
  return beats;
}

async function send(b) {
  const beats = tick(b);
  try {
    const res = await fetch(`${URL_}/api/hr`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-device-key': KEY },
      body: JSON.stringify({ device: b.device, now: clock(b), beats, contact: true, battery: 90 })
    });
    if (!res.ok) console.error(b.device, res.status, await res.text());
  } catch (e) { console.error(b.device, 'нет связи с сервером:', e.message); }
}

async function listen() {
  try {
    const st = await fetch(`${URL_}/api/teacher/state`, { headers: { 'x-teacher-key': TEACHER } });
    if (!st.ok) { console.warn('Пароль учителя не подошёл — пульс не будет реагировать на события.'); return; }
    assignments = (await st.json()).assignments;
    const res = await fetch(`${URL_}/api/teacher/live?key=${encodeURIComponent(TEACHER)}`);
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
        const type = (chunk.match(/^event: (.+)$/m) || [])[1], data = (chunk.match(/^data: (.+)$/m) || [])[1];
        if (!type || !data) continue;
        const msg = JSON.parse(data);
        if (type === 'assign') assignments = msg.assignments;
        if (type === 'event') {
          const a = assignments.find(x => x.student === msg.student), b = a && bands.find(x => x.device === a.device);
          if (!b) continue;
          if (msg.event === 'ошибка') b.stress += 14 + Math.random() * 6;
          if (msg.event === 'верно') b.stress = Math.max(0, b.stress - 4);
          if (msg.event.startsWith('ИИ:') || msg.event === 'подсказка') b.stress = Math.max(0, b.stress - 3);
        }
      }
    }
  } catch (e) { console.warn('Поток событий прервался:', e.message); }
  setTimeout(listen, 3000);
}

console.log(`Симулятор: ${COUNT} браслетов → ${URL_}. Остановить: Ctrl+C`);
setInterval(() => bands.forEach(send), 2000);
listen();
