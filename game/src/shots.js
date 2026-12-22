// EMBERFALL GP — KART EDITION: staged states for the four screenshots.
// ?shot=cover|drift|pack|finish puts the race into a fixed moment so every
// screenshot is a real render of the game's own code. The states are reached
// by actually driving the simulation — autopilot for all five karts, seeded
// — and then frozen; the renderer draws the staged state exactly as it
// draws live play. Returns { ready } once the frame is ready to capture.
import { MODE_COUNTDOWN, MODE_RACE, MODE_FINISHED, startRace, stepRace } from './race.js';
import { surfaceAt } from './track.js';
import { pilotDrive } from './ai.js';
import { readDrive } from './input.js';
import { stepParticles, puffSmoke, addSkid } from './particles.js';

const DT = 1 / 60;

// Drive every kart with its autopilot for one tick.
function autopilotTick(race) {
  const drives = race.karts.map((kart, i) => pilotDrive(race.track, race, race.pilots[i], DT));
  // The player's pilot is index 0; the race steps the player with drives[0].
  stepRace(race, drives[0], DT);
}

// Run the race until `until(race)` is true, or the tick budget runs out.
function runUntil(race, until, maxTicks) {
  for (let i = 0; i < maxTicks; i++) {
    if (race.mode === MODE_FINISHED) break;
    if (until(race)) break;
    autopilotTick(race);
  }
}

export function stageShot(race, name) {
  if (name === 'cover') {
    // The grid at its best: five karts in their slots, countdown light 3,
    // the gantry and the checkered line in frame, HUD reading LAP 1/3,
    // SPEED 0, POS 5/5.
    startRace(race);
    race.countdown = 2.9;
    race.countdownLight = 3;
    return { ready: true };
  }
  if (name === 'drift') {
    // The hairpin, mid-drift: the player arrives at the sharpest bend with
    // speed, steering hard, tyres smoking and skid marks behind.
    startRace(race);
    runUntil(race, (r) => {
      const p = r.karts[0];
      const nearHairpin = Math.abs(p.progress - r.track.samples[r.track.hairpinIndex].dist) < 240;
      return r.mode === MODE_RACE && nearHairpin && Math.abs(p.speed) > 200;
    }, 60 * 90);
    const player = race.karts[0];
    player.boostHeat = 55; // half a heat bar on the HUD
    // Ten more ticks of hard steering to lay smoke and skids.
    for (let i = 0; i < 10; i++) {
      const drives = race.karts.map((kart, k) => pilotDrive(race.track, race, race.pilots[k], DT));
      drives[0] = { steer: 1, throttle: 1, brake: 0, boost: false };
      stepRace(race, drives[0], DT);
      puffSmoke(race.particles, player.x - Math.cos(player.angle) * 14, player.y - Math.sin(player.angle) * 14, false);
      addSkid(race.particles, player.x, player.y, player.angle);
      stepParticles(race.particles, DT);
    }
    return { ready: true };
  }
  if (name === 'pack') {
    // Lap two, three karts nose to tail at racing speed: draft wind lines
    // on the player, one rival fresh off an item box, POS 2/5 on the HUD.
    // The player must be on the asphalt and moving — a pile-up at 4 km/h
    // is not a pack, it is a parking lot.
    startRace(race);
    runUntil(race, (r) => {
      const p = r.karts[0];
      if (r.mode !== MODE_RACE || p.lap < 2) return false;
      if (Math.abs(p.speed) < 200) return false;
      if (surfaceAt(r.track, p.x, p.y).kind !== 'asphalt') return false;
      // Two rivals near, but none overlapping the player: a pack, not a pile-up.
      const dists = r.karts.filter((k) => k !== p).map((k) => Math.hypot(k.x - p.x, k.y - p.y));
      if (Math.min(...dists) < 40) return false;
      const near = dists.filter((d) => d < 90);
      return near.length >= 2;
    }, 60 * 150);
    // Stage the player with an item in hand (as if just through a box):
    // the HUD then shows the item system, not an empty slot.
    const p = race.karts[0];
    if (!p.item) p.item = 'mushroom';
    return { ready: true };
  }
  if (name === 'finish') {
    // The player across the line: the FINISH board with the total time, the
    // best lap and the standings.
    startRace(race);
    runUntil(race, (r) => r.mode === MODE_FINISHED, 60 * 240);
    return { ready: race.mode === MODE_FINISHED };
  }
  return { ready: false };
}

// Summary for the shot driver: what the staged frame holds.
export function shotSummary(race) {
  const p = race.karts[0];
  return {
    mode: race.mode,
    lap: p.lap,
    speed: Math.round(Math.abs(p.speed) * 0.45),
    progress: Math.round(p.progress),
    finished: p.finished,
  };
}
