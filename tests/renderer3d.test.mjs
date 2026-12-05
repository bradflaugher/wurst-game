import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, MeshStandardMaterial, PerspectiveCamera, Vector3 } from '../vendor/three/three.module.min.js';
import { BURNT, COOKED, FLOOR, RAW, WATER, rawSegments } from '../src/engine.js';
import { WurstRenderer } from '../src/renderer3d.js';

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
  renderer._buildShoreMask = () => {};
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
          [width / 2 + 1, height / 2 + 1, -0.59, 0.65],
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

test('camera framing follows the actual coast on a grid with uneven water padding', () => {
  const renderer = Object.create(WurstRenderer.prototype);
  renderer.boardCenter = new Vector3(2, 0, 1.5);
  renderer.cameraFocus = new Vector3(0, 0.4, 0);
  const grid = [
    [WATER, WATER, WATER, WATER, WATER],
    [WATER, WATER, FLOOR, FLOOR, WATER],
    [WATER, WATER, FLOOR, FLOOR, WATER],
    [WATER, WATER, FLOOR, FLOOR, WATER],
  ];
  renderer._fitIslandBounds({ grid, width: 5, height: 4 });
  assert.deepEqual(renderer.cameraFocus.toArray(), [0.5, 0.4, 0.5]);
  assert.deepEqual(renderer.cameraBounds[0], { x: 2, z: 2.5, bottom: -0.59, top: 0.65 });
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
    renderer._fitIslandBounds({ grid, width: 5, height: 5, sausages: [sausage] });
    assert.equal(renderer.cameraBounds[0].x, length === 3 ? 4.5 : 3.5);
    assert.equal(renderer.cameraBounds[0].z, 3.5);
  }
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
