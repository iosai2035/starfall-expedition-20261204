// Starfall Expedition — the loop and the state machine: Title → Play → Pause →
// Victory / Game Over. Fixed-step simulation, a camera that follows the ship, and
// a frozen staged world in ?shot= mode so screenshots are deterministic.

import { BEST_KEY, SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE, SCREEN_VICTORY, STEP, VIEW } from './config.js';
import { EVENT_DAMAGED, EVENT_LOST, EVENT_SURVEYED, EVENT_WON, createWorld } from './world.js';
import { draw } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const audio = createAudio();
const input = createInput(canvas);

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '1') || 1;
const world = createWorld(seed);
const state = world.state;

let screen = SCREEN_TITLE;
let visualTime = 0;
let lastStatus = '';
let chartOpen = false;

if (shotName) {
  // A screenshot scene: stage the real world once, then hold the frame still.
  const staged = stageShot(shotName, world);
  screen = staged.screen;
}

function resize() {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(window.innerWidth * ratio);
  canvas.height = Math.round(window.innerHeight * ratio);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
}
window.addEventListener('resize', resize);
resize();

/** The camera follows the ship; the view scale fits the 1280×720 design frame. */
function view() {
  const w = canvas.width / (window.devicePixelRatio || 1);
  const h = canvas.height / (window.devicePixelRatio || 1);
  const scale = Math.min(w / VIEW.width, h / VIEW.height);
  // On the title screen, frame the ship and Home Station to the left of the
  // centred title text instead of hiding them behind it.
  const titleShift = screen === SCREEN_TITLE;
  return {
    w, h,
    camX: state.ship.x + (titleShift ? 300 : 0),
    camY: state.ship.y - (titleShift ? 100 : 0),
    zoom: scale * (shotName ? 1.12 : 1),
  };
}

/** Convert a canvas click to world coordinates and set a course for it. */
function handleClick(click) {
  if (!click || screen !== SCREEN_PLAY) return;
  const v = view();
  const wx = (click.x - v.w / 2) / v.zoom + v.camX;
  const wy = (click.y - v.h / 2) / v.zoom + v.camY;
  let site = null;
  let best = 160;
  for (const candidate of state.sites) {
    const d = Math.hypot(wx - candidate.x, wy - candidate.y) - candidate.r;
    if (d < best) {
      best = d;
      site = candidate;
    }
  }
  if (site && !site.surveyed) {
    state.navTarget = { x: site.x, y: site.y, name: site.name };
  } else {
    state.navTarget = { x: wx, y: wy, name: null };
  }
  audio.unlock();
  audio.click();
}

function saveBest() {
  const record = { sites: 6, credits: state.credits, time: Math.round(state.time) };
  try {
    const raw = localStorage.getItem(BEST_KEY);
    const prev = raw ? JSON.parse(raw) : null;
    if (!prev || state.credits > prev.credits) localStorage.setItem(BEST_KEY, JSON.stringify(record));
  } catch {
    // Storage is a nicety, never a failure.
  }
}

function updateStatus() {
  const surveyed = state.sites.filter((s) => s.surveyed).length;
  const text = screen === SCREEN_TITLE
    ? 'Starfall Expedition. Press Enter to launch the survey ship.'
    : screen === SCREEN_VICTORY
      ? `Survey complete. All six sites surveyed, ${state.credits} credits earned.`
      : screen === SCREEN_OVER
        ? `Expedition lost. ${state.loseReason}`
        : `Playing. Fuel ${Math.ceil(state.ship.fuel)}, hull ${Math.ceil(state.ship.hull)}, ${surveyed} of 6 sites surveyed, ${state.credits} credits.`;
  if (text !== lastStatus) {
    lastStatus = text;
    statusLine.textContent = text;
  }
}

let accumulator = 0;
let lastNow = performance.now();
let lastTickAt = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - lastNow) / 1000);
  lastNow = now;
  visualTime += dt;

  // Edge-triggered keys.
  if (input.wasPressed('Enter')) {
    audio.unlock();
    if (screen === SCREEN_TITLE || screen === SCREEN_VICTORY || screen === SCREEN_OVER) {
      world.reset();
      screen = SCREEN_PLAY;
    }
  }
  if (input.wasPressed('KeyP') && (screen === SCREEN_PLAY || screen === SCREEN_PAUSE)) {
    screen = screen === SCREEN_PLAY ? SCREEN_PAUSE : SCREEN_PLAY;
  }
  if (input.wasPressed('KeyM')) chartOpen = !chartOpen;
  if (input.wasPressed('KeyU')) audio.toggleMute();

  const click = input.takeClick();
  if (click) handleClick(click);

  if (!shotName && screen === SCREEN_PLAY) {
    accumulator += dt;
    let guard = 0;
    while (accumulator >= STEP && guard < 8) {
      const events = world.step(STEP, input.snapshot());
      accumulator -= STEP;
      guard += 1;
      if (events & EVENT_SURVEYED) audio.surveyDone();
      if (events & EVENT_DAMAGED) audio.damage();
      if (events & EVENT_WON) {
        screen = SCREEN_VICTORY;
        audio.win();
        saveBest();
      }
      if (events & EVENT_LOST) {
        screen = SCREEN_OVER;
        audio.lose();
      }
    }
    if (guard >= 8) accumulator = 0;
    audio.thrust(state.ship.thrusting);
    // A soft tick twice a second while a survey runs.
    if (state.scanTarget && now - lastTickAt > 500) {
      lastTickAt = now;
      audio.surveyTick(state.scanProgress);
    }
  } else {
    audio.thrust(false);
  }

  const v = view();
  ctx.setTransform(window.devicePixelRatio || 1, 0, 0, window.devicePixelRatio || 1, 0, 0);
  draw(ctx, state, screen, v, visualTime, chartOpen);
  updateStatus();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
