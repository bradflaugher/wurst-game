import test from 'node:test';
import assert from 'node:assert/strict';
import { createGamepadController } from '../src/gamepad.js';

test('gamepad moves immediately, repeats holds, and handles menu buttons once per press', () => {
  const events = [];
  const gamepad = {
    index: 0,
    id: 'test controller',
    mapping: 'standard',
    connected: true,
    buttons: Array.from({ length: 16 }, () => ({ pressed: false })),
    axes: [0, 0],
  };
  let pads = [gamepad];
  let nextFrame;
  const globals = {
    navigator: { getGamepads: () => pads },
    document: { hidden: false },
    requestAnimationFrame: (callback) => { nextFrame = callback; return 1; },
    cancelAnimationFrame: () => { nextFrame = null; },
  };
  const originals = Object.getOwnPropertyDescriptors(globalThis);
  for (const [name, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, name, { value, configurable: true });
  }

  try {
    const controller = createGamepadController({
      onMove: (dir) => events.push(dir),
      onConfirm: () => events.push('confirm'),
      onBack: () => events.push('back'),
      onMenu: () => events.push('menu'),
      onRotate: (delta) => events.push(delta),
    });
    controller.start();

    gamepad.buttons[12].pressed = true;
    nextFrame(10);
    nextFrame(269);
    assert.deepEqual(events, ['up']);
    nextFrame(270);
    gamepad.buttons[12].pressed = false;
    gamepad.axes = [0.8, 0.7];
    nextFrame(275);
    gamepad.axes = [0.7, 0.8];
    nextFrame(535);
    assert.deepEqual(events, ['up', 'up', 'right', 'right']);

    gamepad.axes = [0, 0];
    gamepad.buttons[9].pressed = true;
    nextFrame(550);
    nextFrame(800);
    gamepad.buttons[9].pressed = false;
    gamepad.buttons[0].pressed = true;
    nextFrame(820);
    gamepad.buttons[0].pressed = false;
    gamepad.buttons[1].pressed = true;
    nextFrame(840);
    gamepad.buttons[1].pressed = false;
    gamepad.buttons[5].pressed = true;
    nextFrame(860);
    assert.deepEqual(events.slice(4), ['menu', 'confirm', 'back', 1]);

    pads = [];
    nextFrame(880);
    pads = [gamepad];
    nextFrame(900);
    assert.equal(events.at(-1), 1);
    assert.equal(events.length, 9);
    const orbits = [];
    let resets = 0;
    let activities = 0;
    let disconnects = 0;
    const camController = createGamepadController({
      onActivity: () => { activities += 1; },
      onDisconnect: () => { disconnects += 1; },
      onCameraOrbit: (x, y, dt) => orbits.push({ x, y, dt }),
      onCameraReset: () => { resets += 1; },
    });
    gamepad.buttons[5].pressed = false;
    gamepad.axes = [0, 0, 0.1, -0.05];
    camController.start();
    nextFrame(920);
    assert.equal(orbits.length, 0);
    assert.equal(activities, 0);

    gamepad.axes = [0, 0, 0.9, -0.5];
    nextFrame(940);
    assert.equal(orbits.length, 1);
    assert.ok(orbits[0].x > 0 && orbits[0].y < 0 && orbits[0].dt > 0);
    assert.equal(activities, 1);

    gamepad.buttons[11].pressed = true;
    nextFrame(960);
    assert.equal(resets, 1);
    assert.equal(activities, 2);

    gamepad.connected = false;
    nextFrame(980);
    assert.equal(disconnects, 1);
    camController.stop();

    controller.stop();
    assert.equal(nextFrame, null);
  } finally {
    for (const name of Object.keys(globals)) {
      if (originals[name]) Object.defineProperty(globalThis, name, originals[name]);
      else delete globalThis[name];
    }
  }
});
