import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Group, MeshStandardMaterial, PerspectiveCamera, Vector3 } from '../vendor/three/three.module.min.js';
import { BURNT, COOKED, FLOOR, RAW, WALL, WATER, rawSegments } from '../src/engine.js';
import { THEMES, THEME_ORDER, WurstRenderer } from '../src/renderer3d.js';

test('the board, overhang and chef fit inside the safe viewport throughout a camera orbit', () => {
  const layouts = [
    [360, 800, 12, 110, 336, 465],
    [390, 844, 12, 110, 366, 509],
    [430, 932, 12, 110, 406, 597],
    [667, 375, 150, 58, 443, 250],
    [844, 390, 150, 58, 620, 265],
    [932, 430, 150, 58, 708, 305],
    [1280, 800, 14, 111, 1252, 568],
  ];
  const renderer = Object.create(WurstRenderer.prototype);
  renderer.camera = new PerspectiveCamera(36, 1, 0.1, 160);
  renderer.cameraPitch = 0.76;
  renderer.cameraFocus = new Vector3(0, 0.4, 0);
  renderer.boardCenter = new Vector3();
  renderer.renderer = { setSize() {} };
  renderer._buildBoard = () => {};
  renderer._rebuildSausages = () => {};
  renderer._snapChef = () => {};

  for (const [width, height] of [[5, 5], [4, 8], [8, 4], [8, 8]]) {
    renderer.currentYaw = 0.34;
    const grid = Array.from({ length: height }, () => Array(width).fill(FLOOR));
    renderer.loadLevel({ width, height, grid });
    for (const [w, h, left, top, safeWidth, safeHeight] of layouts) {
      renderer.canvas = { clientWidth: w, clientHeight: h };
      renderer.resize({ left, top, width: safeWidth, height: safeHeight });
      for (let i = 0; i < 48; i++) {
        renderer.currentYaw = 0.34 - i * Math.PI / 24;
        renderer._positionCamera();
        renderer.camera.updateMatrixWorld();
        for (const box of [
          [width / 2 + 1, height / 2, -1.12, 0.65],
          [width / 2, height / 2 + 1, -1.12, 0.65],
          [width / 2, height / 2, 0.65, 2.05],
        ]) {
          const [halfWidth, halfDepth, bottom, highest] = box;
          for (const x of [-halfWidth, halfWidth]) {
            for (const y of [bottom, highest]) {
              for (const z of [-halfDepth, halfDepth]) {
                const point = new Vector3(x, y, z).project(renderer.camera);
                const screenX = (point.x + 1) * w / 2;
                const screenY = (1 - point.y) * h / 2;
                const tolerance = 0.0001;
                assert.ok(screenX >= left - tolerance && screenX <= left + safeWidth + tolerance,
                  `${width}×${height} board falls outside the horizontal safe area at ${w}×${h}`);
                assert.ok(screenY >= top - tolerance && screenY <= top + safeHeight + tolerance,
                  `${width}×${height} board falls outside the vertical safe area at ${w}×${h}`);
              }
            }
          }
        }
      }
    }
  }
});

test('screen movement follows the visible orbit angle in both directions', () => {
  const renderer = Object.create(WurstRenderer.prototype);
  for (const [yaw, expected] of [
    [0.34, [0, 1, 2, 3]],
    [0.34 - Math.PI / 2, [1, 2, 3, 0]],
    [0.34 - Math.PI, [2, 3, 0, 1]],
    [0.34 + Math.PI / 2, [3, 0, 1, 2]],
  ]) {
    renderer.currentYaw = yaw;
    assert.deepEqual(['up', 'right', 'down', 'left'].map((dir) => renderer.screenDirToWorldDir(dir)), expected);
  }
});

test('camera framing follows the actual deck on a grid with uneven grass padding', () => {
  const renderer = Object.create(WurstRenderer.prototype);
  renderer.boardCenter = new Vector3(2, 0, 1.5);
  renderer.cameraFocus = new Vector3(0, 0.4, 0);
  const grid = [
    [WATER, WATER, WATER, WATER, WATER],
    [WATER, WATER, FLOOR, FLOOR, WATER],
    [WATER, WATER, FLOOR, FLOOR, WATER],
    [WATER, WATER, FLOOR, FLOOR, WATER],
  ];
  renderer._fitDeckBounds({ grid, width: 5, height: 4 });
  assert.deepEqual(renderer.cameraFocus.toArray(), [0.5, 0.4, 0.5]);
  assert.deepEqual(renderer.cameraBounds.slice(0, 2), [
    { x: 2, z: 1.5, bottom: -1.12, top: 0.65 },
    { x: 1, z: 2.5, bottom: -1.12, top: 0.65 },
  ]);
});

test('the renderer builds separate cooked faces and fits the Footlong overhang', () => {
  const renderer = Object.create(WurstRenderer.prototype);
  renderer.boardCenter = new Vector3(0, 0, 0);
  renderer.cameraFocus = new Vector3();
  renderer.sausageMats = [RAW, COOKED, BURNT].map(() => new MeshStandardMaterial());
  const grid = Array.from({ length: 5 }, () => Array(5).fill(FLOOR));
  for (const length of [1, 2, 3]) {
    const segments = rawSegments(length);
    segments[length - 1] = { top: COOKED, bottom: BURNT };
    const sausage = { x: 1, y: 1, orient: 'H', segments };
    const entry = renderer._createSausageMesh(sausage);
    assert.equal(entry.segments.length, length);
    assert.equal(entry.root.position.x, 1 + (length - 1) / 2);
    for (const [i, meshes] of entry.segments.entries()) {
      for (const side of ['top', 'bottom']) {
        const mesh = meshes[side];
        mesh.geometry.computeBoundingBox();
        const { min, max } = mesh.geometry.boundingBox;
        assert.ok(side === 'top' ? min.y > -1e-6 && max.y > 0.15 : max.y < 1e-6 && min.y < -0.15);
        assert.strictEqual(mesh.material, renderer.sausageMats[segments[i][side]]);
      }
    }
    renderer._fitDeckBounds({ grid, width: 5, height: 5, sausages: [sausage] });
    assert.equal(renderer.cameraBounds[0].x, length === 3 ? 4.5 : 3.5);
    assert.equal(renderer.cameraBounds[1].z, 3.5);
  }
});

test('the Bratwurst and Footlong have flush open joins, continuous shading, and rounded outer caps', () => {
  const renderer = Object.create(WurstRenderer.prototype);
  renderer.boardCenter = new Vector3();
  renderer.sausageMats = [RAW, COOKED, BURNT].map(() => new MeshStandardMaterial());

  for (const length of [2, 3]) {
    const sausage = { x: 0, y: 0, orient: 'H', segments: rawSegments(length) };
    const entry = renderer._createSausageMesh(sausage);
    assert.equal(entry.pivot.children.length, length * 2);
    assert.equal(entry.radius, length === 2 ? 0.305 : 0.18);
    for (const side of ['top', 'bottom']) {
      for (const [i, slice] of entry.segments.entries()) {
        const { position } = slice[side].geometry.attributes;
        for (let vertex = 0; vertex < position.count; vertex++) {
          const x = position.getX(vertex);
          const radial = Math.hypot(position.getY(vertex), position.getZ(vertex));
          const onCap = (i === 0 && x < 0) || (i === length - 1 && x > 0);
          if (onCap) assert.ok(radial <= entry.radius + 1e-6);
          else assert.ok(Math.abs(radial - entry.radius) < 1e-6);
        }
      }

      const ring = (mesh, x) => {
        const { position, normal, uv } = mesh.geometry.attributes;
        const vertices = [];
        for (let i = 0; i < position.count; i++) {
          if (position.getX(i) !== x) continue;
          assert.ok(Math.abs(Math.hypot(position.getY(i), position.getZ(i)) - entry.radius) < 1e-6);
          assert.equal(normal.getX(i), 0);
          vertices.push([position.getY(i), position.getZ(i), normal.getY(i), normal.getZ(i), uv.getX(i), uv.getY(i)]);
        }
        assert.ok(vertices.length > 2);
        return vertices;
      };
      for (let i = 1; i < length; i++) {
        assert.deepEqual(ring(entry.segments[i - 1][side], 0.5), ring(entry.segments[i][side], -0.5));
      }

      for (const [slice, sign] of [[entry.segments[0], -1], [entry.segments.at(-1), 1]]) {
        const geo = slice[side].geometry;
        geo.computeBoundingBox();
        const pole = sign < 0 ? geo.boundingBox.min.x : geo.boundingBox.max.x;
        const { position, normal } = geo.attributes;
        assert.ok(Math.abs(pole) < 0.5);
        for (let i = 0; i < position.count; i++) {
          if (position.getX(i) !== pole) continue;
          assert.equal(Math.hypot(position.getY(i), position.getZ(i)), 0);
          assert.equal(normal.getX(i), sign);
        }
      }
    }
  }

  const weenie = renderer._createSausageMesh({ x: 0, y: 0, orient: 'H', segments: rawSegments(1) });
  assert.equal(weenie.pivot.children.filter((mesh) => mesh.geometry.type === 'TorusGeometry').length, 2);
});

test('Smokie rolls use the travel axis and butter skids stay upright', () => {
  const renderer = Object.create(WurstRenderer.prototype);
  renderer.boardCenter = new Vector3();
  renderer.chefGroup = new Group();
  renderer.sausageMats = [RAW, COOKED, BURNT].map(() => new MeshStandardMaterial());
  renderer.spawnParticles = () => {};
  const player = { x: 0, y: 0, dir: 1 };
  const sausage = { id: 0, x: 2, y: 0, orient: 'H', segments: [{ top: COOKED, bottom: RAW }] };
  const entry = renderer._createSausageMesh(sausage);
  renderer.sausageMeshes = new Map([[0, entry]]);

  for (const butterSlide of [false, true]) {
    const toX = butterSlide ? 4 : 3;
    const segments = butterSlide ? sausage.segments : [{ top: RAW, bottom: COOKED }];
    const next = { ...sausage, x: toX, segments };
    renderer.animateStep({ player, sausages: [sausage] }, { player, sausages: [next] }, {
      action: 'forward', toPlayer: player, sizzles: [], burns: [], splashes: [],
      pushes: [{ id: 0, fromX: 2, fromY: 0, toX, toY: 0, dir: 1, rolled: !butterSlide, butterSlide }],
    });
    const motion = renderer.animations[1];
    motion.update(0.5);
    assert.ok(entry.root.position.x > 2 && entry.root.position.x < toX);
    const up = new Vector3(0, 1, 0).applyQuaternion(entry.pivot.quaternion);
    if (butterSlide) assert.deepEqual(up.toArray(), [0, 1, 0]);
    else assert.ok(up.x > 0 && up.y < 0 && Math.abs(up.z) < 1e-6);
    motion.done();
    assert.equal(entry.root.position.x, toX);
    assert.strictEqual(entry.segments[0].top.material, renderer.sausageMats[segments[0].top]);
  }
});

test('both patrons stand directly on the deck and stay inside their obstacle tiles at idle', () => {
  const renderer = Object.create(WurstRenderer.prototype);
  renderer.boardGroup = new Group();
  renderer.boardCenter = new Vector3(2.5, 0, 2.5);
  renderer.theme = THEMES.cove;
  renderer.themeId = 'cove';
  renderer.steelTexture = null;
  renderer.steelEnvironment = null;
  renderer._decorateMeadow = () => {};
  const grid = Array.from({ length: 6 }, () => Array(6).fill(WALL));
  renderer._buildBoard({ width: 6, height: 6, grid });
  assert.equal(renderer.patrons.length, 36);
  for (const [index, { rig, maid }] of renderer.patrons.entries()) {
    assert.equal(maid, (index % 6 + Math.floor(index / 6)) % 2 === 1);
    const root = rig.parent;
    assert.deepEqual(root.children, [rig]);
    const shoes = rig.children.slice(0, 4).filter((part) => Math.abs(new Box3().setFromObject(part, true).min.y) < 1e-6);
    assert.equal(shoes.length, 2);
    assert.ok(shoes.every((shoe) => shoe.geometry.type === 'BoxGeometry'));
    for (const tilt of maid ? [-0.026, 0.026] : [-0.067, 0.067]) {
      rig.rotation.z = tilt;
      const { min, max } = new Box3().setFromObject(root, true);
      assert.ok(min.x >= root.position.x - 0.5 && max.x <= root.position.x + 0.5);
      assert.ok(min.z >= root.position.z - 0.5 && max.z <= root.position.z + 0.5);
    }
  }
});

test('only the bumped patron jumps and wobbles, and its speech anchor follows it', () => {
  const renderer = Object.create(WurstRenderer.prototype);
  renderer.boardGroup = new Group();
  renderer.boardCenter = new Vector3(0.5, 0, 0);
  renderer.theme = THEMES.cove;
  renderer.themeId = 'cove';
  renderer.steelTexture = null;
  renderer.steelEnvironment = null;
  renderer._decorateMeadow = () => {};
  renderer._buildBoard({ width: 2, height: 1, grid: [[WALL, WALL]] });

  renderer.camera = new PerspectiveCamera(36, 2, 0.1, 160);
  renderer.camera.position.set(-0.5, 1.5, 4);
  renderer.camera.lookAt(-0.5, 1.5, 0);
  renderer.canvas = { getBoundingClientRect: () => ({ left: 20, top: 40, width: 400, height: 200 }) };
  const [tipsy, maid] = renderer.patrons;
  const start = renderer.projectWorldToScreen(0, 0, 1.5);
  assert.deepEqual(start, { x: 220, y: 140 });

  assert.strictEqual(renderer.animatePatronBump(0, 0), tipsy);
  assert.equal(maid.bumpStarted, -Infinity);
  const t = tipsy.bumpStarted + 0.14;
  renderer._updatePatrons(t, t);
  assert.ok(tipsy.rig.position.y > 0.17);
  assert.ok(Math.abs(tipsy.steins[0].rotation.x) > 0.1);
  assert.equal(maid.steins[0].rotation.x, 0);
  assert.ok(renderer.projectWorldToScreen(0, 0, 1.5).y < start.y);
  renderer._updatePatrons(t, 0);
  assert.deepEqual(renderer.projectWorldToScreen(0, 0, 1.5), start);
  renderer._updatePatrons(t + 1, t + 1);
  assert.equal(tipsy.steins[0].rotation.x, 0);
});

test('a dropped sausage tumbles to the grass and can be restored by Undo', () => {
  const renderer = Object.create(WurstRenderer.prototype);
  renderer.theme = THEMES.cove;
  renderer.boardCenter = new Vector3();
  renderer.chefGroup = new Group();
  renderer.sausageMats = [RAW, COOKED, BURNT].map(() => new MeshStandardMaterial());
  const player = { x: 0, y: 0, dir: 1 };
  const sausage = { id: 0, x: 2, y: 0, orient: 'H', segments: rawSegments(1) };
  const next = { ...sausage, x: 3, splashed: true };
  const entry = renderer._createSausageMesh(sausage);
  renderer.sausageMeshes = new Map([[sausage.id, entry]]);
  const particles = [];
  renderer.spawnParticles = (...args) => particles.push(args);
  const prior = { player, sausages: [sausage] };
  renderer.animateStep(prior, { player, sausages: [next] }, {
    action: 'forward', toPlayer: player, sizzles: [], burns: [],
    pushes: [{ id: 0, fromX: 2, toX: 3, fromY: 0, toY: 0, dir: 1, rolled: true }],
  });
  const motion = renderer.animations[1];
  motion.update(0.53);
  assert.equal(entry.root.position.x, 3);
  assert.ok(entry.root.position.y < 0);
  assert.ok(Math.abs(entry.pivot.quaternion.z) > 0.1);
  motion.done();
  assert.ok(Math.abs(entry.root.position.y - entry.radius + 1.12) < 1e-6);
  assert.equal(particles.length, 2);
  renderer.syncStateImmediate(prior);
  assert.equal(entry.root.position.x, 2);
  assert.equal(entry.root.position.y, entry.radius);
  assert.equal(renderer.animations.length, 0);
});

test('the visual themes retain their saved identifiers', () => {
  assert.deepEqual(THEME_ORDER, ['cove', 'biergarten', 'frost']);
  assert.deepEqual(THEME_ORDER.map((id) => [THEMES[id].id, THEMES[id].name]), [
    ['cove', 'Munich Meadow'], ['biergarten', 'Biergarten Dusk'], ['frost', 'Alpine Frost'],
  ]);
});
