/* 为 README 拍摄截图与演示动图：无头 Chrome 打开线上地址，真实鼠标事件游玩并抓帧
   产出：docs/screenshots/01..05*.png、docs/demo-move.gif、docs/demo-win.gif */
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import gifenc from 'gifenc';
const { GIFEncoder, quantize, applyPalette } = gifenc;

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9388;
const ROOT = 'C:/Users/71950/data/document/99 个人/games/shixing';
const URL = process.env.SHIXING_URL || 'https://wenpingan.online:37821/';
const SHOTS = join(ROOT, 'docs/screenshots');
if (!existsSync(SHOTS)) mkdirSync(SHOTS, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const profile = mkdtempSync(join(tmpdir(), 'shixing-shots-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--mute-audio',
  '--proxy-server=direct://', '--proxy-bypass-list=*',
  '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, 'about:blank'
], { stdio: 'ignore' });

async function getTarget(){
  for (let i = 0; i < 60; i++){
    try {
      const list = await (await fetch('http://127.0.0.1:' + PORT + '/json')).json();
      const page = list.find(t => t.type === 'page');
      if (page) return page;
    } catch (e) {}
    await sleep(250);
  }
  throw new Error('no chrome target');
}
const target = await getTarget();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let msgId = 0; const pending = new Map(); const errors = [];
ws.onmessage = ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)){ const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); return; }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails && (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
};
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++msgId; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
const ev = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails));
  return r.result.value;
};
const mouse = (type, x, y, buttons = 0) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: false });
// 预置一份「已玩过一阵」的存档，选关页截图里有进度、不像全新
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: "try{localStorage.setItem('shixing_save_v1', JSON.stringify({unlocked:5,stars:{0:3,1:3,2:2,3:2},mute:false}));}catch(e){}"
});
await send('Page.navigate', { url: URL });
await sleep(3200);

async function shot(name){
  const r = await send('Page.captureScreenshot', { format: 'png' });
  const buf = Buffer.from(r.data, 'base64');
  writeFileSync(join(SHOTS, name), buf);
  console.log('shot', name, (buf.length / 1024).toFixed(0) + 'KB');
}

// 抓帧器：以 90ms 间隔把画布缩到 300 宽，存成 RGBA base64
await ev(`window.__rec = { on: false, frames: [], timer: null };
window.__recStart = function(){
  const CW = 300, CH = Math.round(844 * CW / 390);
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const x = c.getContext('2d', { willReadFrequently: true });
  const src = document.getElementById('cv');
  this.frames = []; this.on = true;
  const grab = () => {
    if (!this.on) return;
    x.drawImage(src, 0, 0, CW, CH);
    const d = x.getImageData(0, 0, CW, CH).data;
    let bin = ''; const CHUNK = 0x8000;
    for (let i = 0; i < d.length; i += CHUNK) bin += String.fromCharCode.apply(null, d.subarray(i, i + CHUNK));
    this.frames.push(btoa(bin));
  };
  grab();
  this.timer = setInterval(grab, 90);
};
window.__recStop = function(){ this.on = false; clearInterval(this.timer); return { w: 300, h: Math.round(844 * 300 / 390), frames: this.frames }; };`);

function encodeGif(rec, file, { delay = 90, colors = 200 } = {}){
  const frames = rec.frames.map(b => new Uint8Array(Buffer.from(b, 'base64')));
  // 全局调色板：从若干帧里抽样
  const step = Math.max(1, Math.floor(frames.length / 6));
  const sample = []; for (let i = 0; i < frames.length; i += step) sample.push(frames[i]);
  const merged = new Uint8Array(sample.reduce((n, f) => n + f.length, 0));
  let off = 0; for (const f of sample){ merged.set(f, off); off += f.length; }
  const palette = quantize(merged, colors, { format: 'rgb565' });
  const gif = GIFEncoder();
  for (let i = 0; i < frames.length; i++){
    const idx = applyPalette(frames[i], palette, 'rgb565');
    gif.writeFrame(idx, rec.w, rec.h, i === 0 ? { palette, delay } : { delay });
  }
  gif.finish();
  const buf = Buffer.from(gif.bytes());
  writeFileSync(file, buf);
  console.log('gif', file.split('/').pop(), frames.length + ' frames', (buf.length / 1024).toFixed(0) + 'KB');
}

async function state(){ return ev('window.__debug.state()'); }
async function chainCells(){ return ev('window.__debug.findChain()'); }

async function dragChain(chain, { hold = 0, stepDelay = 45, before = 0 } = {}){
  const pts = [];
  for (const [r, c] of chain) pts.push(await ev(`window.__debug.cellClient(${r},${c})`));
  await mouse('mousePressed', pts[0].x, pts[0].y, 1);
  for (let k = 1; k < pts.length; k++){ await sleep(stepDelay); await mouse('mouseMoved', pts[k].x, pts[k].y, 1); }
  if (before){ await sleep(stepDelay); await mouse('mouseMoved', pts[pts.length - 1].x, pts[pts.length - 1].y, 1); await sleep(before); }
  await mouse('mouseReleased', pts[pts.length - 1].x, pts[pts.length - 1].y, 0);
}
const specialCount = st => st.grid.reduce((n, row) => n + row.filter(c => c && c.special).length, 0);

async function settle(){ for (let i = 0; i < 20; i++){ const st = await state(); if (!st.busy) return st; await sleep(120); } return state(); }

// ---------- 1. 选关页 ----------
await shot('01-home.png');

// ---------- 2. 进入第一关（点卡片）并录一段「连线消除」动图 ----------
let st = await state();
const c0 = await ev('window.__debug.cardClient(0)');
await mouse('mousePressed', c0.x, c0.y, 1); await mouse('mouseReleased', c0.x, c0.y, 0);
await sleep(1100); await settle();

// 找一条 ≥5 的星线（能成招），没有就先随手消一步再看
let good = null;
for (let attempt = 0; attempt < 8; attempt++){
  st = await settle();
  if (st.overlay) break;
  const chain = await chainCells();
  if (Array.isArray(chain) && chain.length >= 5){ good = chain; break; }
  if (Array.isArray(chain) && chain.length >= 3 && attempt >= 4){ good = chain; break; }
  if (Array.isArray(chain) && chain.length >= 3){
    await dragChain(chain, { stepDelay: 25 });
    await sleep(900);
  } else { await sleep(300); }
}
if (!good) throw new Error('no good chain for demo');

// 录制：按下 → 逐颗滑过（留 260ms 展示完整星线）→ 松手 → 余波
await ev('window.__recStart()');
await sleep(180);
await dragChain(good, { stepDelay: 70, before: 260 });
await sleep(1900);
let rec = await ev('window.__recStop()');
encodeGif(rec, join(ROOT, 'docs/demo-move.gif'), { delay: 90, colors: 200 });
await sleep(500);

// ---------- 3. 连线进行中的静态截图 ----------
for (let attempt = 0; attempt < 10; attempt++){
  st = await settle();
  if (st.overlay) break;
  const chain = await chainCells();
  if (!Array.isArray(chain) || chain.length < 4) { await sleep(250); continue; }
  const pts = [];
  for (const [r, c] of chain) pts.push(await ev(`window.__debug.cellClient(${r},${c})`));
  await mouse('mousePressed', pts[0].x, pts[0].y, 1);
  for (let k = 1; k < pts.length; k++){ await sleep(60); await mouse('mouseMoved', pts[k].x, pts[k].y, 1); }
  await sleep(170);
  await shot('02-chain.png');
  await mouse('mouseReleased', pts[pts.length - 1].x, pts[pts.length - 1].y, 0);
  await sleep(900);
  break;
}

// ---------- 4. 特殊星（星梭/星爆）截图：在仙后座刷出特殊星 ----------
for (let board = 0; board < 4; board++){
  await ev('startLevel(1)'); await sleep(1200); await settle();
  let caught = false;
  for (let i = 0; i < 8 && !caught; i++){
    st = await settle(); if (st.overlay) break;
    const before = specialCount(st);
    const chain = await chainCells(); if (!Array.isArray(chain) || chain.length < 3) break;
    await dragChain(chain, { stepDelay: 30 });
    await sleep(620);
    st = await settle();
    if (specialCount(st) > before && !st.overlay){
      await sleep(260); // 让「星梭/星爆」飘字和光环留在画面上
      await shot('03-special.png'); caught = true;
      await sleep(600);
    }
  }
  if (caught) break;
}

// ---------- 5. 星尘关卡（天琴座）----------
await ev('startLevel(4)'); await sleep(1300);
await shot('04-dust.png');

// ---------- 6. 通关结算截图 + 「点亮星座」动图 ----------
let won = false;
for (let board = 0; board < 6 && !won; board++){
  await ev('startLevel(0)'); await sleep(1100); await settle();
  for (let i = 0; i < 20; i++){
    st = await settle(); if (st.overlay) break;
    const chain = await chainCells(); if (!Array.isArray(chain) || chain.length < 3) break;
    await dragChain(chain, { stepDelay: 28 });
    await sleep(650);
  }
  st = await state();
  if (st.overlay && st.overlay.type === 'win') won = true;
}
if (won){
  await sleep(700);
  await shot('05-win.png');
  await ev('window.__recStart()');
  await sleep(2100);
  const rec2 = await ev('window.__recStop()');
  encodeGif(rec2, join(ROOT, 'docs/demo-win.gif'), { delay: 90, colors: 200 });
} else {
  console.log('WARN: could not win within retries');
}

console.log('errors:', JSON.stringify(errors));
ws.close(); chrome.kill();
process.exit(0);
