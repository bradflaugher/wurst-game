// Wurst Game — Main Controller
// Wires engine, Three.js renderer, procedural audio, keyboard/touch/gamepad, URL seeds, and persistence.

import {
  COOKED,
  DIFFICULTIES,
  createInitialState,
  dailySeedForDate,
  generateLevel,
  getHint,
  step,
  todayDateString,
} from './engine.js';
import { THEMES, THEME_ORDER, WurstRenderer } from './renderer3d.js';
import { sound } from './audio.js';
import { createGamepadController } from './gamepad.js';
import { hydrateIcons, icon } from './icons.js';

const STORAGE_KEY = 'wurst_game_v1';
const $ = (id) => document.getElementById(id);

const DEFAULT_SAVE = {
  theme: 'cove',
  muted: false,
  difficulty: 'frankfurter',
  levelNum: 1,
  streak: 0,
  totalSolved: 0,
  dailyDone: {},
};

function loadSave() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, dailyDone: {} };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      dailyDone: { ...(parsed.dailyDone || {}) },
    };
  } catch {
    return { ...DEFAULT_SAVE, dailyDone: {} };
  }
}

function writeSave(save) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

// --- Application State ---
const save = loadSave();
let mode = 'endless'; // 'endless' | 'daily' | 'custom' | 'seed'
let dailyDate = todayDateString();
let customOpts = null;
let currentLevel = null;
let currentState = null;
let undoStack = [];
let toastTimer = null;
let activeModal = null;
let previousFocus = null;
let gamepadEditing = null;
let gamepadActive = false;
let dockHintTimer = null;

function wakeDockHint() {
  const el = document.querySelector('.dock-hint');
  if (!el) return;
  el.classList.remove('is-dimmed');
  clearTimeout(dockHintTimer);
  dockHintTimer = setTimeout(() => el.classList.add('is-dimmed'), 6000);
}

function setGamepadActive(active) {
  if (gamepadActive === active) return;
  gamepadActive = active;
  document.body.classList.toggle('gamepad-active', active);
  wakeDockHint();
}
let heldMove = null;

const moveKeys = {
  arrowup: 'up', w: 'up', arrowright: 'right', d: 'right',
  arrowdown: 'down', s: 'down', arrowleft: 'left', a: 'left',
};

// --- Renderer ---
const canvas = $('game-canvas');
const renderer = new WurstRenderer(canvas, save.theme);
const patronSpeech = $('patron-speech');
const patronLines = {
  tipsy: ["Prost!", "Hicks!", "O'zapft is!", "Mein Bier!", "Hoppla!", "Noch eins!", "Vorsicht!"],
  maid: ['Achtung!', 'Platz da!', 'Servus!', 'Heiß!', 'Zwei Maß!', 'Upsi!', 'Wunderbar!'],
};
const patronLineIndex = { tipsy: 0, maid: 0 };
let patronSpeechFrame;

function hidePatronSpeech() {
  patronSpeech.hidden = true;
  cancelAnimationFrame(patronSpeechFrame);
}

function reactToPatronBump({ x, y }) {
  const patron = renderer.animatePatronBump(x, y);
  if (!patron) return;
  sound.playPatronBump(patron.maid);

  hidePatronSpeech();
  const type = patron.maid ? 'maid' : 'tipsy';
  const lines = patronLines[type];
  const index = patronLineIndex[type];
  patronSpeech.textContent = lines[index];
  patronLineIndex[type] = (index + 1) % lines.length;

  const followPatron = () => {
    const screen = renderer.projectWorldToScreen(x, y, patron.headHeight + 0.08);
    patronSpeech.style.left = `${screen.x}px`;
    patronSpeech.style.top = `${screen.y}px`;
    patronSpeechFrame = requestAnimationFrame(followPatron);
  };
  // Resolve the hidden state so consecutive bumps restart the pop-in.
  void patronSpeech.offsetWidth;
  patronSpeech.hidden = false;
  followPatron();
}

const THEME_ICONS = {
  cove: 'themeSun',
  biergarten: 'themeMoon',
  frost: 'themeFrost',
};

function applyTheme(themeId) {
  const valid = THEMES[themeId] ? themeId : 'cove';
  save.theme = valid;
  document.documentElement.setAttribute('data-theme', valid);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', '#' + THEMES[valid].sky.toString(16).padStart(6, '0'));
  }
  const themeBtn = $('btn-theme');
  themeBtn.innerHTML = icon(THEME_ICONS[valid] || 'themeSun');
  themeBtn.title = `Theme: ${THEMES[valid].name} (T)`;
  themeBtn.setAttribute('aria-label', `Switch theme (current: ${THEMES[valid].name})`);
  renderer.setTheme(valid);
  writeSave(save);
}

function applyMute(muted) {
  save.muted = Boolean(muted);
  sound.setMuted(save.muted);
  $('btn-mute').innerHTML = icon(save.muted ? 'soundOff' : 'soundOn');
  $('btn-mute').setAttribute('aria-pressed', String(save.muted));
  writeSave(save);
}

// --- Toast Banner ---
function showToast(msg, variant = '', durationMs = 2600) {
  const el = $('stage-toast');
  el.textContent = msg;
  el.className = 'stage-toast show' + (variant ? ` toast-${variant}` : '');
  if (toastTimer) clearTimeout(toastTimer);
  if (durationMs > 0) {
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
    }, durationMs);
  }
}

function hideToast() {
  if (toastTimer) clearTimeout(toastTimer);
  $('stage-toast').classList.remove('show');
}

// --- Modals ---
const modalBackground = ['top-bar', 'stage', 'bottom-dock'].map($);
let modalOpenedAt = 0;

function openModal(id, fromGamepad = false) {
  closeModals();
  stopHeldMove();
  activeModal = $(id);
  modalOpenedAt = performance.now();
  previousFocus = document.activeElement;
  modalBackground.forEach((region) => { region.inert = true; });
  activeModal.classList.remove('hidden');
  activeModal.classList.toggle('gamepad-navigation', fromGamepad);
  $('scrim').classList.add('open');
  const first = activeModal.querySelector('.primary-btn:not(details *), .diff-card.active')
    ?? modalControls().find((control) => !control.hasAttribute('data-close'))
    ?? activeModal.querySelector('[data-close]');
  first.focus();
}

function closeModals() {
  if (!activeModal) return;
  activeModal.classList.add('hidden');
  activeModal = null;
  finishGamepadEditing();
  modalBackground.forEach((region) => { region.inert = false; });
  $('scrim').classList.remove('open');
  previousFocus?.focus({ preventScroll: true });
  previousFocus = null;
}

function modalControls() {
  return [...activeModal.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), summary')]
    .filter((control) => control.checkVisibility());
}

function navigateModal(dir) {
  activeModal.classList.add('gamepad-navigation');
  const controls = modalControls();
  const current = document.activeElement;
  if (gamepadEditing) {
    const step = dir === 'up' || dir === 'right' ? 1 : -1;
    if (gamepadEditing.tagName === 'SELECT') {
      gamepadEditing.selectedIndex = Math.min(gamepadEditing.length - 1,
        Math.max(0, gamepadEditing.selectedIndex + step));
    } else {
      gamepadEditing.value = Math.min(Number(gamepadEditing.max), Math.max(
        Number(gamepadEditing.min), Number(gamepadEditing.value) + step,
      ));
    }
    return;
  }
  if (!controls.includes(current)) {
    controls[0]?.focus();
    return;
  }

  const origin = current.getBoundingClientRect();
  let closest = null;
  let bestScore = Infinity;
  for (const control of controls) {
    if (control === current) continue;
    const rect = control.getBoundingClientRect();
    const dx = (rect.left + rect.right - origin.left - origin.right) / 2;
    const dy = (rect.top + rect.bottom - origin.top - origin.bottom) / 2;
    const vertical = dir === 'up' || dir === 'down';
    const along = { up: -dy, right: dx, down: dy, left: -dx }[dir];
    const across = Math.abs(vertical ? dx : dy);
    if (along < 5) continue;
    const score = along + across * 2;
    if (score < bestScore) {
      closest = control;
      bestScore = score;
    }
  }

  if (closest) {
    closest.focus({ preventScroll: true });
    closest.scrollIntoView({ block: 'nearest' });
  } else if (dir === 'up' || dir === 'down') {
    activeModal.scrollTop += dir === 'up' ? -72 : 72;
  }
}

function finishGamepadEditing() {
  gamepadEditing?.classList.remove('gamepad-editing');
  gamepadEditing = null;
}

function confirmGamepad() {
  if (!activeModal) {
    handleNext();
    return;
  }
  activeModal.classList.add('gamepad-navigation');
  const control = document.activeElement;
  if (!activeModal.contains(control)) return;
  if (control.type === 'number' || control.tagName === 'SELECT') {
    if (gamepadEditing) finishGamepadEditing();
    else {
      gamepadEditing = control;
      control.classList.add('gamepad-editing');
    }
  } else {
    control.click();
  }
}

// --- HUD Updates ---
function countSearedSides(state) {
  let cooked = 0;
  let total = 0;
  for (const { segments } of state.sausages) {
    total += segments.length * 2;
    for (const { top, bottom } of segments) {
      cooked += Number(top === COOKED) + Number(bottom === COOKED);
    }
  }
  return { cooked, total };
}

function updateHUD() {
  if (!currentLevel || !currentState) return;

  $('hud-level').classList.toggle('stat-v-compact', mode === 'seed' || mode === 'daily');
  if (mode === 'daily') {
    $('hud-level-k').textContent = 'Daily';
    $('hud-level').textContent = dailyDate.slice(5);
  } else if (mode === 'custom') {
    $('hud-level-k').textContent = 'Custom';
    $('hud-level').textContent = '★';
  } else if (mode === 'seed') {
    $('hud-level-k').textContent = 'Seed';
    $('hud-level').textContent = String(currentLevel.seed).slice(0, 6);
  } else {
    $('hud-level-k').textContent = 'Level';
    $('hud-level').textContent = String(save.levelNum).padStart(2, '0');
  }

  $('hud-par').textContent = String(currentLevel.par);
  $('hud-moves').textContent = String(currentState.moves);
  const { cooked, total } = countSearedSides(currentState);
  $('hud-cooked').textContent = `${cooked}/${total}`;
  $('hud-streak').textContent = String(save.streak);
  const diffMeta = DIFFICULTIES[currentLevel.difficulty];
  $('hud-diff').textContent = diffMeta ? diffMeta.label : 'Custom';

  $('btn-undo').disabled = undoStack.length === 0;
  $('input-seed').value = String(currentLevel.seed);

  // Highlight active difficulty card
  document.querySelectorAll('.diff-card').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.diff === save.difficulty && mode === 'endless');
  });
}

// --- Level Loading ---
function loadPuzzle(seed, difficulty, opts = null) {
  disarmNextConfirm();
  const level = generateLevel(seed, difficulty, opts);
  if (!level) {
    const message = 'No solvable grill found. Try again or change the grill settings.';
    if (activeModal?.id === 'modal-difficulty') $('custom-status').textContent = message;
    else showToast(message, 'hint', 3500);
    return;
  }
  if (opts) {
    mode = 'custom';
    customOpts = opts;
    $('custom-status').textContent = '';
  }
  stopHeldMove();
  hideToast();
  hidePatronSpeech();
  closeModals();
  currentLevel = level;
  currentState = createInitialState(currentLevel);
  undoStack = [];
  renderer.loadLevel(currentState);
  updateHUD();
}

function loadEndlessLevel(num = save.levelNum) {
  mode = 'endless';
  customOpts = null;
  save.levelNum = Math.max(1, num);
  writeSave(save);
  const seed = `wurst-${save.difficulty}-${save.levelNum}`;
  loadPuzzle(seed, save.difficulty);
  updateUrlParams({});
}

function loadDailyLevel(dateStr = todayDateString()) {
  mode = 'daily';
  customOpts = null;
  dailyDate = dateStr;
  loadPuzzle(dailySeedForDate(dateStr), 'frankfurter');
  updateUrlParams({ daily: dateStr });
}

function loadSeedLevel(seedStr, diff = save.difficulty) {
  mode = 'seed';
  customOpts = null;
  loadPuzzle(seedStr, diff);
  updateUrlParams({ seed: seedStr, diff });
}

function updateUrlParams(params) {
  try {
    const url = new URL(window.location.href);
    url.search = '';
    for (const [k, v] of Object.entries(params)) {
      if (v) url.searchParams.set(k, v);
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // Ignore history API errors in sandboxed frames
  }
}

// --- Gameplay Actions ---
const droppedMessage = 'Dropped in the grass! Undo (Z) or Reset (R).';
function handleMoveScreenDir(screenDir) {
  if (activeModal) return;
  if (!currentState) return;

  if (currentState.status === 'lost') {
    showToast(
      currentState.lossReason === 'water'
        ? droppedMessage
        : 'Burnt! Press Z to undo or R to reset',
      'danger',
      3500
    );
    sound.playBlocked();
    return;
  }
  if (currentState.status === 'won') return;

  const worldDir = renderer.screenDirToWorldDir(screenDir);
  const prevState = currentState;
  const res = step(prevState, worldDir, true);

  if (!res.moved) {
    const { bumpedPatron, reason } = res.events;
    const hot = reason === 'hot';
    if (bumpedPatron) {
      reactToPatronBump(bumpedPatron);
    } else if (hot) {
      sound.playSizzle();
      showToast('Too hot!', 'danger', 900);
    } else sound.playBlocked();
    renderer.animateBlocked(worldDir, hot);
    return;
  }

  undoStack.push(prevState);
  currentState = res.state;
  renderer.animateStep(prevState, currentState, res.events);
  updateHUD();

  // Audio feedback
  const ev = res.events;
  if (ev.splashes.length > 0) {
    sound.playDrop();
  } else if (ev.burns.length > 0) {
    sound.playBurn();
  } else if (ev.sizzles.length > 0) {
    sound.playSizzle();
  } else if (ev.pushes.some((p) => p.butterSlide)) {
    sound.playButter();
  } else if (ev.pushes.length > 0) {
    sound.playRoll();
  } else if (ev.action === 'turn') {
    sound.playTurn();
  } else {
    sound.playStep();
  }

  // Check outcome
  if (currentState.status === 'lost') {
    stopHeldMove();
    if (currentState.lossReason === 'water') {
      showToast(droppedMessage, 'danger', 5000);
    } else {
      showToast('Burnt! Press Z to undo or R to reset', 'danger', 5000);
    }
  } else if (currentState.status === 'won') {
    stopHeldMove();
    onVictory();
  }
}

function handleUndo() {
  disarmNextConfirm();
  if (undoStack.length === 0) return;
  stopHeldMove();
  closeModals();
  hideToast();
  hidePatronSpeech();
  currentState = undoStack.pop();
  renderer.syncStateImmediate(currentState);
  sound.playUndo();
  updateHUD();
}

function handleReset() {
  disarmNextConfirm();
  if (!currentLevel) return;
  stopHeldMove();
  closeModals();
  hideToast();
  hidePatronSpeech();
  currentState = createInitialState(currentLevel);
  undoStack = [];
  renderer.syncStateImmediate(currentState);
  sound.playUndo();
  updateHUD();
}

let nextConfirmTimer = null;

function setNextButtonLabel(text) {
  const btn = $('btn-next');
  if (!btn) return;
  const textNode = [...btn.childNodes].find((n) => n.nodeType === Node.TEXT_NODE);
  if (textNode) textNode.textContent = text;
}

function disarmNextConfirm() {
  if (!nextConfirmTimer) return;
  clearTimeout(nextConfirmTimer);
  nextConfirmTimer = null;
  const btn = $('btn-next');
  if (btn) btn.classList.remove('confirming');
  setNextButtonLabel('Next');
}

function handleNext(force = false) {
  const unsolved = currentState && currentState.status !== 'won';
  if (!force && unsolved && !nextConfirmTimer) {
    const btn = $('btn-next');
    if (btn) btn.classList.add('confirming');
    setNextButtonLabel('Skip?');
    showToast('Click Next again to skip this puzzle', 'warn', 4000);
    nextConfirmTimer = setTimeout(disarmNextConfirm, 4000);
    return;
  }
  disarmNextConfirm();
  closeModals();
  if (mode === 'daily') {
    loadEndlessLevel(save.levelNum);
  } else if (mode === 'custom' && customOpts) {
    loadPuzzle(`custom-${Date.now().toString(36)}`, 'custom', customOpts);
  } else {
    loadEndlessLevel(save.levelNum + 1);
  }
}

function handleHint() {
  if (!currentState) return;
  const hint = getHint(currentState);
  if (hint.action === 'won') return;
  if (hint.action === 'undo') {
    const why =
      hint.reason === 'water'
        ? 'Sausage dropped in the grass'
        : hint.reason === 'burnt'
        ? 'Sausage burnt'
        : 'Dead end reached';
    showToast(`Hint: ${why} — press Undo (Z) or Reset (R)`, 'hint', 3200);
    return;
  }

  // Convert world dir to screen-relative arrow label based on current camera rotation
  const camIdx = renderer.getCameraAngleIndex();
  const rel = (hint.dir - camIdx + 4) % 4;
  const labels = ['↑ Up (W)', '→ Right (D)', '↓ Down (S)', '← Left (A)'];
  showToast(`Hint: Press ${labels[rel]} (${hint.remaining} moves to go)`, 'hint', 3200);
}

function onVictory() {
  sound.playVictory();
  renderer.celebrateVictory();

  save.streak += 1;
  save.totalSolved += 1;
  if (mode === 'daily') {
    save.dailyDone[dailyDate] = currentState.moves;
  }
  writeSave(save);
  updateHUD();

  const moves = currentState.moves;
  const par = currentLevel.par;
  let medal = 'Golden Griller';
  if (moves <= par) medal = 'Master Griller';
  else if (moves <= par + 4) medal = 'Sizzle Chef';

  $('vic-title').textContent = mode === 'daily' ? `Daily Grill ${dailyDate}` : 'Prost! Perfectly Seared';
  $('vic-medal').textContent = medal;
  $('vic-moves').textContent = String(moves);
  $('vic-par').textContent = String(par);
  $('vic-streak').textContent = String(save.streak);

  setTimeout(() => {
    if (currentState && currentState.status === 'won') {
      openModal('modal-victory');
    }
  }, 520);
}

function buildShareText() {
  const moves = currentState?.moves ?? 0;
  const par = currentLevel?.par ?? 0;
  const url =
    mode === 'daily'
      ? `https://wurstgame.win/?daily=${dailyDate}`
      : `https://wurstgame.win/?seed=${encodeURIComponent(currentLevel.seed)}&diff=${encodeURIComponent(currentLevel.difficulty)}`;
  const header = mode === 'daily' ? `Wurst Game Daily ${dailyDate}` : `Wurst Game (${$('hud-diff').textContent})`;
  return `${header}\n🌭 Seared in ${moves} moves (Target ${par}) · 🔥 Streak ${save.streak}\n${url}`;
}

async function copyToClipboard(text, okMsg = 'Copied to clipboard!') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(okMsg, '', 2200);
  } catch {
    showToast(text, '', 3500);
  }
}

function stopHeldMove(source) {
  if (!heldMove || (source !== undefined && heldMove.source !== source)) return;
  clearTimeout(heldMove.timer);
  heldMove.button?.classList.remove('is-pressed');
  heldMove = null;
}

function startHeldMove(dir, source, button) {
  stopHeldMove();
  heldMove = { source, button: null, timer: null };
  setHeldDirection(heldMove, dir, button);
}

function setHeldDirection(hold, dir, button) {
  clearTimeout(hold.timer);
  hold.button?.classList.remove('is-pressed');
  hold.button = button;
  if (!dir) return;

  button?.classList.add('is-pressed');
  const repeat = () => {
    handleMoveScreenDir(dir);
    if (heldMove === hold) hold.timer = setTimeout(repeat, 155);
  };
  handleMoveScreenDir(dir);
  if (heldMove === hold) hold.timer = setTimeout(repeat, 240);
}

function fitViewport() {
  const bounds = canvas.getBoundingClientRect();
  const hud = $('top-bar');
  const hudStyle = getComputedStyle(hud);
  const dock = $('bottom-dock').getBoundingClientRect();
  const dpad = $('mobile-dpad').getBoundingClientRect();
  const rotate = $('btn-rotate').getBoundingClientRect();
  const gutters = 12;
  let left = Math.max(gutters, parseFloat(hudStyle.paddingLeft));
  let right = bounds.width - Math.max(gutters, parseFloat(hudStyle.paddingRight));
  const top = hud.getBoundingClientRect().bottom - bounds.top + gutters;
  let bottom = dock.top - bounds.top - (dpad.width ? gutters : 28);

  if (dpad.width && bounds.width > bounds.height
      && rotate.left - dpad.right > 240) {
    // Landscape controls flank the play area. Center the camera between them.
    left = Math.max(left, dpad.right - bounds.left + gutters);
    right = Math.min(right, rotate.left - bounds.left - gutters);
  } else if (dpad.width) {
    bottom = Math.min(bottom, dpad.top - bounds.top - gutters);
  }

  if (right > left && bottom > top) {
    renderer.resize({ left, top, width: right - left, height: bottom - top });
  }
}

function canFullscreen() {
  if (isFullscreen()) return true;
  const alreadyNativeFs =
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    window.navigator?.standalone === true;
  if (alreadyNativeFs) return false;
  const el = document.documentElement;
  if (!el.requestFullscreen && !el.webkitRequestFullscreen) return false;
  if (typeof document.fullscreenEnabled === 'boolean') return document.fullscreenEnabled;
  if (typeof document.webkitFullscreenEnabled === 'boolean') return document.webkitFullscreenEnabled;
  return true;
}

function isFullscreen() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

function syncFullscreen() {
  const btn = $('btn-fullscreen');
  if (!btn) return;
  const supported = canFullscreen();
  btn.classList.toggle('hidden', !supported);
  if (!supported) return;
  const active = isFullscreen();
  btn.innerHTML = icon(active ? 'fullscreenExit' : 'fullscreen');
  btn.setAttribute('aria-pressed', String(active));
  btn.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
  btn.title = active ? 'Exit Fullscreen (F)' : 'Toggle Fullscreen (F)';
}

async function toggleFullscreen() {
  if (!canFullscreen()) {
    showToast('Fullscreen is unavailable in this browser');
    return;
  }
  try {
    if (isFullscreen()) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) await exit.call(document);
    } else {
      const el = document.documentElement;
      if (el.requestFullscreen) {
        try {
          await el.requestFullscreen({ navigationUI: 'hide' });
        } catch {
          await el.requestFullscreen();
        }
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      }
    }
  } catch {
    showToast('Fullscreen is unavailable in this browser');
  }
}

// --- Event Listeners ---
function wireEvents() {
  patronSpeech.addEventListener('animationend', hidePatronSpeech);
  const layoutObserver = new ResizeObserver(fitViewport);
  [canvas, $('top-bar'), $('bottom-dock'), $('mobile-dpad')].forEach((el) => layoutObserver.observe(el));
  window.addEventListener('resize', fitViewport);
  window.addEventListener('blur', () => stopHeldMove());
  document.addEventListener('focusout', (event) => {
    if (event.target === gamepadEditing) finishGamepadEditing();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopHeldMove();
  });

  // Top bar buttons
  $('btn-daily').addEventListener('click', () => {
    const today = todayDateString();
    $('daily-date').textContent = today;
    const doneMoves = save.dailyDone[today];
    $('daily-status').textContent = doneMoves
      ? `Completed today in ${doneMoves} moves! Replay anytime or share your score.`
      : 'Fresh off the charcoal — everyone gets the same Frankfurter grill today.';
    $('daily-streak').textContent = String(save.streak);
    $('daily-solved').textContent = String(save.totalSolved);
    openModal('modal-daily');
  });

  $('btn-difficulty').addEventListener('click', () => openModal('modal-difficulty'));
  $('btn-hint').addEventListener('click', handleHint);
  $('btn-help').addEventListener('click', () => openModal('modal-help'));

  $('btn-theme').addEventListener('click', () => {
    const idx = THEME_ORDER.indexOf(save.theme);
    const nextTheme = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    applyTheme(nextTheme);
    showToast(`Theme: ${THEMES[nextTheme].name}`, '', 1800);
  });

  $('btn-mute').addEventListener('click', () => {
    applyMute(!save.muted);
    showToast(save.muted ? 'Sound muted' : 'Sound on', '', 1400);
  });

  $('btn-fullscreen')?.addEventListener('click', toggleFullscreen);
  const onFsChange = () => {
    syncFullscreen();
    fitViewport();
    setTimeout(fitViewport, 150);
  };
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);

  // Stage & dock buttons
  $('btn-rotate').addEventListener('click', () => renderer.rotateCamera(1));
  $('btn-undo').addEventListener('click', handleUndo);
  $('btn-reset').addEventListener('click', handleReset);
  $('btn-next').addEventListener('click', () => handleNext(false));

  const dpad = $('mobile-dpad');
  dpad.addEventListener('pointerdown', (e) => {
    const button = e.target.closest('.dpad-btn');
    if (!button || !e.isPrimary || e.button !== 0 || activeModal) return;
    e.preventDefault();
    dpad.setPointerCapture(e.pointerId);
    startHeldMove(button.dataset.dir, e.pointerId, button);
  });
  dpad.addEventListener('pointermove', (e) => {
    if (heldMove?.source !== e.pointerId) return;
    // A captured event targets the pad, so hit-test for the key under the thumb.
    const button = document.elementFromPoint(e.clientX, e.clientY)?.closest('.dpad-btn') ?? null;
    if (button !== heldMove.button) setHeldDirection(heldMove, button?.dataset.dir, button);
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    dpad.addEventListener(event, (e) => stopHeldMove(e.pointerId));
  }
  dpad.addEventListener('click', (e) => {
    const button = e.target.closest('.dpad-btn');
    if (button && e.detail === 0) handleMoveScreenDir(button.dataset.dir);
  });
  dpad.addEventListener('contextmenu', (e) => e.preventDefault());

  // Capture the full swipe and commit once it has a clear screen axis.
  let swipe = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || activeModal) return;
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, handled: false };
    canvas.setPointerCapture(e.pointerId);
  });
  function updateSwipe(e) {
    if (swipe?.id !== e.pointerId || swipe.handled) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    const x = Math.abs(dx);
    const y = Math.abs(dy);
    const major = Math.max(x, y);
    if (major < 20 || major < 1.4 * Math.min(x, y)) return;
    swipe.handled = true;
    const dir = x > y
      ? (dx > 0 ? 'right' : 'left')
      : (dy > 0 ? 'down' : 'up');
    handleMoveScreenDir(dir);
  }
  canvas.addEventListener('pointermove', updateSwipe);
  canvas.addEventListener('pointerup', updateSwipe);
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(event, (e) => {
      if (swipe?.id === e.pointerId) swipe = null;
    });
  }
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Modal close buttons & scrim (never dismiss Victory modal on accidental backdrop tap)
  $('scrim').addEventListener('click', () => {
    if (!activeModal || activeModal.id === 'modal-victory') return;
    if (performance.now() - modalOpenedAt < 350) return;
    closeModals();
  });
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const guard = activeModal?.id === 'modal-victory' ? 420 : 350;
      if (performance.now() - modalOpenedAt < guard) return;
      closeModals();
    });
  });

  // Difficulty modal actions
  $('diff-grid').querySelectorAll('.diff-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      save.difficulty = btn.dataset.diff;
      save.levelNum = 1;
      writeSave(save);
      loadEndlessLevel(1);
    });
  });

  $('btn-play-custom').addEventListener('click', () => {
    const opts = {
      width: Number($('custom-width').value),
      height: Number($('custom-height').value),
      sausages: Number($('custom-sausages').value),
      variety: $('custom-variety').value,
      grills: Number($('custom-grills').value),
      walls: Number($('custom-walls').value),
      butter: Number($('custom-butter').value),
    };
    loadPuzzle(`custom-${Date.now().toString(36)}`, 'custom', opts);
  });

  $('btn-load-seed').addEventListener('click', () => {
    const val = $('input-seed').value.trim();
    if (!val) return;
    loadSeedLevel(val, save.difficulty);
  });

  $('btn-copy-seed').addEventListener('click', () => {
    if (!currentLevel) return;
    const link = `https://wurstgame.win/?seed=${encodeURIComponent(currentLevel.seed)}&diff=${encodeURIComponent(currentLevel.difficulty)}`;
    copyToClipboard(link, 'Puzzle link copied!');
  });

  // Daily modal actions
  $('btn-play-daily').addEventListener('click', () => loadDailyLevel(todayDateString()));
  $('btn-share-daily').addEventListener('click', () => copyToClipboard(buildShareText(), 'Daily result copied!'));

  // Victory modal actions (guard against stray tap/swipe release right as modal appears)
  $('btn-vic-share').addEventListener('click', () => {
    if (performance.now() - modalOpenedAt < 420) return;
    copyToClipboard(buildShareText(), 'Score copied!');
  });
  $('btn-vic-replay').addEventListener('click', () => {
    if (performance.now() - modalOpenedAt < 420) return;
    handleReset();
  });
  $('btn-vic-next').addEventListener('click', () => {
    if (performance.now() - modalOpenedAt < 420) return;
    handleNext(true);
  });

  const shortcuts = {
    q: () => renderer.rotateCamera(-1),
    e: () => renderer.rotateCamera(1),
    z: handleUndo,
    backspace: handleUndo,
    r: handleReset,
    n: () => handleNext(false),
    h: handleHint,
    m: () => $('btn-mute').click(),
    f: toggleFullscreen,
    t: () => $('btn-theme').click(),
    '?': () => openModal('modal-help'),
  };
  window.addEventListener('pointerdown', () => setGamepadActive(false), { passive: true });
  window.addEventListener('keydown', (e) => {
    setGamepadActive(false);
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();

    if (activeModal) {
      if (key === 'escape') {
        e.preventDefault();
        closeModals();
      } else if (key === 'tab') {
        const controls = modalControls();
        const index = controls.indexOf(document.activeElement);
        const next = index + (e.shiftKey ? -1 : 1);
        if (index < 0 || !controls[next]) {
          e.preventDefault();
          (e.shiftKey ? controls.at(-1) : controls[0])?.focus();
        }
      }
      return;
    }

    if (e.target.matches?.('input, textarea, [contenteditable]')) return;
    const dir = Object.hasOwn(moveKeys, key) ? moveKeys[key] : null;
    if (dir) {
      e.preventDefault();
      if (!e.repeat) startHeldMove(dir, e.code || key);
    } else if (Object.hasOwn(shortcuts, key)) {
      e.preventDefault();
      if (!e.repeat) shortcuts[key]();
    }
  });
  window.addEventListener('keyup', (e) => stopHeldMove(e.code || e.key.toLowerCase()));

  const gamepad = createGamepadController({
    onActivity: () => setGamepadActive(true),
    onDisconnect: () => setGamepadActive(false),
    onMove: (dir) => activeModal ? navigateModal(dir) : handleMoveScreenDir(dir),
    onBack: () => {
      if (gamepadEditing) finishGamepadEditing();
      else if (activeModal) closeModals();
      else handleUndo();
    },
    onReset: () => { if (!activeModal) handleReset(); },
    onHint: () => { if (!activeModal) handleHint(); },
    onRotate: (delta) => { if (!activeModal) renderer.rotateCamera(delta); },
    onCameraOrbit: (dx, dy, dt) => { if (!activeModal) renderer.orbitCamera(dx, dy, dt); },
    onCameraReset: () => { if (!activeModal) renderer.resetCamera(); },
    onConfirm: confirmGamepad,
    onHelp: () => activeModal?.id === 'modal-help' ? closeModals() : openModal('modal-help', true),
    onMenu: () => activeModal ? closeModals() : openModal('modal-difficulty', true),
  });
  gamepad.start();
}

// --- Boot ---
function boot() {
  hydrateIcons();
  applyTheme(save.theme);
  applyMute(save.muted);
  syncFullscreen();
  wakeDockHint();
  wireEvents();

  const params = new URLSearchParams(window.location.search);
  const dailyParam = params.get('daily');
  const seedParam = params.get('seed');
  const diffParam = params.get('diff');

  if (dailyParam && /^\d{4}-\d{2}-\d{2}$/.test(dailyParam)) {
    loadDailyLevel(dailyParam);
  } else if (seedParam) {
    const diff = DIFFICULTIES[diffParam] ? diffParam : save.difficulty;
    loadSeedLevel(seedParam, diff);
  } else {
    loadEndlessLevel(save.levelNum);
  }
  fitViewport();
}

boot();
