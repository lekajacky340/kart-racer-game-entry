// EMBERFALL GP — KART EDITION: item boxes and the four items. Boxes sit
// on the road at fixed spots; drive through one and it hands you a random
// item, then goes dark for six seconds. The items:
//   mushroom — two seconds of extra boost, right now.
//   oil      — drops three slicks behind you; the next kart through spins.
//   shield   — eats one hit (missile or oil) and pops.
//   missile  — locks the kart ahead of you and hunts it down.
import { ITEM_BOX_RESPAWN } from './config.js';
import { weightedPick } from './random.js';
import { spinOut, KART_RADIUS } from './karts.js';

export const ITEM_KINDS = ['mushroom', 'oil', 'shield', 'missile'];
const ITEM_TABLE = [['mushroom', 3], ['oil', 2], ['shield', 2], ['missile', 3]];

export function createItemBoxes(spots) {
  return spots.map((s) => ({ ...s, taken: 0 })); // taken: seconds left dark
}

// Step boxes (respawn timers) and missiles. Returns events for the race.
export function stepItems(state, dt, events) {
  for (const box of state.boxes) {
    if (box.taken > 0) box.taken -= dt;
  }
  for (const slick of state.slicks) {
    slick.life -= dt;
    if (slick.life <= 0) continue;
    for (const kart of state.karts) {
      if (kart.spin > 0 || kart === slick.owner) continue;
      const d = Math.hypot(kart.x - slick.x, kart.y - slick.y);
      if (d < KART_RADIUS + 10) {
        if (spinOut(kart, 1.1, events)) {
          slick.life = 0;
          events.push({ type: 'oil-hit', kart });
        }
      }
    }
  }
  state.slicks = state.slicks.filter((s) => s.life > 0);
  for (const m of state.missiles) {
    if (m.dead) continue;
    const target = m.target;
    if (!target || target.finished) { m.dead = true; continue; }
    const dx = target.x - m.x;
    const dy = target.y - m.y;
    const d = Math.hypot(dx, dy);
    const want = Math.atan2(dy, dx);
    let diff = want - m.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    m.angle += Math.max(-3.2 * dt, Math.min(3.2 * dt, diff));
    m.speed = Math.min(620, m.speed + 500 * dt);
    m.x += Math.cos(m.angle) * m.speed * dt;
    m.y += Math.sin(m.angle) * m.speed * dt;
    m.life -= dt;
    if (d < KART_RADIUS + 12) {
      m.dead = true;
      if (spinOut(target, 1.2, events)) events.push({ type: 'missile-hit', kart: target });
    } else if (m.life <= 0) {
      m.dead = true;
    }
  }
  state.missiles = state.missiles.filter((m) => !m.dead);
}

// A kart drove over a live box: hand it an item.
export function takeBox(state, kart, rng, events) {
  for (const box of state.boxes) {
    if (box.taken > 0) continue;
    const d = Math.hypot(kart.x - box.x, kart.y - box.y);
    if (d < KART_RADIUS + 16) {
      box.taken = ITEM_BOX_RESPAWN;
      kart.item = weightedPick(rng, ITEM_TABLE);
      if (events) events.push({ type: 'item-get', kart, item: kart.item });
      return kart.item;
    }
  }
  return null;
}

// Use the item a kart is holding. Returns what happened.
export function useItem(state, kart, events) {
  const item = kart.item;
  if (!item) return null;
  kart.item = null;
  if (item === 'mushroom') {
    kart.mushroom = 2;
    if (events) events.push({ type: 'item-use', kart, item });
    return item;
  }
  if (item === 'shield') {
    kart.shield = true;
    if (events) events.push({ type: 'item-use', kart, item });
    return item;
  }
  if (item === 'oil') {
    for (let i = 0; i < 3; i++) {
      const back = 26 + i * 22;
      state.slicks.push({
        x: kart.x - Math.cos(kart.angle) * back,
        y: kart.y - Math.sin(kart.angle) * back,
        life: 14, owner: kart,
      });
    }
    if (events) events.push({ type: 'item-use', kart, item });
    return item;
  }
  if (item === 'missile') {
    // The kart ahead of this one by progress, nearest first.
    const ahead = state.karts
      .filter((k) => k !== kart && !k.finished)
      .sort((a, b) => (b.lap * 1e9 + b.progress) - (a.lap * 1e9 + a.progress));
    const target = ahead[0] && ahead[0] !== kart ? ahead[0] : null;
    if (!target) {
      kart.item = 'mushroom'; // nobody ahead: fall back to a mushroom
      kart.mushroom = 2;
      if (events) events.push({ type: 'item-use', kart, item: 'mushroom' });
      return 'mushroom';
    }
    state.missiles.push({
      x: kart.x, y: kart.y, angle: kart.angle, speed: 380, life: 6,
      target, dead: false,
    });
    if (events) events.push({ type: 'item-use', kart, item });
    return item;
  }
  return null;
}
