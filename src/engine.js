// Wurst Game — Pure ES Module Game Engine
// Zero DOM dependencies. Implements sausage-rolling, fork-swing, & Butter Slide physics,
// exact BFS solver, hint engine, seeded PRNG, daily seed, and procedural level generator.

export const WATER = 0;
export const FLOOR = 1;
export const GRILL = 2;
export const WALL = 3;
export const BUTTER = 4;

export const RAW = 0;
export const COOKED = 1;
export const BURNT = 2;

// 0=N, 1=E, 2=S, 3=W
export const DIR_DX = [0, 1, 0, -1];
export const DIR_DY = [-1, 0, 1, 0];
export const DIR_NAMES = ['N', 'E', 'S', 'W'];

export const DIFFICULTIES = {
  bratling: {
    id: 'bratling',
    label: 'Bratling',
    subtitle: 'Easy · 1 sausage',
    innerW: [5, 5],
    innerH: [5, 5],
    sausages: [1, 1],
    grills: [2, 3],
    walls: [0, 2],
    butter: [0, 0],
    waterHoles: [0, 1],
    minPar: 8,
    maxPar: 18,
    maxStates: 10000,
    attempts: 35,
  },
  frankfurter: {
    id: 'frankfurter',
    label: 'Frankfurter',
    subtitle: 'Classic · 1–2 sausages',
    innerW: [5, 6],
    innerH: [5, 6],
    sausages: [1, 2],
    grills: [2, 3],
    walls: [1, 3],
    butter: [0, 1],
    waterHoles: [0, 2],
    minPar: 12,
    maxPar: 24,
    maxStates: 16000,
    attempts: 30,
  },
  kielbasa: {
    id: 'kielbasa',
    label: 'Kielbasa',
    subtitle: 'Hard · 2 sausages + butter',
    innerW: [6, 6],
    innerH: [5, 6],
    sausages: [2, 2],
    grills: [2, 4],
    walls: [2, 4],
    butter: [1, 2],
    waterHoles: [1, 2],
    minPar: 14,
    maxPar: 28,
    maxStates: 24000,
    attempts: 25,
  },
  master: {
    id: 'master',
    label: 'Master Wurst',
    subtitle: 'Expert · Tricky islands',
    innerW: [6, 7],
    innerH: [6, 6],
    sausages: [2, 2],
    grills: [3, 4],
    walls: [2, 5],
    butter: [1, 3],
    waterHoles: [2, 4],
    minPar: 18,
    maxPar: 36,
    maxStates: 30000,
    attempts: 25,
  },
};

export const DIFFICULTY_ORDER = ['bratling', 'frankfurter', 'kielbasa', 'master'];

// --- Seeded PRNG (Mulberry32 + FNV-1a hash) ---

export function hashSeed(input) {
  const str = String(input);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = (typeof seed === 'number' ? seed : hashSeed(seed)) >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function todayDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function dailySeedForDate(dateStr) {
  return `wurst-daily-${dateStr}`;
}

// --- Helpers ---

export function tileAt(grid, x, y) {
  if (y < 0 || y >= grid.length) return WATER;
  const row = grid[y];
  if (x < 0 || x >= row.length) return WATER;
  return row[x];
}

export function isWalkable(tile) {
  return tile === FLOOR || tile === GRILL || tile === BUTTER;
}

export function sausageCells(s) {
  if (s.orient === 'H') {
    return [
      [s.x, s.y],
      [s.x + 1, s.y],
    ];
  }
  return [
    [s.x, s.y],
    [s.x, s.y + 1],
  ];
}

export function forkPos(player) {
  return [player.x + DIR_DX[player.dir], player.y + DIR_DY[player.dir]];
}

export function cloneState(state) {
  const n = state.sausages.length;
  const sausages = new Array(n);
  for (let i = 0; i < n; i++) {
    const s = state.sausages[i];
    sausages[i] = {
      id: s.id,
      x: s.x,
      y: s.y,
      orient: s.orient,
      a: { top: s.a.top, bottom: s.a.bottom },
      b: { top: s.b.top, bottom: s.b.bottom },
      splashed: s.splashed,
    };
  }
  return {
    grid: state.grid,
    width: state.width,
    height: state.height,
    player: { x: state.player.x, y: state.player.y, dir: state.player.dir },
    sausages,
    moves: state.moves,
    status: state.status,
    lossReason: state.lossReason,
  };
}

export function createInitialState(level) {
  return {
    grid: level.grid,
    width: level.width,
    height: level.height,
    player: { x: level.player.x, y: level.player.y, dir: level.player.dir },
    sausages: level.sausages.map((s, idx) => ({
      id: s.id ?? idx,
      x: s.x,
      y: s.y,
      orient: s.orient,
      a: { top: s.a?.top ?? RAW, bottom: s.a?.bottom ?? RAW },
      b: { top: s.b?.top ?? RAW, bottom: s.b?.bottom ?? RAW },
      splashed: false,
    })),
    moves: 0,
    status: 'playing',
    lossReason: null,
  };
}

export function isSausageCooked(s) {
  return (
    !s.splashed &&
    s.a.top === COOKED &&
    s.a.bottom === COOKED &&
    s.b.top === COOKED &&
    s.b.bottom === COOKED
  );
}

export function isSausageBurnt(s) {
  return (
    s.a.top >= BURNT ||
    s.a.bottom >= BURNT ||
    s.b.top >= BURNT ||
    s.b.bottom >= BURNT
  );
}

export function evaluateStatus(sausages) {
  let allCooked = true;
  for (let i = 0; i < sausages.length; i++) {
    const s = sausages[i];
    if (s.splashed) return { status: 'lost', lossReason: 'water' };
    if (isSausageBurnt(s)) return { status: 'lost', lossReason: 'burnt' };
    if (!isSausageCooked(s)) allCooked = false;
  }
  if (allCooked && sausages.length > 0) {
    return { status: 'won', lossReason: null };
  }
  return { status: 'playing', lossReason: null };
}

function findSausageAt(sausages, x, y, excludeIdx = -1, excludeSet = null) {
  for (let i = 0; i < sausages.length; i++) {
    if (i === excludeIdx) continue;
    if (excludeSet && excludeSet.has(i)) continue;
    const s = sausages[i];
    if (s.splashed) continue;
    if (s.x === x && s.y === y) return i;
    if (s.orient === 'H') {
      if (s.x + 1 === x && s.y === y) return i;
    } else {
      if (s.x === x && s.y + 1 === y) return i;
    }
  }
  return -1;
}

function isPerpendicular(orient, dir) {
  if (orient === 'H') return dir === 0 || dir === 2;
  return dir === 1 || dir === 3;
}

/**
 * Push a set of sausages (by index) in direction `dir`, with chain pushing + Butter Slide twist.
 */
function pushSausagesInPlace(grid, sausages, initialIdx, dir, blockX1, blockY1, blockX2, blockY2, events, movedSet) {
  const dx = DIR_DX[dir];
  const dy = DIR_DY[dir];

  const moving = new Set([initialIdx]);
  const queue = [initialIdx];

  while (queue.length > 0) {
    const idx = queue.shift();
    const s = sausages[idx];
    const ax = s.x + dx;
    const ay = s.y + dy;
    const bx = (s.orient === 'H' ? s.x + 1 : s.x) + dx;
    const by = (s.orient === 'V' ? s.y + 1 : s.y) + dy;

    if (tileAt(grid, ax, ay) === WALL || tileAt(grid, bx, by) === WALL) return false;
    if ((ax === blockX1 && ay === blockY1) || (bx === blockX1 && by === blockY1)) return false;
    if ((ax === blockX2 && ay === blockY2) || (bx === blockX2 && by === blockY2)) return false;

    const hitA = findSausageAt(sausages, ax, ay, -1, moving);
    if (hitA !== -1) {
      moving.add(hitA);
      queue.push(hitA);
    }
    const hitB = findSausageAt(sausages, bx, by, -1, moving);
    if (hitB !== -1) {
      moving.add(hitB);
      queue.push(hitB);
    }
  }

  // Apply primary movement
  const movedIndices = Array.from(moving);
  const evMap = events ? new Map() : null;

  for (let i = 0; i < movedIndices.length; i++) {
    const idx = movedIndices[i];
    if (movedSet) movedSet.add(idx);
    const s = sausages[idx];
    const fromX = s.x;
    const fromY = s.y;
    const rolled = isPerpendicular(s.orient, dir);
    s.x += dx;
    s.y += dy;
    if (rolled) {
      const tmpA = s.a.top;
      s.a.top = s.a.bottom;
      s.a.bottom = tmpA;
      const tmpB = s.b.top;
      s.b.top = s.b.bottom;
      s.b.bottom = tmpB;
    }
    if (events) {
      const ev = {
        id: s.id,
        idx,
        fromX,
        fromY,
        toX: s.x,
        toY: s.y,
        orient: s.orient,
        dir,
        rolled,
        butterSlide: false,
      };
      events.pushes.push(ev);
      evMap.set(idx, ev);
    }
  }

  // Butter tile twist: any moved sausage resting on at least one BUTTER tile
  // slides 1 extra tile in `dir` without flipping, if open.
  if (movedIndices.length > 1) {
    movedIndices.sort((ia, ib) => {
      const sa = sausages[ia];
      const sb = sausages[ib];
      return (sb.x * dx + sb.y * dy) - (sa.x * dx + sa.y * dy);
    });
  }

  for (let i = 0; i < movedIndices.length; i++) {
    const idx = movedIndices[i];
    const s = sausages[idx];
    const ax = s.x;
    const ay = s.y;
    const bx = s.orient === 'H' ? s.x + 1 : s.x;
    const by = s.orient === 'V' ? s.y + 1 : s.y;
    const tA = tileAt(grid, ax, ay);
    const tB = tileAt(grid, bx, by);
    if (tA === BUTTER || tB === BUTTER) {
      const nax = ax + dx;
      const nay = ay + dy;
      const nbx = bx + dx;
      const nby = by + dy;
      const canSlide =
        tileAt(grid, nax, nay) !== WALL &&
        tileAt(grid, nbx, nby) !== WALL &&
        !(nax === blockX1 && nay === blockY1) &&
        !(nbx === blockX1 && nby === blockY1) &&
        !(nax === blockX2 && nay === blockY2) &&
        !(nbx === blockX2 && nby === blockY2) &&
        findSausageAt(sausages, nax, nay, idx) === -1 &&
        findSausageAt(sausages, nbx, nby, idx) === -1;

      if (canSlide) {
        s.x += dx;
        s.y += dy;
        if (evMap) {
          const ev = evMap.get(idx);
          ev.toX = s.x;
          ev.toY = s.y;
          ev.butterSlide = true;
        }
      }
    }
  }

  return true;
}

/**
 * Execute one directional input (`0=N, 1=E, 2=S, 3=W`).
 * Returns `{ moved, state, events }`.
 * Does NOT mutate the input `state`.
 */
export function step(state, inputDir, recordEvents = true) {
  if (state.status !== 'playing') {
    return { moved: false, state, events: recordEvents ? { blocked: true, reason: 'ended' } : null };
  }

  const next = cloneState(state);
  const { grid, player, sausages } = next;
  const oldDir = player.dir;
  const dx = DIR_DX[inputDir];
  const dy = DIR_DY[inputDir];

  const events = recordEvents
    ? {
        action: null,
        fromPlayer: { x: player.x, y: player.y, dir: oldDir },
        toPlayer: null,
        pushes: [],
        sizzles: [],
        burns: [],
        splashes: [],
        blocked: false,
      }
    : null;

  const movedSet = new Set();

  if (inputDir === oldDir) {
    // --- STEP FORWARD ---
    const nx = player.x + dx;
    const ny = player.y + dy;
    const nfx = nx + dx;
    const nfy = ny + dy;

    if (!isWalkable(tileAt(grid, nx, ny)) || tileAt(grid, nfx, nfy) === WALL) {
      return { moved: false, state, events: events ? { ...events, blocked: true } : null };
    }

    const hitFork = findSausageAt(sausages, nfx, nfy);
    if (hitFork !== -1) {
      if (!pushSausagesInPlace(grid, sausages, hitFork, inputDir, nx, ny, -99, -99, events, movedSet)) {
        return { moved: false, state, events: events ? { ...events, blocked: true } : null };
      }
    }

    player.x = nx;
    player.y = ny;
    if (events) events.action = 'forward';
  } else if (inputDir === (oldDir + 2) % 4) {
    // --- STEP BACKWARD ---
    const nx = player.x + dx;
    const ny = player.y + dy;
    const nfx = player.x;
    const nfy = player.y;

    if (!isWalkable(tileAt(grid, nx, ny))) {
      return { moved: false, state, events: events ? { ...events, blocked: true } : null };
    }

    const hitBack = findSausageAt(sausages, nx, ny);
    if (hitBack !== -1) {
      if (!pushSausagesInPlace(grid, sausages, hitBack, inputDir, nx, ny, nfx, nfy, events, movedSet)) {
        return { moved: false, state, events: events ? { ...events, blocked: true } : null };
      }
    }

    player.x = nx;
    player.y = ny;
    if (events) events.action = 'backward';
  } else {
    // --- TURN 90 DEGREES ---
    const oldDx = DIR_DX[oldDir];
    const oldDy = DIR_DY[oldDir];
    const cx = player.x + oldDx + dx;
    const cy = player.y + oldDy + dy;
    const tx = player.x + dx;
    const ty = player.y + dy;

    if (tileAt(grid, cx, cy) === WALL || tileAt(grid, tx, ty) === WALL) {
      return { moved: false, state, events: events ? { ...events, blocked: true } : null };
    }

    const hitCorner = findSausageAt(sausages, cx, cy);
    if (hitCorner !== -1) {
      if (!pushSausagesInPlace(grid, sausages, hitCorner, inputDir, player.x, player.y, -99, -99, events, movedSet)) {
        return { moved: false, state, events: events ? { ...events, blocked: true } : null };
      }
    }

    const hitTarget = findSausageAt(sausages, tx, ty);
    if (hitTarget !== -1) {
      const swingDir = (oldDir + 2) % 4;
      if (!pushSausagesInPlace(grid, sausages, hitTarget, swingDir, player.x, player.y, -99, -99, events, movedSet)) {
        return { moved: false, state, events: events ? { ...events, blocked: true } : null };
      }
    }

    player.dir = inputDir;
    if (events) events.action = 'turn';
  }

  if (events) events.toPlayer = { x: player.x, y: player.y, dir: player.dir };
  next.moves = state.moves + 1;

  // --- Post-move: Water splash & Grill cooking (only for sausages that moved this turn!) ---
  for (const idx of movedSet) {
    const s = sausages[idx];
    if (s.splashed) continue;
    const ax = s.x;
    const ay = s.y;
    const bx = s.orient === 'H' ? s.x + 1 : s.x;
    const by = s.orient === 'V' ? s.y + 1 : s.y;
    const tA = tileAt(grid, ax, ay);
    const tB = tileAt(grid, bx, by);

    if (tA === WATER && tB === WATER) {
      s.splashed = true;
      if (events) events.splashes.push({ id: s.id, x: (ax + bx) / 2, y: (ay + by) / 2 });
      continue;
    }

    if (tA === GRILL) {
      s.a.bottom = Math.min(BURNT, s.a.bottom + 1);
      if (events) {
        if (s.a.bottom === COOKED) events.sizzles.push({ id: s.id, x: ax, y: ay });
        else events.burns.push({ id: s.id, x: ax, y: ay });
      }
    }
    if (tB === GRILL) {
      s.b.bottom = Math.min(BURNT, s.b.bottom + 1);
      if (events) {
        if (s.b.bottom === COOKED) events.sizzles.push({ id: s.id, x: bx, y: by });
        else events.burns.push({ id: s.id, x: bx, y: by });
      }
    }
  }

  const evalRes = evaluateStatus(sausages);
  next.status = evalRes.status;
  next.lossReason = evalRes.lossReason;

  return { moved: true, state: next, events };
}

// --- Solver (Exact BFS + A* fallback for 2-sausage puzzles) ---

export function encodeState(state) {
  const p = state.player;
  const s = state.sausages;
  if (s.length === 1) {
    const a = s[0];
    return `${p.x},${p.y},${p.dir}|${a.x},${a.y},${a.orient},${a.a.top}${a.a.bottom}${a.b.top}${a.b.bottom}`;
  }
  const parts = new Array(s.length);
  for (let i = 0; i < s.length; i++) {
    const a = s[i];
    parts[i] = `${a.x},${a.y},${a.orient},${a.a.top}${a.a.bottom}${a.b.top}${a.b.bottom}`;
  }
  parts.sort();
  return `${p.x},${p.y},${p.dir}|${parts.join(';')}`;
}

function findGrills(grid) {
  const grills = [];
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[y].length; x++) {
      if (grid[y][x] === GRILL) grills.push([x, y]);
    }
  }
  return grills;
}

function heuristic(state, grills) {
  let uncooked = 0;
  let distSum = 0;
  const px = state.player.x;
  const py = state.player.y;
  let minPlayerDist = 99;

  for (let i = 0; i < state.sausages.length; i++) {
    const s = state.sausages[i];
    const u =
      (s.a.top === RAW ? 1 : 0) +
      (s.a.bottom === RAW ? 1 : 0) +
      (s.b.top === RAW ? 1 : 0) +
      (s.b.bottom === RAW ? 1 : 0);
    uncooked += u;
    if (u > 0 && grills.length > 0) {
      let bestG = 99;
      for (let g = 0; g < grills.length; g++) {
        const d = Math.abs(s.x - grills[g][0]) + Math.abs(s.y - grills[g][1]);
        if (d < bestG) bestG = d;
      }
      distSum += bestG;
      const pd = Math.abs(px - s.x) + Math.abs(py - s.y);
      if (pd < minPlayerDist) minPlayerDist = pd;
    }
  }
  if (uncooked === 0) return 0;
  return uncooked * 4 + distSum * 1.5 + (minPlayerDist < 99 ? minPlayerDist * 0.5 : 0);
}

class MinHeap {
  constructor() {
    this.items = [];
  }
  push(node) {
    const arr = this.items;
    arr.push(node);
    let i = arr.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (arr[p].f <= arr[i].f) break;
      const tmp = arr[p];
      arr[p] = arr[i];
      arr[i] = tmp;
      i = p;
    }
  }
  pop() {
    const arr = this.items;
    const top = arr[0];
    const last = arr.pop();
    if (arr.length > 0) {
      arr[0] = last;
      let i = 0;
      const len = arr.length;
      while (true) {
        let best = i;
        const l = i * 2 + 1;
        const r = l + 1;
        if (l < len && arr[l].f < arr[best].f) best = l;
        if (r < len && arr[r].f < arr[best].f) best = r;
        if (best === i) break;
        const tmp = arr[i];
        arr[i] = arr[best];
        arr[best] = tmp;
        i = best;
      }
    }
    return top;
  }
  get size() {
    return this.items.length;
  }
}

function solveAStar(start, maxStates, weight = 2.2) {
  const grills = findGrills(start.grid);
  const visited = new Map();
  const startKey = encodeState(start);
  visited.set(startKey, 0);

  const nodes = [{ state: start, parent: -1, dir: -1, g: 0 }];
  const heap = new MinHeap();
  heap.push({ idx: 0, f: weight * heuristic(start, grills) });

  let expanded = 0;
  while (heap.size > 0 && expanded < maxStates) {
    const { idx } = heap.pop();
    const curNode = nodes[idx];
    const cur = curNode.state;
    expanded++;

    for (let d = 0; d < 4; d++) {
      const res = step(cur, d, false);
      if (!res.moved) continue;
      if (res.state.status === 'lost') continue;

      if (res.state.status === 'won') {
        const path = [d];
        let p = idx;
        while (p > 0) {
          path.push(nodes[p].dir);
          p = nodes[p].parent;
        }
        path.reverse();
        return {
          solvable: true,
          par: path.length,
          solution: path,
          statesVisited: expanded,
        };
      }

      const ng = curNode.g + 1;
      const key = encodeState(res.state);
      const prevG = visited.get(key);
      if (prevG === undefined || ng < prevG) {
        visited.set(key, ng);
        const nIdx = nodes.length;
        nodes.push({ state: res.state, parent: idx, dir: d, g: ng });
        heap.push({ idx: nIdx, f: ng + weight * heuristic(res.state, grills) });
      }
    }
  }

  return { solvable: false, par: -1, solution: null, statesVisited: expanded };
}

export function solveLevel(levelOrState, maxStates = 40000) {
  const start =
    levelOrState.status !== undefined
      ? cloneState(levelOrState)
      : createInitialState(levelOrState);

  if (start.status === 'won') {
    return { solvable: true, par: 0, solution: [], statesVisited: 1 };
  }
  if (start.status === 'lost') {
    return { solvable: false, par: -1, solution: null, statesVisited: 1 };
  }

  // For 2+ sausages, use fast guided A* (exact BFS explodes combinatorially on 2 sausages)
  if (start.sausages.length >= 2) {
    return solveAStar(start, maxStates, 2.2);
  }

  const visited = new Set([encodeState(start)]);
  const queueStates = [start];
  const parentIdx = [-1];
  const moveDir = [-1];
  let head = 0;

  while (head < queueStates.length && visited.size <= maxStates) {
    const cur = queueStates[head];
    for (let d = 0; d < 4; d++) {
      const res = step(cur, d, false);
      if (!res.moved) continue;
      if (res.state.status === 'lost') continue;

      if (res.state.status === 'won') {
        const path = [d];
        let p = head;
        while (p > 0) {
          path.push(moveDir[p]);
          p = parentIdx[p];
        }
        path.reverse();
        return {
          solvable: true,
          par: path.length,
          solution: path,
          statesVisited: visited.size,
        };
      }

      const key = encodeState(res.state);
      if (!visited.has(key)) {
        visited.add(key);
        queueStates.push(res.state);
        parentIdx.push(head);
        moveDir.push(d);
      }
    }
    head++;
  }

  return { solvable: false, par: -1, solution: null, statesVisited: visited.size };
}

export function getHint(state, maxStates = 35000) {
  if (state.status === 'won') return { action: 'won' };
  if (state.status === 'lost') return { action: 'undo', reason: state.lossReason };
  const res = solveLevel(state, maxStates);
  if (res.solvable && res.solution.length > 0) {
    return { action: 'move', dir: res.solution[0], remaining: res.par };
  }
  return { action: 'undo', reason: 'deadend' };
}

// --- Handcrafted Verified Fallback Levels (guaranteed solvable, never hangs) ---

function parseAsciiLevel(rows, player, sausages, difficulty, seed) {
  const charMap = { '.': WATER, '#': FLOOR, 'G': GRILL, 'W': WALL, 'B': BUTTER };
  const grid = rows.map((r) => [...r].map((c) => charMap[c] ?? WATER));
  return {
    seed,
    difficulty,
    width: grid[0].length,
    height: grid.length,
    grid,
    player,
    sausages: sausages.map((s, id) => ({
      id,
      x: s.x,
      y: s.y,
      orient: s.orient,
      a: { top: RAW, bottom: RAW },
      b: { top: RAW, bottom: RAW },
    })),
  };
}

const FALLBACK_BANK = {
  bratling: [
    () =>
      parseAsciiLevel(
        [
          '.......',
          '.#####.',
          '.##G##.',
          '.##G##.',
          '.#####.',
          '.#####.',
          '.......',
        ],
        { x: 1, y: 4, dir: 0 },
        [{ x: 3, y: 4, orient: 'H' }],
        'bratling',
        'fallback-bratling-1'
      ),
  ],
  frankfurter: [
    () =>
      parseAsciiLevel(
        [
          '........',
          '.######.',
          '.##G###.',
          '.#W#GW#.',
          '.######.',
          '.######.',
          '........',
        ],
        { x: 1, y: 5, dir: 0 },
        [{ x: 3, y: 4, orient: 'H' }],
        'frankfurter',
        'fallback-frankfurter-1'
      ),
  ],
  kielbasa: [
    () =>
      parseAsciiLevel(
        [
          '........',
          '.######.',
          '.#GG###.',
          '.###B##.',
          '.###GG#.',
          '.######.',
          '........',
        ],
        { x: 1, y: 4, dir: 0 },
        [
          { x: 2, y: 3, orient: 'H' },
          { x: 4, y: 2, orient: 'H' },
        ],
        'kielbasa',
        'fallback-kielbasa-1'
      ),
  ],
  master: [
    () =>
      parseAsciiLevel(
        [
          '.........',
          '.#######.',
          '.#GG##W#.',
          '.###B###.',
          '.#W##GG#.',
          '.#######.',
          '.........',
        ],
        { x: 1, y: 5, dir: 0 },
        [
          { x: 2, y: 3, orient: 'H' },
          { x: 4, y: 2, orient: 'H' },
        ],
        'master',
        'fallback-master-1'
      ),
  ],
};

// --- Procedural Level Generator ---

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function shuffle(rng, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function isIslandConnected(grid) {
  const h = grid.length;
  const w = grid[0].length;
  let total = 0;
  let start = null;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (isWalkable(grid[y][x])) {
        total++;
        if (!start) start = [x, y];
      }
    }
  }
  if (!start || total === 0) return false;
  const seen = new Set([`${start[0]},${start[1]}`]);
  const q = [start];
  while (q.length > 0) {
    const [cx, cy] = q.shift();
    for (let d = 0; d < 4; d++) {
      const nx = cx + DIR_DX[d];
      const ny = cy + DIR_DY[d];
      const k = `${nx},${ny}`;
      if (!seen.has(k) && isWalkable(tileAt(grid, nx, ny))) {
        seen.add(k);
        q.push([nx, ny]);
      }
    }
  }
  return seen.size === total;
}

function buildCandidate(rng, cfg, seed, difficulty) {
  const innerW = randInt(rng, cfg.innerW[0], cfg.innerW[1]);
  const innerH = randInt(rng, cfg.innerH[0], cfg.innerH[1]);
  const width = innerW + 2;
  const height = innerH + 2;

  const grid = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) =>
      x >= 1 && x <= innerW && y >= 1 && y <= innerH ? FLOOR : WATER
    )
  );

  // Carve optional edge water notches for interesting island silhouettes
  const notchCount = randInt(rng, cfg.waterHoles[0], cfg.waterHoles[1]);
  const edgeCells = [];
  for (let y = 1; y <= innerH; y++) {
    for (let x = 1; x <= innerW; x++) {
      if (x === 1 || x === innerW || y === 1 || y === innerH) {
        edgeCells.push([x, y]);
      }
    }
  }
  shuffle(rng, edgeCells);
  let carved = 0;
  for (const [x, y] of edgeCells) {
    if (carved >= notchCount) break;
    grid[y][x] = WATER;
    if (isIslandConnected(grid)) {
      carved++;
    } else {
      grid[y][x] = FLOOR;
    }
  }

  // Place walls (must keep island connected)
  const floors = [];
  for (let y = 1; y <= innerH; y++) {
    for (let x = 1; x <= innerW; x++) {
      if (grid[y][x] === FLOOR) floors.push([x, y]);
    }
  }
  shuffle(rng, floors);

  const wallCount = randInt(rng, cfg.walls[0], cfg.walls[1]);
  let wallsPlaced = 0;
  for (const [x, y] of floors) {
    if (wallsPlaced >= wallCount) break;
    grid[y][x] = WALL;
    if (isIslandConnected(grid)) {
      wallsPlaced++;
    } else {
      grid[y][x] = FLOOR;
    }
  }

  // Place grills (prefer interior or non-corner tiles so sausages can roll on & off)
  const grillCandidates = [];
  for (let y = 1; y <= innerH; y++) {
    for (let x = 1; x <= innerW; x++) {
      if (grid[y][x] !== FLOOR) continue;
      let floorNeighbors = 0;
      for (let d = 0; d < 4; d++) {
        if (isWalkable(tileAt(grid, x + DIR_DX[d], y + DIR_DY[d]))) floorNeighbors++;
      }
      if (floorNeighbors >= 2) grillCandidates.push([x, y]);
    }
  }
  shuffle(rng, grillCandidates);
  const grillCount = Math.min(randInt(rng, cfg.grills[0], cfg.grills[1]), grillCandidates.length);
  if (grillCount < 1) return null;
  const chosenGrills = [grillCandidates[0]];
  grid[grillCandidates[0][1]][grillCandidates[0][0]] = GRILL;
  for (let i = 1; i < grillCandidates.length && chosenGrills.length < grillCount; i++) {
    const [gx, gy] = grillCandidates[i];
    if (chosenGrills.length === 1) {
      // Prefer opposite row AND col parity for the second grill so both H and V sausages can cook both sides
      const [g0x, g0y] = chosenGrills[0];
      if ((gx + g0x) % 2 === 1 && (gy + g0y) % 2 === 1) {
        chosenGrills.push([gx, gy]);
        grid[gy][gx] = GRILL;
      }
    } else {
      chosenGrills.push([gx, gy]);
      grid[gy][gx] = GRILL;
    }
  }
  for (let i = 1; i < grillCandidates.length && chosenGrills.length < grillCount; i++) {
    const [gx, gy] = grillCandidates[i];
    if (grid[gy][gx] !== GRILL) {
      chosenGrills.push([gx, gy]);
      grid[gy][gx] = GRILL;
    }
  }

  // Place butter tiles
  const butterCount = randInt(rng, cfg.butter[0], cfg.butter[1]);
  const butterCandidates = [];
  for (let y = 1; y <= innerH; y++) {
    for (let x = 1; x <= innerW; x++) {
      if (grid[y][x] === FLOOR) butterCandidates.push([x, y]);
    }
  }
  shuffle(rng, butterCandidates);
  for (let i = 0; i < Math.min(butterCount, butterCandidates.length); i++) {
    const [bx, by] = butterCandidates[i];
    grid[by][bx] = BUTTER;
  }

  // Place sausages on FLOOR tiles only
  const sausageCount = randInt(rng, cfg.sausages[0], cfg.sausages[1]);
  const sausagePlacements = [];
  for (let y = 1; y <= innerH; y++) {
    for (let x = 1; x <= innerW; x++) {
      if (grid[y][x] === FLOOR && tileAt(grid, x + 1, y) === FLOOR) {
        sausagePlacements.push({ x, y, orient: 'H' });
      }
      if (grid[y][x] === FLOOR && tileAt(grid, x, y + 1) === FLOOR) {
        sausagePlacements.push({ x, y, orient: 'V' });
      }
    }
  }
  shuffle(rng, sausagePlacements);

  const occupied = new Set();
  const sausages = [];
  for (const cand of sausagePlacements) {
    if (sausages.length >= sausageCount) break;
    const cells = sausageCells(cand);
    if (cells.some(([cx, cy]) => occupied.has(`${cx},${cy}`))) continue;
    cells.forEach(([cx, cy]) => occupied.add(`${cx},${cy}`));
    sausages.push({
      id: sausages.length,
      x: cand.x,
      y: cand.y,
      orient: cand.orient,
      a: { top: RAW, bottom: RAW },
      b: { top: RAW, bottom: RAW },
    });
  }
  if (sausages.length < sausageCount) return null;

  // Place player + fork without overlapping sausages or putting fork in a wall
  const playerCandidates = [];
  for (let y = 1; y <= innerH; y++) {
    for (let x = 1; x <= innerW; x++) {
      if (!isWalkable(grid[y][x])) continue;
      if (occupied.has(`${x},${y}`)) continue;
      for (let dir = 0; dir < 4; dir++) {
        const fx = x + DIR_DX[dir];
        const fy = y + DIR_DY[dir];
        if (tileAt(grid, fx, fy) === WALL) continue;
        if (occupied.has(`${fx},${fy}`)) continue;
        playerCandidates.push({ x, y, dir });
      }
    }
  }
  if (playerCandidates.length === 0) return null;
  const player = playerCandidates[Math.floor(rng() * playerCandidates.length)];

  return {
    seed,
    difficulty,
    width,
    height,
    grid,
    player,
    sausages,
  };
}

export function generateLevel(seed, difficulty = 'frankfurter', customOpts = null) {
  const baseCfg = DIFFICULTIES[difficulty] || DIFFICULTIES.frankfurter;
  const cfg = customOpts
    ? {
        ...baseCfg,
        id: 'custom',
        label: 'Custom',
        innerW: [clampInt(customOpts.width ?? 6, 4, 8), clampInt(customOpts.width ?? 6, 4, 8)],
        innerH: [clampInt(customOpts.height ?? 6, 4, 8), clampInt(customOpts.height ?? 6, 4, 8)],
        sausages: [clampInt(customOpts.sausages ?? 1, 1, 2), clampInt(customOpts.sausages ?? 1, 1, 2)],
        grills: [clampInt(customOpts.grills ?? 2, 1, 5), clampInt(customOpts.grills ?? 2, 1, 5)],
        walls: [clampInt(customOpts.walls ?? 2, 0, 6), clampInt(customOpts.walls ?? 2, 0, 6)],
        butter: [clampInt(customOpts.butter ?? 0, 0, 4), clampInt(customOpts.butter ?? 0, 0, 4)],
        waterHoles: [0, 2],
        minPar: 6,
        maxPar: 36,
        maxStates: 20000,
        attempts: 30,
      }
    : baseCfg;

  const rng = mulberry32(`${seed}:${cfg.id}`);
  const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const maxMs = 220;

  let best = null;
  let bestDist = Infinity;

  for (let attempt = 0; attempt < cfg.attempts; attempt++) {
    const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - tStart;
    if (elapsed > maxMs && best) break;
    if (elapsed > maxMs * 1.25) break;

    const candidate = buildCandidate(rng, cfg, seed, cfg.id);
    if (!candidate) continue;

    const solved = solveLevel(candidate, cfg.maxStates);
    if (!solved.solvable) continue;

    const par = solved.par;
    if (par >= cfg.minPar && par <= cfg.maxPar) {
      return {
        ...candidate,
        par,
        solution: solved.solution,
      };
    }

    const mid = (cfg.minPar + cfg.maxPar) / 2;
    const dist = Math.abs(par - mid);
    if (par >= 4 && dist < bestDist) {
      bestDist = dist;
      best = { ...candidate, par, solution: solved.solution };
    }
  }

  if (best) return best;

  // Deterministic fallback bank — guaranteed solvable
  const bankKey = DIFFICULTIES[difficulty] ? difficulty : 'frankfurter';
  const bank = FALLBACK_BANK[bankKey];
  const fb = bank[hashSeed(seed) % bank.length]();
  fb.seed = seed;
  fb.difficulty = cfg.id;
  const solved = solveLevel(fb, 60000);
  return {
    ...fb,
    par: solved.par,
    solution: solved.solution,
  };
}

function clampInt(v, lo, hi) {
  return Math.max(lo, Math.min(hi, Math.round(Number(v) || lo)));
}
