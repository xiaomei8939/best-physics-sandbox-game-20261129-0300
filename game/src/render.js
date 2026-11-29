// Canvas rendering: sky, ground, bins, bodies by material, sand grains,
// grab highlight, spawn ghost and celebration confetti. The renderer never
// touches the simulation — it only reads the world.
import { BALL_COLORS, TOWER_WIN_HEIGHT, WORLD } from './config.js';
import { SORT_BINS } from './challenges.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.confetti = [];
  }

  celebrate() {
    for (let i = 0; i < 90; i += 1) {
      this.confetti.push({
        x: 640 + (Math.random() - 0.5) * 500,
        y: 120 + Math.random() * 80,
        vx: (Math.random() - 0.5) * 260,
        vy: 60 + Math.random() * 160,
        color: BALL_COLORS[i % BALL_COLORS.length],
        size: 5 + Math.random() * 6,
        life: 2.2,
      });
    }
  }

  draw(world, view) {
    const { ctx } = this;
    const { width, height, groundTop } = WORLD;
    ctx.clearRect(0, 0, width, height);
    this.drawSky(ctx, width, height);
    this.drawGround(ctx, width, groundTop);
    if (world.challenge === 'sort') this.drawBins(ctx, groundTop);
    if (world.challenge === 'tower') this.drawTowerLine(ctx, groundTop);
    this.drawSand(ctx, world.sand.grains);
    for (const body of world.bodies) {
      // Static scenery with a fill (e.g. the ball-pit pen walls) is drawn;
      // the boundary statics have no fill and stay invisible.
      if (body.static && !body.fill) continue;
      this.drawBody(ctx, body);
    }
    this.drawConfetti(ctx, view.dt);
    if (view.grabbed) this.drawGrab(ctx, view.grabbed, view.pointer);
    if (view.ghost) this.drawGhost(ctx, view.ghost);
  }

  drawSky(ctx, width, height) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#dcebf8');
    grad.addColorStop(0.7, '#f3efe6');
    grad.addColorStop(1, '#efe6d4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    // A few soft clouds, fixed in place.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const [x, y, w] of [[180, 90, 130], [560, 60, 170], [980, 120, 150], [1150, 70, 110]]) {
      ctx.beginPath();
      ctx.ellipse(x, y, w / 2, 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawGround(ctx, width, groundTop) {
    ctx.fillStyle = '#7c8a6a';
    ctx.fillRect(0, groundTop, width, WORLD.height - groundTop);
    ctx.fillStyle = '#94a67e';
    ctx.fillRect(0, groundTop, width, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let x = 24; x < width; x += 64) {
      ctx.fillRect(x, groundTop + 16, 26, 4);
    }
  }

  drawBins(ctx, groundTop) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 13px system-ui, sans-serif';
    for (const bin of SORT_BINS) {
      const cx = (bin.x0 + bin.x1) / 2;
      const w = bin.x1 - bin.x0;
      ctx.fillStyle = bin.color;
      ctx.globalAlpha = 0.25;
      ctx.fillRect(bin.x0, groundTop - 64, w, 64);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = bin.color;
      ctx.lineWidth = 4;
      ctx.strokeRect(bin.x0, groundTop - 64, w, 64);
      ctx.fillStyle = bin.color;
      ctx.fillText('DROP HERE', cx, groundTop - 72);
    }
  }

  drawTowerLine(ctx, groundTop) {
    const y = groundTop - TOWER_WIN_HEIGHT;
    ctx.strokeStyle = '#d4a017';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD.width, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#8a6d0b';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('WIN LINE', 14, y - 10);
  }

  drawSand(ctx, grains) {
    ctx.fillStyle = '#e0b96f';
    for (const g of grains) {
      ctx.fillStyle = g.color;
      ctx.fillRect(g.x - 3, g.y - 3, 6, 6);
    }
  }

  drawBody(ctx, b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    if (b.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fillStyle = b.fill;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = b.edge;
      ctx.stroke();
      if (b.material === 'rubber') {
        // Tire: a dark ring with a hub hole.
        ctx.beginPath();
        ctx.arc(0, 0, b.r * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = '#dfe7ef';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#9aa5b1';
        ctx.stroke();
      } else if (b.balloon) {
        // Balloon: a knot and a string.
        ctx.beginPath();
        ctx.moveTo(0, b.r);
        ctx.quadraticCurveTo(8, b.r + 26, -4, b.r + 52);
        ctx.strokeStyle = '#7a6a53';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-6, b.r - 2);
        ctx.lineTo(6, b.r - 2);
        ctx.lineTo(0, b.r + 8);
        ctx.closePath();
        ctx.fillStyle = b.edge;
        ctx.fill();
      } else {
        // Gloss highlight so balls read as round.
        ctx.beginPath();
        ctx.arc(-b.r * 0.35, -b.r * 0.4, b.r * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fill();
      }
      if (b.material === 'metal') {
        ctx.beginPath();
        ctx.arc(-b.r * 0.3, -b.r * 0.35, b.r * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fill();
      }
    } else {
      ctx.fillStyle = b.fill;
      ctx.fillRect(-b.hw, -b.hh, b.hw * 2, b.hh * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = b.edge;
      ctx.strokeRect(-b.hw, -b.hh, b.hw * 2, b.hh * 2);
      if (b.material === 'wood') {
        // Wood grain: two lines along the plank.
        ctx.beginPath();
        ctx.moveTo(-b.hw + 6, -b.hh * 0.3);
        ctx.lineTo(b.hw - 6, -b.hh * 0.3);
        ctx.moveTo(-b.hw + 6, b.hh * 0.35);
        ctx.lineTo(b.hw - 6, b.hh * 0.35);
        ctx.strokeStyle = 'rgba(0,0,0,0.18)';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (b.material === 'ice') {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(-b.hw + 5, -b.hh + 5, b.hw * 0.9, b.hh * 0.7);
      }
    }
    if (b.sleep) {
      // A faint "z" marks a body at rest, so the player sees what is settled.
      const top = b.shape === 'circle' ? -b.r - 6 : -b.hh - 6;
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('z', 0, top);
    }
    ctx.restore();
  }

  drawConfetti(ctx, dt) {
    if (this.confetti.length === 0) return;
    for (const c of this.confetti) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 120 * dt;
      c.life -= dt;
    }
    this.confetti = this.confetti.filter((c) => c.life > 0 && c.y < WORLD.height);
    for (const c of this.confetti) {
      ctx.fillStyle = c.color;
      ctx.fillRect(c.x - c.size / 2, c.y - c.size / 2, c.size, c.size * 0.7);
    }
  }

  drawGrab(ctx, grabbed, pointer) {
    ctx.save();
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(grabbed.x, grabbed.y, (grabbed.shape === 'circle' ? grabbed.r : Math.hypot(grabbed.hw, grabbed.hh)) + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(grabbed.x, grabbed.y);
    ctx.lineTo(pointer.x, pointer.y);
    ctx.strokeStyle = 'rgba(37,99,235,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  drawGhost(ctx, ghost) {
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.translate(ghost.x, ghost.y);
    ctx.beginPath();
    if (ghost.shape === 'circle') ctx.arc(0, 0, ghost.r, 0, Math.PI * 2);
    else ctx.rect(-ghost.hw, -ghost.hh, ghost.hw * 2, ghost.hh * 2);
    ctx.fillStyle = ghost.fill;
    ctx.fill();
    ctx.restore();
  }
}
