// EMBERFALL GP — KART EDITION: the track. A closed Catmull-Rom loop
// through the control points below — the "keyhole pretzel": a big outer
// ring, a tight hairpin at the top, an S-bend down the middle, back to a
// long start straight. No self-intersections, no flyovers. Everything else
// (karts, items, minimap) asks this file where the road is.
import { TRACK_WIDTH, KERB_WIDTH, ITEM_BOX_FRACTIONS, WORLD_W, WORLD_H } from './config.js';

// Control points, clockwise from the start straight. The start/finish line
// sits at sample 0, mid-way along the long bottom straight, so the grid
// behind it has a clean run into the first corner.
export const CONTROL_POINTS = [
  [1500, 1280], [2100, 1200], [2400, 950], [2350, 600],
  [2100, 350], [1600, 300], [1100, 320], [800, 450],
  [750, 700], [950, 850], [850, 1050], [500, 1050],
  [300, 1150], [800, 1250],
];

const STEP_PX = 8; // sample spacing along the spline

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed loop into evenly spaced points with headings.
function buildSamples() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(4, Math.round(segLen / STEP_PX));
    for (let s = 0; s < steps; s++) {
      raw.push(catmullRom(p0, p1, p2, p3, s / steps));
    }
  }
  // Cumulative distance and heading per sample.
  const samples = [];
  let total = 0;
  for (let i = 0; i < raw.length; i++) {
    const next = raw[(i + 1) % raw.length];
    const dx = next[0] - raw[i][0];
    const dy = next[1] - raw[i][1];
    samples.push({
      x: raw[i][0], y: raw[i][1],
      angle: Math.atan2(dy, dx),
      dist: total,
      index: i,
    });
    total += Math.hypot(dx, dy);
  }
  return { samples, length: total };
}

export function createTrack() {
  const { samples, length } = buildSamples();
  const count = samples.length;
  // Curvature per sample: how sharply the road turns here, for AI braking
  // and for finding the hairpin in screenshots.
  for (let i = 0; i < count; i++) {
    const a0 = samples[(i - 6 + count) % count].angle;
    const a1 = samples[(i + 6) % count].angle;
    let d = a1 - a0;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    samples[i].curve = Math.abs(d);
  }
  // The hairpin is the sharpest sustained bend: max of a 24-sample window.
  let hairpinIndex = 0;
  let hairpinScore = -1;
  for (let i = 0; i < count; i++) {
    let sum = 0;
    for (let k = -12; k <= 12; k++) sum += samples[(i + k + count) % count].curve;
    if (sum > hairpinScore) { hairpinScore = sum; hairpinIndex = i; }
  }
  return {
    samples, length, count, hairpinIndex,
    width: TRACK_WIDTH,
    halfWidth: TRACK_WIDTH / 2,
    kerb: KERB_WIDTH,
    worldW: WORLD_W, worldH: WORLD_H,
  };
}

// Nearest sample to a point. Linear scan is fine: ~900 samples, 5 karts.
export function nearestSample(track, x, y) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < track.count; i++) {
    const s = track.samples[i];
    const dx = s.x - x;
    const dy = s.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD), sample: track.samples[best] };
}

// Surface under a point: 'asphalt' | 'kerb' | 'gravel', plus signed
// distance from the centreline (negative = inside the loop's left side).
export function surfaceAt(track, x, y) {
  const { dist, sample } = nearestSample(track, x, y);
  const nx = -Math.sin(sample.angle);
  const ny = Math.cos(sample.angle);
  const side = (x - sample.x) * nx + (y - sample.y) * ny;
  const abs = Math.abs(side);
  if (dist <= track.halfWidth) return { kind: 'asphalt', side, dist };
  if (dist <= track.halfWidth + track.kerb) return { kind: 'kerb', side, dist };
  return { kind: 'gravel', side, dist };
}

// Progress along the loop in metres (0..length) for a point.
export function progressAt(track, x, y) {
  const { sample } = nearestSample(track, x, y);
  return sample.dist;
}

// Point on the centreline at a progress distance, plus its heading.
export function pointAt(track, dist) {
  const d = ((dist % track.length) + track.length) % track.length;
  let lo = 0;
  let hi = track.count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.samples[mid].dist <= d) lo = mid;
    else hi = mid - 1;
  }
  const s = track.samples[lo];
  const s2 = track.samples[(lo + 1) % track.count];
  const span = (s2.dist - s.dist + track.length) % track.length || 1;
  const t = Math.min(1, (d - s.dist) / span);
  return {
    x: s.x + (s2.x - s.x) * t,
    y: s.y + (s2.y - s.y) * t,
    angle: s.angle,
    index: lo,
  };
}

// Grid slots: two columns behind the start line, player last (POS 5/5).
export function gridSlot(track, slot) {
  const back = 46 + Math.floor(slot / 2) * 52;
  const lateral = slot % 2 === 0 ? -24 : 24;
  const p = pointAt(track, -back);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  return { x: p.x + nx * lateral, y: p.y + ny * lateral, angle: p.angle };
}

// Item box spots: fixed fractions, alternating lanes.
export function itemBoxSpots(track) {
  return ITEM_BOX_FRACTIONS.map((f, i) => {
    const p = pointAt(track, f * track.length);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    const lateral = i % 2 === 0 ? -22 : 22;
    return { x: p.x + nx * lateral, y: p.y + ny * lateral, fraction: f };
  });
}
