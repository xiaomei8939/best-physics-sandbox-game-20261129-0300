// The three one-click preset scenes, built from the same spawners the player
// uses, with fixed seeds so a scene is identical every time it loads.
import { BALL_COLORS, MATERIALS, WORLD } from './config.js';
import { makeBody, makeStaticBox } from './physics.js';
import { makeRng, pick, range } from './random.js';

function crate(world, x, y, size, group = null) {
  return world.physics.add(makeBody('box', {
    x, y, hw: size / 2, hh: size / 2, material: MATERIALS.wood,
    materialName: 'wood', group,
  }));
}

function plank(world, x, y, angle, group = null) {
  return world.physics.add(makeBody('box', {
    x, y, hw: 70, hh: 9, angle, material: MATERIALS.wood,
    materialName: 'wood', group,
  }));
}

function ball(world, rng, x, y, r = 24) {
  const color = pick(rng, BALL_COLORS);
  const mat = { ...MATERIALS.glass, fill: color };
  return world.physics.add(makeBody('circle', {
    x, y, r, material: mat, materialName: 'glass',
    colorIndex: BALL_COLORS.indexOf(color),
  }));
}

// A tall tower of crates and planks, stacked with exact, non-overlapping
// rests so it stands on its own: each piece sits precisely on the one below.
export function presetTower(world, seed = 7) {
  const rng = makeRng(seed);
  const cx = WORLD.width / 2;
  const ground = WORLD.groundTop;
  // Level 0: a wide base of three crates on the ground.
  crate(world, cx, ground - 42, 84);
  crate(world, cx - 88, ground - 33.6, 67.2);
  crate(world, cx + 88, ground - 33.6, 67.2);
  // Levels 1-4: one crate each, on a plank, each smaller than the last.
  // y is the running top of the stack; each piece rests exactly on it.
  let top = ground - 84;
  const sizes = [76, 68, 60, 52];
  for (const s of sizes) {
    plank(world, cx, top - 9, 0);
    top -= 18;
    crate(world, cx, top - s / 2, s);
    top -= s;
  }
  // A few colourful balls and a tire resting beside the tower.
  ball(world, rng, cx - 190, ground - 24, 24);
  ball(world, rng, cx + 200, ground - 22, 22);
  ball(world, rng, cx + 260, ground - 26, 26);
  world.physics.add(makeBody('circle', {
    x: cx - 260, y: ground - 30, r: 30, material: MATERIALS.rubber, materialName: 'rubber',
  }));
}

// A block castle with a gate, plus one heavy iron ball ready to throw.
// Every piece is supported from the ground up: two towers, two gate
// pillars, a lintel bridging the gate, and a plank roof carried by the
// towers. Nothing floats — a floating row is what collapsed the last one.
export function presetCastle(world, seed = 7) {
  const rng = makeRng(seed);
  const cx = WORLD.width / 2 + 120;
  const ground = WORLD.groundTop;
  const s = 46;
  const group = 'castle';
  // Two towers of three crates each.
  for (const tx of [cx - 150, cx + 150]) {
    for (let level = 0; level < 3; level += 1) {
      crate(world, tx, ground - s / 2 - level * s, s, group);
    }
  }
  // Gate pillars, three crates high, flush against the towers so the wall
  // is continuous — a 162px gate stays open between them.
  for (const px of [cx - 104, cx + 104]) {
    for (let level = 0; level < 3; level += 1) {
      crate(world, px, ground - s / 2 - level * s, s, group);
    }
  }
  // Roof planks, each carried by its tower AND its pillar, crowned by one
  // crate apiece sitting over the supported stretch.
  plank(world, cx - 105, ground - 3 * s - 9, 0, group);
  plank(world, cx + 105, ground - 3 * s - 9, 0, group);
  crate(world, cx - 105, ground - 3 * s - 18 - 20.7, s * 0.9, group);
  crate(world, cx + 105, ground - 3 * s - 18 - 20.7, s * 0.9, group);
  // The wrecking ball, parked to the left.
  world.physics.add(makeBody('circle', {
    x: 170, y: ground - 200, r: 26, material: MATERIALS.metal,
    materialName: 'metal',
  }));
  // A couple of balls on the side for flavour.
  ball(world, rng, cx - 260, ground - 24, 24);
  ball(world, rng, cx + 300, ground - 22, 22);
}

// A ball pit: a low pen of planks holding dozens of colourful balls.
export function presetPool(world, seed = 7) {
  const rng = makeRng(seed);
  const ground = WORLD.groundTop;
  const cx = WORLD.width / 2;
  // Pen walls: static scenery, like the ground — a tall thin plank standing
  // on its end tips over and the balls escape. They carry a wood fill so
  // the renderer draws them, and a scenery flag so Clear removes them and
  // undo/save snapshots include them (snapshots only store dynamic bodies
  // plus scenery).
  const wall = (x, y) => {
    const w = makeStaticBox(x, y, 8, 90);
    w.fill = MATERIALS.wood.fill;
    w.edge = MATERIALS.wood.edge;
    w.scenery = true;
    return world.physics.add(w);
  };
  wall(cx - 330, ground - 90);
  wall(cx + 330, ground - 90);
  for (let i = 0; i < 42; i += 1) {
    const x = cx + range(rng, -300, 300);
    const y = ground - range(rng, 40, 420);
    ball(world, rng, x, y, range(rng, 16, 28));
  }
  // A tire and a balloon floating above the pit.
  world.physics.add(makeBody('circle', {
    x: cx - 120, y: ground - 300, r: 30, material: MATERIALS.rubber,
    materialName: 'rubber',
  }));
  const bmat = { ...MATERIALS.balloon, fill: '#ffd166' };
  world.physics.add(makeBody('circle', {
    x: cx + 180, y: 300, r: 26, material: bmat, materialName: 'balloon',
    balloon: true,
  }));
}

export const PRESET_BUILDERS = { tower: presetTower, castle: presetCastle, pool: presetPool };
