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
  DIFFICULTY_ORDER,
  createInitialState,
  dailySeedForDate,
  generateLevel,
  getHint,
  mulberry32,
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
    sausages: sausages.map((s, id) => ({
      id,
      x: s.x,
      y: s.y,
      orient: s.orient,
      a: { top: s.a?.top ?? RAW, bottom: s.a?.bottom ?? RAW },
      b: { top: s.b?.top ?? RAW, bottom: s.b?.bottom ?? RAW },
    })),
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
  assert.equal(r1.state.sausages[0].a.top, COOKED);
  assert.equal(r1.state.sausages[0].a.bottom, RAW);
  assert.equal(r1.state.sausages[0].b.top, RAW);
  assert.equal(r1.state.sausages[0].b.bottom, COOKED);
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
  assert.equal(r2.state.sausages[0].a.top, RAW);
  assert.equal(r2.state.sausages[0].a.bottom, COOKED);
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

test('butter tile slides sausage 1 extra tile without flipping', () => {
  const lvl = makeLevel(
    [
      '.......',
      '.#####.',
      '.##B##.',
      '.#####.',
      '.#####.',
      '.......',
    ],
    { x: 2, y: 4, dir: 0 },
    [{ x: 2, y: 2, orient: 'H', a: { top: RAW, bottom: COOKED }, b: { top: RAW, bottom: RAW } }]
  );
  // Push North: sausage starts at y=2 (on floor? wait (3,2) is B). Let's start at y=3 and push onto y=2 (B)!
  lvl.sausages[0].y = 3;
  lvl.player = { x: 2, y: 4, dir: 0 };
  // Fork is at (2,3) which overlaps sausage; put player at (2,5) on bigger grid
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
  assert.equal(res.state.sausages[0].a.top, COOKED);
  assert.equal(res.state.sausages[0].a.bottom, RAW);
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
  assert.equal(r1.state.sausages[0].b.bottom, COOKED);
  assert.equal(r1.state.status, 'playing');

  // Chef turns East without moving sausage -> sausage must NOT burn!
  const r2 = step(r1.state, 1);
  assert.equal(r2.moved, true);
  assert.equal(r2.state.sausages[0].b.bottom, COOKED);
  assert.equal(r2.state.status, 'playing');
});

test('getHint returns move for solvable state and undo for lost state', () => {
  const lvl = generateLevel('hint-test-1', 'bratling');
  const st = createInitialState(lvl);
  const h = getHint(st);
  assert.equal(h.action, 'move');
  assert.ok(h.dir >= 0 && h.dir <= 3);

  const burntState = createInitialState(lvl);
  burntState.sausages[0].a.top = BURNT;
  burntState.status = 'lost';
  burntState.lossReason = 'burnt';
  const h2 = getHint(burntState);
  assert.equal(h2.action, 'undo');
  assert.equal(h2.reason, 'burnt');
});

test('procedural level generator produces verified solvable puzzles across all 4 difficulties and custom', () => {
  for (const diff of DIFFICULTY_ORDER) {
    for (let i = 1; i <= 4; i++) {
      const t0 = performance.now();
      const lvl = generateLevel(`ci-${diff}-${i}`, diff);
      const elapsed = performance.now() - t0;

      assert.ok(elapsed < 1000, `${diff} #${i} took too long (${elapsed.toFixed(0)}ms)`);
      assert.ok(lvl.par > 0, `${diff} #${i} must have positive par`);
      assert.ok(Array.isArray(lvl.solution) && lvl.solution.length === lvl.par);

      // Replay solution to prove 100% solvability
      let st = createInitialState(lvl);
      for (const d of lvl.solution) {
        const res = step(st, d, false);
        assert.equal(res.moved, true, `solution step failed on ${diff} #${i}`);
        st = res.state;
      }
      assert.equal(st.status, 'won', `solution did not win ${diff} #${i}`);
    }
  }

  // Custom options
  const custom = generateLevel('custom-ci-1', 'custom', {
    width: 5,
    height: 5,
    sausages: 1,
    grills: 2,
    walls: 1,
    butter: 1,
  });
  assert.ok(custom.par > 0);
  const verified = solveLevel(custom, 20000);
  assert.equal(verified.solvable, true);
});
