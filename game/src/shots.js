// Deterministic screenshot scenes behind `?shot=<name>&seed=<n>`. Each one
// plays the real rules forward from a fresh world for a fixed number of
// steps, so the frame is what a short game really looks like — and the same
// seed always gives the same frame.
import { WORLD } from './config.js';
import { PRESET_BUILDERS } from './presets.js';
import { startChallenge } from './challenges.js';

const STEP = WORLD.step;

// Step the world forward `seconds` at the fixed step, with no input.
function runFor(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP);
}

/**
 * Stage a named scene on a fresh world and return a short caption for the
 * status line. Names: tower, sand, castle, pool. Anything else is tower.
 */
export function stageShot(name, world) {
  if (name === 'sand') {
    // Pour sand from a fixed spout until a dune forms, then let it settle.
    for (let s = 0; s < 2.4; s += STEP) {
      world.sand.pour(520, 90, 2);
      world.step(STEP);
    }
    world.sand.pour(760, 90, 2);
    runFor(world, 1.6);
    // A few balls resting on the dune for scale.
    world.spawn('ball', 420, 300);
    world.spawn('ball', 860, 280);
    runFor(world, 1.2);
    return 'Sand pour — grains piling into a dune';
  }
  if (name === 'castle') {
    PRESET_BUILDERS.castle(world, 7);
    startChallenge(world, 'castle');
    runFor(world, 0.5);
    // The wrecking ball, flung at the castle: catch it mid-flight.
    const ball = world.dynamicBodies.find((b) => b.material === 'metal');
    if (ball) {
      ball.x = 300;
      ball.y = 560;
      ball.vx = 780;
      ball.vy = -260;
      world.physics.wake(ball);
    }
    runFor(world, 0.75);
    return 'Castle challenge — the iron ball is about to hit';
  }
  if (name === 'pool') {
    PRESET_BUILDERS.pool(world, 7);
    runFor(world, 4.5);
    return 'Ball pit — dozens of balls at rest';
  }
  // tower (default): a tall stack mid-wobble with balls beside it.
  PRESET_BUILDERS.tower(world, 7);
  startChallenge(world, 'tower');
  runFor(world, 2.0);
  return 'Tower challenge — how high can you stack?';
}
