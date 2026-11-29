// The three challenges: what counts as done, and the score shown. Each one
// reads the world only — no input, no rendering — so the same logic drives
// both live play and the deterministic screenshot scenes.
import { BALL_COLORS, CASTLE_WIN_FRACTION, SORT_BALLS, TOWER_WIN_HEIGHT, WORLD } from './config.js';
import { makeBody } from './physics.js';

// Bins for the sort challenge: three coloured zones on the ground.
export const SORT_BINS = [
  { color: '#e25563', x0: 180, x1: 330 },
  { color: '#4f9de0', x0: 565, x1: 715 },
  { color: '#58b368', x0: 950, x1: 1100 },
];

export function startChallenge(world, kind) {
  world.challenge = kind;
  if (kind === 'tower') {
    world.challengeState = { best: 0, stableTime: 0, done: false, score: 0 };
  } else if (kind === 'castle') {
    const blocks = world.dynamicBodies.filter((b) => b.group === 'castle');
    world.challengeState = { total: blocks.length, done: false, score: 0 };
  } else if (kind === 'sort') {
    // Scatter fresh coloured balls above the bins.
    const rng = world.rng;
    for (let i = 0; i < SORT_BALLS; i += 1) {
      const color = BALL_COLORS[i % 3];
      const mat = { density: 1, restitution: 0.5, friction: 0.3, fill: color, edge: '#8f2f3a' };
      world.physics.add(makeBody('circle', {
        x: 200 + i * 170 + (rng() - 0.5) * 40,
        y: 120 + (i % 2) * 60,
        r: 24, material: mat, materialName: 'glass',
        colorIndex: BALL_COLORS.indexOf(color), group: 'sort',
      }));
    }
    world.challengeState = { done: false, score: 0 };
  } else {
    world.challengeState = null;
  }
}

export function updateChallenge(world, dt) {
  const st = world.challengeState;
  if (!st || st.done) return null;
  if (world.challenge === 'tower') {
    const top = towerTop(world);
    const height = WORLD.groundTop - top;
    if (height > st.best) st.best = height;
    st.score = Math.round(st.best);
    if (height >= TOWER_WIN_HEIGHT) {
      st.stableTime += dt;
      if (st.stableTime > 1.5) {
        st.done = true;
        return { done: true, text: `Tower complete! ${st.score}px tall — nice stacking!` };
      }
    } else {
      st.stableTime = 0;
    }
    return null;
  }
  if (world.challenge === 'castle') {
    const blocks = world.dynamicBodies.filter((b) => b.group === 'castle');
    let displaced = 0;
    for (const b of blocks) {
      if (Math.hypot(b.x - b.homeX, b.y - b.homeY) > 60 || Math.abs(b.angle) > 0.6) displaced += 1;
    }
    st.score = displaced;
    if (st.total > 0 && displaced / st.total >= CASTLE_WIN_FRACTION) {
      st.done = true;
      return { done: true, text: `Castle demolished! ${displaced}/${st.total} blocks down!` };
    }
    return null;
  }
  if (world.challenge === 'sort') {
    const balls = world.dynamicBodies.filter((b) => b.group === 'sort');
    let sorted = 0;
    for (const b of balls) {
      const bin = SORT_BINS[b.colorIndex % 3];
      if (bin && b.x > bin.x0 && b.x < bin.x1 && b.y > WORLD.groundTop - 70 && Math.abs(b.vx) < 30 && Math.abs(b.vy) < 30) {
        sorted += 1;
      }
    }
    st.score = sorted;
    if (balls.length > 0 && sorted === balls.length) {
      st.done = true;
      return { done: true, text: `All ${sorted} balls sorted — perfect!` };
    }
    return null;
  }
  return null;
}

export function towerTop(world) {
  let top = WORLD.groundTop;
  for (const b of world.dynamicBodies) {
    if (b.material === 'balloon') continue;
    const extent = b.shape === 'circle' ? b.r : Math.hypot(b.hw, b.hh);
    top = Math.min(top, b.y - extent);
  }
  return top;
}

export function challengeStatus(world) {
  const st = world.challengeState;
  if (!st) return '';
  if (world.challenge === 'tower') return `Tower: best ${st.score}px (win at ${TOWER_WIN_HEIGHT}px)`;
  if (world.challenge === 'castle') return `Castle: ${st.score}/${st.total} blocks down`;
  if (world.challenge === 'sort') return `Sort: ${st.score}/${SORT_BALLS} balls home`;
  return '';
}
