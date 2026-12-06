import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WATER,
  FLOOR,
  GRILL,
  WALL,
  BUTTER,
  RAW,
  COOKED,
  BURNT,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  DIR_DX,
  DIR_DY,
  createInitialState,
  dailySeedForDate,
  generateLevel,
  forkPos,
  getHint,
  isWalkable,
  mulberry32,
  rawSegments,
  sausageCells,
  solveLevel,
  step,
} from '../src/engine.js';

function makeLevel(rows, player, sausages) {
  const cm = { '.': WATER, '#': FLOOR, G: GRILL, W: WALL, B: BUTTER };
  const grid = rows.map((r) => [...r].map((c) => cm[c]));
  return {
    seed: 'test',
    difficulty: 'custom',
    width: grid[0].length,
    height: grid.length,
    grid,
    player,
    sausages: sausages.map((s, id) => ({ id, ...s })),
  };
}

test('seeded PRNG and daily seed are deterministic', () => {
  const r1 = mulberry32('wurst-123');
  const r2 = mulberry32('wurst-123');
  for (let i = 0; i < 10; i++) {
    assert.equal(r1(), r2());
  }
  assert.equal(dailySeedForDate('2026-12-05'), 'wurst-daily-2026-12-05');
});

test('the chef cannot spawn on a grill or step onto one in either direction', () => {
  const level = makeLevel(
    ['#####', '#####', '#GBG#', '#####'],
    { x: 2, y: 2, dir: 1 },
    []
  );
  const state = createInitialState(level);
  assert.equal(isWalkable(BUTTER), true);
  assert.equal(isWalkable(GRILL), false);
  assert.deepEqual(forkPos(state.player), [3, 2]);
  for (const dir of [1, 3]) {
    const blocked = step(state, dir);
    assert.equal(blocked.moved, false);
    assert.equal(blocked.events.reason, 'hot');
    assert.equal(blocked.events.bumpedPatron, undefined);
    assert.strictEqual(blocked.state, state);
    assert.equal(state.moves, 0);
  }
  assert.throws(() => createInitialState({ ...level, player: { x: 3, y: 2, dir: 1 } }), /must start/);
});

test('the fork pushes a Smokie onto and off a grill from safe footing', () => {
  const level = makeLevel(
    ['#######', '#######', '##B#G##', '#######'],
    { x: 1, y: 2, dir: 1 },
    [{ x: 3, y: 2, segments: rawSegments(1) }]
  );
  const onto = step(createInitialState(level), 1);
  assert.equal(onto.moved, true);
  assert.deepEqual(onto.state.player, { x: 2, y: 2, dir: 1 });
  assert.deepEqual(sausageCells(onto.state.sausages[0]), [[4, 2]]);
  assert.deepEqual(onto.events.sizzles, [{ id: 0, x: 4, y: 2 }]);

  const off = step(onto.state, 1);
  assert.equal(off.moved, true);
  assert.deepEqual(forkPos(off.state.player), [4, 2]);
  assert.deepEqual(sausageCells(off.state.sausages[0]), [[5, 2]]);
  assert.deepEqual(off.state.sausages[0].segments, [{ top: COOKED, bottom: RAW }]);

  const blocked = step(off.state, 1);
  assert.equal(blocked.events.reason, 'hot');
  assert.deepEqual(blocked.state.player, { x: 3, y: 2, dir: 1 });
});

test('the fork swings across a grill corner and reaches over water', () => {
  const level = makeLevel(
    ['######', '###G##', '###.##', '######'],
    { x: 2, y: 2, dir: 0 },
    [{ x: 3, y: 1, segments: rawSegments(1) }]
  );
  const turn = step(createInitialState(level), 1);
  assert.equal(turn.moved, true);
  assert.deepEqual(turn.state.player, { x: 2, y: 2, dir: 1 });
  assert.deepEqual(forkPos(turn.state.player), [3, 2]);
  assert.deepEqual(sausageCells(turn.state.sausages[0]), [[4, 1]]);
  assert.equal(step(turn.state, 1).moved, false);

  const overWater = makeLevel(
    ['######', '######', '###.##', '######'],
    { x: 2, y: 2, dir: 0 },
    [{ x: 3, y: 2, orient: 'H', segments: rawSegments(3) }]
  );
  const push = step(createInitialState(overWater), 1);
  assert.equal(push.moved, true);
  assert.deepEqual(forkPos(push.state.player), [3, 2]);
  assert.deepEqual(sausageCells(push.state.sausages[0]), [[3, 3], [4, 3], [5, 3]]);
  assert.equal(push.events.pushes[0].rolled, true);
});

test('a blocked move reports the patron hit by the chef, fork, swing, or sausage', () => {
  const sausage = (x, y, length = 1) => ({ x, y, orient: 'H', segments: rawSegments(length) });
  const cases = [
    { name: 'chef walking forward', facing: 1, input: 1, wall: [3, 2] },
    { name: 'chef walking backward', facing: 1, input: 3, wall: [1, 2] },
    { name: 'fork straight ahead', facing: 1, input: 1, wall: [4, 2] },
    { name: 'fork swing corner', facing: 0, input: 1, wall: [3, 1] },
    { name: 'fork swing target', facing: 0, input: 1, wall: [3, 2] },
    { name: 'forward push with a chain', facing: 1, input: 1, wall: [7, 2], sausages: [sausage(4, 2), sausage(5, 2, 2)] },
    { name: 'backward push', facing: 1, input: 3, wall: [0, 2], sausages: [sausage(1, 2)] },
    { name: 'corner swing push', facing: 0, input: 1, wall: [4, 1], sausages: [sausage(3, 1)] },
    { name: 'target swing push', facing: 0, input: 1, wall: [4, 3], sausages: [sausage(3, 2, 2)] },
  ];
  for (const { name, facing, input, wall: [x, y], sausages = [] } of cases) {
    const rows = Array.from({ length: 5 }, () => Array(8).fill('#'));
    rows[y][x] = 'W';
    const state = createInitialState(makeLevel(rows, { x: 2, y: 2, dir: facing }, sausages));
    const result = step(state, input);
    assert.equal(result.moved, false, name);
    assert.strictEqual(result.state, state, name);
    assert.deepEqual(result.events.bumpedPatron, { x, y }, name);
    assert.equal(step(state, input, false).events, null, name);
  }
});

test('a Smokie flips and rolls exactly one tile in all four directions', () => {
  for (let dir = 0; dir < 4; dir++) {
    const dx = DIR_DX[dir];
    const dy = DIR_DY[dir];
    const state = createInitialState(makeLevel(
      Array(7).fill('#######'),
      { x: 3 - dx * 2, y: 3 - dy * 2, dir },
      [{ x: 3, y: 3, segments: [{ top: COOKED, bottom: RAW }] }]
    ));
    const result = step(state, dir);
    assert.equal(result.moved, true);
    assert.deepEqual(sausageCells(result.state.sausages[0]), [[3 + dx, 3 + dy]]);
    assert.deepEqual(result.state.sausages[0].segments, [{ top: RAW, bottom: COOKED }]);
    assert.deepEqual(state.sausages[0].segments, [{ top: COOKED, bottom: RAW }]);
    assert.equal(result.events.pushes[0].rolled, true);
  }
});

test('a Smokie slides two tiles without flipping on butter and rolls if the slide is blocked', () => {
  for (const stop of ['G', 'W']) {
    const level = makeLevel(
      ['#######', `####B${stop}#`, '#######'],
      { x: 1, y: 1, dir: 1 },
      [{ x: 3, y: 1, segments: [{ top: COOKED, bottom: RAW }] }]
    );
    const result = step(createInitialState(level), 1);
    const slid = stop === 'G';
    assert.equal(result.moved, true);
    assert.deepEqual(sausageCells(result.state.sausages[0]), [[slid ? 5 : 4, 1]]);
    assert.deepEqual(result.state.sausages[0].segments, [{ top: slid ? COOKED : RAW, bottom: COOKED }]);
    assert.equal(result.events.pushes[0].rolled, !slid);
    assert.equal(result.events.pushes[0].butterSlide, slid);
    assert.equal(result.events.bumpedPatron, undefined);
    assert.equal(result.state.status, slid ? 'won' : 'playing');
  }
});

test('perpendicular push rolls sausage and swaps top/bottom; parallel push slides without flipping', () => {
  const lvl = makeLevel(
    [
      '.......',
      '.#####.',
      '.#####.',
      '.#####.',
      '.#####.',
      '.......',
    ],
    { x: 2, y: 4, dir: 0 },
    [{ x: 2, y: 2, orient: 'H', a: { top: RAW, bottom: COOKED }, b: { top: COOKED, bottom: RAW } }]
  );

  // Step North (perpendicular to H sausage): fork at (2,3) -> (2,2), rolls sausage to y=1!
  const st0 = createInitialState(lvl);
  const r1 = step(st0, 0);
  assert.equal(r1.moved, true);
  assert.equal(r1.state.sausages[0].y, 1);
  assert.equal(r1.state.sausages[0].segments[0].top, COOKED);
  assert.equal(r1.state.sausages[0].segments[0].bottom, RAW);
  assert.equal(r1.state.sausages[0].segments[1].top, RAW);
  assert.equal(r1.state.sausages[0].segments[1].bottom, COOKED);
  assert.equal(r1.events.pushes[0].rolled, true);

  // Parallel push test: chef at (1,2) facing East, sausage H at (3,2)
  const lvl2 = makeLevel(
    [
      '.......',
      '.#####.',
      '.#####.',
      '.#####.',
      '.......',
    ],
    { x: 1, y: 2, dir: 1 },
    [{ x: 3, y: 2, orient: 'H', a: { top: RAW, bottom: COOKED }, b: { top: RAW, bottom: RAW } }]
  );
  const r2 = step(createInitialState(lvl2), 1);
  assert.equal(r2.moved, true);
  assert.equal(r2.state.sausages[0].x, 4);
  // Top/bottom NOT flipped on parallel slide
  assert.equal(r2.state.sausages[0].segments[0].top, RAW);
  assert.equal(r2.state.sausages[0].segments[0].bottom, COOKED);
  assert.equal(r2.events.pushes[0].rolled, false);
});

test('fork turn swings through corner tile and respects blocking walls', () => {
  const lvl = makeLevel(
    [
      '......',
      '.##W#.',
      '.####.',
      '.####.',
      '......',
    ],
    { x: 2, y: 2, dir: 0 },
    []
  );
  // Corner for turning N -> E is (3, 1) which is WALL -> turn must be blocked
  const st = createInitialState(lvl);
  const blocked = step(st, 1);
  assert.equal(blocked.moved, false);

  // Turning N -> W has corner (1, 1) FLOOR and target (1, 2) FLOOR -> succeeds
  const ok = step(st, 3);
  assert.equal(ok.moved, true);
  assert.equal(ok.state.player.dir, 3);
});

test('chain pushing pushes two sausages together', () => {
  const lvl = makeLevel(
    [
      '.......',
      '.#####.',
      '.#####.',
      '.#####.',
      '.#####.',
      '.#####.',
      '.......',
    ],
    { x: 2, y: 5, dir: 0 },
    [
      { x: 2, y: 3, orient: 'H' },
      { x: 2, y: 2, orient: 'H' },
    ]
  );
  const res = step(createInitialState(lvl), 0);
  assert.equal(res.moved, true);
  assert.equal(res.state.sausages[0].y, 2);
  assert.equal(res.state.sausages[1].y, 1);
});

test('a Bratwurst keeps its initial roll through the extra butter slide', () => {
  const lvl2 = makeLevel(
    [
      '.......',
      '.#####.',
      '.##B##.',
      '.#####.',
      '.#####.',
      '.#####.',
      '.......',
    ],
    { x: 2, y: 5, dir: 0 },
    [{ x: 2, y: 3, orient: 'H', a: { top: RAW, bottom: COOKED }, b: { top: RAW, bottom: RAW } }]
  );
  const res = step(createInitialState(lvl2), 0);
  assert.equal(res.moved, true);
  // Primary roll moves y=3 -> y=2 (lands on BUTTER, flips top/bottom), then butter slides y=2 -> y=1 WITHOUT flipping!
  assert.equal(res.state.sausages[0].y, 1);
  assert.equal(res.state.sausages[0].segments[0].top, COOKED);
  assert.equal(res.state.sausages[0].segments[0].bottom, RAW);
  assert.equal(res.events.pushes[0].butterSlide, true);
});

test('water overhang is allowed for 1 half, but both halves over water splashes', () => {
  const lvl = makeLevel(
    [
      '.......',
      '.#####.',
      '.#####.',
      '.......',
    ],
    { x: 2, y: 2, dir: 1 },
    [{ x: 4, y: 2, orient: 'H' }]
  );
  // Push East: sausage moves to x=5 -> half A at (5,2) FLOOR, half B at (6,2) WATER -> still playing!
  const r1 = step(createInitialState(lvl), 1);
  assert.equal(r1.moved, true);
  assert.equal(r1.state.status, 'playing');

  // Push East again: sausage moves to x=6 -> both (6,2) and (7,2) are WATER -> splash!
  const r2 = step(r1.state, 1);
  assert.equal(r2.moved, true);
  assert.equal(r2.state.status, 'lost');
  assert.equal(r2.state.lossReason, 'water');
});

test('grill cooks bottom when sausage lands on it, burns on second cook, and does not burn on idle chef steps', () => {
  const lvl = makeLevel(
    [
      '.......',
      '.##G##.',
      '.#####.',
      '.#####.',
      '.#####.',
      '.......',
    ],
    { x: 3, y: 4, dir: 0 },
    [{ x: 2, y: 2, orient: 'H' }]
  );
  // Push North onto y=1 where (3,1) is GRILL -> half B bottom cooks to COOKED
  const r1 = step(createInitialState(lvl), 0);
  assert.equal(r1.state.sausages[0].segments[1].bottom, COOKED);
  assert.equal(r1.state.status, 'playing');

  // Chef turns East without moving sausage -> sausage must NOT burn!
  const r2 = step(r1.state, 1);
  assert.equal(r2.moved, true);
  assert.equal(r2.state.sausages[0].segments[1].bottom, COOKED);
  assert.equal(r2.state.status, 'playing');

  const grillRun = makeLevel(
    ['########', '####GG##', '########'],
    { x: 1, y: 1, dir: 1 },
    [{ x: 3, y: 1, orient: 'H' }]
  );
  const seared = step(createInitialState(grillRun), 1);
  assert.deepEqual(seared.state.sausages[0].segments.map((s) => s.bottom), [COOKED, COOKED]);
  const burnt = step(seared.state, 1);
  assert.equal(burnt.state.lossReason, 'burnt');
  assert.deepEqual(burnt.events.burns, [{ id: 0, x: 5, y: 1 }]);
});

test('a Footlong rolls all three segments sideways and slides end-on', () => {
  const segments = [
    { top: RAW, bottom: COOKED },
    { top: COOKED, bottom: RAW },
    { top: RAW, bottom: COOKED },
  ];
  const rows = Array(7).fill('#######');
  const rolled = step(createInitialState(makeLevel(
    rows, { x: 4, y: 4, dir: 0 }, [{ x: 2, y: 2, orient: 'H', segments }]
  )), 0);
  assert.equal(rolled.moved, true);
  assert.equal(rolled.events.pushes[0].rolled, true);
  assert.deepEqual(sausageCells(rolled.state.sausages[0]), [[2, 1], [3, 1], [4, 1]]);
  assert.deepEqual(rolled.state.sausages[0].segments, segments.map(({ top, bottom }) => ({
    top: bottom, bottom: top,
  })));

  const slid = step(createInitialState(makeLevel(
    rows, { x: 3, y: 1, dir: 2 }, [{ x: 3, y: 3, orient: 'V', segments }]
  )), 2);
  assert.equal(slid.moved, true);
  assert.equal(slid.events.pushes[0].rolled, false);
  assert.deepEqual(sausageCells(slid.state.sausages[0]), [[3, 4], [3, 5], [3, 6]]);
  assert.deepEqual(slid.state.sausages[0].segments, segments);
});

test('a Footlong can balance two segments over water, then splashes when the last leaves support', () => {
  const level = makeLevel(
    ['#######', '#####..', '#######'],
    { x: 2, y: 1, dir: 1 },
    [{ x: 4, y: 1, orient: 'H', segments: rawSegments(3) }]
  );
  const initial = createInitialState(level);
  const splash = step(initial, 1);
  assert.equal(splash.moved, true);
  assert.equal(splash.state.lossReason, 'water');
  assert.deepEqual(splash.events.splashes, [{ id: 0, x: 6, y: 1 }]);

  level.player.x--;
  level.sausages[0].x--;
  const overhang = step(createInitialState(level), 1);
  assert.equal(overhang.moved, true);
  assert.equal(overhang.state.status, 'playing');
  assert.deepEqual(sausageCells(overhang.state.sausages[0]), [[4, 1], [5, 1], [6, 1]]);
});

test('a Footlong checks its far segment for walls, chain pushes and searing', () => {
  for (const obstacle of ['W', 'G']) {
    const level = makeLevel(
      ['######', `####${obstacle}#`, '######', '######', '######'],
      { x: 2, y: 4, dir: 0 },
      [
        { x: 2, y: 2, orient: 'H', segments: rawSegments(3) },
        { x: 3, y: 1, segments: rawSegments(1) },
      ]
    );
    const state = createInitialState(level);
    const result = step(state, 0);
    if (obstacle === 'W') {
      assert.equal(result.moved, false);
      assert.strictEqual(result.state, state);
    } else {
      assert.equal(result.moved, true);
      assert.equal(result.state.sausages[1].y, 0);
      assert.deepEqual(result.state.sausages[0].segments.map((s) => s.bottom), [RAW, RAW, COOKED]);
      assert.deepEqual(result.events.sizzles, [{ id: 0, x: 4, y: 1 }]);
    }
  }
});

test('getHint returns move for solvable state and undo for lost state', () => {
  const lvl = generateLevel('hint-test-1', 'bratling');
  const st = createInitialState(lvl);
  const h = getHint(st);
  assert.equal(h.action, 'move');
  assert.ok(h.dir >= 0 && h.dir <= 3);

  const burntState = createInitialState(lvl);
  burntState.sausages[0].segments[0].top = BURNT;
  burntState.status = 'lost';
  burntState.lossReason = 'burnt';
  const h2 = getHint(burntState);
  assert.equal(h2.action, 'undo');
  assert.equal(h2.reason, 'burnt');
});

function verifySolution(level, solution, label) {
  assert.ok(solution?.length, label);
  let state = createInitialState(level);
  assert.ok(isWalkable(level.grid[state.player.y][state.player.x]), label);
  for (const dir of solution) {
    const result = step(state, dir, false);
    assert.equal(result.moved, true, label);
    state = result.state;
    assert.ok(isWalkable(level.grid[state.player.y][state.player.x]), label);
  }
  assert.equal(state.status, 'won', label);
}

test('all four tiers generate deterministic and solvable puzzles with their intended mixes', () => {
  for (const difficulty of DIFFICULTY_ORDER) {
    const seen = new Set();
    for (let i = 1; i <= 16; i++) {
      const label = `${difficulty} #${i}`;
      const seed = `ci-${difficulty}-${i}`;
      const t0 = performance.now();
      const level = generateLevel(seed, difficulty);
      const elapsed = performance.now() - t0;
      assert.ok(elapsed < 1000, `${label} took too long (${elapsed.toFixed(0)}ms)`);
      seen.add(level.sausages.map((s) => s.segments.length).join(''));
      assert.equal(level.par, level.solution.length, label);
      verifySolution(level, level.solution, label);
      const solved = solveLevel(createInitialState(level));
      assert.equal(solved.solvable, true, label);
      verifySolution(level, solved.solution, label);
      if (i === 1) assert.deepEqual(generateLevel(seed, difficulty), level);
    }
    assert.deepEqual(seen, new Set(DIFFICULTIES[difficulty].varieties.map((sizes) => sizes.join(''))));
  }
});

test('Custom Grill preserves dimensions, terrain counts, and the selected sizes', () => {
  for (const [variety, sausages, sizes] of [[1, 2, [1, 1]], [2, 2, [2, 2]], [3, 1, [3]], [3, 2, [3, 3]], ['mix', 2, [3, 2]]]) {
    const opts = { width: 6, height: 6, variety, sausages, grills: 2, walls: 2, butter: 1 };
    const level = generateLevel('custom-ci-1', 'custom', opts);
    assert.ok(level, String(variety));
    assert.deepEqual([level.width, level.height], [8, 8]);
    assert.deepEqual(level.sausages.map((s) => s.segments.length), sizes);
    for (const [tile, expected] of [[GRILL, opts.grills], [WALL, opts.walls], [BUTTER, opts.butter]]) {
      assert.equal(level.grid.flat().filter((t) => t === tile).length, expected);
    }
    verifySolution(level, level.solution, String(variety));
  }
});
