// EMBERFALL GP — KART EDITION: the autopilot that drives every rival kart
// — and the player, in screenshots and tests. It steers at a point ahead on
// the centreline, brakes for sharp bends, boosts on straights, and uses
// items the moment they help. Each kart gets its own small wobble so the
// field does not drive in a perfect line.
import { pointAt } from './track.js';
import { useItem } from './items.js';

// One autopilot per kart: a lookahead that grows with speed, a personality
// offset off the centreline, and a memory of when it last used an item.
export function createPilot(kart, index) {
  return {
    kart, index,
    lateral: (index % 2 === 0 ? -1 : 1) * (10 + (index * 7) % 18),
    itemTimer: 0,
  };
}

// Drive inputs for this kart this frame. Pure: reads the track and the race,
// never the DOM.
export function pilotDrive(track, race, pilot, dt) {
  const kart = pilot.kart;
  const speed = Math.abs(kart.speed);
  const lookahead = 60 + speed * 0.55;
  const target = pointAt(track, kart.progress + lookahead);
  // Aim slightly off the line so karts spread across the road.
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * pilot.lateral;
  const ty = target.y + ny * pilot.lateral;
  const wantAngle = Math.atan2(ty - kart.y, tx - kart.x);
  let diff = wantAngle - kart.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Brake for the bend ahead: the sharper the road, the slower the entry.
  const ahead = pointAt(track, kart.progress + 220);
  const curveAhead = track.samples[ahead.index].curve;
  const brake = curveAhead > 0.22 && speed > 300 ? 1 : 0;
  // Boost on a straight when the meter is cool and the road ahead is calm.
  const straightAhead = track.samples[pointAt(track, kart.progress + 320).index].curve < 0.08;
  const boost = straightAhead && speed > 180 && kart.boostHeat < 65 && kart.boostLock <= 0;

  pilot.itemTimer -= dt;
  if (kart.item && pilot.itemTimer <= 0) {
    // Mushroom on a straight, missile the moment someone is ahead, oil
    // when a rival is close behind, shield when a missile is inbound.
    const use =
      kart.item === 'mushroom' ? straightAhead :
      kart.item === 'missile' ? true :
      kart.item === 'oil' ? race.karts.some((k) => k !== kart && Math.hypot(k.x - kart.x, k.y - kart.y) < 160) :
      kart.item === 'shield' ? race.missiles.some((m) => m.target === kart) : false;
    if (use) {
      useItem(race, kart, race.events);
      pilot.itemTimer = 1.5;
    }
  }

  return { steer, throttle: brake ? 0 : 1, brake, boost };
}
