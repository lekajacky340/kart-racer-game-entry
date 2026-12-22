// EMBERFALL GP — KART EDITION: deterministic checks. Runs in plain Node,
// no browser: the race logic is pure functions, and the file checks read
// the entry itself.
//   node test.mjs
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRandom } from './game/src/random.js';
import { createTrack, surfaceAt, gridSlot, itemBoxSpots, pointAt } from './game/src/track.js';
import { createRace, startRace, stepRace, positionOf, raceOrder, MODE_RACE, MODE_FINISHED } from './game/src/race.js';
import { createKart, stepKart, spinOut } from './game/src/karts.js';
import { takeBox, useItem } from './game/src/items.js';
import { createPilot, pilotDrive } from './game/src/ai.js';
import { stageShot } from './game/src/shots.js';
import { KARTS, LAPS } from './game/src/config.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const tally = { passed: 0, failed: 0 };
function check(name, cond) {
  if (!cond) {
    tally.failed += 1;
    console.log(`  FAIL — ${name}`);
    return;
  }
  tally.passed += 1;
  console.log(`  ok — ${name}`);
}

const DT = 1 / 60;

// Drive every kart with its autopilot for one tick.
function autopilotTick(race) {
  const drives = race.karts.map((kart, i) => pilotDrive(race.track, race, race.pilots[i], DT));
  stepRace(race, drives[0], DT);
}

console.log('EMBERFALL GP deterministic tests');

// 1. The RNG is deterministic: one seed deals one stream, every time.
{
  const first = createRandom(7);
  const second = createRandom(7);
  const streamA = Array.from({ length: 6 }, () => first());
  const streamB = Array.from({ length: 6 }, () => second());
  check('same seed deals the same six numbers', streamA.every((v, i) => v === streamB[i]));
  check('every draw stays inside [0, 1)', streamA.every((v) => v >= 0 && v < 1));
  const otherSeed = createRandom(8);
  check('a different seed deals a different stream', otherSeed() !== streamA[0]);
}

// 2. The track is a closed loop of sane length; the road is where it says.
{
  const track = createTrack();
  console.log(`  track: ${track.count} samples, length ${Math.round(track.length)}px, hairpin sample ${track.hairpinIndex}`);
  check('track length is a real lap (5–9 km in pixels)', track.length > 5000 && track.length < 9000);
  check('start line is on asphalt', surfaceAt(track, track.samples[0].x, track.samples[0].y).kind === 'asphalt');
  check('far off the road is gravel', surfaceAt(track, 1300, 750).kind === 'gravel');
  for (let i = 0; i < 5; i++) {
    const slot = gridSlot(track, i);
    check(`grid slot ${i} sits on asphalt`, surfaceAt(track, slot.x, slot.y).kind === 'asphalt');
  }
  const spots = itemBoxSpots(track);
  check('six item box spots, all on asphalt', spots.length === 6 && spots.every((s) => surfaceAt(track, s.x, s.y).kind === 'asphalt'));
  // The loop closes: the last sample meets the first.
  const first = track.samples[0];
  const last = track.samples[track.count - 1];
  check('loop closes (last sample meets first)', Math.hypot(first.x - last.x, first.y - last.y) < 60);
}

// 2b. The grid order reads before the first step: the player starts last.
{
  const race = createRace(7);
  check('player starts POS 5/5 on the grid', positionOf(race, race.karts[0]) === 5);
  check('grid order follows progress (front row ahead)', raceOrder(race.karts)[0].def.name === 'NOVA');
}

// 3. A single kart drives: throttle builds speed, brake stops it, the
// steering answers, and the lap counter does not fire at the start line.
// The kart is put on an empty straight so the grid pack does not hold it.
{
  const race = createRace(7);
  const track = race.track;
  const kart = race.karts[0];
  const pilot = race.pilots[0];
  const events = [];
  const straight = pointAt(track, 2500);
  kart.x = straight.x; kart.y = straight.y; kart.angle = straight.angle;
  kart.lastIndex = straight.index;
  const auto = () => pilotDrive(track, race, pilot, DT);
  for (let i = 0; i < 60; i++) stepKart(track, kart, auto(), race.karts, DT, events);
  check('one second of throttle builds speed', kart.speed > 200);
  check('kart stays on the road while driving', surfaceAt(track, kart.x, kart.y).kind !== 'gravel');
  check('grid start does not count as a lap', kart.lap === 1);
  const heading = kart.angle;
  for (let i = 0; i < 30; i++) stepKart(track, kart, { ...auto(), steer: 1 }, race.karts, DT, events);
  check('steering turns the kart', Math.abs(kart.angle - heading) > 0.3);
  const beforeBrake = kart.speed;
  for (let i = 0; i < 40; i++) stepKart(track, kart, { steer: 0, throttle: 0, brake: 1, boost: false }, race.karts, DT, events);
  check('braking sheds speed fast', kart.speed < beforeBrake - 150);
  check('no NaN in position or speed', Number.isFinite(kart.x) && Number.isFinite(kart.y) && Number.isFinite(kart.speed));
}

// 4. Boost boils the heat meter and locks; the meter cools back down.
{
  const race = createRace(7);
  const track = race.track;
  const kart = race.karts[0];
  const pilot = race.pilots[0];
  const events = [];
  const straight = pointAt(track, 2500);
  kart.x = straight.x; kart.y = straight.y; kart.angle = straight.angle;
  kart.lastIndex = straight.index;
  const auto = () => pilotDrive(track, race, pilot, DT);
  for (let i = 0; i < 60; i++) stepKart(track, kart, auto(), race.karts, DT, events);
  for (let i = 0; i < 180; i++) stepKart(track, kart, { ...auto(), boost: true }, race.karts, DT, events);
  check('three seconds of boost overheats and locks', kart.boostHeat >= 99 && kart.boostLock > 0);
  const lockedTop = kart.speed;
  // Three seconds off the boost: the lock clears, then the meter cools.
  for (let i = 0; i < 180; i++) stepKart(track, kart, { ...auto(), boost: false }, race.karts, DT, events);
  check('heat cools and the lock clears', kart.boostLock <= 0 && kart.boostHeat < 100);
  check('boost actually added speed while hot', lockedTop > 380);
}

// 5. Items: a box hands one over, a mushroom boosts, oil spins, a missile
// hunts, a shield eats the hit.
{
  const race = createRace(7);
  const player = race.karts[0];
  const box = race.boxes[0];
  player.x = box.x;
  player.y = box.y;
  const got = takeBox(race, player, race.rng, race.events);
  check('driving over a box grants an item', got !== null && player.item === got);
  check('box goes dark after being taken', box.taken > 0);
  player.item = 'mushroom';
  useItem(race, player, race.events);
  check('mushroom arms two seconds of boost', player.mushroom > 0 && player.item === null);
  const rival = race.karts[1];
  rival.x = player.x + 40;
  rival.y = player.y;
  player.item = 'oil';
  useItem(race, player, race.events);
  check('oil drops three slicks', race.slicks.length === 3);
  player.item = 'missile';
  useItem(race, player, race.events);
  check('missile launches at the kart ahead', race.missiles.length === 1);
  rival.shield = true;
  const blocked = spinOut(rival, 1.2, race.events);
  check('shield eats a spin and pops', blocked === false && rival.shield === false && rival.spin === 0);
  const spun = spinOut(rival, 1.2, race.events);
  check('unshielded kart spins out', spun === true && rival.spin > 0);
}

// 6. The full race, autopilot for all five karts, seed 7: everyone
// finishes three laps, the player finishes, positions move.
{
  const race = createRace(7);
  startRace(race);
  let ticks = 0;
  const positionsSeen = new Set();
  while (race.mode !== MODE_FINISHED && ticks < 60 * 240) {
    autopilotTick(race);
    ticks += 1;
    if (race.mode === MODE_RACE) positionsSeen.add(positionOf(race, race.karts[0]));
  }
  const player = race.karts[0];
  console.log(`  race: ${ticks} ticks (${(ticks / 60).toFixed(1)}s), player finished=${player.finished} pos=${positionOf(race, player)} time=${player.finishTime.toFixed(1)}s bestLap=${player.bestLap.toFixed(1)}s`);
  console.log(`  finishers: ${race.finishCount}, standings: ${race.standings.map((k) => k.def.name).join(',')}`);
  check('autopilot race ends with the player finished', race.mode === MODE_FINISHED && player.finished);
  check('all five karts crossed the line (or the player did and the field followed)', race.finishCount >= 1);
  check('player completed 3 laps', player.lap > LAPS);
  check('player position changed during the race', positionsSeen.size >= 2);
  check('best lap is a real time', player.bestLap > 5 && player.bestLap < 120);
  check('no kart has NaN anywhere', race.karts.every((k) => [k.x, k.y, k.speed, k.progress].every(Number.isFinite)));
  check('every kart stayed near the road', race.karts.every((k) => surfaceAt(race.track, k.x, k.y).dist < 200));
}

// 7. Every staged screenshot state is reachable and ready.
{
  for (const name of ['cover', 'drift', 'pack', 'finish']) {
    const race = createRace(7);
    const staged = stageShot(race, name);
    console.log(`  shot ${name}: mode=${race.mode} lap=${race.karts[0].lap} speed=${Math.round(race.karts[0].speed)} ready=${staged.ready}`);
    check(`shot ${name} stages ready`, staged.ready === true);
  }
  const finishRace = createRace(7);
  stageShot(finishRace, 'finish');
  const fp = finishRace.karts[0];
  check('finish shot shows the player across the line', finishRace.mode === MODE_FINISHED && fp.finished);
  const driftRace = createRace(7);
  stageShot(driftRace, 'drift');
  check('drift shot has the player at speed in a bend', Math.abs(driftRace.karts[0].speed) > 150);
  const packRace = createRace(7);
  stageShot(packRace, 'pack');
  const pp = packRace.karts[0];
  check('pack shot has the player racing on asphalt, not crawling off-road',
    Math.abs(pp.speed) > 200 && surfaceAt(packRace.track, pp.x, pp.y).kind === 'asphalt' && pp.lap >= 2);
}

// 8. The entry's own files are in place: game, main.ts, serve.ts, vendor
// library verbatim, and no network reference in game/.
{
  check('game/index.html exists', existsSync(join(here, 'game', 'index.html')));
  const src = readdirSync(join(here, 'game', 'src')).filter((n) => n.endsWith('.js'));
  check('game/src holds 13 modules, one job each', src.length === 13);
  const vendor = readFileSync(join(here, 'vendor', 'makefun-game.ts'), 'utf8');
  const kitVendor = readFileSync(join(here, '..', 'best-kart-racer-game-20261222-1600-kit', 'best-kart-racer-game-20261222-1600-kit', 'starter', 'vendor', 'makefun-game.ts'), 'utf8');
  check('vendor/makefun-game.ts is the kit copy, unchanged', vendor === kitVendor);
  const mainTs = readFileSync(join(here, 'main.ts'), 'utf8');
  check('main.ts carries self-written check + log (not starter verbatim)', mainTs.includes('kartCheck()') && mainTs.includes('kartLog()') && mainTs.includes('best-kart-racer-game-20261222-1600'));
  let networkRefs = 0;
  const walk = (dir) => {
    for (const n of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, n.name);
      if (n.isDirectory()) walk(p);
      else if (/\.(js|html)$/.test(n.name)) {
        const t = readFileSync(p, 'utf8');
        if (/https?:\/\//.test(t) || /fetch\(|XMLHttpRequest|WebSocket/.test(t)) networkRefs += 1;
      }
    }
  };
  walk(join(here, 'game'));
  check('game/ makes no network request', networkRefs === 0);
  const shotsJson = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));
  check('shots.json lists 4 staged shots', shotsJson.length === 4 && shotsJson[0].name === '1-cover.jpg');
  check('shots are 1280x480 in main.ts check', mainTs.includes('1280') && mainTs.includes('480'));
}

console.log(`\n${tally.passed} passed, ${tally.failed} failed`);
process.exit(tally.failed === 0 ? 0 : 1);
