// Standard Web Gamepad mapping. Unmapped devices have no portable button order.
const PRESS_DEADZONE = 0.55;
const RELEASE_DEADZONE = 0.38;
const REPEAT_DELAY = 260;
const REPEAT_INTERVAL = 155;
const DPAD = ['up', 'down', 'left', 'right'];

function stickDirection(pad, previous) {
  const [x = 0, y = 0] = pad.axes;
  const deadzone = previous ? RELEASE_DEADZONE : PRESS_DEADZONE;
  if (Math.max(Math.abs(x), Math.abs(y)) < deadzone) return null;
  // Keep the prior axis near a diagonal to avoid alternating directions.
  const horizontal = x > 0 ? 'right' : 'left';
  const vertical = y > 0 ? 'down' : 'up';
  const xBias = previous === horizontal ? 0.12 : 0;
  const yBias = previous === vertical ? 0.12 : 0;
  return Math.abs(x) + xBias > Math.abs(y) + yBias ? horizontal : vertical;
}

export function createGamepadController(handlers) {
  const padStates = new Map();
  const actions = [
    [0, handlers.onConfirm],
    [1, handlers.onBack],
    [2, handlers.onReset],
    [3, handlers.onHint],
    [4, () => handlers.onRotate?.(-1)],
    [5, () => handlers.onRotate?.(1)],
    [8, handlers.onHelp],
    [9, handlers.onMenu],
  ];
  let rafId = null;

  function poll(now) {
    rafId = requestAnimationFrame(poll);
    if (document.hidden) return;
    let pads;
    try {
      pads = navigator.getGamepads?.() ?? [];
    } catch (error) {
      if (error.name === 'SecurityError') stop();
      else throw error;
      return;
    }

    for (const index of padStates.keys()) {
      if (!pads[index]?.connected) padStates.delete(index);
    }
    for (const pad of pads) {
      if (!pad?.connected || pad.mapping !== 'standard') continue;
      let state = padStates.get(pad.index);
      if (!state || state.id !== pad.id) {
        state = { id: pad.id, dir: null, stick: null, repeatAt: 0, buttons: new Set() };
        padStates.set(pad.index, state);
      }

      // Handle buttons first so a simultaneous Start + direction enters the menu.
      let acted = false;
      for (const [index, action] of actions) {
        if (!pad.buttons[index]?.pressed) {
          state.buttons.delete(index);
        } else if (!state.buttons.has(index)) {
          state.buttons.add(index);
          if (!acted && action) {
            action();
            acted = true;
          }
        }
      }

      state.stick = stickDirection(pad, state.stick);
      const dir = DPAD.find((_, index) => pad.buttons[12 + index]?.pressed) ?? state.stick;
      const changed = dir !== state.dir;
      state.dir = dir;
      if (dir && (changed || now >= state.repeatAt)) {
        state.repeatAt = now + (changed || acted ? REPEAT_DELAY : REPEAT_INTERVAL);
        if (!acted) handlers.onMove?.(dir);
      }
    }
  }

  function start() {
    if (rafId === null) rafId = requestAnimationFrame(poll);
  }

  function stop() {
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
    padStates.clear();
  }

  return { start, stop };
}
