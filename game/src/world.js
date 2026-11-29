// World state: the physics, the sand, the static bounds, spawning, presets,
// undo snapshots and browser save/load. The rules of each challenge live in
// challenges.js; this file only owns the bodies.
import { BALL_COLORS, MATERIALS, WORLD } from './config.js';
import { Physics, makeBody, makeStaticBox } from './physics.js';
import { Sand } from './sand.js';
import { makeRng, pick, range } from './random.js';

export class World {
  constructor(seed = 7) {
    this.rng = makeRng(seed);
    this.physics = new Physics();
    this.sand = new Sand(this.rng);
    this.undoStack = [];
    this.challenge = 'none';
    this.challengeState = null;
    this.buildBounds();
  }

  buildBounds() {
    const { width, groundTop, wall } = WORLD;
    // Ground, ceiling and side walls as static boxes.
    this.physics.add(makeStaticBox(width / 2, groundTop + wall / 2, width / 2 + wall, wall / 2));
    this.physics.add(makeStaticBox(width / 2, -wall / 2, width / 2 + wall, wall / 2));
    this.physics.add(makeStaticBox(-wall / 2, WORLD.height / 2, wall / 2, WORLD.height / 2));
    this.physics.add(makeStaticBox(width + wall / 2, WORLD.height / 2, wall / 2, WORLD.height / 2));
  }

  get bodies() {
    return this.physics.bodies;
  }

  get dynamicBodies() {
    return this.physics.bodies.filter((b) => !b.static);
  }

  // Bodies a snapshot must carry: everything dynamic, plus preset scenery
  // statics (e.g. the ball-pit pen walls). The boundary statics are never
  // snapshotted — clear() keeps them.
  get snapshotBodies() {
    return this.physics.bodies.filter((b) => !b.static || b.scenery);
  }

  clearAll() {
    this.pushUndo();
    this.physics.clear();
    this.sand.clear();
    this.challengeState = null;
  }

  pushUndo() {
    const snap = {
      bodies: this.snapshotBodies.map((b) => ({ ...b })),
      sand: this.sand.snapshot(),
    };
    this.undoStack.push(snap);
    if (this.undoStack.length > 20) this.undoStack.shift();
  }

  undo() {
    const snap = this.undoStack.pop();
    if (!snap) return false;
    this.physics.clear();
    this.sand.clear();
    for (const data of snap.bodies) {
      const body = makeBody(data.shape, {
        x: data.x, y: data.y, angle: data.angle, vx: 0, vy: 0, va: 0,
        r: data.r, hw: data.hw, hh: data.hh,
        material: MATERIALS[data.material] ?? MATERIALS.wood,
        materialName: data.material,
        balloon: data.balloon, group: data.group, colorIndex: data.colorIndex,
        static: !!data.static,
      });
      // Keep the original colours and home positions.
      body.fill = data.fill;
      body.edge = data.edge;
      body.homeX = data.homeX;
      body.homeY = data.homeY;
      if (data.scenery) body.scenery = true;
      this.physics.add(body);
    }
    this.sand.restore(snap.sand);
    this.challengeState = null;
    return true;
  }

  spawn(tool, x, y) {
    const rng = this.rng;
    switch (tool) {
      case 'ball': {
        const color = pick(rng, BALL_COLORS);
        const mat = { ...MATERIALS.glass, fill: color };
        return this.physics.add(makeBody('circle', {
          x, y, r: range(rng, 20, 30), material: mat, materialName: 'glass',
          colorIndex: BALL_COLORS.indexOf(color),
        }));
      }
      case 'crate': {
        const s = range(rng, 34, 46);
        return this.physics.add(makeBody('box', {
          x, y, hw: s / 2, hh: s / 2, angle: range(rng, -0.1, 0.1),
          material: MATERIALS.wood, materialName: 'wood',
        }));
      }
      case 'plank': {
        return this.physics.add(makeBody('box', {
          x, y, hw: 70, hh: 9, angle: range(rng, -0.15, 0.15),
          material: MATERIALS.wood, materialName: 'wood',
        }));
      }
      case 'tire': {
        return this.physics.add(makeBody('circle', {
          x, y, r: 30, material: MATERIALS.rubber, materialName: 'rubber',
        }));
      }
      case 'iron': {
        return this.physics.add(makeBody('circle', {
          x, y, r: 26, material: MATERIALS.metal, materialName: 'metal',
        }));
      }
      case 'ice': {
        const s = range(rng, 36, 44);
        return this.physics.add(makeBody('box', {
          x, y, hw: s / 2, hh: s / 2, angle: range(rng, -0.12, 0.12),
          material: MATERIALS.ice, materialName: 'ice',
        }));
      }
      case 'balloon': {
        const color = pick(rng, BALL_COLORS);
        const mat = { ...MATERIALS.balloon, fill: color };
        return this.physics.add(makeBody('circle', {
          x, y, r: 26, material: mat, materialName: 'balloon', balloon: true,
          colorIndex: BALL_COLORS.indexOf(color),
        }));
      }
      default:
        return null;
    }
  }

  eraseAt(x, y) {
    let best = null;
    let bestD = 48;
    for (const b of this.dynamicBodies) {
      const d = Math.hypot(b.x - x, b.y - y);
      const reach = (b.shape === 'circle' ? b.r : Math.hypot(b.hw, b.hh)) + 8;
      if (d < Math.max(bestD, reach) && d < reach + 20) {
        best = b;
        bestD = d;
      }
    }
    if (best) this.physics.remove(best);
    return best;
  }

  bodyAt(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const b of this.dynamicBodies) {
      const d = Math.hypot(b.x - x, b.y - y);
      const reach = b.shape === 'circle' ? b.r : Math.hypot(b.hw, b.hh);
      if (d <= reach && d < bestD) { best = b; bestD = d; }
    }
    return best;
  }

  step(dt) {
    this.physics.step(dt, this.sand);
    this.sand.step(dt, this.physics.gravityScale);
  }

  save() {
    try {
      const data = {
        bodies: this.snapshotBodies.map((b) => ({
          shape: b.shape, x: b.x, y: b.y, angle: b.angle, r: b.r, hw: b.hw, hh: b.hh,
          material: b.material, balloon: b.balloon, fill: b.fill, edge: b.edge,
          group: b.group, colorIndex: b.colorIndex, homeX: b.homeX, homeY: b.homeY,
          static: !!b.static, scenery: !!b.scenery,
        })),
        sand: this.sand.snapshot(),
      };
      localStorage.setItem('sandbox-save-v1', JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  load() {
    try {
      const raw = localStorage.getItem('sandbox-save-v1');
      if (!raw) return false;
      const data = JSON.parse(raw);
      this.pushUndo();
      this.physics.clear();
      this.sand.clear();
      for (const d of data.bodies ?? []) {
        const body = makeBody(d.shape, {
          x: d.x, y: d.y, angle: d.angle, r: d.r, hw: d.hw, hh: d.hh,
          material: MATERIALS[d.material] ?? MATERIALS.wood,
          materialName: d.material, balloon: d.balloon,
          group: d.group, colorIndex: d.colorIndex,
          static: !!d.static,
        });
        body.fill = d.fill;
        body.edge = d.edge;
        body.homeX = d.homeX;
        body.homeY = d.homeY;
        if (d.scenery) body.scenery = true;
        this.physics.add(body);
      }
      this.sand.restore(data.sand ?? []);
      return true;
    } catch {
      return false;
    }
  }
}
