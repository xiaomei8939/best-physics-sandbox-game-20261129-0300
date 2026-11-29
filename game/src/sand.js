// Sand: a particle system of small grains that pour, flow and pile up.
// Grains are cheap circles resolved positionally (no impulses), colliding
// with the static bounds, rigid bodies and each other through a uniform grid.
import { WORLD } from './config.js';
import { pick } from './random.js';

const GRAIN_R = 3;
const SHADES = ['#e0b96f', '#d9ae5e', '#e8c887', '#cfa557'];

export class Sand {
  constructor(rng) {
    this.rng = rng;
    this.grains = [];
  }

  get count() {
    return this.grains.length;
  }

  clear() {
    this.grains = [];
  }

  pour(x, y, amount) {
    for (let i = 0; i < amount; i += 1) {
      if (this.grains.length >= WORLD.maxSand) return;
      this.grains.push({
        x: x + (this.rng() - 0.5) * 14,
        y: y + (this.rng() - 0.5) * 8,
        vx: (this.rng() - 0.5) * 40,
        vy: this.rng() * 30,
        color: pick(this.rng, SHADES),
      });
    }
  }

  step(dt, gravityScale) {
    const g = WORLD.gravity * gravityScale;
    const ground = WORLD.groundTop;
    for (const p of this.grains) {
      p.vy += g * dt;
      p.vx *= 0.999;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      // Static bounds.
      if (p.y + GRAIN_R > ground) {
        p.y = ground - GRAIN_R;
        p.vy *= -0.15;
        p.vx *= 0.7;
        if (Math.abs(p.vy) < 8) p.vy = 0;
      }
      if (p.y - GRAIN_R < 0) { p.y = GRAIN_R; p.vy = Math.abs(p.vy) * 0.3; }
      if (p.x - GRAIN_R < 0) { p.x = GRAIN_R; p.vx = Math.abs(p.vx) * 0.3; }
      if (p.x + GRAIN_R > WORLD.width) { p.x = WORLD.width - GRAIN_R; p.vx = -Math.abs(p.vx) * 0.3; }
    }
    this.resolvePairs();
  }

  // Grains pushed out of rigid bodies (circle + box), called by the physics
  // step after contacts are solved.
  collideBodies(bodies) {
    for (const p of this.grains) {
      for (const b of bodies) {
        if (b.shape === 'circle') {
          const dx = p.x - b.x;
          const dy = p.y - b.y;
          const d = Math.hypot(dx, dy);
          const min = b.r + GRAIN_R;
          if (d < min && d > 0.001) {
            const push = (min - d) / 2;
            p.x += (dx / d) * push * 2;
            p.y += (dy / d) * push * 2;
          }
        } else {
          const cos = Math.cos(-b.angle);
          const sin = Math.sin(-b.angle);
          const dx = p.x - b.x;
          const dy = p.y - b.y;
          const lx = dx * cos - dy * sin;
          const ly = dx * sin + dy * cos;
          const cx = Math.max(-b.hw, Math.min(b.hw, lx));
          const cy = Math.max(-b.hh, Math.min(b.hh, ly));
          const ddx = lx - cx;
          const ddy = ly - cy;
          const dist = Math.hypot(ddx, ddy);
          if (dist < GRAIN_R && dist > 0.001) {
            // Push the grain out along the local delta, back in world space.
            const wdx = ddx * Math.cos(b.angle) - ddy * Math.sin(b.angle);
            const wdy = ddx * Math.sin(b.angle) + ddy * Math.cos(b.angle);
            p.x += (wdx / dist) * (GRAIN_R - dist);
            p.y += (wdy / dist) * (GRAIN_R - dist);
          } else if (dist < 0.001) {
            // Grain centre inside the box: push it up out of the top face.
            p.y = b.y - b.hh - GRAIN_R;
            p.vy = Math.min(p.vy, 0);
          }
        }
      }
    }
  }

  resolvePairs() {
    // One relaxation pass over a uniform grid: overlapping grains separate.
    const cell = 8;
    const grid = new Map();
    for (let i = 0; i < this.grains.length; i += 1) {
      const p = this.grains[i];
      const key = `${Math.floor(p.x / cell)},${Math.floor(p.y / cell)}`;
      let bucket = grid.get(key);
      if (!bucket) { bucket = []; grid.set(key, bucket); }
      bucket.push(i);
    }
    const min = GRAIN_R * 2;
    for (let i = 0; i < this.grains.length; i += 1) {
      const a = this.grains[i];
      const gx = Math.floor(a.x / cell);
      const gy = Math.floor(a.y / cell);
      for (let cx = gx - 1; cx <= gx + 1; cx += 1) {
        for (let cy = gy - 1; cy <= gy + 1; cy += 1) {
          const bucket = grid.get(`${cx},${cy}`);
          if (!bucket) continue;
          for (const j of bucket) {
            if (j <= i) continue;
            const b = this.grains[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const d2 = dx * dx + dy * dy;
            if (d2 >= min * min || d2 < 0.01) continue;
            const d = Math.sqrt(d2);
            const push = (min - d) / 2;
            const ux = dx / d;
            const uy = dy / d;
            a.x -= ux * push; a.y -= uy * push;
            b.x += ux * push; b.y += uy * push;
          }
        }
      }
    }
  }

  snapshot() {
    return this.grains.map((g) => ({ ...g }));
  }

  restore(grains) {
    this.grains = grains.map((g) => ({ ...g }));
  }
}
