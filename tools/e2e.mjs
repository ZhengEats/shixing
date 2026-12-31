/* 《拾星》无头浏览器端到端验证：真实鼠标拖拽走通 选关 → 连线消除 → 结算 */
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9377;
const URL = process.env.SHIXING_URL || 'file:///C:/Users/71950/data/document/99%20%E4%B8%AA%E4%BA%BA/games/shixing/index.html';
const OUT = 'C:/Users/71950/data/document/99 个人/games/shixing/tools';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const profile = mkdtempSync(join(tmpdir(), 'shixing-e2e-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--mute-audio',
  '--proxy-server=direct://', '--proxy-bypass-list=*',
  '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile,
  '--window-size=420,900', '--force-device-scale-factor=1', 'about:blank'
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
let msgId = 0; const pending = new Map(); const consoleErrors = []; const exceptions = [];
ws.onmessage = ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)){ const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); return; }
  if (m.method === 'Runtime.exceptionThrown') exceptions.push(m.params.exceptionDetails && (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) consoleErrors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') consoleErrors.push(m.params.entry.text);
};
function send(method, params = {}){
  return new Promise((res, rej) => { const id = ++msgId; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
}
async function ev(expr){
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails));
  return r.result.value;
}
async function shot(name){
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(OUT, name), Buffer.from(r.data, 'base64'));
}
const mouse = (type, x, y, buttons = 0) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });

await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
await send('Page.navigate', { url: URL });
await sleep(2200);

const log = [];
const st0 = await ev('window.__debug && window.__debug.state()');
log.push('loaded: ' + JSON.stringify({ screen: st0 && st0.screen, cards: st0 && st0.cards.length, overlay: st0 && st0.overlay }));
await shot('e2e-home.png');

// 点第 1 张卡片进入第一关
const c0 = await ev('window.__debug.cardClient(0)');
await mouse('mousePressed', c0.x, c0.y, 1); await mouse('mouseReleased', c0.x, c0.y, 0);
await sleep(900);
let st = await ev('window.__debug.state()');
log.push('after card click: ' + JSON.stringify({ screen: st.screen, level: st.levelIdx, steps: st.steps, nodes: st.nodes.length }));
await shot('e2e-play.png');

// 用真实鼠标拖拽连续走招，直到结算
let moves = 0, sawSpecial = false;
for (let i = 0; i < 26; i++){
  st = await ev('window.__debug.state()');
  if (st.overlay) break;
  if (st.busy){ await sleep(350); continue; }
  const chain = await ev('window.__debug.findChain()');
  if (!Array.isArray(chain) || chain.length < 3){ log.push('no chain found!'); break; }
  const pts = [];
  for (const [r, c] of chain){ pts.push(await ev(`window.__debug.cellClient(${r},${c})`)); }
  await mouse('mousePressed', pts[0].x, pts[0].y, 1);
  for (let k = 1; k < pts.length; k++){ await sleep(40); await mouse('mouseMoved', pts[k].x, pts[k].y, 1); }
  await sleep(60);
  await mouse('mouseReleased', pts[pts.length - 1].x, pts[pts.length - 1].y, 0);
  moves++;
  await sleep(520);
  st = await ev('window.__debug.state()');
  const sp = st.grid.some(row => row.some(cell => cell && cell.special));
  if (sp) sawSpecial = true;
  log.push(`move ${moves}: chain=${chain.length} stepsLeft=${st.steps} dust=${st.dustCol.join('/')} lit=${st.nodes.filter(n => n.lit).length}/${st.nodes.length} specialOnBoard=${sp} overlay=${st.overlay && st.overlay.type}`);
  if (st.overlay) break;
}
await sleep(500);
st = await ev('window.__debug.state()');
log.push('final: ' + JSON.stringify({ moves, stepsLeft: st.steps, overlay: st.overlay, sawSpecial }));
if (st.overlay) await shot('e2e-overlay.png');

// 若通关：点“下一星座”验证解锁逻辑
if (st.overlay && st.overlay.type === 'win'){
  const btn = st.buttons.find(b => b.id === 'next');
  if (btn){
    const p = await ev(`window.__debug.toClient(${btn.x + btn.w / 2}, ${btn.y + btn.h / 2})`);
    await mouse('mousePressed', p.x, p.y, 1); await mouse('mouseReleased', p.x, p.y, 0);
    await sleep(900);
    const st2 = await ev('window.__debug.state()');
    log.push('after next: ' + JSON.stringify({ screen: st2.screen, level: st2.levelIdx, steps: st2.steps }));
    await shot('e2e-play2.png');
  }
}

const errors = [...exceptions, ...consoleErrors];
console.log(log.join('\n'));
console.log('JS exceptions:', JSON.stringify(exceptions));
console.log('console errors/warnings:', JSON.stringify(consoleErrors));
console.log('ERRORS_TOTAL=' + errors.length);

ws.close(); chrome.kill();
process.exit(0);
