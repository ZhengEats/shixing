/*
 * 《拾星》数值模拟器 v2（四方向相邻连线的连接消除）
 * 规则复刻：6x6、4 色、上下左右相邻同色可连成一条不重复星线，>=3 颗松手消除；
 * 得星屑 = 消除星数 + max(0, 连击数-3)；每消一次扣 1 步；无可行步洗牌不扣步。
 * 特殊星（星梭/星爆）不建模，只统计形状出现频率，因此模拟值偏保守。
 * 策略：greedy=每步取最大连通块；casual=优先拿 3-4 颗小块。
 * 运行：node tools/balance-sim.js
 */
const ROWS = 6, COLS = 6, COLORS = 4;
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];   // 四方向相邻

function mulberry32(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function components(g){
  const seen = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const out = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++){
    if (seen[r][c]) continue;
    const col = g[r][c], stack = [[r, c]], cells = [];
    seen[r][c] = true;
    while (stack.length){
      const [y, x] = stack.pop(); cells.push([y, x]);
      for (const [dy, dx] of DIRS){
        const ny = y + dy, nx = x + dx;
        if (ny < 0 || ny >= ROWS || nx < 0 || nx >= COLS || seen[ny][nx]) continue;
        if (g[ny][nx] !== col) continue;
        seen[ny][nx] = true; stack.push([ny, nx]);
      }
    }
    if (cells.length >= 3) out.push({ col, cells });
  }
  return out;
}

function newGrid(rnd){
  for (let t = 0; t < 500; t++){
    const g = [];
    for (let r = 0; r < ROWS; r++){ const row = []; for (let c = 0; c < COLS; c++) row.push(Math.floor(rnd() * COLORS)); g.push(row); }
    if (components(g).length) return g;
  }
  const g = []; for (let r = 0; r < ROWS; r++) g.push(Array.from({ length: COLS }, () => 0));
  g[0][0] = 1; g[0][1] = 1; g[0][2] = 1; return g;
}

function applyClear(g, comp, rnd){
  const dead = new Set(comp.cells.map(([r, c]) => r * COLS + c));
  for (let c = 0; c < COLS; c++){
    const surv = [];
    for (let r = ROWS - 1; r >= 0; r--) if (!dead.has(r * COLS + c)) surv.push(g[r][c]);
    while (surv.length < ROWS) surv.push(Math.floor(rnd() * COLORS));
    for (let r = ROWS - 1, i = 0; r >= 0; r--, i++) g[r][c] = surv[i];
  }
}

// 在连通块内能否拉出一条 >=len 的无重复星线（DFS，小棋盘够用）
function longestPath(cells){
  const set = new Set(cells.map(([r, c]) => r * COLS + c));
  let best = 0;
  const vis = new Set();
  function dfs(r, c, len){
    if (len > best) best = len;
    if (best >= 14) return;
    for (const [dy, dx] of DIRS){
      const nr = r + dy, nc = c + dx, k = nr * COLS + nc;
      if (!set.has(k) || vis.has(k)) continue;
      vis.add(k); dfs(nr, nc, len + 1); vis.delete(k);
      if (best >= 14) return;
    }
  }
  for (const [r, c] of cells){ vis.add(r * COLS + c); dfs(r, c, 1); vis.delete(r * COLS + c); }
  return best;
}

function play(seed, steps, policy){
  const rnd = mulberry32(seed);
  let g = newGrid(rnd);
  const stats = { dust: 0, moves: 0, specials: 0, shuffle: 0, maxChain: 0 };
  for (let s = 0; s < steps; s++){
    let comps = components(g);
    if (!comps.length){ stats.shuffle++; g = newGrid(rnd); comps = components(g); }
    for (const c of comps) c.len = c.cells.length;
    comps.sort((a, b) => b.len - a.len);
    let pick;
    if (policy === 'greedy') pick = comps[0];
    else {
      const small = comps.filter(x => x.len <= 4);
      pick = small.length ? small[Math.floor(rnd() * small.length)] : comps[0];
    }
    const L = pick.len;
    stats.dust += L + Math.max(0, L - 3);
    stats.maxChain = Math.max(stats.maxChain, L);
    if (L >= 5) stats.specials++;
    applyClear(g, pick, rnd);
    stats.moves++;
  }
  return stats;
}

function pct(arr, p){ const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; }
function report(steps, policy, field, n = 3000){
  const out = [];
  for (let i = 0; i < n; i++) out.push(play(i * 7919 + 13, steps, policy)[field]);
  return { p10: pct(out, .1), p25: pct(out, .25), p50: pct(out, .5), p75: pct(out, .75), p90: pct(out, .9), max: pct(out, 1), avg: out.reduce((a, b) => a + b, 0) / n };
}
function clearRate(steps, target, policy, n = 2000){
  let ok = 0;
  for (let i = 0; i < n; i++) if (play(i * 104729 + 7, steps, policy).dust >= target) ok++;
  return ok / n;
}

// 先看每步大盘的平均分布
{
  const out = [];
  for (let i = 0; i < 4000; i++){ const g = newGrid(mulberry32(i + 1)); out.push(Math.max(...components(g).map(c => c.cells.length), 0)); }
  const hist = {};
  out.forEach(v => hist[v] = (hist[v] || 0) + 1);
  console.log('开局最大同色块尺寸分布:', Object.keys(hist).sort((a, b) => a - b).map(k => k + ':' + (hist[k] / out.length * 100).toFixed(1) + '%').join('  '));
}

console.log('\n步数 | 策略   | 星屑 p10 p25 p50 p75 p90  max  avg');
for (const steps of [12, 13, 14, 15, 16]){
  for (const policy of ['greedy', 'casual']){
    const r = report(steps, policy, 'dust');
    console.log(`${String(steps).padStart(4)} | ${policy.padEnd(6)} | ${[r.p10, r.p25, r.p50, r.p75, r.p90, r.max].map(v => String(v).padStart(3)).join(' ')}  ${r.avg.toFixed(1)}`);
  }
}
console.log('\n特殊星出现率（整局至少出一次 >=5 连通块）：');
for (const steps of [13, 14, 15]){
  for (const policy of ['greedy', 'casual']){
    let c = 0; const n = 2000;
    for (let i = 0; i < n; i++) if (play(i * 31337 + 3, steps, policy).specials > 0) c++;
    console.log(`steps=${steps} ${policy}: ${(c / n * 100).toFixed(1)}%`);
  }
}
console.log('\n目标试算（通关率）：');
const rows = [
  [14, 42], [14, 48], [14, 54],
  [14, 48], [14, 54], [13, 44],
  [15, 50], [15, 56], [15, 62],
  [15, 54], [15, 60], [15, 66],
  [13, 50], [13, 56], [13, 62],
  [14, 56], [14, 62], [14, 68], [14, 74]
];
for (const [s, t] of rows){
  console.log(`steps=${String(s).padStart(3)} target=${String(t).padStart(3)} | casual ${(clearRate(s, t, 'casual') * 100).toFixed(1)}% | greedy ${(clearRate(s, t, 'greedy') * 100).toFixed(1)}%`);
}
