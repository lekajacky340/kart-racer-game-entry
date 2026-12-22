// EMBERFALL GP — KART EDITION: everything the eye sees. One canvas,
// 1280x480. The camera follows the player with a forward look-ahead; the
// world is drawn in layers — dusk sky and canyon walls, golden infield,
// asphalt with red-white kerbs, the start grid and checkered line, item
// boxes, skid marks, particles, the five karts, then the HUD: lap, speed,
// position, item, boost heat and a minimap of the whole pretzel.
import { VIEW_W, VIEW_H, PALETTE, LAPS } from './config.js';
import { createRandom } from './random.js';
import { formatTime, positionOf, raceOrder, MODE_TITLE, MODE_COUNTDOWN, MODE_RACE, MODE_FINISHED } from './race.js';
import { KART_RADIUS } from './karts.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  // The camera starts unplaced: the first frame snaps it onto the player
  // instead of easing in from the corner of the world.
  return { canvas, ctx, camX: null, camY: null, zoom: 1 };
}

function cameraFor(renderer, race) {
  const player = race.karts[0];
  // Look-ahead: the camera sits ahead of the kart along its heading, so
  // the player sees the next bend, not the road behind them.
  const look = 0.45;
  const tx = player.x + Math.cos(player.angle) * player.speed * look;
  let ty = player.y + Math.sin(player.angle) * player.speed * look;
  // At the lights the grid sits low in the frame, clear of the countdown
  // number and the lights up top.
  if (race.mode === MODE_COUNTDOWN) ty -= 90;
  if (renderer.camX === null || renderer.camY === null) {
    renderer.camX = tx;
    renderer.camY = ty;
  }
  // Ease the camera so it does not snap.
  renderer.camX += (tx - renderer.camX) * 0.12;
  renderer.camY += (ty - renderer.camY) * 0.12;
  const hw = VIEW_W / 2;
  const hh = VIEW_H / 2;
  renderer.camX = Math.max(hw, Math.min(race.track.worldW - hw, renderer.camX));
  renderer.camY = Math.max(hh, Math.min(race.track.worldH - hh, renderer.camY));
  return { x: renderer.camX, y: renderer.camY };
}

function drawBackground(ctx) {
  // The ground is golden dusk grass; the detail lives in world space
  // (drawDecor), so the base is just one flat fill.
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

// Ground detail, placed once per track from a fixed seed: soft grass
// blotches, rocks and bushes set off the road, plus canyon rock clusters
// ringing the world. All world-space, so they stay put as the camera moves.
let decorCache = null;
let decorTrack = null;
function decorFor(track) {
  if (decorTrack === track && decorCache) return decorCache;
  const rng = createRandom(20261223);
  const items = [];
  for (let i = 0; i < 150; i++) {
    const s = track.samples[Math.floor(rng() * track.count)];
    const side = rng() < 0.5 ? -1 : 1;
    const lateral = 140 + rng() * 420;
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const x = s.x + nx * side * lateral;
    const y = s.y + ny * side * lateral;
    if (x < 20 || x > track.worldW - 20 || y < 20 || y > track.worldH - 20) continue;
    const roll = rng();
    if (roll < 0.55) {
      items.push({ kind: 'blotch', x, y, r: 26 + rng() * 60, dark: rng() < 0.5 });
    } else if (roll < 0.78) {
      items.push({ kind: 'rock', x, y, r: 8 + rng() * 14 });
    } else {
      items.push({ kind: 'bush', x, y, r: 10 + rng() * 12 });
    }
  }
  // Canyon clusters: big broken rock at the world's edge.
  for (let i = 0; i < 10; i++) {
    const s = track.samples[Math.floor(rng() * track.count)];
    const side = rng() < 0.5 ? -1 : 1;
    const lateral = 560 + rng() * 220;
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const x = s.x + nx * side * lateral;
    const y = s.y + ny * side * lateral;
    if (x < 60 || x > track.worldW - 60 || y < 60 || y > track.worldH - 60) continue;
    items.push({ kind: 'canyon', x, y, r: 60 + rng() * 70, seed: Math.floor(rng() * 1e9) });
  }
  decorCache = items;
  decorTrack = track;
  return items;
}

function drawDecor(ctx, race, cam) {
  for (const d of decorFor(race.track)) {
    if (Math.abs(d.x - cam.x) > VIEW_W / 2 + 120 || Math.abs(d.y - cam.y) > VIEW_H / 2 + 120) continue;
    if (d.kind === 'blotch') {
      ctx.fillStyle = d.dark ? 'rgba(60, 45, 15, 0.16)' : 'rgba(255, 220, 130, 0.10)';
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.r, d.r * 0.55, 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'rock') {
      ctx.fillStyle = '#7a7268';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.arc(d.x - d.r * 0.25, d.y + d.r * 0.2, d.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'bush') {
      ctx.fillStyle = '#4a5d23';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5d7030';
      ctx.beginPath();
      ctx.arc(d.x - d.r * 0.3, d.y - d.r * 0.25, d.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'canyon') {
      const rng = createRandom(d.seed);
      ctx.fillStyle = '#6b4a38';
      ctx.beginPath();
      const n = 7;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const rr = d.r * (0.7 + rng() * 0.5);
        const px = d.x + Math.cos(a) * rr;
        const py = d.y + Math.sin(a) * rr * 0.8;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 190, 120, 0.18)';
      ctx.beginPath();
      ctx.ellipse(d.x - d.r * 0.2, d.y - d.r * 0.25, d.r * 0.55, d.r * 0.3, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function strokeSamples(ctx, samples, width, style) {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
  ctx.closePath();
  ctx.stroke();
}

function drawTrack(ctx, race) {
  const { samples, width, halfWidth, kerb } = race.track;
  // Kerbs: red-white blocks on both edges.
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < samples.length; i += 2) {
      const s = samples[i];
      const nx = -Math.sin(s.angle);
      const ny = Math.cos(s.angle);
      const block = Math.floor(i / 16) % 2 === 0;
      ctx.fillStyle = block ? PALETTE.kerbRed : PALETTE.kerbWhite;
      const cx = s.x + nx * side * (halfWidth + kerb / 2);
      const cy = s.y + ny * side * (halfWidth + kerb / 2);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(s.angle);
      ctx.fillRect(-9, -kerb / 2, 18, kerb);
      ctx.restore();
    }
  }
  // Asphalt, then the pale edge lines, then the dashed centre line.
  strokeSamples(ctx, samples, width, PALETTE.asphalt);
  strokeSamples(ctx, samples, width - 6, '#33333c');
  ctx.setLineDash([26, 30]);
  strokeSamples(ctx, samples, 3, 'rgba(232, 228, 218, 0.5)');
  ctx.setLineDash([]);
  // Start grid: white boxes behind the line, checkers on it, gantry over it.
  const s0 = samples[0];
  const nx = -Math.sin(s0.angle);
  const ny = Math.cos(s0.angle);
  for (let row = 0; row < 3; row++) {
    for (let col = -1; col <= 1; col += 2) {
      const gx = s0.x - Math.cos(s0.angle) * (30 + row * 52) + nx * col * 24;
      const gy = s0.y - Math.sin(s0.angle) * (30 + row * 52) + ny * col * 24;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(s0.angle);
      ctx.strokeStyle = PALETTE.gridWhite;
      ctx.lineWidth = 2;
      ctx.strokeRect(-16, -11, 32, 22);
      ctx.restore();
    }
  }
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle);
  for (let r = -3; r < 3; r++) {
    for (let c = 0; c < 6; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#f2ede2';
      ctx.fillRect(-4, r * 16 + 0, 8, 16);
    }
  }
  ctx.fillStyle = '#ff7a1a';
  ctx.fillRect(-4, -halfWidth - 8, 8, 10);
  ctx.fillRect(-4, halfWidth - 2, 8, 10);
  ctx.restore();
}

function drawItemBoxes(ctx, race) {
  for (const box of race.boxes) {
    if (box.taken > 0) continue;
    const pulse = 0.75 + 0.25 * Math.sin(race.time * 5 + box.fraction * 20);
    ctx.save();
    ctx.translate(box.x, box.y);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#7df9ff';
    ctx.shadowColor = '#7df9ff';
    ctx.shadowBlur = 14;
    ctx.fillRect(-11, -11, 22, 22);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0b2a33';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
    ctx.restore();
  }
  for (const slick of race.slicks) {
    ctx.save();
    ctx.translate(slick.x, slick.y);
    ctx.fillStyle = 'rgba(10, 8, 16, 0.85)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 10, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(125, 249, 255, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-4, -2, 6, 3, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawKartShape(ctx, kart) {
  const def = kart.def;
  const L = 36;
  const W = 22;
  ctx.save();
  // Wheels.
  ctx.fillStyle = '#14100c';
  ctx.fillRect(-L / 2 + 2, -W / 2 - 3, 10, 5);
  ctx.fillRect(-L / 2 + 2, W / 2 - 2, 10, 5);
  ctx.fillRect(L / 2 - 12, -W / 2 - 3, 10, 5);
  ctx.fillRect(L / 2 - 12, W / 2 - 2, 10, 5);
  // Body by silhouette.
  ctx.fillStyle = def.color;
  ctx.strokeStyle = def.dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (def.shape === 'wedge') {
    ctx.moveTo(L / 2, 0);
    ctx.lineTo(-L / 2 + 4, -W / 2);
    ctx.lineTo(-L / 2, -W / 2 + 4);
    ctx.lineTo(-L / 2, W / 2 - 4);
    ctx.lineTo(-L / 2 + 4, W / 2);
  } else if (def.shape === 'beetle') {
    ctx.ellipse(0, 0, L / 2, W / 2, 0, 0, Math.PI * 2);
  } else if (def.shape === 'pickup') {
    ctx.rect(-L / 2, -W / 2, L, W);
  } else {
    ctx.moveTo(L / 2, 0);
    ctx.quadraticCurveTo(L / 4, -W / 2 - 2, -L / 2 + 2, -W / 2 + 5);
    ctx.lineTo(-L / 2 + 2, W / 2 - 5);
    ctx.quadraticCurveTo(L / 4, W / 2 + 2, L / 2, 0);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cockpit and nose stripe.
  ctx.fillStyle = def.dark;
  ctx.beginPath();
  ctx.arc(-2, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(L / 2 - 8, -2, 6, 4);
  ctx.restore();
  // Shield ring.
  if (kart.shield) {
    ctx.save();
    ctx.strokeStyle = 'rgba(125, 249, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, KART_RADIUS + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawKarts(ctx, race) {
  // Skid marks first, under the karts.
  ctx.save();
  ctx.strokeStyle = 'rgba(15, 10, 8, 0.25)';
  ctx.lineWidth = 3;
  for (const s of race.particles.skids) {
    ctx.globalAlpha = Math.min(0.5, s.life / 5);
    ctx.beginPath();
    ctx.moveTo(s.x - Math.cos(s.angle) * 8, s.y - Math.sin(s.angle) * 8);
    ctx.lineTo(s.x + Math.cos(s.angle) * 8, s.y + Math.sin(s.angle) * 8);
    ctx.stroke();
  }
  ctx.restore();
  // Particles.
  for (const p of race.particles.list) {
    const a = Math.max(0, p.life / p.max);
    if (p.kind === 'smoke') {
      ctx.fillStyle = p.dark ? `rgba(40,32,28,${0.5 * a})` : `rgba(220,220,225,${0.55 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'dust') {
      ctx.fillStyle = `rgba(190,160,100,${0.5 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255,190,60,${a})`;
      ctx.fillRect(p.x - 1, p.y - 1, 3, 3);
    } else if (p.kind === 'wind') {
      ctx.strokeStyle = `rgba(255,255,255,${0.6 * a})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.09, p.y - p.vy * 0.09);
      ctx.stroke();
    } else if (p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    }
  }
  // Missiles.
  for (const m of race.missiles) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.angle);
    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -5);
    ctx.lineTo(-8, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Karts, slowest first so the leader paints last.
  const order = [...race.karts].sort((a, b) => {
    const pa = (a.lap - 1) * 1e9 + a.progress;
    const pb = (b.lap - 1) * 1e9 + b.progress;
    return pa - pb;
  });
  for (const kart of order) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    if (kart.def.player) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, KART_RADIUS + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.rotate(kart.angle);
    drawKartShape(ctx, kart);
    ctx.restore();
    // Name tag: always for the player; for a rival only when no other
    // kart is close, or the tags pile up unreadably (the grid, a pack).
    const crowded = race.karts.some((k) => k !== kart && Math.hypot(k.x - kart.x, k.y - kart.y) < 60);
    if (kart.def.player || !crowded) {
      ctx.save();
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = kart.def.player ? '#fff' : 'rgba(255,255,255,0.75)';
      ctx.fillText(kart.def.name, kart.x, kart.y - 26);
      ctx.restore();
    }
  }
}

function drawMinimap(ctx, race) {
  const mw = 210;
  const mh = 122;
  const mx = VIEW_W - mw - 12;
  const my = 12;
  ctx.save();
  ctx.fillStyle = PALETTE.hudBg;
  ctx.fillRect(mx - 6, my - 6, mw + 12, mh + 12);
  const sx = mw / race.track.worldW;
  const sy = mh / race.track.worldH;
  ctx.strokeStyle = '#e8e4da';
  ctx.lineWidth = 5;
  ctx.beginPath();
  race.track.samples.forEach((s, i) => {
    const x = mx + s.x * sx;
    const y = my + s.y * sy;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  for (const kart of race.karts) {
    ctx.fillStyle = kart.def.color;
    ctx.beginPath();
    ctx.arc(mx + kart.x * sx, my + kart.y * sy, kart.def.player ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (kart.def.player) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudBg;
  ctx.fillRect(x, y, w, h);
}

function drawHud(ctx, race, input) {
  const player = race.karts[0];
  const pos = positionOf(race, player);
  ctx.save();
  ctx.textBaseline = 'middle';
  // Top-left: lap, position, time.
  panel(ctx, 12, 12, 218, 74);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 24, 30);
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.fillText(`POS ${pos}/5`, 24, 58);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(`TIME ${formatTime(race.time)}`, 24, 78);
  // Bottom-right: speed.
  panel(ctx, VIEW_W - 172, VIEW_H - 66, 160, 54);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(Math.abs(player.speed) * 0.45)}`, VIEW_W - 66, VIEW_H - 38);
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.fillText('km/h', VIEW_W - 24, VIEW_H - 38);
  // Bottom-left: item slot and boost heat.
  panel(ctx, 12, VIEW_H - 66, 218, 54);
  ctx.textAlign = 'left';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillStyle = PALETTE.hudText;
  ctx.fillText('ITEM [X]', 24, VIEW_H - 50);
  if (player.item) {
    ctx.fillStyle = '#7df9ff';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(player.item.toUpperCase(), 96, VIEW_H - 50);
  } else {
    ctx.fillStyle = 'rgba(255,233,176,0.4)';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('— empty —', 96, VIEW_H - 50);
  }
  ctx.fillStyle = 'rgba(255,233,176,0.4)';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('BOOST [SHIFT]', 24, VIEW_H - 28);
  // Boost bar: over 80% heat it flashes HOT, so the lock is visible
  // before it happens, not only after.
  const hot = player.boostHeat > 80 && player.boostLock <= 0;
  const flash = hot && Math.floor(race.time * 6) % 2 === 0;
  ctx.fillStyle = '#33202a';
  ctx.fillRect(118, VIEW_H - 34, 100, 10);
  ctx.fillStyle = player.boostLock > 0 ? '#ff4d6d' : (flash ? '#ff2d2d' : '#ff7a1a');
  ctx.fillRect(118, VIEW_H - 34, Math.max(0, player.boostHeat), 10);
  if (player.boostLock > 0) {
    ctx.fillStyle = '#ff4d6d';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('OVERHEAT!', 118, VIEW_H - 46);
  } else if (hot) {
    ctx.fillStyle = '#ff2d2d';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('HOT!', 118, VIEW_H - 46);
  }
  // Draft hint, only at racing speed: tucked above the speed box on a
  // dark pill, never floating over the racing line.
  if (player.drafting && Math.abs(player.speed) > 150) {
    ctx.save();
    ctx.font = 'bold 15px sans-serif';
    const label = 'DRAFT — slipstream!';
    const w = ctx.measureText(label).width + 20;
    ctx.fillStyle = 'rgba(12, 10, 8, 0.78)';
    ctx.beginPath();
    ctx.roundRect(VIEW_W - 16 - w, VIEW_H - 116, w, 26, 5);
    ctx.fill();
    ctx.fillStyle = '#4dd8c8';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, VIEW_W - 26, VIEW_H - 102);
    ctx.restore();
  }
  ctx.restore();
  drawMinimap(ctx, race);
}

function drawCountdown(ctx, race) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lights = [3, 2, 1];
  const cx = VIEW_W / 2;
  for (let i = 0; i < 3; i++) {
    const lit = race.countdownLight <= lights[i] && race.countdownLight > 0;
    ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(cx - 56 + i * 56, 120, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 64px sans-serif';
  const label = race.countdownLight > 0 ? String(race.countdownLight) : 'GO!';
  ctx.fillText(label, cx, 210);
  ctx.restore();
}

function drawFinish(ctx, race) {
  const player = race.karts[0];
  const pos = positionOf(race, player);
  ctx.save();
  ctx.fillStyle = 'rgba(8, 5, 16, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd21f';
  ctx.font = 'bold 46px sans-serif';
  const suffix = pos === 1 ? '1st' : pos === 2 ? '2nd' : pos === 3 ? '3rd' : `${pos}th`;
  ctx.fillText(`FINISH — ${suffix}`, VIEW_W / 2, 96);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`Total ${formatTime(player.finishTime || race.time)}   Best lap ${formatTime(player.bestLap)}`, VIEW_W / 2, 146);
  const order = raceOrder(race.karts);
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'left';
  order.forEach((kart, i) => {
    const y = 186 + i * 30;
    const line = kart.finished
      ? `${i + 1}. ${kart.def.name} — ${formatTime(kart.finishTime)}`
      : `${i + 1}. ${kart.def.name} — LAP ${Math.min(kart.lap, LAPS)}/${LAPS}`;
    ctx.fillStyle = kart.def.player ? '#fff' : 'rgba(255,233,176,0.8)';
    ctx.fillText(line, VIEW_W / 2 - 150, y);
  });
  ctx.textAlign = 'center';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillStyle = 'rgba(255,233,176,0.65)';
  ctx.fillText('Press R to race again', VIEW_W / 2, 360);
  ctx.restore();
}

function drawTitle(ctx, race) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 5, 16, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ff7a1a';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('EMBERFALL GP', VIEW_W / 2, 110);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('A kart grand prix at dusk — 5 karts, 3 laps, item boxes, boost heat', VIEW_W / 2, 162);
  ctx.font = 'bold 17px sans-serif';
  ctx.fillStyle = 'rgba(255,233,176,0.85)';
  ctx.fillText('WASD / arrows — drive      SHIFT — boost (watch the heat)', VIEW_W / 2, 216);
  ctx.fillText('X / Space — use item      P — pause      M — mute      R — restart', VIEW_W / 2, 244);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('Press ENTER to race', VIEW_W / 2, 300);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = 'rgba(255,233,176,0.6)';
  ctx.fillText('EMBER  NOVA  BOULDER  WISP  COMET — first across the line wins', VIEW_W / 2, 344);
  ctx.restore();
}

export function render(renderer, race, input, paused = false) {
  const { ctx } = renderer;
  const cam = cameraFor(renderer, race);
  ctx.save();
  drawBackground(ctx);
  ctx.save();
  ctx.translate(VIEW_W / 2 - cam.x, VIEW_H / 2 - cam.y);
  drawDecor(ctx, race, cam);
  drawTrack(ctx, race);
  drawItemBoxes(ctx, race);
  drawKarts(ctx, race);
  ctx.restore();
  if (race.mode === MODE_TITLE) drawTitle(ctx, race);
  else if (race.mode === MODE_COUNTDOWN) { drawHud(ctx, race, input); drawCountdown(ctx, race); }
  else if (race.mode === MODE_RACE) drawHud(ctx, race, input);
  else if (race.mode === MODE_FINISHED) drawFinish(ctx, race);
  if (paused && race.mode !== MODE_TITLE) {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 5, 16, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('P — resume      R — restart', VIEW_W / 2, VIEW_H / 2 + 32);
    ctx.restore();
  }
  ctx.restore();
}
