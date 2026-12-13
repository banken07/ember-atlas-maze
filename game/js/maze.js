// EMBER ATLAS — maze generation, placement and solver.
// Shared by the browser game and the Node audit simulation, so the numbers
// in the README come from the exact module that ships.
export const DIRS = [
  { dx: 0, dy: -1, bit: 1, opp: 4, name: 'north' },
  { dx: 1, dy: 0, bit: 2, opp: 8, name: 'east' },
  { dx: 0, dy: 1, bit: 4, opp: 1, name: 'south' },
  { dx: -1, dy: 0, bit: 8, opp: 2, name: 'west' },
];
export const ALGORITHMS = ['backtracker', 'prim', 'wilson'];
export const ALGO_LABEL = { backtracker: 'Backtracker', prim: "Prim's", wilson: "Wilson's" };

export function rngFrom(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash2(x, y, seed = 0) {
  let h = (x * 374761393 + y * 668265263 + seed * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function blankWalls(w, h) { return new Uint8Array(w * h).fill(15); }
function carve(walls, w, x, y, d) {
  const nx = x + d.dx, ny = y + d.dy;
  walls[y * w + x] &= ~d.bit;
  walls[ny * w + nx] &= ~d.opp;
}
function neighbours(w, h, x, y) {
  const out = [];
  for (const d of DIRS) {
    const nx = x + d.dx, ny = y + d.dy;
    if (nx >= 0 && ny >= 0 && nx < w && ny < h) out.push({ x: nx, y: ny, d });
  }
  return out;
}

function genBacktracker(w, h, rnd) {
  const walls = blankWalls(w, h), seen = new Uint8Array(w * h);
  const stack = [{ x: 0, y: h - 1 }]; seen[(h - 1) * w] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const opts = neighbours(w, h, cur.x, cur.y).filter(n => !seen[n.y * w + n.x]);
    if (!opts.length) { stack.pop(); continue; }
    const n = opts[Math.floor(rnd() * opts.length)];
    carve(walls, w, cur.x, cur.y, n.d);
    seen[n.y * w + n.x] = 1; stack.push({ x: n.x, y: n.y });
  }
  return walls;
}
function genPrim(w, h, rnd) {
  const walls = blankWalls(w, h), inMaze = new Uint8Array(w * h);
  const start = (h - 1) * w; inMaze[start] = 1;
  let frontier = neighbours(w, h, 0, h - 1).map(n => ({ from: { x: 0, y: h - 1 }, ...n }));
  while (frontier.length) {
    const i = Math.floor(rnd() * frontier.length);
    const e = frontier[i]; frontier.splice(i, 1);
    if (inMaze[e.y * w + e.x]) continue;
    carve(walls, w, e.from.x, e.from.y, e.d);
    inMaze[e.y * w + e.x] = 1;
    for (const n of neighbours(w, h, e.x, e.y)) {
      if (!inMaze[n.y * w + n.x]) frontier.push({ from: { x: e.x, y: e.y }, ...n });
    }
  }
  return walls;
}
function genWilson(w, h, rnd) {
  const walls = blankWalls(w, h), inMaze = new Uint8Array(w * h);
  inMaze[(h - 1) * w] = 1;
  let remaining = w * h - 1;
  while (remaining > 0) {
    let sx = 0, sy = 0;
    do { sx = Math.floor(rnd() * w); sy = Math.floor(rnd() * h); } while (inMaze[sy * w + sx]);
    // Loop-erased random walk from (sx,sy) until it hits the maze.
    const path = [{ x: sx, y: sy }], posInPath = new Map([[sy * w + sx, 0]]);
    let cx = sx, cy = sy;
    while (!inMaze[cy * w + cx]) {
      const opts = neighbours(w, h, cx, cy);
      const n = opts[Math.floor(rnd() * opts.length)];
      cx = n.x; cy = n.y;
      const key = cy * w + cx;
      if (posInPath.has(key)) {
        const cut = posInPath.get(key) + 1;
        for (let i = cut; i < path.length; i++) posInPath.delete(path[i].y * w + path[i].x);
        path.length = cut;
      } else if (!inMaze[key]) {
        posInPath.set(key, path.length); path.push({ x: cx, y: cy });
      }
    }
    for (let i = 0; i < path.length; i++) {
      const p = path[i], q = i + 1 < path.length ? path[i + 1] : { x: cx, y: cy };
      const d = DIRS.find(dd => p.x + dd.dx === q.x && p.y + dd.dy === q.y);
      if (d) carve(walls, w, p.x, p.y, d);
      if (!inMaze[p.y * w + p.x]) { inMaze[p.y * w + p.x] = 1; remaining--; }
    }
  }
  return walls;
}
const GENERATORS = { backtracker: genBacktracker, prim: genPrim, wilson: genWilson };

export const DISTRICTS = [
  { name: 'Cinder Gate', w: 15, h: 10, gates: 1, wardens: 0, embers: 8, seed: 7227404 },
  { name: 'Ashen Steps', w: 17, h: 11, gates: 1, wardens: 1, embers: 9, seed: 630581 },
  { name: 'Kiln Rows', w: 19, h: 12, gates: 2, wardens: 1, embers: 10, seed: 4820847 },
  { name: "Warden's Margin", w: 21, h: 13, gates: 2, wardens: 2, embers: 11, seed: 5869245 },
  { name: 'Portal Reefs', w: 23, h: 14, gates: 2, wardens: 2, embers: 12, seed: 13620301 },
  { name: 'Slag Gardens', w: 24, h: 15, gates: 2, wardens: 3, embers: 13, seed: 1472847 },
  { name: 'Obsidian Choir', w: 25, h: 16, gates: 3, wardens: 3, embers: 13, seed: 16450206 },
  { name: 'Furnace Deep', w: 27, h: 17, gates: 3, wardens: 3, embers: 14, seed: 2941275 },
  { name: 'Ember Throne', w: 28, h: 18, gates: 3, wardens: 4, embers: 15, seed: 1161992 },
  { name: 'Ashfall Vaults', w: 30, h: 19, gates: 3, wardens: 4, embers: 16, seed: 2210426 },
  { name: 'The Last Lantern', w: 32, h: 21, gates: 3, wardens: 5, embers: 17, seed: 850059 },
  { name: 'Gatekeeper Heart', w: 33, h: 22, gates: 3, wardens: 5, embers: 18, seed: 4411955, boss: true },
];
export const TOTAL_EMBERS = DISTRICTS.reduce((s, d) => s + d.embers, 0);

export function edgeKey(w, x, y, nx, ny) {
  const a = y * w + x, b = ny * w + nx;
  return a < b ? a * 100000 + b : b * 100000 + a;
}

// Build one district: perfect maze, gates sealed on the unique solution
// route, each key placed in the region before its gate, so the exit is
// unreachable without collecting keys in order.
export function buildDistrict(def, seed, algorithm = 'backtracker') {
  const { w, h } = def;
  const rnd = rngFrom(seed);
  const walls = GENERATORS[algorithm](w, h, rnd);
  const start = { x: 0, y: h - 1 }, exit = { x: w - 1, y: 0 };
  const route = bfsPath(w, h, walls, start, exit, null);
  const gates = [], keys = [];
  const gateEdges = new Set();
  const cuts = [];
  for (let i = 0; i < def.gates; i++) {
    const frac = (i + 1) / (def.gates + 1);
    let idx = Math.max(2, Math.min(route.length - 3, Math.floor(route.length * frac)));
    while (cuts.includes(idx) && idx < route.length - 3) idx++;
    cuts.push(idx);
  }
  cuts.sort((a, b) => a - b);
  let regionStart = start;
  cuts.forEach((idx, gi) => {
    const a = route[idx], b = route[idx + 1];
    const ek = edgeKey(w, a.x, a.y, b.x, b.y);
    gateEdges.add(ek);
    gates.push({ id: gi, ax: a.x, ay: a.y, bx: b.x, by: b.y, edge: ek, open: false });
    // Key: farthest reachable cell from region start without crossing any
    // gate sealed so far (including this one), off the main route if possible.
    const dist = bfsDist(w, h, walls, regionStart, gateEdges);
    const onRoute = new Set(route.slice(0, idx + 1).map(p => p.y * w + p.x));
    let best = null, bestScore = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = dist[y * w + x];
      if (d < 3) continue;
      if ((x === start.x && y === start.y) || (x === exit.x && y === exit.y)) continue;
      if (keys.some(k => k.x === x && k.y === y)) continue;
      const score = d + (onRoute.has(y * w + x) ? 0 : 6) + rnd() * 2;
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
    if (!best) { // tiny region fallback: deepest cell on the route itself
      let bd = -1;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const d = dist[y * w + x];
        if (d > bd && !(x === start.x && y === start.y)) { bd = d; best = { x, y }; }
      }
    }
    keys.push({ id: gi, x: best.x, y: best.y, taken: false });
    regionStart = b;
  });

  const used = new Set([start.y * w + start.x, exit.y * w + exit.x,
    ...keys.map(k => k.y * w + k.x)]);
  const freeCells = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!used.has(y * w + x)) freeCells.push({ x, y });
  }
  const shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1));[arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  shuffle(freeCells);
  const take = n => freeCells.splice(0, Math.min(n, freeCells.length));
  const embers = take(def.embers).map((p, i) => ({ id: i, ...p, taken: false }));
  const flasks = take(2).map((p, i) => ({ id: i, ...p, taken: false }));
  const traps = take(Math.max(2, Math.floor(w / 6))).map((p, i) => ({ id: i, ...p }));
  const checkpoints = take(2).map((p, i) => ({ id: i, ...p, lit: false }));
  const portalCells = take(2);
  const portals = portalCells.length === 2
    ? [{ ...portalCells[0], pair: 1 }, { ...portalCells[1], pair: 0 }] : [];
  // Wardens spawn away from the start, spread over the board.
  const far = freeCells.filter(p => Math.abs(p.x - start.x) + Math.abs(p.y - start.y) > (w + h) / 3);
  const types = ['patrol', 'chaser', 'sentry', 'stalker'];
  const wardens = [];
  for (let i = 0; i < def.wardens && far.length; i++) {
    const p = far.splice(Math.floor(rnd() * far.length), 1)[0];
    wardens.push({ id: i, type: types[i % 4], x: p.x, y: p.y, home: { ...p }, dir: i % 4, alert: false, cooldown: 0 });
  }
  const boss = def.boss ? { x: exit.x - 1, y: exit.y + 1, hp: 3, maxHp: 3, phase: 1, alive: true, cooldown: 0 } : null;
  return { def, w, h, walls, start, exit, route, gates, keys, embers, flasks, traps, checkpoints, portals, wardens, boss, seed, algorithm };
}

export function openNeighbours(maze, x, y, blockedEdges) {
  const out = [];
  for (const d of DIRS) {
    if (maze.walls[y * maze.w + x] & d.bit) continue;
    const nx = x + d.dx, ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= maze.w || ny >= maze.h) continue;
    if (blockedEdges && blockedEdges.has(edgeKey(maze.w, x, y, nx, ny))) continue;
    out.push({ x: nx, y: ny, d });
  }
  return out;
}
export function bfsDist(w, h, walls, from, blockedEdges) {
  const dist = new Int32Array(w * h).fill(-1);
  const q = [from]; dist[from.y * w + from.x] = 0;
  const fake = { w, h, walls };
  while (q.length) {
    const cur = q.shift();
    for (const n of openNeighbours(fake, cur.x, cur.y, blockedEdges)) {
      if (dist[n.y * w + n.x] === -1) { dist[n.y * w + n.x] = dist[cur.y * w + cur.x] + 1; q.push(n); }
    }
  }
  return dist;
}
export function bfsPath(w, h, walls, from, to, blockedEdges) {
  const prev = new Int32Array(w * h).fill(-2);
  const q = [from]; prev[from.y * w + from.x] = -1;
  const fake = { w, h, walls };
  while (q.length) {
    const cur = q.shift();
    if (cur.x === to.x && cur.y === to.y) break;
    for (const n of openNeighbours(fake, cur.x, cur.y, blockedEdges)) {
      if (prev[n.y * w + n.x] === -2) { prev[n.y * w + n.x] = cur.y * w + cur.x; q.push(n); }
    }
  }
  if (prev[to.y * w + to.x] === -2) return null;
  const path = []; let cur = to.y * w + to.x;
  while (cur !== -1) { path.push({ x: cur % w, y: Math.floor(cur / w) }); cur = prev[cur]; }
  return path.reverse();
}

// Full state-space solver: position + keys held + gates opened + keys taken.
// Returns { optimal, path, exitWithoutKeys } — exitWithoutKeys proves the
// gate seal: with key pickup disabled the exit must be unreachable.
export function solveDistrict(maze) {
  const { w, h } = maze;
  const gateByEdge = new Map(maze.gates.map(g => [g.edge, g.id]));
  const keyAt = new Map(maze.keys.map(k => [k.y * w + k.x, k.id]));
  const allGates = (1 << maze.gates.length) - 1;
  const run = allowKeys => {
    const startState = { x: maze.start.x, y: maze.start.y, held: 0, gates: 0, taken: 0 };
    const seen = new Set([stateKey(startState)]);
    const q = [{ ...startState, dist: 0, prev: null }];
    const nodes = [q[0]];
    while (q.length) {
      const cur = q.shift();
      if (cur.x === maze.exit.x && cur.y === maze.exit.y && cur.gates === allGates) {
        const path = []; let n = cur;
        while (n) { path.push({ x: n.x, y: n.y }); n = n.prev; }
        return { dist: cur.dist, path: path.reverse() };
      }
      for (const d of DIRS) {
        if (maze.walls[cur.y * w + cur.x] & d.bit) continue;
        const nx = cur.x + d.dx, ny = cur.y + d.dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        let { held, gates, taken } = cur;
        const gid = gateByEdge.get(edgeKey(w, cur.x, cur.y, nx, ny));
        if (gid !== undefined && !(gates & (1 << gid))) {
          if (held <= 0) continue;
          held--; gates |= (1 << gid);
        }
        const kid = keyAt.get(ny * w + nx);
        if (allowKeys && kid !== undefined && !(taken & (1 << kid))) { taken |= (1 << kid); held++; }
        const next = { x: nx, y: ny, held, gates, taken, dist: cur.dist + 1, prev: cur };
        const k = stateKey(next);
        if (seen.has(k)) continue;
        seen.add(k); nodes.push(next); q.push(next);
      }
    }
    return null;
  };
  const stateKey = s => `${s.x},${s.y},${s.held},${s.gates},${s.taken}`;
  const withKeys = run(true);
  const withoutKeys = run(false);
  return {
    optimal: withKeys ? withKeys.dist : null,
    path: withKeys ? withKeys.path : null,
    exitWithoutKeys: withoutKeys !== null,
  };
}
export function parFor(optimal) {
  const moves = Math.ceil(optimal * 1.3);
  return { moves, seconds: Math.round(moves * 0.8) };
}
