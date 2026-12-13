import { DISTRICTS, ALGORITHMS, ALGO_LABEL, buildDistrict, solveDistrict, parFor, openNeighbours, bfsPath, edgeKey, hash2, rngFrom } from './maze.js';
import { sfx, setMuted, isMuted } from './audio.js';

const $ = id => document.getElementById(id);
const board = $('board'), bctx = board.getContext('2d');
const chart = $('chart'), cctx = chart.getContext('2d');
const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
const DIFFS = {
  calm:     { label: 'Calm', radius: 4.2, oilDrain: 0.10, wardenSpeed: 0.55, hearts: 4 },
  standard: { label: 'Standard', radius: 3.4, oilDrain: 0.16, wardenSpeed: 0.8, hearts: 3 },
  tempest:  { label: 'Tempest', radius: 2.8, oilDrain: 0.24, wardenSpeed: 1.0, hearts: 3 },
};
const UPGRADES = [
  { id: 'lantern', icon: '🏮', name: 'Lantern+', max: 3, cost: 5, desc: '+0.5 fog radius per level. See farther into the ash.' },
  { id: 'tank', icon: '🛢️', name: 'Oil Tank', max: 2, cost: 4, desc: '+30 max lantern oil per level.' },
  { id: 'boots', icon: '🥾', name: 'Swift Boots', max: 2, cost: 7, desc: '+15% par time and par bonus per level.' },
  { id: 'charm', icon: '🧿', name: 'Warden Charm', max: 2, cost: 5, desc: 'Longer grace after a warden catches you.' },
  { id: 'ink', icon: '🗺️', name: 'Chart Ink', max: 2, cost: 4, desc: 'The chart inks one extra ring around your lantern.' },
  { id: 'magnet', icon: '🧲', name: 'Ember Magnet', max: 2, cost: 6, desc: 'Embers within 2 cells drift into your pouch.' },
  { id: 'heart', icon: '❤️', name: 'Heart Vessel', max: 2, cost: 8, desc: '+1 heart per level, every district.' },
  { id: 'portal', icon: '🌀', name: 'Portal Attunement', max: 1, cost: 6, desc: 'Portals cost no oil and leave a chart trail.' },
];
const FEATS = [
  ['firstKey','🗝️','First Ember Key'],['sealBreaker','🚪','Seal Breaker'],['dawn','🌅','Dawn Reached'],
  ['untouched','🕊️','Untouched'],['parStar','⭐','Par Star'],['fullChart','🧭','Full Chart'],
  ['emberSweep','💎','Ember Sweep'],['portal','🌀','Ink Current'],['scent','👃','Scent Lost'],
  ['flask','🔥','Second Flame'],['flag','🚩','Flag Planted'],['equipped','⬆️','Better Equipped'],
  ['fullKit','🎒','Full Kit'],['tempest','🌪️','Tempest Walker'],['noThread','🧵','No Thread'],
  ['threeSeals','🔱','Three Seals'],['halfSea','⚓','Half the Sea'],['heartSea','👑','Heart of the Ink Sea'],
  ['bossHit','⚔️','Gatekeeper Struck'],['bossDown','🏆','Gatekeeper Felled'],['daily','📅','Daily Chartist'],
  ['endless','♾️','Endless Ash'],['algo','🔀','Three Algorithms'],['rich','🪙','Ember Rich'],
].map(([id, icon, name]) => ({ id, icon, name }));

const save = JSON.parse(localStorage.getItem('ember-atlas-v1') || '{}');
const meta = {
  bank: save.bank || 0, stars: save.stars || {}, feats: new Set(save.feats || []),
  upgrades: save.upgrades || {}, difficulty: save.difficulty || 'standard',
  algorithm: save.algorithm || 'backtracker', algosUsed: new Set(save.algosUsed || []),
  unlocked: save.unlocked || 1,
};
function persist() {
  localStorage.setItem('ember-atlas-v1', JSON.stringify({
    bank: meta.bank, stars: meta.stars, feats: [...meta.feats], upgrades: meta.upgrades,
    difficulty: meta.difficulty, algorithm: meta.algorithm, algosUsed: [...meta.algosUsed], unlocked: meta.unlocked,
  }));
}
const upLv = id => meta.upgrades[id] || 0;
const totalStars = () => Object.values(meta.stars).reduce((a, b) => a + b, 0);

let mode = 'campaign'; // campaign | daily | endless
let districtIdx = 0, endlessLevel = 1;
let maze, sol, par, player, explored, visible;
let moves, seconds, oil, maxOil, hearts, maxHearts, keysHeld, scoreParts, msg;
let hintPath = null, hintUsed = false, paused = false, over = false, cleared = false;
let grace = 0, portalCooldown = 0, bossStrikes = 0, newFeats = [], timer = null, startedAt = 0;
let checkpointPos = null, caught = 0, embersGot = 0;

function defFor() {
  if (mode === 'daily') {
    const d = new Date(); const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    return { def: { name: 'Daily Ashes', w: 25, h: 16, gates: 3, wardens: 3, embers: 14, seed }, seed };
  }
  if (mode === 'endless') {
    const s = Math.min(33, 17 + endlessLevel * 2), hh = Math.min(22, 11 + endlessLevel);
    return { def: { name: `Endless Ash ${endlessLevel}`, w: s, h: hh, gates: Math.min(3, 1 + Math.floor(endlessLevel / 2)), wardens: Math.min(6, endlessLevel), embers: 10 + endlessLevel, seed: 900000 + endlessLevel * 31337 }, seed: 900000 + endlessLevel * 31337 };
  }
  const def = DISTRICTS[districtIdx];
  return { def, seed: def.seed };
}

function loadDistrict() {
  const { def, seed } = defFor();
  maze = buildDistrict(def, seed, meta.algorithm);
  sol = solveDistrict(maze);
  par = parFor(sol.optimal);
  if (upLv('boots')) par.seconds = Math.round(par.seconds * (1 + 0.15 * upLv('boots')));
  player = { ...maze.start }; checkpointPos = { ...maze.start };
  explored = new Set(); visible = new Set();
  moves = 0; seconds = 0; maxOil = 100 + 30 * upLv('tank'); oil = maxOil;
  maxHearts = DIFFS[meta.difficulty].hearts + upLv('heart'); hearts = maxHearts;
  keysHeld = 0; hintPath = null; hintUsed = false; paused = false; over = false; cleared = false;
  grace = 0; portalCooldown = 0; bossStrikes = 0; newFeats = []; caught = 0; embersGot = 0;
  scoreParts = { Keys: 0, Gates: 0, Embers: 0, Checkpoints: 0, Oil: 0, 'Clear bonus': 0, 'Par bonus': 0 };
  msg = def.boss ? 'The Gatekeeper guards the Dawn Gate. Open every seal, then strike it down (Space).'
    : 'Find the ember key, open the sealed gate, reach the Dawn Gate.';
  meta.algosUsed.add(meta.algorithm);
  if (meta.algosUsed.size >= 3) unlockFeat('algo');
  if (mode === 'daily') unlockFeat('daily');
  if (mode === 'endless' && endlessLevel >= 3) unlockFeat('endless');
  hideOverlay(); refreshExplored(); render();
  clearInterval(timer); startedAt = Date.now();
  timer = setInterval(() => {
    if (paused || over || cleared) return;
    seconds++; oil = Math.max(0, oil - 0.12);
    if (oil <= 0) gameOver('Your lantern died in the ash.');
    renderHud();
  }, 1000);
}
function score() { return Object.values(scoreParts).reduce((a, b) => a + b, 0); }
function radius() { return DIFFS[meta.difficulty].radius + 0.5 * upLv('lantern'); }
function refreshExplored() {
  visible = new Set();
  const r = radius(), chartR = r + 1 + upLv('ink');
  for (let y = 0; y < maze.h; y++) for (let x = 0; x < maze.w; x++) {
    const d = Math.hypot(x - player.x, y - player.y);
    if (d <= r) visible.add(y * maze.w + x);
    if (d <= chartR) explored.add(y * maze.w + x);
  }
}
function chartedPct() { return Math.round(100 * explored.size / (maze.w * maze.h)); }
function unlockFeat(id) {
  if (meta.feats.has(id)) return;
  meta.feats.add(id); newFeats.push(id); persist();
  const f = FEATS.find(x => x.id === id);
  toast(`🏅 Feat unlocked: ${f.name}`); sfx.feat();
}
let toastTimer = null;
function toast(text) {
  const t = $('toast'); t.textContent = text; t.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 2600);
}

function tryMove(dx, dy) {
  if (paused || over || cleared) return;
  if (!$('overlay').classList.contains('hidden')) return;
  const d = [{ dx: 0, dy: -1, bit: 1 }, { dx: 1, dy: 0, bit: 2 }, { dx: 0, dy: 1, bit: 4 }, { dx: -1, dy: 0, bit: 8 }]
    .find(dd => dd.dx === dx && dd.dy === dy);
  const nx = player.x + dx, ny = player.y + dy;
  if (nx < 0 || ny < 0 || nx >= maze.w || ny >= maze.h || (maze.walls[player.y * maze.w + player.x] & d.bit)) {
    msg = 'Basalt wall. The ash does not yield that way.'; render(); return;
  }
  const gate = maze.gates.find(g => !g.open && g.edge === edgeKey(maze.w, player.x, player.y, nx, ny));
  if (gate) {
    if (keysHeld <= 0) { msg = 'Sealed gate. An ember key is required — there is no way around.'; render(); return; }
    keysHeld--; gate.open = true; scoreParts.Gates += 200; sfx.gate();
    unlockFeat('sealBreaker');
    if (maze.gates.filter(g => g.open).length >= 3) unlockFeat('threeSeals');
    msg = maze.gates.every(g => g.open) ? 'Every seal is open — reach the Dawn Gate.' : 'Seal broken. Find the next ember key.';
  }
  player = { x: nx, y: ny }; moves++;
  oil = Math.max(0, oil - DIFFS[meta.difficulty].oilDrain * 10);
  sfx.step(); afterStep();
}
function afterStep() {
  refreshExplored();
  const key = maze.keys.find(k => !k.taken && k.x === player.x && k.y === player.y);
  if (key) { key.taken = true; keysHeld++; scoreParts.Keys += 150; sfx.key(); unlockFeat('firstKey'); msg = 'Ember key in hand — the sealed gate is ahead.'; }
  collectEmbers();
  const flask = maze.flasks.find(f => !f.taken && f.x === player.x && f.y === player.y);
  if (flask) { flask.taken = true; oil = Math.min(maxOil, oil + 35); unlockFeat('flask'); msg = 'Oil flask — your lantern flares brighter.'; }
  const cp = maze.checkpoints.find(c => c.x === player.x && c.y === player.y);
  if (cp && !cp.lit) { cp.lit = true; checkpointPos = { x: cp.x, y: cp.y }; scoreParts.Checkpoints += 50; unlockFeat('flag'); msg = 'Checkpoint banner planted.'; }
  const trap = maze.traps.find(t => t.x === player.x && t.y === player.y);
  if (trap) { oil = Math.max(0, oil - 6); moves++; msg = 'Lava pool! The crossing costs oil and a step.'; sfx.hurt(); }
  const portal = maze.portals.find(p => p.x === player.x && p.y === player.y);
  if (portal && portalCooldown <= 0) {
    const other = maze.portals[portal.pair];
    player = { x: other.x, y: other.y }; portalCooldown = 4; unlockFeat('portal'); sfx.portal();
    if (!upLv('portal')) oil = Math.max(0, oil - 3);
    msg = 'Ink current — the portal spits you out elsewhere.';
    refreshExplored();
  }
  if (portalCooldown > 0) portalCooldown--;
  if (grace > 0) grace--;
  moveWardens(); moveBoss();
  if (checkCatch()) return;
  if (player.x === maze.exit.x && player.y === maze.exit.y) {
    if (!maze.gates.every(g => g.open)) msg = 'The Dawn Gate is sealed. Open every gate first.';
    else if (maze.boss && maze.boss.alive) msg = 'The Gatekeeper still stands. Strike it down with Space.';
    else return clearDistrict();
  }
  if (oil <= 0) return gameOver('Your lantern died in the ash.');
  if (chartedPct() >= 90) unlockFeat('fullChart');
  render();
}
function collectEmbers() {
  const reach = upLv('magnet') ? 2 : 0;
  for (const e of maze.embers) {
    if (!e.taken && Math.abs(e.x - player.x) + Math.abs(e.y - player.y) <= reach) {
      e.taken = true; embersGot++; scoreParts.Embers += 100; sfx.ember();
    }
  }
  if (embersGot >= maze.embers.length && maze.embers.length) unlockFeat('emberSweep');
}
function los(ax, ay, bx, by) {
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2;
  for (let i = 1; i < steps; i++) {
    const x = Math.round(ax + (bx - ax) * i / steps), y = Math.round(ay + (by - ay) * i / steps);
    if (Math.abs(x - player.x) + Math.abs(y - player.y) > radius() + 2) return false;
  }
  return Math.hypot(bx - ax, by - ay) <= radius() + 2.5;
}
function moveWardens() {
  const speed = DIFFS[meta.difficulty].wardenSpeed;
  const rnd = rngFrom(maze.seed + moves * 131);
  for (const wd of maze.wardens) {
    wd.alert = los(wd.x, wd.y, player.x, player.y);
    if (wd.type === 'sentry') continue;
    if (rnd() > speed && !wd.alert) continue;
    if (wd.type === 'stalker' && moves % 12 === 0 && Math.hypot(wd.x - player.x, wd.y - player.y) > 6) {
      const spots = openNeighbours(maze, player.x, player.y, null);
      if (spots.length) { const s = spots[Math.floor(rnd() * spots.length)]; wd.x = s.x; wd.y = s.y; wd.alert = true; continue; }
    }
    let next = null;
    if ((wd.type === 'chaser' || wd.type === 'stalker') && wd.alert) {
      const path = bfsPath(maze.w, maze.h, maze.walls, wd, player, null);
      if (path && path.length > 1) next = path[1];
    }
    if (!next) {
      const opts = openNeighbours(maze, wd.x, wd.y, null);
      if (opts.length) next = opts[Math.floor(rnd() * opts.length)];
    }
    if (next) { wd.x = next.x; wd.y = next.y; }
  }
}
function moveBoss() {
  const b = maze.boss; if (!b || !b.alive) return;
  b.phase = b.hp >= 3 ? 1 : b.hp === 2 ? 2 : 3;
  if (moves % (b.phase === 3 ? 1 : 2) !== 0) return;
  if (Math.hypot(b.x - player.x, b.y - player.y) > 9) return;
  const path = bfsPath(maze.w, maze.h, maze.walls, b, player, null);
  if (path && path.length > 1) { b.x = path[1].x; b.y = path[1].y; }
}
function strikeBoss() {
  const b = maze.boss;
  if (!b || !b.alive || Math.abs(b.x - player.x) + Math.abs(b.y - player.y) > 1) return false;
  b.hp--; bossStrikes++; sfx.strike(); unlockFeat('bossHit');
  if (b.hp <= 0) { b.alive = false; unlockFeat('bossDown'); scoreParts['Clear bonus'] += 300; msg = 'The Gatekeeper crumbles to ash. The Dawn Gate is open!'; sfx.boss(); }
  else { msg = `Gatekeeper struck — ${b.hp} HP left, phase ${b.phase + 1} begins.`; sfx.boss(); }
  moves++; afterStep(); return true;
}
function checkCatch() {
  if (grace > 0) return false;
  const hitWarden = maze.wardens.some(wd => wd.x === player.x && wd.y === player.y);
  const hitBoss = maze.boss && maze.boss.alive && maze.boss.x === player.x && maze.boss.y === player.y;
  if (!hitWarden && !hitBoss) return false;
  hearts--; caught++; sfx.hurt();
  if (hearts <= 0) { gameOver(hitBoss ? 'The Gatekeeper claimed your lantern.' : 'The ink wardens claimed your lantern.'); return true; }
  player = { ...checkpointPos }; grace = 6 + 4 * upLv('charm');
  msg = `Caught! ${hearts} heart${hearts === 1 ? '' : 's'} left — back at your checkpoint.`;
  unlockFeat('scent'); refreshExplored(); render(); return true;
}
function clearDistrict() {
  cleared = true;
  const oilBonus = Math.round(oil / maxOil * 100) * 1;
  scoreParts.Oil += Math.floor(oilBonus / 10) * 10;
  scoreParts['Clear bonus'] += 500;
  const parBonus = Math.max(0, Math.round((par.moves - moves) * 2) + Math.max(0, par.seconds - seconds) * 2);
  scoreParts['Par bonus'] += parBonus;
  const stars = moves <= par.moves ? 3 : moves <= par.moves * 1.4 ? 2 : 1;
  if (mode === 'campaign') {
    meta.stars[districtIdx] = Math.max(meta.stars[districtIdx] || 0, stars);
    meta.unlocked = Math.max(meta.unlocked, Math.min(12, districtIdx + 2));
    if (districtIdx >= 5) unlockFeat('halfSea');
    if (districtIdx === 11) unlockFeat('heartSea');
  }
  meta.bank += embersGot;
  if (meta.bank >= 50) unlockFeat('rich');
  unlockFeat('dawn');
  if (caught === 0) unlockFeat('untouched');
  if (stars === 3) unlockFeat('parStar');
  if (!hintUsed) unlockFeat('noThread');
  if (meta.difficulty === 'tempest') unlockFeat('tempest');
  if (UPGRADES.every(u => upLv(u.id) >= u.max)) unlockFeat('fullKit');
  persist(); sfx.clear(); render();
  showCleared(stars);
}
function gameOver(why) {
  over = true; sfx.hurt(); render();
  showOverlay(`<div class="overlayCard"><h2>THE LANTERN DIES</h2>
    <p>${why}</p><p>District ${ROMAN[districtIdx] || ''} · ${maze.def.name} — charted ${chartedPct()}% · Moves ${moves} · Score ${score()}</p>
    <div class="overlayBtns"><button onclick="window.__restart()">Try again (R)</button></div></div>`);
}
function fmtTime(s) { return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function objectiveText() {
  const open = maze.gates.filter(g => g.open).length;
  if (cleared) return 'The Dawn Gate is open · this district is charted';
  if (maze.boss && maze.boss.alive && open === maze.gates.length) return 'Every seal is open · strike down the Gatekeeper (Space)';
  if (open === maze.gates.length) return 'Every seal is open · reach the Dawn Gate';
  if (keysHeld > 0) return `Chart the ash · unseal the next gate with your ember key · ${maze.gates.length - open} sealed gate${maze.gates.length - open === 1 ? '' : 's'} to the Dawn Gate`;
  return `Chart the ash · gate ${open}/${maze.gates.length} open · find the next ember key · ${maze.gates.length - open} sealed gate${maze.gates.length - open === 1 ? '' : 's'} to the Dawn Gate`;
}
function renderHud() {
  $('hudTime').textContent = fmtTime(seconds);
  $('hudMoves').textContent = moves;
  $('hudScore').textContent = score();
  $('oilFill').style.width = `${Math.max(0, oil / maxOil * 100)}%`;
  $('oilNum').textContent = Math.ceil(oil);
}
function render() {
  const def = maze.def;
  $('districtName').textContent = mode === 'campaign'
    ? `District ${ROMAN[districtIdx]} · ${def.name}` : def.name;
  $('objective').textContent = objectiveText();
  $('chartPct').textContent = `${chartedPct()}% charted`;
  $('parLine').textContent = `par ${par.moves} moves · ${fmtTime(par.seconds)}`;
  const open = maze.gates.filter(g => g.open).length;
  const hiddenKeys = maze.keys.filter(k => !k.taken).length;
  $('stats').innerHTML = `
    <li>🗝️ Keys ${keysHeld} held · ${hiddenKeys} hidden · Gates ${open}/${maze.gates.length} open</li>
    <li>💎 Embers ${embersGot} / ${maze.embers.length} (+100 each) · bank ${meta.bank}</li>
    <li>♥ Hearts ${hearts} / ${maxHearts} · ${DIFFS[meta.difficulty].label}${maze.boss ? ` · Gatekeeper ${maze.boss.alive ? maze.boss.hp + ' HP' : 'felled'}` : ''}</li>`;
  const parts = Object.entries(scoreParts).filter(([, v]) => v > 0).map(([k, v]) => `${k} +${v}`).join(' · ');
  $('breakdown').textContent = `Score ${score()}${parts ? ' = ' + parts : ''}`;
  $('featsLine').textContent = `🏅 Feats ${meta.feats.size}/24 · ⭐ ${totalStars()}/36 stars`;
  $('message').textContent = msg;
  const danger = maze.wardens.some(wd => wd.alert) || (maze.boss && maze.boss.alive && Math.hypot(maze.boss.x - player.x, maze.boss.y - player.y) <= 4);
  $('danger').classList.toggle('hidden', !danger || cleared || over);
  $('danger').textContent = maze.boss && maze.boss.alive && Math.hypot(maze.boss.x - player.x, maze.boss.y - player.y) <= 4
    ? '⚠ THE GATEKEEPER STIRS — STRIKE WITH SPACE!' : '⚠ INK WARDEN HAS YOUR SCENT — RUN!';
  renderHud(); drawBoard(); drawChart(); drawSelectors();
}
function drawSelectors() {
  $('diffBtns').innerHTML = Object.entries(DIFFS).map(([k, v]) =>
    `<button data-diff="${k}" class="${meta.difficulty === k ? 'on' : ''}">${v.label}</button>`).join('');
  $('algoBtns').innerHTML = ALGORITHMS.map(a =>
    `<button data-algo="${a}" class="${meta.algorithm === a ? 'on' : ''}">${ALGO_LABEL[a]}</button>`).join('');
  document.querySelectorAll('[data-diff]').forEach(b => b.onclick = () => { meta.difficulty = b.dataset.diff; persist(); loadDistrict(); });
  document.querySelectorAll('[data-algo]').forEach(b => b.onclick = () => { meta.algorithm = b.dataset.algo; persist(); loadDistrict(); });
}
function cellGeom() {
  const cs = Math.min(board.width / maze.w, board.height / maze.h);
  return { cs, ox: (board.width - cs * maze.w) / 2, oy: (board.height - cs * maze.h) / 2 };
}
function drawBoard() {
  const { cs, ox, oy } = cellGeom();
  const g = bctx.createRadialGradient(440, 300, 80, 440, 320, 720);
  g.addColorStop(0, '#2a0f16'); g.addColorStop(1, '#0d0509');
  bctx.fillStyle = g; bctx.fillRect(0, 0, board.width, board.height);
  // Fog ember specks + lava glow, deterministic per cell.
  for (let y = 0; y < maze.h; y++) for (let x = 0; x < maze.w; x++) {
    const px = ox + x * cs, py = oy + y * cs, idx = y * maze.w + x;
    if (!explored.has(idx)) {
      bctx.fillStyle = `rgba(20,8,18,${0.55 + hash2(x, y, 3) * 0.3})`;
      bctx.fillRect(px, py, cs, cs);
      if (hash2(x, y, 7) > 0.72) {
        bctx.fillStyle = `rgba(255,${110 + hash2(x, y, 9) * 80},30,${0.25 + hash2(x, y, 11) * 0.5})`;
        bctx.beginPath(); bctx.arc(px + hash2(x, y, 13) * cs, py + hash2(x, y, 17) * cs, 1.6, 0, 7); bctx.fill();
      }
      if (hash2(x, y, 19) > 0.93) {
        const lg = bctx.createRadialGradient(px + cs / 2, py + cs / 2, 2, px + cs / 2, py + cs / 2, cs * 1.6);
        lg.addColorStop(0, 'rgba(255,90,20,.35)'); lg.addColorStop(1, 'rgba(255,90,20,0)');
        bctx.fillStyle = lg; bctx.fillRect(px - cs, py - cs, cs * 3, cs * 3);
      }
      continue;
    }
    const lit = visible.has(idx), hsh = hash2(x, y, 5);
    bctx.fillStyle = lit ? `rgb(${238 - hsh * 22},${196 - hsh * 26},${138 - hsh * 22})`
      : `rgb(${168 - hsh * 20},${128 - hsh * 18},${92 - hsh * 14})`;
    bctx.fillRect(px, py, cs, cs);
    bctx.strokeStyle = 'rgba(90,50,20,.18)'; bctx.strokeRect(px + .5, py + .5, cs - 1, cs - 1);
    if (hsh > 0.8) { bctx.fillStyle = 'rgba(120,70,30,.25)'; bctx.beginPath(); bctx.arc(px + cs * hsh, py + cs * (1 - hsh), cs * 0.09, 0, 7); bctx.fill(); }
  }
  // Hint thread.
  if (hintPath) {
    bctx.strokeStyle = '#e11d48'; bctx.lineWidth = 2.5; bctx.setLineDash([6, 5]); bctx.beginPath();
    hintPath.forEach((p, i) => { const px = ox + (p.x + .5) * cs, py = oy + (p.y + .5) * cs; i ? bctx.lineTo(px, py) : bctx.moveTo(px, py); });
    bctx.stroke(); bctx.setLineDash([]);
  }
  const icon = (x, y, text, size = 0.72) => {
    bctx.font = `${cs * size}px serif`; bctx.textAlign = 'center'; bctx.textBaseline = 'middle';
    bctx.fillText(text, ox + (x + .5) * cs, oy + (y + .5) * cs + 1);
  };
  for (const t of maze.traps) if (explored.has(t.y * maze.w + t.x)) {
    bctx.fillStyle = '#7c1d05'; bctx.beginPath();
    bctx.ellipse(ox + (t.x + .5) * cs, oy + (t.y + .5) * cs, cs * .36, cs * .26, 0, 0, 7); bctx.fill();
    bctx.fillStyle = '#ff7a1a'; bctx.beginPath();
    bctx.ellipse(ox + (t.x + .5) * cs, oy + (t.y + .5) * cs, cs * .2, cs * .13, 0, 0, 7); bctx.fill();
  }
  for (const p of maze.portals) if (explored.has(p.y * maze.w + p.x)) {
    bctx.strokeStyle = '#22d3ee'; bctx.lineWidth = 3;
    bctx.beginPath(); bctx.arc(ox + (p.x + .5) * cs, oy + (p.y + .5) * cs, cs * .3, 0, 7); bctx.stroke();
    bctx.strokeStyle = '#a5f3fc'; bctx.beginPath(); bctx.arc(ox + (p.x + .5) * cs, oy + (p.y + .5) * cs, cs * .16, 0, 7); bctx.stroke();
  }
  for (const e of maze.embers) if (!e.taken && explored.has(e.y * maze.w + e.x)) {
    const px = ox + (e.x + .5) * cs, py = oy + (e.y + .5) * cs;
    bctx.fillStyle = '#f472b6'; bctx.beginPath();
    bctx.moveTo(px, py - cs * .3); bctx.lineTo(px + cs * .2, py); bctx.lineTo(px, py + cs * .3); bctx.lineTo(px - cs * .2, py);
    bctx.closePath(); bctx.fill(); bctx.strokeStyle = '#831843'; bctx.lineWidth = 1.5; bctx.stroke();
  }
  for (const f of maze.flasks) if (!f.taken && explored.has(f.y * maze.w + f.x)) icon(f.x, f.y, '🔥', 0.62);
  for (const c of maze.checkpoints) if (explored.has(c.y * maze.w + c.x)) icon(c.x, c.y, c.lit ? '🚩' : '🏳️', 0.6);
  for (const k of maze.keys) if (!k.taken && explored.has(k.y * maze.w + k.x)) icon(k.x, k.y, '🗝️', 0.7);
  // Walls over explored cells only — fog never leaks the maze.
  bctx.lineCap = 'round';
  for (let y = 0; y < maze.h; y++) for (let x = 0; x < maze.w; x++) {
    if (!explored.has(y * maze.w + x)) continue;
    const px = ox + x * cs, py = oy + y * cs, wbits = maze.walls[y * maze.w + x];
    const segs = [];
    if (wbits & 1) segs.push([px, py, px + cs, py]);
    if (wbits & 2) segs.push([px + cs, py, px + cs, py + cs]);
    if (wbits & 4) segs.push([px, py + cs, px + cs, py + cs]);
    if (wbits & 8) segs.push([px, py, px, py + cs]);
    for (const [x1, y1, x2, y2] of segs) {
      bctx.strokeStyle = 'rgba(40,16,8,.55)'; bctx.lineWidth = Math.max(4, cs * 0.16);
      bctx.beginPath(); bctx.moveTo(x1, y1 + 2); bctx.lineTo(x2, y2 + 2); bctx.stroke();
      bctx.strokeStyle = visible.has(y * maze.w + x) ? '#5b2a12' : '#4a2410'; bctx.lineWidth = Math.max(3, cs * 0.12);
      bctx.beginPath(); bctx.moveTo(x1, y1); bctx.lineTo(x2, y2); bctx.stroke();
      bctx.strokeStyle = 'rgba(255,170,80,.5)'; bctx.lineWidth = 1.4;
      bctx.beginPath(); bctx.moveTo(x1, y1 - 1.5); bctx.lineTo(x2, y2 - 1.5); bctx.stroke();
    }
  }
  // Gates on their sealed edges.
  for (const gt of maze.gates) {
    if (gt.open) continue;
    const mx = ox + (gt.ax + gt.bx + 1) / 2 * cs, my = oy + (gt.ay + gt.by + 1) / 2 * cs;
    if (!explored.has(gt.ay * maze.w + gt.ax) && !explored.has(gt.by * maze.w + gt.bx)) continue;
    bctx.fillStyle = '#6b3410'; bctx.strokeStyle = '#f59e0b'; bctx.lineWidth = 2;
    const gw = cs * 0.62, gh = cs * 0.78;
    bctx.beginPath(); bctx.roundRect(mx - gw / 2, my - gh / 2, gw, gh, 5); bctx.fill(); bctx.stroke();
    bctx.fillStyle = '#fbbf24'; bctx.beginPath(); bctx.arc(mx, my - gh * 0.12, cs * 0.1, 0, 7); bctx.fill();
    bctx.fillRect(mx - 2, my - gh * 0.12, 4, gh * 0.3);
    bctx.font = `bold ${Math.max(8, cs * 0.3)}px Georgia`; bctx.textAlign = 'center';
    bctx.fillStyle = '#1d0b10'; const tw = bctx.measureText('GATE').width + 8;
    bctx.beginPath(); bctx.roundRect(mx - tw / 2, my + gh / 2 - 2, tw, 14, 6); bctx.fill();
    bctx.fillStyle = '#ffd98a'; bctx.fillText('GATE', mx, my + gh / 2 + 8);
  }
  // Exit beacon through fog + START/EXIT chips.
  const ex = ox + (maze.exit.x + .5) * cs, ey = oy + (maze.exit.y + .5) * cs;
  const eg = bctx.createRadialGradient(ex, ey, 2, ex, ey, cs * 2.4);
  eg.addColorStop(0, 'rgba(255,200,80,.85)'); eg.addColorStop(1, 'rgba(255,160,40,0)');
  bctx.fillStyle = eg; bctx.fillRect(ex - cs * 2.4, ey - cs * 2.4, cs * 4.8, cs * 4.8);
  bctx.fillStyle = '#f59e0b'; bctx.beginPath(); bctx.arc(ex, ey, cs * 0.3, 0, 7); bctx.fill();
  bctx.strokeStyle = '#fff7e0'; bctx.lineWidth = 2; bctx.stroke();
  chip(Math.min(ex - 138, board.width - 152), Math.max(8, ey - cs * 0.95), 'EXIT · DAWN GATE');
  chip(ox + 6, oy + maze.h * cs - 24, 'START');
  // Wardens, boss, player.
  for (const wd of maze.wardens) if (visible.has(wd.y * maze.w + wd.x) || explored.has(wd.y * maze.w + wd.x)) drawWarden(wd, cs, ox, oy);
  if (maze.boss && maze.boss.alive) drawBoss(cs, ox, oy);
  drawPlayer(cs, ox, oy);
}
function chip(x, y, text) {
  bctx.font = 'bold 12px Georgia'; const tw = bctx.measureText(text).width + 16;
  bctx.fillStyle = '#1d0b10'; bctx.strokeStyle = '#f59e0b'; bctx.lineWidth = 1.5;
  bctx.beginPath(); bctx.roundRect(x, y, tw, 20, 9); bctx.fill(); bctx.stroke();
  bctx.fillStyle = '#ffd98a'; bctx.textAlign = 'center'; bctx.textBaseline = 'middle';
  bctx.fillText(text, x + tw / 2, y + 11);
}
const WARDEN_STYLE = {
  patrol: ['#134e4a', '#5eead4'], chaser: ['#7f1d1d', '#fca5a5'],
  sentry: ['#312e81', '#a5b4fc'], stalker: ['#581c87', '#d8b4fe'],
};
function drawWarden(wd, cs, ox, oy) {
  const px = ox + (wd.x + .5) * cs, py = oy + (wd.y + .5) * cs, r = cs * 0.42;
  const [body, accent] = WARDEN_STYLE[wd.type];
  if (wd.alert) { bctx.strokeStyle = '#ef4444'; bctx.lineWidth = 2.5; bctx.beginPath(); bctx.arc(px, py, r + 4, 0, 7); bctx.stroke(); }
  bctx.fillStyle = body; bctx.beginPath(); bctx.arc(px, py, r, Math.PI, 0); bctx.lineTo(px + r, py + r); bctx.lineTo(px - r, py + r); bctx.closePath(); bctx.fill();
  bctx.strokeStyle = accent; bctx.lineWidth = 2; bctx.stroke();
  bctx.fillStyle = '#ef4444';
  bctx.beginPath(); bctx.arc(px - r * .35, py - r * .1, r * .14, 0, 7); bctx.arc(px + r * .35, py - r * .1, r * .14, 0, 7); bctx.fill();
  bctx.strokeStyle = '#fff'; bctx.lineWidth = 1.6; bctx.beginPath();
  for (let i = -2; i <= 2; i++) { bctx.moveTo(px + i * r * .3 - 3, py + r * .45); bctx.lineTo(px + i * r * .3, py + r * .75); bctx.lineTo(px + i * r * .3 + 3, py + r * .45); }
  bctx.stroke();
  bctx.strokeStyle = accent; bctx.beginPath();
  bctx.moveTo(px - r * .7, py - r * .8); bctx.quadraticCurveTo(px - r, py - r * 1.25, px - r * .35, py - r * .95);
  bctx.moveTo(px + r * .7, py - r * .8); bctx.quadraticCurveTo(px + r, py - r * 1.25, px + r * .35, py - r * .95); bctx.stroke();
}
function drawBoss(cs, ox, oy) {
  const b = maze.boss, px = ox + (b.x + .5) * cs, py = oy + (b.y + .5) * cs, r = cs * 0.62;
  const g = bctx.createRadialGradient(px, py, 2, px, py, r * 2);
  g.addColorStop(0, 'rgba(239,68,68,.5)'); g.addColorStop(1, 'rgba(239,68,68,0)');
  bctx.fillStyle = g; bctx.fillRect(px - r * 2, py - r * 2, r * 4, r * 4);
  bctx.fillStyle = '#450a0a'; bctx.beginPath(); bctx.arc(px, py, r, Math.PI, 0); bctx.lineTo(px + r, py + r); bctx.lineTo(px - r, py + r); bctx.closePath(); bctx.fill();
  bctx.strokeStyle = '#f59e0b'; bctx.lineWidth = 3; bctx.stroke();
  bctx.font = `${r * 0.9}px serif`; bctx.textAlign = 'center'; bctx.fillText('👑', px, py - r * 0.75);
  bctx.fillStyle = '#fbbf24';
  bctx.beginPath(); bctx.arc(px - r * .35, py - r * .05, r * .15, 0, 7); bctx.arc(px + r * .35, py - r * .05, r * .15, 0, 7); bctx.fill();
  bctx.strokeStyle = '#fff'; bctx.lineWidth = 2; bctx.beginPath();
  for (let i = -2; i <= 2; i++) { bctx.moveTo(px + i * r * .32 - 4, py + r * .45); bctx.lineTo(px + i * r * .32, py + r * .8); bctx.lineTo(px + i * r * .32 + 4, py + r * .45); }
  bctx.stroke();
  // HP bar
  bctx.fillStyle = '#1d0b10'; bctx.fillRect(px - r, py - r - 16, r * 2, 8);
  bctx.fillStyle = '#ef4444'; bctx.fillRect(px - r + 1, py - r - 15, (r * 2 - 2) * b.hp / b.maxHp, 6);
}
function drawPlayer(cs, ox, oy) {
  const px = ox + (player.x + .5) * cs, py = oy + (player.y + .5) * cs, r = cs * 0.46;
  const g = bctx.createRadialGradient(px, py, 2, px, py, cs * 2.2);
  g.addColorStop(0, 'rgba(255,190,90,.5)'); g.addColorStop(1, 'rgba(255,150,50,0)');
  bctx.fillStyle = g; bctx.fillRect(px - cs * 2.2, py - cs * 2.2, cs * 4.4, cs * 4.4);
  bctx.strokeStyle = grace > 0 ? '#5eead4' : '#fff7e0'; bctx.lineWidth = 3;
  bctx.beginPath(); bctx.arc(px, py, r + 4, 0, 7); bctx.stroke();
  bctx.fillStyle = '#b91c1c'; bctx.beginPath(); bctx.arc(px, py + r * .25, r * .85, Math.PI, 0); bctx.lineTo(px + r * .85, py + r); bctx.lineTo(px - r * .85, py + r); bctx.closePath(); bctx.fill();
  bctx.fillStyle = '#fcd9b8'; bctx.beginPath(); bctx.arc(px, py - r * .25, r * .52, 0, 7); bctx.fill();
  bctx.fillStyle = '#78350f'; bctx.beginPath(); bctx.ellipse(px, py - r * .62, r * .95, r * .3, 0, 0, 7); bctx.fill();
  bctx.fillRect(px - r * .45, py - r * 1.05, r * .9, r * .5);
  bctx.fillStyle = '#1f2937';
  bctx.beginPath(); bctx.arc(px - r * .2, py - r * .25, 2.2, 0, 7); bctx.arc(px + r * .2, py - r * .25, 2.2, 0, 7); bctx.fill();
  bctx.font = `${cs * 0.5}px serif`; bctx.textAlign = 'center';
  bctx.fillText('🏮', px + r * 0.95, py + r * 0.45);
}
function drawChart() {
  const w = chart.width, h = chart.height;
  cctx.fillStyle = '#f0d9ae'; cctx.fillRect(0, 0, w, h);
  cctx.strokeStyle = 'rgba(122,75,29,.25)';
  for (let i = 1; i < 6; i++) { cctx.beginPath(); cctx.moveTo(0, h * i / 6); cctx.lineTo(w, h * i / 6); cctx.stroke(); }
  const cs = Math.min((w - 16) / maze.w, (h - 16) / maze.h);
  const ox = (w - cs * maze.w) / 2, oy = (h - cs * maze.h) / 2;
  cctx.fillStyle = 'rgba(180,140,90,.35)';
  cctx.fillRect(ox, oy, cs * maze.w, cs * maze.h);
  cctx.strokeStyle = '#4a2c10'; cctx.lineWidth = 1.6; cctx.lineCap = 'round';
  for (let y = 0; y < maze.h; y++) for (let x = 0; x < maze.w; x++) {
    if (!explored.has(y * maze.w + x)) continue;
    const px = ox + x * cs, py = oy + y * cs, wb = maze.walls[y * maze.w + x];
    cctx.beginPath();
    if (wb & 1) { cctx.moveTo(px, py); cctx.lineTo(px + cs, py); }
    if (wb & 2) { cctx.moveTo(px + cs, py); cctx.lineTo(px + cs, py + cs); }
    if (wb & 4) { cctx.moveTo(px, py + cs); cctx.lineTo(px + cs, py + cs); }
    if (wb & 8) { cctx.moveTo(px, py); cctx.lineTo(px, py + cs); }
    cctx.stroke();
  }
  const dot = (x, y, color, r = 3.5) => { cctx.fillStyle = color; cctx.beginPath(); cctx.arc(ox + (x + .5) * cs, oy + (y + .5) * cs, r, 0, 7); cctx.fill(); };
  dot(maze.start.x, maze.start.y, '#0f766e');
  for (const k of maze.keys) if (!k.taken && explored.has(k.y * maze.w + k.x)) dot(k.x, k.y, '#b45309');
  dot(maze.exit.x, maze.exit.y, '#f59e0b', 5);
  cctx.font = 'bold 9px Georgia'; cctx.fillStyle = '#7c2d12'; cctx.textAlign = 'right';
  cctx.fillText('DAWN GATE', ox + maze.w * cs, Math.max(9, oy - 2));
  dot(player.x, player.y, '#dc2626', 4);
  cctx.fillStyle = '#7a4b1d'; cctx.font = 'bold 11px Georgia'; cctx.textAlign = 'right';
  cctx.fillText('N ▲', w - 6, h - 6);
}
function showOverlay(html) { const o = $('overlay'); o.innerHTML = html; o.classList.remove('hidden'); }
function hideOverlay() { $('overlay').classList.add('hidden'); $('overlay').innerHTML = ''; }
function featGrid() {
  return `<div class="featGrid">${FEATS.map(f =>
    `<div class="feat ${meta.feats.has(f.id) ? '' : 'locked'}"><span class="icon">${f.icon}</span>${f.name}</div>`).join('')}</div>`;
}
function showFeats() {
  showOverlay(`<div class="overlayCard"><h2>FEATS ${meta.feats.size}/24</h2>
    <p>⭐ ${totalStars()}/36 par stars · 💎 ember bank ${meta.bank}</p>${featGrid()}
    <div class="overlayBtns"><button onclick="window.__close()">Back to the maze</button></div></div>`);
}
function showUpgrades() {
  const cards = UPGRADES.map(u => {
    const lv = upLv(u.id), maxed = lv >= u.max, cost = u.cost + lv * 2;
    return `<div class="upCard"><div class="icon">${u.icon}</div><h4>${u.name}</h4>
      <div class="lv">${'●'.repeat(lv)}${'○'.repeat(u.max - lv)} Lv ${lv}/${u.max}</div>
      <p>${u.desc}</p>
      <button class="buyBtn" ${maxed || meta.bank < cost ? 'disabled' : ''} onclick="window.__buy('${u.id}')">${maxed ? 'MAX' : `Buy · 💎 ${cost}`}</button></div>`;
  }).join('');
  showOverlay(`<div class="overlayCard"><h2>CARTOGRAPHER'S OUTFITTER</h2>
    <p>💎 Ember bank: <strong>${meta.bank}</strong> · ⭐ ${totalStars()}/36 stars · 🏅 Feats ${meta.feats.size}/24</p>
    <div class="cardRow">${cards}</div>
    <h3 style="letter-spacing:2px">Feats</h3>${featGrid()}
    <div class="overlayBtns"><button onclick="window.__close()">Back to the maze</button>
    <button onclick="window.__next()">Next district →</button></div></div>`);
}
function showCleared(stars) {
  const featNames = newFeats.map(id => FEATS.find(f => f.id === id).name).join(', ');
  showOverlay(`<div class="overlayCard"><h2>THE DAWN GATE OPENS</h2>
    <p>${maze.def.name} — charted on ${DIFFS[meta.difficulty].label}</p>
    <p>Time ${fmtTime(seconds)} · Moves ${moves} · Embers ${embersGot}/${maze.embers.length}</p>
    <p><strong>Score ${score()}</strong> · par ${par.moves} moves · ${fmtTime(par.seconds)}</p>
    <div class="stars">${'★'.repeat(stars)}<span class="dim">${'★'.repeat(3 - stars)}</span> <span style="font-size:20px;color:#7c2d12">total ⭐ ${totalStars()}/36</span></div>
    ${featNames ? `<p>🏅 New feats: ${featNames}</p>` : ''}
    <p><em>Spend embers on upgrades, then chart the next district.</em></p>
    <div class="overlayBtns"><button onclick="window.__upgrades()">⬆ Upgrades</button>
    <button onclick="window.__next()">Next district →</button></div></div>`);
}
function useHint() {
  if (over || cleared) return;
  if (oil < 8) { msg = 'Not enough oil for a hint thread.'; render(); return; }
  oil -= 8; hintUsed = true;
  const target = keysHeld > 0 || maze.gates.every(g => g.open) ? maze.exit
    : (maze.keys.find(k => !k.taken) || maze.exit);
  const blocked = new Set(maze.gates.filter(g => !g.open).map(g => g.edge));
  hintPath = bfsPath(maze.w, maze.h, maze.walls, player, target, keysHeld > 0 ? null : blocked)
    || bfsPath(maze.w, maze.h, maze.walls, player, target, null);
  msg = target === maze.exit ? 'A thread of red ink runs toward the Dawn Gate (−8 oil).'
    : 'A thread of red ink runs toward the ember key (−8 oil).';
  render();
}
function nextDistrict() {
  hideOverlay();
  if (mode === 'endless') endlessLevel++;
  else if (mode === 'campaign') districtIdx = Math.min(11, districtIdx + 1);
  loadDistrict();
}
window.__close = () => { hideOverlay(); render(); };
window.__restart = () => loadDistrict();
window.__next = () => nextDistrict();
window.__upgrades = () => showUpgrades();
window.__buy = id => {
  const u = UPGRADES.find(x => x.id === id), lv = upLv(id), cost = u.cost + lv * 2;
  if (lv >= u.max || meta.bank < cost) return;
  meta.bank -= cost; meta.upgrades[id] = lv + 1; persist(); sfx.buy();
  unlockFeat('equipped');
  if (UPGRADES.every(x => upLv(x.id) >= x.max)) unlockFeat('fullKit');
  maxOil = 100 + 30 * upLv('tank'); oil = Math.min(maxOil, oil + 30);
  refreshExplored(); showUpgrades(); renderHud();
};
$('btnHint').onclick = useHint;
$('btnFeats').onclick = showFeats;
$('btnUpgrades').onclick = showUpgrades;
$('btnRestart').onclick = () => loadDistrict();
$('btnNext').onclick = () => nextDistrict();
$('btnDaily').onclick = () => { mode = 'daily'; loadDistrict(); };
$('btnEndless').onclick = () => { mode = 'endless'; endlessLevel = 1; loadDistrict(); };
$('btnCampaign').onclick = () => { mode = 'campaign'; loadDistrict(); };
board.addEventListener('click', ev => {
  const rect = board.getBoundingClientRect();
  const { cs, ox, oy } = cellGeom();
  const cx = Math.floor((ev.clientX - rect.left - ox) / cs), cy = Math.floor((ev.clientY - rect.top - oy) / cs);
  const dx = cx - player.x, dy = cy - player.y;
  if (Math.abs(dx) + Math.abs(dy) === 1) tryMove(dx, dy);
  else { msg = 'Step by step, cartographer — click a neighbouring cell. No shortcuts through the ash.'; render(); }
});
document.addEventListener('keydown', ev => {
  const k = ev.key.toLowerCase();
  const movesMap = { w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };
  if (movesMap[k]) { ev.preventDefault(); tryMove(...movesMap[k]); }
  else if (k === 'h') useHint();
  else if (k === 'f') showFeats();
  else if (k === 'u') showUpgrades();
  else if (k === 'r') loadDistrict();
  else if (k === 'n') nextDistrict();
  else if (k === 'm') { setMuted(!isMuted()); toast(isMuted() ? '🔇 Muted' : '🔊 Sound on'); }
  else if (k === 'p') { paused = !paused; msg = paused ? 'Paused. The ash waits.' : 'The expedition resumes.'; render(); }
  else if (k === ' ') { ev.preventDefault(); if (!strikeBoss()) { paused = !paused; msg = paused ? 'Paused. The ash waits.' : 'The expedition resumes.'; render(); } }
  else if (k === 'escape') hideOverlay();
});

// ---- Screenshot staging: deterministic states from real solver walks ----
function walkSolver(frac) {
  const path = sol.path, steps = Math.floor((path.length - 1) * frac);
  for (let i = 1; i <= steps; i++) {
    const prev = path[i - 1], cur = path[i];
    const gate = maze.gates.find(g => !g.open && g.edge === edgeKey(maze.w, prev.x, prev.y, cur.x, cur.y));
    if (gate && keysHeld > 0) { keysHeld--; gate.open = true; scoreParts.Gates += 200; }
    player = { ...cur }; moves = i;
    const key = maze.keys.find(k => !k.taken && k.x === cur.x && k.y === cur.y);
    if (key) { key.taken = true; keysHeld++; scoreParts.Keys += 150; }
    for (const e of maze.embers) if (!e.taken && e.x === cur.x && e.y === cur.y) { e.taken = true; embersGot++; scoreParts.Embers += 100; }
    const cp = maze.checkpoints.find(c => !c.lit && c.x === cur.x && c.y === cur.y);
    if (cp) { cp.lit = true; checkpointPos = { x: cp.x, y: cp.y }; scoreParts.Checkpoints += 50; }
    refreshExplored();
  }
  seconds = Math.round(moves * 0.85);
  oil = Math.max(34, maxOil - moves * DIFFS[meta.difficulty].oilDrain * 4);
}
function stageShot(n) {
  clearInterval(timer);
  if (n === 1) {
    districtIdx = 6; loadDistrict(); clearInterval(timer);
    walkSolver(0.66); useHintSilent();
    seedMeta(6, 8, 0);
    msg = 'A thread of red ink runs toward the ember key (−8 oil).';
  } else if (n === 2) {
    districtIdx = 2; loadDistrict(); clearInterval(timer);
    walkSolver(1); finishStagedClear();
    meta.bank = 18; meta.stars = { 0: 3, 1: 3, 2: 2 };
    meta.upgrades = { lantern: 1, boots: 1 };
    seedMeta(11, 8, 18);
    render(); showUpgrades(); return;
  } else if (n === 3) {
    districtIdx = 11; loadDistrict(); clearInterval(timer);
    walkSolver(0.58);
    // Stage the boss + two wardens beside the player for the danger moment.
    const spots = openNeighbours(maze, player.x, player.y, null);
    if (maze.boss && spots[0]) { maze.boss.x = spots[0].x; maze.boss.y = spots[0].y; maze.boss.hp = 2; }
    maze.wardens.slice(0, 2).forEach((wd, i) => {
      const s = spots[i + 1] || spots[0];
      if (s) { wd.x = s.x; wd.y = s.y; wd.alert = true; }
    });
    seedMeta(9, 14, 6);
    msg = 'The Gatekeeper stirs — strike it down with Space, or break its line of sight!';
  } else if (n === 4) {
    districtIdx = 2; loadDistrict(); clearInterval(timer);
    walkSolver(1); finishStagedClear();
    meta.stars = { 2: 3 }; seedMeta(9, 3, 4);
    newFeats = ['dawn', 'untouched', 'parStar', 'noThread'];
    render(); showCleared(3); return;
  }
  render();
}
function useHintSilent() {
  oil -= 8; hintUsed = true;
  const target = maze.keys.find(k => !k.taken) || maze.exit;
  const blocked = new Set(maze.gates.filter(gt => !gt.open).map(gt => gt.edge));
  hintPath = bfsPath(maze.w, maze.h, maze.walls, player, target, blocked)
    || bfsPath(maze.w, maze.h, maze.walls, player, target, null);
}
function finishStagedClear() {
  cleared = true; player = { ...maze.exit }; refreshExplored();
  scoreParts.Oil += 40; scoreParts['Clear bonus'] += 500;
  scoreParts['Par bonus'] += Math.max(0, Math.round((par.moves - moves) * 2));
  seconds = Math.round(moves * 0.92); oil = 52;
  msg = 'The Dawn Gate opens. The chart is yours, cartographer.';
}
function seedMeta(featCount, stars, bank) {
  meta.feats = new Set(FEATS.slice(0, featCount).map(f => f.id));
  if (!Object.keys(meta.stars).length || stars !== 8) meta.stars = { 0: Math.min(3, stars), 1: Math.max(0, Math.min(3, stars - 3)), 2: Math.max(0, stars - 6) };
  meta.bank = bank;
}
const shot = new URLSearchParams(location.search).get('shot');
loadDistrict();
if (shot) stageShot(Number(shot));
