// EMBERFALL GP — KART EDITION: the race. Title, countdown, three laps,
// finish. It owns the karts, the item boxes, the missiles and slicks, the
// clock and the standings — everything the renderer draws and the tests
// prove. No DOM in here: main.js feeds it input and renders what it says.
import { LAPS, KARTS, KART_COUNT } from './config.js';
import { createTrack, gridSlot, itemBoxSpots, nearestSample } from './track.js';
import { createKart, stepKart, updateDraft, updateRubber } from './karts.js';
import { createItemBoxes, stepItems, takeBox } from './items.js';
import { createPilot, pilotDrive } from './ai.js';
import { createParticles } from './particles.js';

import { createRandom } from './random.js';

export const MODE_TITLE = 'title';
export const MODE_COUNTDOWN = 'countdown';
export const MODE_RACE = 'race';
export const MODE_FINISHED = 'finished';

export const COUNTDOWN_TIME = 3.0; // 3-2-1-GO, lights included

export function createRace(seed) {
  const track = createTrack();
  const spots = itemBoxSpots(track);
  const karts = KARTS.map((def, i) => {
    // The player starts last on the grid (slot 4 of 5): POS 5/5 at the
    // lights, and the comeback is the race.
    const slot = gridSlot(track, (i + KART_COUNT - 1) % KART_COUNT);
    const kart = createKart(def, slot.x, slot.y, slot.angle);
    // Seed progress and the last sample from the grid slot itself: until
    // the first step runs, the standings must already read the grid order.
    const near = nearestSample(track, slot.x, slot.y);
    kart.lastIndex = near.index;
    kart.progress = near.sample.dist;
    return kart;
  });
  // Grid order: the player starts last, POS 5/5 on the cover shot.
  const race = {
    track, karts, rng: createRandom(seed),
    pilots: karts.map((kart, i) => createPilot(kart, i)),
    boxes: createItemBoxes(spots),
    slicks: [], missiles: [],
    particles: createParticles(),
    mode: MODE_TITLE,
    time: 0, countdown: COUNTDOWN_TIME, countdownLight: 3,
    events: [],
    seed,
    standings: [],
    finishCount: 0,
    playerFinishedAt: 0,
  };
  return race;
}

// The running order, best first: laps, then progress along the loop.
export function raceOrder(karts) {
  return [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    const pa = (a.lap - 1) * 1e9 + a.progress;
    const pb = (b.lap - 1) * 1e9 + b.progress;
    return pb - pa;
  });
}

export function positionOf(race, kart) {
  return raceOrder(race.karts).indexOf(kart) + 1;
}

export function startRace(race) {
  race.mode = MODE_COUNTDOWN;
  race.countdown = COUNTDOWN_TIME;
  race.countdownLight = 3;
  race.time = 0;
  for (const kart of race.karts) {
    kart.lapStart = 0;
    kart.bestLap = 0;
  }
}

// One fixed step. `playerDrive` is the human's input (or an autopilot's);
// the rivals always use their pilots. Events drain into race.events.
export function stepRace(race, playerDrive, dt) {
  race.events.length = 0;
  if (race.mode === MODE_COUNTDOWN) {
    race.countdown -= dt;
    const light = Math.ceil(race.countdown);
    race.countdownLight = light >= 1 && light <= 3 ? light : 0;
    if (race.countdown <= 0) {
      race.mode = MODE_RACE;
      race.time = 0;
      race.events.push({ type: 'go' });
    }
    return;
  }
  if (race.mode !== MODE_RACE) return;
  race.time += dt;

  const order = raceOrder(race.karts);
  const leader = order[0];
  const leaderScore = (leader.lap - 1) * race.track.length + leader.progress;
  for (let i = 0; i < race.karts.length; i++) {
    const kart = race.karts[i];
    updateDraft(kart, race.karts);
    const score = (kart.lap - 1) * race.track.length + kart.progress;
    updateRubber(kart, leaderScore, score);
    const drive = i === 0 ? playerDrive : pilotDrive(race.track, race, race.pilots[i], dt);
    const beforeLap = kart.lap;
    const beforeTime = race.time;
    stepKart(race.track, kart, drive, race.karts, dt, race.events);
    if (kart.lap > beforeLap && kart.lap <= LAPS + 1) {
      const lapTime = beforeTime - kart.lapStart;
      if (kart.bestLap === 0 || lapTime < kart.bestLap) kart.bestLap = lapTime;
      kart.lapStart = beforeTime;
    }
    if (kart.lap > LAPS && !kart.finished) {
      kart.finished = true;
      kart.finishTime = race.time;
      race.finishCount += 1;
      race.standings.push(kart);
      race.events.push({ type: 'finish', kart, rank: race.finishCount });
      if (i === 0) race.playerFinishedAt = race.time;
    }
    takeBox(race, kart, race.rng, race.events);
  }
  stepItems(race, dt, race.events);

  // The race ends for the player the moment they cross the line; the
  // standings fill in behind them.
  const player = race.karts[0];
  if (player.finished && race.mode === MODE_RACE) {
    race.mode = MODE_FINISHED;
    race.events.push({ type: 'player-finished' });
  }
}

// A race's clock as m:ss.t, for the HUD and the finish board.
export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '0:00.0';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
