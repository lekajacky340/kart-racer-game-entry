// EMBERFALL GP — KART EDITION: boot and the one loop. Input is read every
// frame, the race advances in fixed 1/60 s steps, and the renderer paints
// what is there. The game moves between four screens: title, countdown,
// race and finish.
//
// ?seed=N fixes the item draws. ?shot=cover|drift|pack|finish (with
// &seed=N) stages that scene instead of running the loop, paints it and
// sets window.__shotReady for a screenshot.
import { createRace, startRace, stepRace, MODE_TITLE, MODE_COUNTDOWN, MODE_RACE, MODE_FINISHED } from './race.js';
import { createInput, attachInput, readDrive, pressed, clearPressed } from './input.js';
import { createRenderer, render } from './render.js';
import { stageShot, shotSummary } from './shots.js';
import { stepParticles, puffSmoke, puffDust, sparkBurst, confettiBurst, draftLines, addSkid } from './particles.js';
import { createAudio, resumeAudio, setMuted, audioFrame, audioCountdown, audioItem, audioBump, audioSpin, audioFinish, audioBoost } from './audio.js';
import { useItem } from './items.js';

const MAX_FRAME = 0.25;
const DT = 1 / 60;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const race = createRace(seed);
const input = createInput();
const renderer = createRenderer(canvas);
const audio = createAudio();
let paused = false;
let lastLight = -1;
let lastTime = performance.now();
let acc = 0;
let boostWas = false;

attachInput(window, input, (action, down) => {
  if (down) resumeAudio(audio);
});

// Expose the live state for the screenshot driver and the smoke test.
window.__game = { race, input, seed };
window.__shotReady = false;

// Events from the race step become particles and sounds here.
function handleEvents(race) {
  const player = race.karts[0];
  for (const ev of race.events) {
    if (ev.type === 'go') audioCountdown(audio, 0);
    else if (ev.type === 'item-get') audioItem(audio);
    else if (ev.type === 'item-use') { if (ev.item === 'mushroom') audioBoost(audio); }
    else if (ev.type === 'bump') { sparkBurst(race.particles, ev.kart.x, ev.kart.y); audioBump(audio); }
    else if (ev.type === 'wall') sparkBurst(race.particles, ev.kart.x, ev.kart.y);
    else if (ev.type === 'spin' || ev.type === 'missile-hit' || ev.type === 'oil-hit') audioSpin(audio);
    else if (ev.type === 'boost-overheat') puffSmoke(race.particles, ev.kart.x, ev.kart.y, true);
    else if (ev.type === 'finish') {
      if (ev.kart === player) { confettiBurst(race.particles, player.x, player.y); audioFinish(audio); }
    }
  }
  // Continuous effects: drift smoke and skids, gravel dust, draft lines.
  for (const kart of race.karts) {
    if (kart.drift && Math.abs(kart.speed) > 200) {
      const bx = kart.x - Math.cos(kart.angle) * 16;
      const by = kart.y - Math.sin(kart.angle) * 16;
      puffSmoke(race.particles, bx, by, false);
      addSkid(race.particles, bx, by, kart.angle);
    }
    if (kart.offTrack && Math.abs(kart.speed) > 120) {
      puffDust(race.particles, kart.x - Math.cos(kart.angle) * 14, kart.y - Math.sin(kart.angle) * 14);
    }
    if (kart.drafting) draftLines(race.particles, kart.x, kart.y, kart.angle);
  }
  const boosting = input.boost && player.boostHeat < 100 && player.boostLock <= 0;
  if (boosting && !boostWas) audioBoost(audio);
  boostWas = boosting;
}

function frame(now) {
  const elapsed = Math.min(MAX_FRAME, (now - lastTime) / 1000);
  lastTime = now;
  // Ticks run even while paused: the pause toggle, restart and mute keys
  // are read inside tick(), so starving the loop while paused would make
  // P and R dead keys and the pause permanent.
  acc += elapsed;
  while (acc >= DT) {
    acc -= DT;
    try {
      tick();
    } catch (err) {
      // One bad tick (a stub AudioContext, a transient) must never kill
      // the loop: log it and keep driving.
      console.error('tick failed:', err);
    }
  }
  render(renderer, race, input, paused);
  requestAnimationFrame(frame);
}

function tick() {
  // Snapshot the edge presses first, then clear: a press must fire once,
  // even on the frame the game pauses.
  const mutePressed = pressed(input, 'mute');
  const pausePressed = pressed(input, 'pause');
  const restartPressed = pressed(input, 'restart');
  const confirmPressed = pressed(input, 'confirm');
  const itemPressed = pressed(input, 'item');
  clearPressed(input);
  if (mutePressed) setMuted(audio, !audio.muted);
  if (race.mode === MODE_TITLE) {
    if (confirmPressed) {
      startRace(race);
      resumeAudio(audio);
    }
    return;
  }
  if (pausePressed && (race.mode === MODE_RACE || race.mode === MODE_COUNTDOWN)) {
    paused = !paused;
  }
  if (restartPressed) {
    const fresh = createRace(seed);
    Object.assign(race, fresh);
    paused = false;
  }
  if (paused) return;

  if (race.mode === MODE_COUNTDOWN) {
    stepRace(race, { steer: 0, throttle: 0, brake: 0, boost: false }, DT);
    if (race.countdownLight !== lastLight) {
      lastLight = race.countdownLight;
      if (race.countdownLight > 0) audioCountdown(audio, race.countdownLight);
    }
    handleEvents(race);
    stepParticles(race.particles, DT);
    return;
  }
  if (race.mode !== MODE_RACE) {
    stepParticles(race.particles, DT);
    return;
  }
  const drive = readDrive(input);
  if (itemPressed) useItem(race, race.karts[0], race.events);
  stepRace(race, drive, DT);
  handleEvents(race);
  stepParticles(race.particles, DT);
  const player = race.karts[0];
  audioFrame(audio, player.speed, player.drift, drive.boost);
}

if (shot) {
  // Staged screenshot: drive the simulation to the moment, freeze it, and
  // paint it. The loop never runs; the frame is the staged state.
  const staged = stageShot(race, shot);
  stepParticles(race.particles, 0.01);
  render(renderer, race, input);
  window.__shotReady = staged.ready;
  window.__emberfall = { summary: shotSummary(race) };
  window.__emberfallErrors = [];
} else {
  requestAnimationFrame(frame);
}
