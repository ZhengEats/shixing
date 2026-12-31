/* 把 6MB 的 PNG 插画压成手机友好的 WebP，并生成主屏幕图标（纯 Chrome Canvas，不依赖外部库） */
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9381;
const ROOT = 'C:/Users/71950/data/document/99 个人/games/shixing';
const BG_DATA = 'data:image/png;base64,' + readFileSync(join(ROOT, 'assets/stargazer.png')).toString('base64');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const profile = mkdtempSync(join(tmpdir(), 'shixing-assets-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--mute-audio',
  '--allow-file-access-from-files', '--proxy-server=direct://', '--proxy-bypass-list=*',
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
let msgId = 0; const pending = new Map();
ws.onmessage = ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)){
    const { res, rej } = pending.get(m.id); pending.delete(m.id);
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
  }
};
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++msgId; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
const ev = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails));
  return r.result.value;
};
const saveDataUrl = (dataUrl, file) => {
  const b64 = dataUrl.split(',')[1];
  writeFileSync(file, Buffer.from(b64, 'base64'));
};

await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate', { url: 'about:blank' });

// 1) 背景图 → 1242 宽 WebP（质量 0.82）
const webp = await ev(`(async () => {
  const img = new Image(); img.src = ${JSON.stringify(BG_DATA)};
  await img.decode();
  const W = 1242, H = Math.round(img.height * W / img.width);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  x.drawImage(img, 0, 0, W, H);
  return c.toDataURL('image/webp', 0.82);
})()`);
saveDataUrl(webp, join(ROOT, 'assets/stargazer.webp'));

// 2) 主屏幕图标 180×180：深空底 + 金色四芒星
const icon = await ev(`(() => {
  const S = 180, c = document.createElement('canvas'); c.width = S; c.height = S;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(S * 0.5, S * 0.42, S * 0.05, S * 0.5, S * 0.5, S * 0.75);
  g.addColorStop(0, '#2a3270'); g.addColorStop(0.55, '#111638'); g.addColorStop(1, '#05070f');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 40; i++){
    const a = i * 2.399, r = Math.sqrt(i / 40) * S * 0.48;
    x.fillStyle = 'rgba(255,255,255,' + (0.15 + (i % 5) * 0.1) + ')';
    x.beginPath(); x.arc(S/2 + Math.cos(a) * r, S/2 + Math.sin(a) * r, 0.8 + (i % 3) * 0.5, 0, 6.283); x.fill();
  }
  function star(cx, cy, R, r, rot, col){
    x.save(); x.translate(cx, cy); x.rotate(rot);
    const gl = x.createRadialGradient(0, 0, 0, 0, 0, R * 1.3);
    gl.addColorStop(0, 'rgba(255,225,150,0.55)'); gl.addColorStop(1, 'rgba(255,225,150,0)');
    x.fillStyle = gl; x.beginPath(); x.arc(0, 0, R * 1.3, 0, 6.283); x.fill();
    x.fillStyle = col; x.beginPath();
    for (let i = 0; i < 8; i++){
      const ang = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r : R;
      const px = Math.cos(ang) * rr, py = Math.sin(ang) * rr;
      i ? x.lineTo(px, py) : x.moveTo(px, py);
    }
    x.closePath(); x.fill(); x.restore();
  }
  star(S * 0.34, S * 0.36, 20, 5, 0.2, '#8ff0ff');
  star(S * 0.66, S * 0.62, 17, 4.5, 0.5, '#ff9fd6');
  star(S * 0.5, S * 0.5, 54, 13, 0, '#ffe9a8');
  return c.toDataURL('image/png');
})()`);
saveDataUrl(icon, join(ROOT, 'assets/icon-180.png'));

console.log('webp bytes:', statSync(join(ROOT, 'assets/stargazer.webp')).size, '(png was', statSync(join(ROOT, 'assets/stargazer.png')).size + ')');
console.log('icon bytes:', statSync(join(ROOT, 'assets/icon-180.png')).size);
ws.close(); chrome.kill();
process.exit(0);
