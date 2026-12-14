// Финальные фото-рендеры страницы 3D-просмотра: out/renders/<кадр>.png (3200×2000) и .jpg (1600×1000) для страницы.
//   node --experimental-websocket shoot.mjs
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = ['hero', 'bottom', 'inside'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=9334', '--hide-scrollbars',
  '--allow-file-access-from-files', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', `--user-data-dir=${path.join(here, 'out', '.chrome')}`, 'about:blank'], { stdio: 'ignore' });
let pages; for (let i = 0; i < 50 && !pages; i++) { await sleep(200); try { pages = await (await fetch('http://127.0.0.1:9334/json/list')).json(); } catch (e) {} }
const ws = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const wait = new Map();
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
const cdp = (method, params = {}) => new Promise((ok, fail) => { const n = ++id; wait.set(n, d => d.error ? fail(new Error(d.error.message)) : ok(d.result)); ws.send(JSON.stringify({ id: n, method, params })); });
await cdp('Page.enable');
await cdp('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 2, mobile: false });
fs.mkdirSync(path.join(here, 'out', 'renders'), { recursive: true });
for (const shot of SHOTS) {
  await cdp('Page.navigate', { url: 'about:blank' }); await sleep(400);          // fresh page for every shot
  await cdp('Page.navigate', { url: pathToFileURL(path.join(here, 'out', 'full.html')).href + '#shot-' + shot });
  let ok = false;
  for (let i = 0; i < 120 && !ok; i++) { await sleep(500); try { ok = (await cdp('Runtime.evaluate', { expression: '!!window.__ready', returnByValue: true })).result.value; } catch (e) {} }
  if (!ok) { console.error(shot, ': страница не отрисовалась'); continue; }
  await sleep(800);
  const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
  const png = path.join(here, 'out', 'renders', `${shot}.png`);
  fs.writeFileSync(png, Buffer.from(data, 'base64'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-vf', 'scale=1600:-1:flags=lanczos', '-q:v', '3', png.replace('.png', '.jpg')]);
  console.log('готово:', shot);
}
ws.close(); chrome.kill(); process.exit(0);
