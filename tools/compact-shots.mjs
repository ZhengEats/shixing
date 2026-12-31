/* 把 docs/screenshots/*.png 压成同尺寸 WebP（质量 0.93），并删除 PNG 与临时文件 */
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9389;
const SHOTS = 'C:/Users/71950/data/document/99 个人/games/shixing/docs/screenshots';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const profile = mkdtempSync(join(tmpdir(), 'shixing-webp-'));
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--mute-audio', '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
async function getTarget(){
  for (let i = 0; i < 60; i++){
    try { const l = await (await fetch('http://127.0.0.1:' + PORT + '/json')).json(); const p = l.find(t => t.type === 'page'); if (p) return p; } catch (e) {}
    await sleep(250);
  }
  throw new Error('no chrome');
}
const ws = new WebSocket((await getTarget()).webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pend = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)){ const { res, rej } = pend.get(m.id); pend.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } };
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails));
  return r.result.value;
};
await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate', { url: 'about:blank' });

for (const f of readdirSync(SHOTS).filter(n => n.toLowerCase().endsWith('.png'))){
  const dataUrl = 'data:image/png;base64,' + readFileSync(join(SHOTS, f)).toString('base64');
  const out = await ev(`(async () => {
    const img = new Image(); img.src = ${JSON.stringify(dataUrl)}; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/webp', 0.93);
  })()`);
  const target = f.replace(/\.png$/i, '.webp');
  writeFileSync(join(SHOTS, target), Buffer.from(out.split(',')[1], 'base64'));
  unlinkSync(join(SHOTS, f));
  console.log(target, (readFileSync(join(SHOTS, target)).length / 1024).toFixed(0) + 'KB');
}
ws.close(); chrome.kill();
process.exit(0);
