/*
 * 《拾星》关卡通关率校验（四方向、按颜色配额判定）
 * 复制自 index.html 的 LEVELS 数值（改关卡后同步这里）
 * 运行：node tools/level-check.js
 */
const ROWS = 6, COLS = 6, COLORS = 4;
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

const LEVELS = [
  { name: '北斗七星', colors: [1, 0, 2, 1, 3, 0, 2], cost: 4, steps: 14, dust: 0 },
  { name: '仙后座', colors: [0, 2, 1, 2, 3], cost: 6, steps: 14, dust: 0 },
  { name: '猎户座', colors: [0, 1, 2, 3, 1, 0, 3], cost: 5, steps: 15, dust: 2 },
  { name: '天鹅座', colors: [3, 0, 1, 2, 0, 3, 1], cost: 6, steps: 15, dust: 2 },
  { name: '天琴座', colors: [2, 3, 1, 0, 3], cost: 7, steps: 13, dust: 3 },
  { name: '天蝎座', colors: [1, 2, 0, 3, 1, 0, 2, 1, 3], cost: 5, steps: 14, dust: 4 }
];

function mulberry32(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function comps(g, blocked){
  const seen = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const out = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++){
    if (seen[r][c] || blocked[r][c]) continue;
    const col = g[r][c], stack = [[r, c]], cells = [];
    seen[r][c] = true;
    while (stack.length){
      const [y, x] = stack.pop(); cells.push([y, x]);
      for (const [dy, dx] of DIRS){
        const ny = y + dy, nx = x + dx;
        if (ny < 0 || ny >= ROWS || nx < 0 || nx >= COLS || seen[ny][nx] || blocked[ny][nx]) continue;
        if (g[ny][nx] !== col) continue;
        seen[ny][nx] = true; stack.push([ny, nx]);
      }
    }
    if (cells.length >= 3) out.push({ col, cells });
  }
  return out;
}

function newGrid(rnd, dust){
  for (let t = 0; t < 600; t++){
    const g = []; for (let r = 0; r < ROWS; r++){ const row = []; for (let c = 0; c < COLS; c++) row.push(Math.floor(rnd() * COLORS)); g.push(row); }
    const blocked = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
    const all = []; for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) all.push([r, c]);
    for (let i = all.length - 1; i > 0; i--){ const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    for (let i = 0; i < dust; i++) blocked[all[i][0]][all[i][1]] = true;
    if (comps(g, blocked).length) return { g, blocked };
  }
  throw new Error('grid gen failed');
}

function clearCells(st, comp, rnd){
  const { g, blocked } = st;
  const dead = new Set(comp.cells.map(([r, c]) => r * COLS + c));
  // 相邻震散星尘
  for (const [r, c] of comp.cells) for (const [dy, dx] of DIRS){
    const nr = r + dy, nc = c + dx;
    if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && blocked[nr][nc]) blocked[nr][nc] = false;
  }
  for (let c = 0; c < COLS; c++){
    const surv = [];
    for (let r = ROWS - 1; r >= 0; r--) if (!dead.has(r * COLS + c)) surv.push(g[r][c]);
    while (surv.length < ROWS) surv.push(Math.floor(rnd() * COLORS));
    for (let r = ROWS - 1, i = 0; r >= 0; r--, i++) g[r][c] = surv[i];
  }
}

function play(seed, def, policy){
  const rnd = mulberry32(seed);
  const st = newGrid(rnd, def.dust);
  const need = [0, 0, 0, 0];
  def.colors.forEach(c => need[c] += def.cost);
  const got = [0, 0, 0, 0];
  let moves = 0;
  const done = () => got.every((v, i) => v >= need[i]);
  while (moves < def.steps && !done()){
    let cs = comps(st.g, st.blocked);
    if (!cs.length){ st.g = newGrid(rnd, 0).g; cs = comps(st.g, st.blocked); if (!cs.length) break; }
    for (const c of cs) c.len = c.cells.length;
    cs.sort((a, b) => b.len - a.len);
    let pick;
    if (policy === 'greedy') pick = cs[0];
    else { const small = cs.filter(x => x.len <= 4); pick = small.length ? small[Math.floor(rnd() * small.length)] : cs[0]; }
    got[pick.col] += pick.len + Math.max(0, pick.len - 3);
    clearCells(st, pick, rnd);
    moves++;
  }
  return { win: done(), moves, got };
}

const SCAN = process.argv[2] === 'scan';
if (SCAN){
  for (const base of LEVELS){
    const line = [];
    for (const cost of [4, 5, 6, 7, 8, 9, 10]){
      const def = Object.assign({}, base, { cost });
      const N = 1200; const r = {};
      for (const policy of ['casual', 'greedy']){
        let win = 0;
        for (let i = 0; i < N; i++) if (play(i * 104729 + 7, def, policy).win) win++;
        r[policy] = (win / N * 100).toFixed(0);
      }
      line.push(`cost=${cost}(总${cost * base.colors.length}): c${r.casual}%/g${r.greedy}%`);
    }
    console.log(base.name + ' | ' + line.join('  '));
  }
} else {
  for (const def of LEVELS){
    const N = 3000; const res = {};
    for (const policy of ['casual', 'greedy']){
      let win = 0;
      for (let i = 0; i < N; i++) if (play(i * 104729 + 7, def, policy).win) win++;
      res[policy] = (win / N * 100).toFixed(1);
    }
    let sum = 0, cnt = 0;
    for (let i = 0; i < 1500; i++){ const r = play(i * 7919 + 13, def, 'greedy'); if (r.win){ sum += def.steps - r.moves; cnt++; } }
    console.log(`${def.name.padEnd(4, '　')} 目标=${String(def.colors.length * def.cost).padStart(2)} 步数=${def.steps} 星尘=${def.dust} | casual 通关率 ${res.casual}% | greedy 通关率 ${res.greedy}% | 通关者平均剩余步数 ${(cnt ? sum / cnt : 0).toFixed(1)}`);
  }
}
