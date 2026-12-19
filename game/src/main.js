// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// title, play, paused, crash and complete.
//
// ?seed=N fixes the course. ?shot=flight|title|runway|complete (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.

import { BEST_KEY, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_COMPLETE, EVENT_CRASH, EVENT_LAND, EVENT_RING } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COMPLETE, SCREEN_CRASH, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { pathX } from './terrain.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);
const ctx = canvas.getContext('2d');

let best = readBest();
let screen = SCREEN_TITLE;
let animTime = 0;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score lasts this visit.
  }
}

function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(FIELD.width * dpr);
  canvas.height = Math.round(FIELD.height * dpr);
  ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
}

window.addEventListener('resize', fitCanvas);
fitCanvas();

function setScreen(next) {
  screen = next;
  const line = {
    [SCREEN_TITLE]: 'Skyline Courier. Press Enter to fly.',
    [SCREEN_PLAY]: `Flying. Score ${world.state.score}.`,
    [SCREEN_PAUSED]: 'Paused.',
    [SCREEN_CRASH]: `Crashed. ${world.state.crashReason}`,
    [SCREEN_COMPLETE]: `Delivered! Score ${world.state.score}.`,
  }[next];
  if (line) status.textContent = line;
}

function startGame() {
  audio.unlock();
  audio.click();
  world.reset();
  setScreen(SCREEN_PLAY);
}

function handleEvents() {
  for (const event of world.state.events.splice(0)) {
    if (event.type === EVENT_RING) audio.ring();
    if (event.type === EVENT_LAND) audio.land();
    if (event.type === EVENT_CRASH) {
      audio.crash();
      setScreen(SCREEN_CRASH);
      if (world.state.score > best) {
        best = world.state.score;
        saveBest(best);
      }
    }
    if (event.type === EVENT_COMPLETE) {
      audio.land();
      setScreen(SCREEN_COMPLETE);
      if (world.state.score > best) {
        best = world.state.score;
        saveBest(best);
      }
    }
  }
}

function step(dt) {
  animTime += dt;
  world.state.animTime = animTime;

  if (input.takePressed(ACTION_MUTE)) {
    const muted = audio.toggleMute();
    world.showMessage(muted ? 'Sound off' : 'Sound on', 1.2);
  }

  if (screen === SCREEN_TITLE) {
    // Gentle autopilot behind the title: cruise down the valley.
    const p = world.state.plane;
    p.z += 62 * dt;
    if (p.z > 3400) {
      p.z = 0;
      p.x = 0;
    }
    p.x += (pathX(p.z) - p.x) * Math.min(1, dt * 1.5);
    p.heading = Math.atan2(pathX(p.z + 60) - p.x, 60);
    p.alt = 100 + Math.sin(animTime * 0.3) * 4;
    if (input.takePressed(ACTION_CONFIRM)) startGame();
    return;
  }

  if (input.takePressed(ACTION_PAUSE)) {
    if (screen === SCREEN_PLAY) {
      world.state.mode = 'paused';
      setScreen(SCREEN_PAUSED);
    } else if (screen === SCREEN_PAUSED) {
      world.state.mode = 'play';
      setScreen(SCREEN_PLAY);
    }
    return;
  }

  if (input.takePressed(ACTION_RESTART)) {
    if (screen !== SCREEN_TITLE) startGame();
    return;
  }

  if (screen === SCREEN_PAUSED) return;

  if (screen === SCREEN_CRASH || screen === SCREEN_COMPLETE) {
    if (input.takePressed(ACTION_CONFIRM)) startGame();
    return;
  }

  const held = input.read();
  world.update(dt, held);
  audio.update(world.state.plane.speed, world.state.throttle, screen === SCREEN_PLAY);
  if (world.state.mode === 'rollout') setScreen(SCREEN_PLAY);
  handleEvents();
}

// Clicking the canvas confirms on the title / end screens.
canvas.addEventListener('click', () => {
  audio.unlock();
  if (screen === SCREEN_TITLE) startGame();
  else if (screen === SCREEN_CRASH || screen === SCREEN_COMPLETE) startGame();
});

if (shot) {
  stageShot(shot, world);
  screen =
    world.state.mode === 'title'
      ? SCREEN_TITLE
      : world.state.mode === 'complete'
        ? SCREEN_COMPLETE
        : world.state.mode === 'crash'
          ? SCREEN_CRASH
          : SCREEN_PLAY;
  world.state.animTime = 1.6;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, screen, best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
} else {
  setScreen(SCREEN_TITLE);
  let last = performance.now();
  let accumulator = 0;
  function frame(now) {
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += elapsed;
    while (accumulator >= STEP) {
      step(STEP);
      accumulator -= STEP;
    }
    renderer.draw(world.state, screen, best);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// Exposed for automated playtests (not used by the game itself).
window.__game = { world, get screen() { return screen; }, get best() { return best; } };
void createRandom;
