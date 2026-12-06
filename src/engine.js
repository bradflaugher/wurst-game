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
    subtitle: 'Easy · Smokies & Bratwurst',
    innerW: [5, 5],
    innerH: [5, 5],
    varieties: [[1], [2], [1, 1]],
    grills: [2, 3],
    walls: [0, 2],
    butter: [0, 0],
    waterHoles: [0, 1],
    minPar: 8,
    maxPar: 18,
    maxStates: 1800,
    attempts: 9,
  },
  frankfurter: {
    id: 'frankfurter',
    label: 'Frankfurter',
    subtitle: 'Classic · 1–2 sausages',
    innerW: [5, 6],
    innerH: [5, 6],
    varieties: [[2], [1], [2, 1], [2, 2]],
    grills: [2, 3],
    walls: [1, 3],
    butter: [0, 1],
    waterHoles: [0, 2],
    minPar: 12,
    maxPar: 24,
    maxStates: 2200,
    attempts: 9,
  },
  kielbasa: {
    id: 'kielbasa',
    label: 'Kielbasa',
    subtitle: 'Hard · Footlongs & butter',
    innerW: [6, 6],
    innerH: [5, 6],
    varieties: [[3, 1], [3], [2, 1]],
    grills: [2, 4],
    walls: [2, 4],
    butter: [1, 2],
    waterHoles: [1, 2],
    minPar: 14,
    maxPar: 28,
    maxStates: 2600,
    attempts: 9,
  },
  master: {
    id: 'master',
    label: 'Master Wurst',
    subtitle: 'Expert · Mixed links & tight grills',
    innerW: [6, 7],
    innerH: [6, 6],
    varieties: [[3, 1], [2, 2]],
    grills: [3, 4],
    walls: [2, 5],
    butter: [1, 3],
    waterHoles: [2, 4],
    minPar: 18,
    maxPar: 36,
    maxStates: 3000,
    attempts: 9,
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
  return tile === FLOOR || tile === BUTTER;
}

export function sausageCells(s) {
  const dx = Number(s.orient === 'H');
  const dy = Number(s.orient === 'V');
  return s.segments.map((_, i) => [s.x + dx * i, s.y + dy * i]);
}

export function forkPos(player) {
  return [player.x + DIR_DX[player.dir], player.y + DIR_DY[player.dir]];
}

export function rawSegments(length) {
  return Array.from({ length }, () => ({ top: RAW, bottom: RAW }));
}

export function cloneState(state) {
  return {
    ...state,
    player: { ...state.player },
    sausages: state.sausages.map((s) => ({
      ...s,
      segments: s.segments.map((segment) => ({ ...segment })),
    })),
  };
}

export function createInitialState(level) {
  const { grid, width, height, player } = level;
  if (!isWalkable(tileAt(grid, player.x, player.y))) {
    throw new RangeError('The chef must start on floor or butter.');
  }

  const sausages = level.sausages.map((s, idx) => {
    // Older level definitions describe a Bratwurst with two separate halves.
    const segments = s.segments ?? [s.a, s.b];
    if (segments.length < 1 || segments.length > 3) {
      throw new RangeError('A sausage must have one to three segments.');
    }
    return {
      id: s.id ?? idx,
      x: s.x,
      y: s.y,
      orient: segments.length === 1 ? 'H' : (s.orient ?? 'H'),
      segments: segments.map((segment) => ({
        top: segment?.top ?? RAW,
        bottom: segment?.bottom ?? RAW,
      })),
      splashed: false,
    };
  });

  return { grid, width, height, player: { ...player }, sausages, moves: 0, ...evaluateStatus(sausages) };
}

export function isSausageCooked(s) {
  return !s.splashed && s.segments.every(({ top, bottom }) => top === COOKED && bottom === COOKED);
}

export function isSausageBurnt(s) {
  return s.segments.some(({ top, bottom }) => top >= BURNT || bottom >= BURNT);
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
    const along = s.orient === 'H' ? x - s.x : y - s.y;
    const across = s.orient === 'H' ? y - s.y : x - s.x;
    if (across === 0 && along >= 0 && along < s.segments.length) return i;
  }
  return -1;
}

function isPerpendicular(orient, dir) {
  if (orient === 'H') return dir === 0 || dir === 2;
  return dir === 1 || dir === 3;
}

function hitsPatron(grid, x, y, events) {
  if (tileAt(grid, x, y) !== WALL) return false;
  if (events) events.bumpedPatron = { x, y };
  return true;
}

/**
 * Push a set of sausages (by index) in direction `dir`, with chain pushing + Butter Slide twist.
 */
function pushSausagesInPlace(grid, sausages, initialIdx, dir, blockX1, blockY1, blockX2, blockY2, events, movedSet) {
  const dx = DIR_DX[dir];
  const dy = DIR_DY[dir];

  const isBlocked = (x, y, blockingEvents) =>
    hitsPatron(grid, x, y, blockingEvents) ||
    (x === blockX1 && y === blockY1) ||
    (x === blockX2 && y === blockY2);

  const moving = new Set([initialIdx]);
  for (const idx of moving) {
    for (const [x, y] of sausageCells(sausages[idx])) {
      const nx = x + dx;
      const ny = y + dy;
      if (isBlocked(nx, ny, events)) return false;
      const hit = findSausageAt(sausages, nx, ny, -1, moving);
      if (hit !== -1) moving.add(hit);
    }
  }

  const movedIndices = [...moving];
  for (const idx of movedIndices) {
    movedSet.add(idx);
    sausages[idx].x += dx;
    sausages[idx].y += dy;
  }

  // Resolve butter slides front to back so trailing links can follow a sliding link.
  const front = ({ x, y, orient, segments }) =>
    x * dx + y * dy + (segments.length - 1) * Math.max(0, orient === 'H' ? dx : dy);
  if (movedIndices.length > 1) {
    movedIndices.sort((a, b) => front(sausages[b]) - front(sausages[a]));
  }

  for (const idx of movedIndices) {
    const s = sausages[idx];
    const cells = sausageCells(s);
    const fromX = s.x - dx;
    const fromY = s.y - dy;
    const butterSlide = cells.some(([x, y]) => tileAt(grid, x, y) === BUTTER) &&
      cells.every(([x, y]) => !isBlocked(x + dx, y + dy) &&
        findSausageAt(sausages, x + dx, y + dy, idx) === -1);

    if (butterSlide) {
      s.x += dx;
      s.y += dy;
    }

    // Smokies skid through butter without rolling. Longer links retain their initial roll.
    const rolled = s.segments.length === 1 ? !butterSlide : isPerpendicular(s.orient, dir);
    if (rolled) {
      for (const segment of s.segments) {
        [segment.top, segment.bottom] = [segment.bottom, segment.top];
      }
    }

    if (events) {
      events.pushes.push({
        id: s.id, fromX, fromY, toX: s.x, toY: s.y, dir, rolled, butterSlide,
      });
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

  const { x, y, dir } = state.player;
  const dx = DIR_DX[inputDir];
  const dy = DIR_DY[inputDir];
  const walking = inputDir === dir || inputDir === (dir + 2) % 4;
  if (walking) {
    const tile = tileAt(state.grid, x + dx, y + dy);
    if (!isWalkable(tile)) {
      const events = recordEvents ? { blocked: true, reason: tile === GRILL ? 'hot' : 'terrain' } : null;
      if (events && tile === WALL) events.bumpedPatron = { x: x + dx, y: y + dy };
      return {
        moved: false,
        state,
        events,
      };
    }
  }

  const next = cloneState(state);
  const { grid, player, sausages } = next;
  const oldDir = player.dir;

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

    if (hitsPatron(grid, nfx, nfy, events)) {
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

    if (hitsPatron(grid, cx, cy, events) || hitsPatron(grid, tx, ty, events)) {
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
    const cells = sausageCells(s);
    if (cells.every(([x, y]) => tileAt(grid, x, y) === WATER)) {
      s.splashed = true;
      const [endX, endY] = cells.at(-1);
      if (events) events.splashes.push({ id: s.id, x: (s.x + endX) / 2, y: (s.y + endY) / 2 });
      continue;
    }

    for (const [i, [x, y]] of cells.entries()) {
      if (tileAt(grid, x, y) !== GRILL) continue;
      const segment = s.segments[i];
      segment.bottom = Math.min(BURNT, segment.bottom + 1);
      if (events) {
        const effects = segment.bottom === COOKED ? events.sizzles : events.burns;
        effects.push({ id: s.id, x, y });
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
  const parts = state.sausages.map((s) => {
    let sides = '';
    for (const { top, bottom } of s.segments) sides += `${top}${bottom}`;
    return `${s.x},${s.y},${s.orient},${sides}`;
  });
  return `${p.x},${p.y},${p.dir}|${parts.sort().join(';')}`;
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
  let distance = 0;
  const { x: px, y: py } = state.player;
  let minPlayerDist = Infinity;

  for (const { x, y, orient, segments } of state.sausages) {
    let linkDist = 0;
    let unsearedSegments = 0;
    for (let i = 0; i < segments.length; i++) {
      const { top, bottom } = segments[i];
      const rawSides = Number(top === RAW) + Number(bottom === RAW);
      if (!rawSides) continue;
      uncooked += rawSides;
      unsearedSegments++;
      const sx = x + (orient === 'H' ? i : 0);
      const sy = y + (orient === 'V' ? i : 0);
      minPlayerDist = Math.min(minPlayerDist, Math.abs(px - sx) + Math.abs(py - sy));

      let nearest = Infinity;
      for (const [gx, gy] of grills) {
        nearest = Math.min(nearest, Math.abs(sx - gx) + Math.abs(sy - gy));
      }
      if (nearest < Infinity) linkDist += nearest;
    }
    if (unsearedSegments) distance += linkDist / unsearedSegments;
  }

  return uncooked ? uncooked * 4 + distance * 1.5 + minPlayerDist * 0.5 : 0;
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

  const nodes = [{ state: start, key: startKey, parent: -1, dir: -1, g: 0 }];
  const heap = new MinHeap();
  heap.push({ idx: 0, f: weight * heuristic(start, grills) });

  let expanded = 0;
  while (heap.size > 0 && expanded < maxStates) {
    const { idx } = heap.pop();
    const curNode = nodes[idx];
    if (curNode.g !== visited.get(curNode.key)) continue;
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
        nodes.push({ state: res.state, key, parent: idx, dir: d, g: ng });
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

  if (start.status === 'lost' || !isWalkable(tileAt(start.grid, start.player.x, start.player.y))) {
    return { solvable: false, par: -1, solution: null, statesVisited: 1 };
  }
  if (start.status === 'won') {
    return { solvable: true, par: 0, solution: [], statesVisited: 1 };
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

const FALLBACK_BANK = {
  bratling: {
    1: {
      rows: ['.......', '.#####.', '.#G##G.', '.#####.', '.#####.', '.#.#GW.', '.......'],
      player: [4, 3, 3],
      links: [[3, 5, 'H', 1]],
      route: 'NSWWSSESNEENWWN',
    },
    2: {
      rows: ['.......', '.#####.', '.#W##G.', '.###G#.', '.#####.', '.##W##.', '.......'],
      player: [4, 4, 0],
      links: [[4, 1, 'V', 2]],
      route: 'EWNNNNWENEESENWS',
    },
    11: {
      rows: ['.......', '.G##W#.', '.##GG#.', '.#####.', '.#####.', '.###W#.', '.......'],
      player: [1, 5, 3],
      links: [[4, 3, 'H', 1], [3, 3, 'H', 1]],
      route: 'EENNWSNEENWWWWSN',
    },
  },
  frankfurter: {
    2: {
      rows: ['........', '.#####G.', '.#WGG##.', '.###B##.', '.######.', '.######.', '........'],
      player: [4, 4, 1],
      links: [[2, 3, 'V', 2]],
      route: 'NSWWWNNWSENEWNNNNEEEE',
    },
    1: {
      rows: ['.......', '.#GGW#.', '.###W#.', '.##B##.', '.GW###.', '.#####.', '.......'],
      player: [5, 5, 2],
      links: [[1, 1, 'H', 1]],
      route: 'NNEWWSNWWWNE',
    },
    21: {
      rows: ['.......', '.W####.', '..G##..', '.#####.', '.##G##.', '.G####.', '.......'],
      player: [3, 3, 1],
      links: [[5, 4, 'V', 2], [2, 4, 'H', 1]],
      route: 'EESWWWWSSSWESEENWWNEWNNW',
    },
    22: {
      rows: ['........', '.#G####.', '.G#####.', '.#G###..', '.######.', '.######.', '.####W#.', '........'],
      player: [5, 3, 0],
      links: [[2, 5, 'H', 2], [3, 3, 'H', 2]],
      route: 'EWWSWSNEWEESSSSWNNWWNNW',
    },
  },
  kielbasa: {
    31: {
      rows: ['........', '..#####.', '.#####..', '.#GG###.', '.#G#B##.', '.W##G#W.', '........'],
      player: [6, 3, 0],
      links: [[2, 2, 'H', 3], [3, 5, 'H', 1]],
      route: 'SWWWWSWEENNNWSSWSSWWNEWSSW',
    },
    3: {
      rows: ['........', '.####G#.', '.##G#G#.', '.#G#W##.', '.####W..', '.BB####.', '........'],
      player: [4, 4, 2],
      links: [[2, 1, 'H', 3]],
      route: 'WWWWNNNNENSWESESNWEE',
    },
    21: {
      rows: ['........', '.W#.###.', '.B###GW.', '.WG#G##.', '.###G##.', '.######.', '........'],
      player: [2, 5, 3],
      links: [[3, 3, 'V', 2], [3, 2, 'H', 1]],
      route: 'ENEENEENNSEWWSNNWNNES',
    },
  },
  master: {
    31: {
      rows: ['........', '.##BW##.', '.W###B..', '.#G####.', '.##G##..', '.G#G##W.', '.####BW.', '........'],
      player: [1, 1, 3],
      links: [[4, 3, 'H', 3], [4, 6, 'H', 1]],
      route: 'EENSSEEEESWWSSWSSSWWSNWSENNW',
    },
    22: {
      rows: ['.........', '..##B###.', '.##WW###.', '.####G#..', '.###G###.', '.######G.', '.#######.', '.........'],
      player: [6, 6, 1],
      links: [[2, 5, 'V', 2], [4, 5, 'V', 2]],
      route: 'WSWNEWWNNEENEWSSWWNEENNEEN',
    },
  },
};

const CUSTOM_RECIPES = {
  11: {
    rows: ['........', '.######.', '.##W###.', '.####W#.', '.##G##B.', '.######.', '.###G##.', '........'],
    player: [1, 2, 1],
    links: [[5, 4, 'H', 1], [2, 5, 'H', 1]],
    route: 'SSSSESNWENESSEEEENWWWWNNESSE',
  },
  22: {
    rows: ['........', '.W#####.', '.###G##.', '..####..', '.###B##.', '.####G#.', '.###W##.', '........'],
    player: [3, 1, 1],
    links: [[3, 3, 'H', 2], [6, 4, 'V', 2]],
    route: 'NSWSSEEENSEESSSWSNWNNWWNNEWWNNWWWSEENSWEENESSWENEES',
  },
  32: {
    rows: ['........', '.##G.##.', '.#G####.', '.######.', '.#####W.', '.##W###.', '.##B###.', '........'],
    player: [3, 2, 0],
    links: [[4, 4, 'V', 3], [1, 4, 'H', 2]],
    route: 'SWWWSSENNNWSESWNESSSSSWEESEESNENNWNSSEWWSNNWNNWSEENEWWNNENSWEEEEENNNWSSWWNSEWWSW',
  },
  33: {
    rows: ['........', '.######.', '.######.', '.##G###.', '.###G##.', '.###W#..', '.WB####.', '........'],
    player: [2, 2, 0],
    links: [[4, 3, 'H', 3], [3, 2, 'H', 3]],
    route: 'EEEESWNSEESSWSNEWWNNNWWWWSWESEEESSENSEEESWWNEWSNEWWWNSWS',
  },
};

function replaySolution(level, solution) {
  let state = createInitialState(level);
  for (const dir of solution) {
    const result = step(state, dir, false);
    if (!result.moved) return false;
    state = result.state;
  }
  return state.status === 'won';
}

function transformRecipe(rng, seed, difficulty, { rows, player, links, route }, transpose) {
  const charMap = { '.': WATER, '#': FLOOR, G: GRILL, W: WALL, B: BUTTER };
  const mirrorX = rng() < 0.5;
  const mirrorY = rng() < 0.5;
  const transform = (x, y) => {
    if (mirrorX) x = rows[0].length - 1 - x;
    if (mirrorY) y = rows.length - 1 - y;
    return transpose ? [y, x] : [x, y];
  };
  const [x0, y0] = transform(0, 0);
  const transformDir = (dir) => {
    const [x, y] = transform(DIR_DX[dir], DIR_DY[dir]);
    return DIR_DX.findIndex((dx, i) => dx === x - x0 && DIR_DY[i] === y - y0);
  };
  const width = transpose ? rows.length : rows[0].length;
  const height = transpose ? rows[0].length : rows.length;
  const grid = Array.from({ length: height }, () => new Array(width));
  rows.forEach((row, y) => [...row].forEach((tile, x) => {
    const [tx, ty] = transform(x, y);
    grid[ty][tx] = charMap[tile];
  }));

  const [x, y] = transform(player[0], player[1]);
  const sausages = links.map(([sx, sy, orient, length], id) => {
    const [ax, ay] = transform(sx, sy);
    const [bx, by] = transform(sx + (orient === 'H' ? length - 1 : 0),
      sy + (orient === 'V' ? length - 1 : 0));
    return {
      id, x: Math.min(ax, bx), y: Math.min(ay, by),
      orient: ay === by ? 'H' : 'V', segments: rawSegments(length),
    };
  });
  const solution = [...route].map((dir) => transformDir(DIR_NAMES.indexOf(dir)));
  return {
    seed, difficulty, width, height, grid, player: { x, y, dir: transformDir(player[2]) },
    sausages, solution, par: solution.length,
  };
}

function reservedCells(level) {
  return [...level.sausages.flatMap(sausageCells), [level.player.x, level.player.y], forkPos(level.player)];
}

function varyTerrain(rng, original, maxStates) {
  const level = { ...original, grid: original.grid.map((row) => [...row]) };
  const { width, height, grid, solution } = level;
  // Swap terrain away from the starting pieces where the recorded route still wins.
  const occupied = reservedCells(level);
  let changed = false;
  const available = (tx, ty) => !occupied.some(([ox, oy]) => ox === tx && oy === ty);
  for (let attempt = 0; attempt < 12; attempt++) {
    const ax = randInt(rng, 1, width - 2);
    const ay = randInt(rng, 1, height - 2);
    const bx = randInt(rng, 1, width - 2);
    const by = randInt(rng, 1, height - 2);
    const a = grid[ay][ax];
    const b = grid[by][bx];
    if (a === b || !available(ax, ay) || !available(bx, by)) continue;
    grid[ay][ax] = b;
    grid[by][bx] = a;
    if (!isIslandConnected(grid) || !replaySolution(level, solution)) {
      grid[ay][ax] = a;
      grid[by][bx] = b;
    } else {
      changed = true;
    }
  }

  // Keep variants within the search budget so hints can rediscover their routes.
  return changed && solveLevel(level, maxStates).solvable ? level : original;
}

function fitCustomRecipe(rng, seed, cfg, lengths) {
  const key = lengths.join('');
  const recipes = [CUSTOM_RECIPES[key], ...Object.values(FALLBACK_BANK).map((bank) => bank[key])];
  const width = cfg.innerW[0] + 2;
  const height = cfg.innerH[0] + 2;
  const need = [[GRILL, cfg.grills[0]], [WALL, cfg.walls[0]], [BUTTER, cfg.butter[0]]];

  for (const recipe of recipes.filter(Boolean)) {
    for (const transpose of shuffle(rng, [false, true])) {
      const level = transformRecipe(rng, seed, cfg.id, recipe, transpose);
      if (level.width > width || level.height > height) continue;

      // Add floor beyond the recipe's interior when the requested island is larger.
      const { grid: oldGrid, width: oldWidth, height: oldHeight } = level;
      level.width = width;
      level.height = height;
      level.grid = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => {
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) return WATER;
        return x < oldWidth - 1 && y < oldHeight - 1 ? oldGrid[y][x] : FLOOR;
      }));
      const { grid, solution } = level;
      const reserved = reservedCells(level);
      const cells = [];
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          if (!reserved.some(([rx, ry]) => rx === x && ry === y)) cells.push([x, y]);
        }
      }

      for (const [tile, target] of need) {
        let count = grid.flat().filter((t) => t === tile).length;
        const remove = count > target;
        const [from, to] = remove ? [tile, FLOOR] : [FLOOR, tile];
        for (const [x, y] of shuffle(rng, cells)) {
          if (count === target) break;
          if (grid[y][x] !== from) continue;
          grid[y][x] = to;
          if (replaySolution(level, solution)) count += remove ? -1 : 1;
          else grid[y][x] = from;
        }
      }

      const matches = need.every(([tile, target]) => grid.flat().filter((t) => t === tile).length === target);
      if (matches && isIslandConnected(grid) && replaySolution(level, solution)) return level;
    }
  }
  return null;
}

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

function buildCandidate(rng, cfg, seed, lengths) {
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
      const [g0x, g0y] = chosenGrills[0];
      const differentX = (gx + g0x) % 2 === 1;
      const differentY = (gy + g0y) % 2 === 1;
      // Smokies flip on either axis, so favor opposite checkerboard colors.
      // For longer links, favor opposite rows and columns to support both orientations.
      const length = lengths[0];
      const orientParity = length === 1 ? differentX !== differentY : differentX && differentY;
      if (orientParity) {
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

  if (!isIslandConnected(grid)) return null;
  if (cfg.id === 'custom' && (chosenGrills.length !== cfg.grills[0] || wallsPlaced !== wallCount)) return null;

  // Place butter tiles
  const butterCount = randInt(rng, cfg.butter[0], cfg.butter[1]);
  const butterCandidates = [];
  for (let y = 1; y <= innerH; y++) {
    for (let x = 1; x <= innerW; x++) {
      if (grid[y][x] === FLOOR) butterCandidates.push([x, y]);
    }
  }
  if (cfg.id === 'custom' && butterCandidates.length < butterCount) return null;
  shuffle(rng, butterCandidates);
  for (let i = 0; i < Math.min(butterCount, butterCandidates.length); i++) {
    const [bx, by] = butterCandidates[i];
    grid[by][bx] = BUTTER;
  }

  // Place the longest links first, on floor tiles with room for every segment.
  const occupied = new Set();
  const sausages = [];
  for (const length of lengths) {
    const placements = [];
    const segments = rawSegments(length);
    for (let y = 1; y <= innerH; y++) {
      for (let x = 1; x <= innerW; x++) {
        for (const orient of length === 1 ? ['H'] : ['H', 'V']) {
          const link = { x, y, orient, segments };
          if (sausageCells(link).every(([cx, cy]) =>
            tileAt(grid, cx, cy) === FLOOR && !occupied.has(`${cx},${cy}`))) {
            placements.push(link);
          }
        }
      }
    }
    if (!placements.length) return null;
    const link = placements[Math.floor(rng() * placements.length)];
    for (const [x, y] of sausageCells(link)) occupied.add(`${x},${y}`);
    sausages.push({ id: sausages.length, ...link });
  }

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
    difficulty: cfg.id,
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
        grills: [clampInt(customOpts.grills ?? 2, 1, 5), clampInt(customOpts.grills ?? 2, 1, 5)],
        walls: [clampInt(customOpts.walls ?? 2, 0, 6), clampInt(customOpts.walls ?? 2, 0, 6)],
        butter: [clampInt(customOpts.butter ?? 0, 0, 4), clampInt(customOpts.butter ?? 0, 0, 4)],
        waterHoles: [0, 2],
        minPar: 6,
        maxPar: 36,
        maxStates: 3000,
        attempts: 32,
      }
    : baseCfg;

  const rng = mulberry32(`${seed}:${cfg.id}`);
  const lengths = customOpts
    ? customLengths(customOpts, rng)
    : cfg.varieties[Math.floor(rng() * cfg.varieties.length)];

  let best = null;
  let bestDist = Infinity;

  for (let attempt = 0; attempt < cfg.attempts; attempt++) {
    const candidate = buildCandidate(rng, cfg, seed, lengths);
    if (!candidate) continue;

    const solved = solveLevel(candidate, cfg.maxStates);
    if (!solved.solvable) continue;

    const { par, solution } = solved;
    const result = { ...candidate, par, solution };
    if (par >= cfg.minPar && par <= cfg.maxPar) return result;

    const mid = (cfg.minPar + cfg.maxPar) / 2;
    const dist = Math.abs(par - mid);
    if (customOpts && par > 0 && dist < bestDist) {
      bestDist = dist;
      best = result;
    }
  }

  if (customOpts) return best ?? fitCustomRecipe(rng, seed, cfg, lengths);
  const recipe = FALLBACK_BANK[cfg.id][lengths.join('')];
  const [transposedW, transposedH] = [recipe.rows.length - 2, recipe.rows[0].length - 2];
  const canTranspose = transposedW >= cfg.innerW[0] && transposedW <= cfg.innerW[1] &&
    transposedH >= cfg.innerH[0] && transposedH <= cfg.innerH[1];
  const level = transformRecipe(rng, seed, cfg.id, recipe, canTranspose && rng() < 0.5);
  return varyTerrain(rng, level, cfg.maxStates);
}

function customLengths(opts, rng) {
  const count = clampInt(opts.sausages ?? 1, 1, 2);
  if (opts.variety === 'mix') {
    return shuffle(rng, [1, 2, 3]).slice(0, count).sort((a, b) => b - a);
  }
  return Array(count).fill(clampInt(opts.variety ?? 2, 1, 3));
}

function clampInt(v, lo, hi) {
  return Math.max(lo, Math.min(hi, Math.round(Number(v) || lo)));
}
