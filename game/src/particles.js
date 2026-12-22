// EMBERFALL GP — KART EDITION: particles. Tire smoke, gravel dust, bump
// sparks, draft wind lines, finish confetti and the skid marks the tyres
// leave on the asphalt. All cosmetic: the race never reads them.
export function createParticles() {
  return { list: [], skids: [] };
}

function add(list, p) {
  if (list.length > 420) list.shift();
  list.push(p);
}

export function puffSmoke(particles, x, y, dark) {
  add(particles.list, {
    kind: 'smoke', x, y, vx: (Math.random() - 0.5) * 24, vy: -18 - Math.random() * 20,
    life: 0.9, max: 0.9, size: 7 + Math.random() * 6, dark: !!dark,
  });
}

export function puffDust(particles, x, y) {
  add(particles.list, {
    kind: 'dust', x, y, vx: (Math.random() - 0.5) * 40, vy: -10 - Math.random() * 26,
    life: 0.7, max: 0.7, size: 5 + Math.random() * 5,
  });
}

export function sparkBurst(particles, x, y) {
  for (let i = 0; i < 8; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 90 + Math.random() * 160;
    add(particles.list, {
      kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.35, max: 0.35, size: 2 + Math.random() * 2,
    });
  }
}

export function confettiBurst(particles, x, y) {
  const colors = ['#ff7a1a', '#ffd21f', '#19c8c8', '#9b6bff', '#37d67a', '#ff4d6d'];
  for (let i = 0; i < 60; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 260;
    add(particles.list, {
      kind: 'confetti', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      life: 1.4 + Math.random(), max: 2.2, size: 3 + Math.random() * 3,
      color: colors[i % colors.length], rot: Math.random() * Math.PI,
    });
  }
}

export function draftLines(particles, x, y, angle) {
  add(particles.list, {
    kind: 'wind', x, y, vx: Math.cos(angle) * 320, vy: Math.sin(angle) * 320,
    life: 0.28, max: 0.28, size: 2, angle,
  });
}

// A skid mark: two dark arcs where the rear tyres slid. They fade slowly.
export function addSkid(particles, x, y, angle) {
  if (particles.skids.length > 260) particles.skids.shift();
  particles.skids.push({ x, y, angle, life: 5 });
}

export function stepParticles(particles, dt) {
  for (const p of particles.list) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'confetti') { p.vy += 240 * dt; p.rot += 6 * dt; }
    if (p.kind === 'smoke' || p.kind === 'dust') { p.size += 14 * dt; p.vx *= 0.98; p.vy *= 0.98; }
  }
  particles.list = particles.list.filter((p) => p.life > 0);
  for (const s of particles.skids) s.life -= dt;
  particles.skids = particles.skids.filter((s) => s.life > 0);
}
