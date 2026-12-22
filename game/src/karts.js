// EMBERFALL GP — KART EDITION: kart physics. One kart is a position, a
// heading and a speed; the road decides how much of each the kart keeps.
// Arcade rules, all in here: throttle and brake, steering that bites harder
// the faster you go until it slides, gravel that drags, kerbs that rumble,
// boost with a heat meter that locks when it boils, drafting in a rival's
// wake, and the bumps when karts touch.
import {
  BOOST_TOP_MULT, BOOST_HEAT_RATE, BOOST_COOL_RATE, BOOST_LOCK_TIME,
  DRAFT_DIST, DRAFT_ANGLE, DRAFT_MULT, RUBBER_PER_METRE, RUBBER_MAX,
} from './config.js';
import { surfaceAt, nearestSample } from './track.js';

export const KART_RADIUS = 17;

// A kart at the grid slot: heading along the road, speed zero, no item.
export function createKart(def, x, y, angle) {
  return {
    def, x, y, angle, speed: 0,
    lap: 1, progress: 0, lastIndex: 0, lapDistance: 0, finished: false, finishTime: 0,
    item: null, shield: false, spin: 0, boostHeat: 0, boostLock: 0,
    mushroom: 0, drafting: false, offTrack: false, drift: false,
    finishedRank: 0, bestLap: 0, lapStart: 0,
  };
}

// Step one kart for dt seconds. `others` are the karts it can draft behind
// or bump into; `events` collects what happened for sound/particles.
export function stepKart(track, kart, drive, others, dt, events) {
  if (kart.finished) {
    // A finished kart coasts to a stop on the straight.
    kart.speed = Math.max(0, kart.speed - 300 * dt);
    kart.x += Math.cos(kart.angle) * kart.speed * dt;
    kart.y += Math.sin(kart.angle) * kart.speed * dt;
    return;
  }
  if (kart.spin > 0) {
    // Spun out: no steering, speed bleeds off, the kart pirouettes.
    kart.spin -= dt;
    kart.speed = Math.max(0, kart.speed - 260 * dt);
    kart.angle += 5.5 * dt;
    kart.x += Math.cos(kart.angle) * kart.speed * dt;
    kart.y += Math.sin(kart.angle) * kart.speed * dt;
    if (kart.spin <= 0 && events) events.push({ type: 'spin-end', kart });
    return;
  }

  const surf = surfaceAt(track, kart.x, kart.y);
  kart.offTrack = surf.kind === 'gravel';

  // Top speed: the kart's own, trimmed by surface, lifted by boost,
  // mushroom and draft, nudged by the rubber band.
  let top = kart.def.topSpeed;
  if (surf.kind === 'gravel') top *= 0.55;
  else if (surf.kind === 'kerb') top *= 0.92;
  const boosting = drive.boost && kart.boostHeat < 100 && kart.boostLock <= 0;
  if (boosting) top *= BOOST_TOP_MULT;
  if (kart.mushroom > 0) { top *= 1.35; kart.mushroom -= dt; }
  if (kart.drafting) top *= DRAFT_MULT;
  top += kart.rubber || 0;

  // Heat: boosting boils it, coasting cools it; at 100 it locks.
  if (boosting) {
    kart.boostHeat += BOOST_HEAT_RATE * dt;
    if (kart.boostHeat >= 100) {
      kart.boostHeat = 100;
      kart.boostLock = BOOST_LOCK_TIME;
      if (events) events.push({ type: 'boost-overheat', kart });
    }
  } else if (kart.boostLock <= 0) {
    // While the lock holds, the meter stays pinned at boiling: the lock
    // is the punishment, and it only cools once the lock clears.
    kart.boostHeat = Math.max(0, kart.boostHeat - BOOST_COOL_RATE * dt);
  }
  if (kart.boostLock > 0) kart.boostLock -= dt;

  // Longitudinal: throttle, brake, drag, reverse.
  if (drive.throttle > 0) {
    const a = kart.def.accel * (surf.kind === 'gravel' ? 0.6 : 1);
    kart.speed += a * drive.throttle * dt;
  }
  if (drive.brake > 0) {
    kart.speed -= (kart.speed > 0 ? 620 : 260) * drive.brake * dt;
    if (kart.speed < -120) kart.speed = -120;
  }
  const drag = kart.offTrack ? 0.9 : 0.35;
  kart.speed -= kart.speed * drag * dt;
  if (kart.speed > top) kart.speed = Math.max(top, kart.speed - 900 * dt);
  if (kart.speed < 0 && drive.throttle > 0) kart.speed = 0;

  // Steering: bites with speed, slides when pushed hard at speed.
  const speedFactor = Math.min(1, Math.abs(kart.speed) / 150);
  const grip = kart.def.grip * (surf.kind === 'gravel' ? 0.55 : surf.kind === 'kerb' ? 0.9 : 1);
  const hardTurn = Math.abs(drive.steer) > 0.7 && Math.abs(kart.speed) > 250;
  kart.drift = hardTurn;
  const turnRate = 2.7 * speedFactor * grip * (hardTurn ? 0.82 : 1);
  kart.angle += drive.steer * turnRate * dt * (kart.speed < 0 ? -1 : 1);
  if (hardTurn && events && Math.random() < 0.5) events.push({ type: 'drift', kart });

  // Move, then keep the kart on the road: past the gravel shoulder the
  // canyon wall pushes back and scrubs speed.
  kart.x += Math.cos(kart.angle) * kart.speed * dt;
  kart.y += Math.sin(kart.angle) * kart.speed * dt;
  const after = surfaceAt(track, kart.x, kart.y);
  if (after.dist > track.halfWidth + track.kerb + 46) {
    const s = nearestSample(track, kart.x, kart.y).sample;
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const over = after.dist - (track.halfWidth + track.kerb + 46);
    kart.x -= nx * Math.sign(after.side) * over;
    kart.y -= ny * Math.sign(after.side) * over;
    kart.speed *= 0.7;
    if (events && Math.abs(kart.speed) > 120) events.push({ type: 'wall', kart });
  }

  // Kart-to-kart bumps: push apart, trade a little speed, spark if hard.
  for (const other of others) {
    if (other === kart || other.finished && kart.finished) continue;
    const dx = other.x - kart.x;
    const dy = other.y - kart.y;
    const d = Math.hypot(dx, dy);
    const min = KART_RADIUS * 2;
    if (d > 0.01 && d < min) {
      const push = (min - d) / 2;
      const ux = dx / d;
      const uy = dy / d;
      kart.x -= ux * push;
      kart.y -= uy * push;
      other.x += ux * push;
      other.y += uy * push;
      const closing = Math.abs(kart.speed - other.speed);
      if (closing > 90 && events) events.push({ type: 'bump', kart, other });
      const avg = (kart.speed + other.speed) / 2;
      kart.speed = avg;
      other.speed = avg;
    }
  }

  // Progress and laps: the nearest sample's distance, wrapping at the line.
  // A lap only counts once the kart has actually covered most of the loop
  // since the last line — the grid sits just behind the line, so the first
  // crossing is the start, not a completed lap.
  const near = nearestSample(track, kart.x, kart.y);
  const idx = near.index;
  const total = track.count;
  kart.lapDistance += Math.max(0, kart.speed) * dt;
  const crossed = kart.lastIndex > total * 0.75 && idx < total * 0.25;
  const wentBack = kart.lastIndex < total * 0.25 && idx > total * 0.75;
  if (crossed && kart.speed > 0 && kart.lapDistance > track.length * 0.5) {
    kart.lap += 1;
    kart.lapDistance = 0;
    if (events) events.push({ type: 'lap', kart, lap: kart.lap });
  } else if (wentBack && kart.speed > 0) {
    kart.lap = Math.max(1, kart.lap - 1);
  }
  kart.lastIndex = idx;
  kart.progress = near.sample.dist;
}

// Draft check, run before the step: inside a rival's wake cone?
export function updateDraft(kart, others) {
  kart.drafting = false;
  for (const other of others) {
    if (other === kart) continue;
    const dx = other.x - kart.x;
    const dy = other.y - kart.y;
    const d = Math.hypot(dx, dy);
    if (d > DRAFT_DIST || d < 1) continue;
    // The rival must be ahead of this kart, going roughly the same way.
    const ahead = Math.cos(other.angle) * dx + Math.sin(other.angle) * dy;
    if (ahead <= 0) continue;
    const ang = Math.abs(Math.atan2(dy, dx) - other.angle);
    const wrapped = Math.min(ang, Math.PI * 2 - ang);
    if (wrapped < DRAFT_ANGLE) { kart.drafting = true; return; }
  }
}

// Rubber band: a kart trailing the leader gets a little top speed back.
// Scores are lap-adjusted progress, so the band works on lap 2 and 3 too.
export function updateRubber(kart, leaderScore, ownScore) {
  if (leaderScore === undefined || ownScore === undefined) { kart.rubber = 0; return; }
  const behind = Math.max(0, leaderScore - ownScore);
  kart.rubber = Math.min(RUBBER_MAX, behind * RUBBER_PER_METRE);
}

// Spin a kart out (oil, missile). A shield eats the hit instead.
export function spinOut(kart, seconds, events) {
  if (kart.shield) {
    kart.shield = false;
    if (events) events.push({ type: 'shield-block', kart });
    return false;
  }
  if (kart.spin > 0) return false;
  kart.spin = seconds;
  if (events) events.push({ type: 'spin', kart });
  return true;
}
