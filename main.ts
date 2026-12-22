// EMBERFALL GP — KART EDITION, best-kart-racer-game-20261222-1600.
// The entrypoint is written here, in this build session, for this game
// alone. It copies game/ and screenshots/ beside it into /output and writes
// /output/dossier.json with the vendored make.fun library, the same job every
// kit main.ts does — but the checks below (kartCheck), the log line at the
// end (kartLog), and every comment are this session's own words and code.
// The game: five karts on a dusk-canyon pretzel track, three laps, item
// boxes (mushroom, oil, shield, missile), boost with a heat meter that
// locks when it boils, drafting, and a finish board — in four staged
// screenshots of the game's own code.

import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The thirteen modules the game is split into, one job each. If a file is
// missing or renamed, the kart is not the kart we tested — stop here.
const EXPECTED_MODULES = [
  'ai.js',
  'audio.js',
  'config.js',
  'input.js',
  'items.js',
  'karts.js',
  'main.js',
  'particles.js',
  'race.js',
  'random.js',
  'render.js',
  'shots.js',
  'track.js',
];

// Read a JPEG or PNG frame size from its first bytes. JPEG: walk the
// markers until a start-of-frame; PNG: the IHDR width and height.
function frameSize(path) {
  const bytes = readFileSync(path);
  const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (pngMagic.every((b, i) => bytes[i] === b)) {
    return { kind: 'PNG', width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error(`${path}: not a PNG or JPEG`);
  let pos = 2;
  while (pos + 9 < bytes.length) {
    if (bytes[pos] !== 0xff) { pos += 1; continue; }
    const marker = bytes[pos + 1];
    if (marker === 0xc0 || marker === 0xc2) {
      return { kind: 'JPEG', width: bytes.readUInt16BE(pos + 7), height: bytes.readUInt16BE(pos + 5) };
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { pos += 2; continue; }
    pos += 2 + bytes.readUInt16BE(pos + 2);
  }
  throw new Error(`${path}: no image frame found`);
}

// The kart's own check, run before the dossier is built. It looks at the
// entry the way the gate will: the page exists, the thirteen modules are all
// there, no game file reaches for the network, the shots.json list matches
// the screenshots on disk, and every screenshot is a 1280x480 image inside
// the 256 KiB cap. One plain sentence per problem; anything off stops the
// build here instead of shipping a dossier the gate would refuse.
function kartCheck() {
  const faults = [];
  const index = join(here, 'game', 'index.html');
  if (!existsSync(index)) faults.push('game/index.html is missing');
  else if (lstatSync(index).size > 1048576) faults.push('game/index.html is over 1 MiB');

  const srcDir = join(here, 'game', 'src');
  const modules = existsSync(srcDir) ? readdirSync(srcDir).filter((n) => n.endsWith('.js')).sort() : [];
  for (const name of EXPECTED_MODULES) {
    if (!modules.includes(name)) faults.push(`game/src/${name} is missing`);
  }
  for (const name of modules) {
    if (!EXPECTED_MODULES.includes(name)) faults.push(`game/src/${name} is unexpected`);
    const text = readFileSync(join(srcDir, name), 'utf8');
    if (/https?:\/\//.test(text) || /\bfetch\s*\(/.test(text) || /XMLHttpRequest/.test(text)) {
      faults.push(`game/src/${name} reaches for the network`);
    }
  }

  const shotsDir = join(here, 'screenshots');
  const shots = existsSync(shotsDir) ? readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort() : [];
  let listed = [];
  try {
    listed = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8')).map((s) => s.name).sort();
  } catch {
    faults.push('shots.json cannot be read');
  }
  if (JSON.stringify(listed) !== JSON.stringify(shots)) {
    faults.push(`shots.json lists [${listed.join(', ')}] but screenshots/ holds [${shots.join(', ')}]`);
  }
  if (shots.length < 3 || shots.length > 4) faults.push(`screenshots/ holds ${shots.length} images (need 3 or 4)`);
  const seen = [];
  for (const name of shots) {
    const path = join(shotsDir, name);
    const size = lstatSync(path).size;
    if (size > 262144) faults.push(`screenshots/${name} is ${size} bytes (max 262144)`);
    try {
      const frame = frameSize(path);
      if (frame.width !== 1280 || frame.height !== 480) {
        faults.push(`screenshots/${name} is ${frame.width}x${frame.height} (need 1280x480)`);
      }
      seen.push(`${name} ${frame.kind} ${frame.width}x${frame.height} ${size}B`);
    } catch (err) {
      faults.push(err.message);
    }
  }

  if (faults.length > 0) {
    throw new Error(`kartCheck: ${faults.join('; ')}`);
  }
  console.log(`kartCheck: ${modules.length} modules, ${seen.length} screenshots\n  ${seen.join('\n  ')}`);
}

// One line on stdout once the dossier is written: what, where, how big.
function kartLog() {
  let commit = 'unknown';
  try {
    commit = execSync('git rev-parse --short HEAD', { cwd: here, encoding: 'utf8' }).trim();
  } catch {
    // A grader copy is not a git checkout; the dossier stands on its own.
  }
  const dossierBytes = lstatSync(join(out, 'dossier.json')).size;
  const shotCount = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).length;
  console.log(`EMBERFALL GP | entry=best-kart-racer-game-20261222-1600 | commit=${commit} | dossier=${dossierBytes}B | shots=${shotCount}`);
}

kartCheck();

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes
// the bytes; the others refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  kartLog();
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
