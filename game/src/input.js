// Pointer input: spawning, grabbing with a spring (fling to throw), erasing
// and pouring sand. Converts screen pixels to world coordinates through the
// canvas transform the renderer owns.
export class Input {
  constructor(canvas, world, hooks) {
    this.canvas = canvas;
    this.world = world;
    this.hooks = hooks; // { tool, onSpawn, onGrab, onErase, onPour, isPaused }
    this.pointer = { x: 0, y: 0, down: false };
    this.moved = false;
    this.prevPointer = { x: 0, y: 0 };
    this.pointerVel = { x: 0, y: 0 };
    this.grabbed = null;
    this.grabOffset = { x: 0, y: 0 };
    this.lastSpawn = 0;
    this.pourAcc = 0;
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  toWorld(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = 1280 / rect.width;
    const scaleY = 800 / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  down(e) {
    const p = this.toWorld(e);
    this.pointer = { ...p, down: true };
    this.prevPointer = { ...p };
    this.pointerVel = { x: 0, y: 0 };
    const tool = this.hooks.tool();
    if (this.hooks.isPaused()) return;
    if (tool === 'grab') {
      const body = this.world.bodyAt(p.x, p.y);
      if (body) {
        this.grabbed = body;
        this.world.physics.wake(body);
        this.grabOffset = { x: body.x - p.x, y: body.y - p.y };
        this.hooks.onGrab(body);
      }
      return;
    }
    if (tool === 'erase') {
      const removed = this.world.eraseAt(p.x, p.y);
      if (removed) this.hooks.onErase(removed);
      return;
    }
    if (tool === 'sand') {
      this.world.sand.pour(p.x, p.y, 14);
      this.hooks.onPour();
      return;
    }
    const body = this.world.spawn(tool, p.x, p.y);
    if (body) {
      this.hooks.onSpawn(body);
      this.lastSpawn = performance.now();
    }
  }

  move(e) {
    const p = this.toWorld(e);
    this.moved = true;
    this.pointerVel = { x: p.x - this.prevPointer.x, y: p.y - this.prevPointer.y };
    this.prevPointer = { ...p };
    this.pointer = { ...p, down: this.pointer.down };
    if (!this.pointer.down || this.hooks.isPaused()) return;
    const tool = this.hooks.tool();
    if (tool === 'sand') {
      this.pourAcc += 1;
      this.world.sand.pour(p.x, p.y, 10);
      return;
    }
    if (tool === 'ball' || tool === 'crate' || tool === 'ice') {
      // Dragging a spawn tool drops a trail, spaced out.
      if (performance.now() - this.lastSpawn > 140) {
        const body = this.world.spawn(tool, p.x, p.y);
        if (body) this.hooks.onSpawn(body);
        this.lastSpawn = performance.now();
      }
    }
  }

  up() {
    if (this.grabbed) {
      // Fling: release with the pointer's recent velocity.
      const v = this.pointerVel;
      const speed = Math.hypot(v.x, v.y);
      if (speed > 1) {
        const scale = 55; // px per event -> px per second
        this.grabbed.vx = v.x * scale;
        this.grabbed.vy = v.y * scale;
        this.grabbed.va = (Math.random() - 0.5) * 2;
        this.world.physics.wake(this.grabbed);
      }
    }
    this.grabbed = null;
    this.pointer.down = false;
  }

  // Spring the grabbed body toward the pointer; called every physics step.
  // A PD controller, mass-independent so the mouse feels equally strong
  // holding a balloon or an iron ball.
  applyGrab(dt) {
    const body = this.grabbed;
    if (!body) return;
    const tx = this.pointer.x + this.grabOffset.x;
    const ty = this.pointer.y + this.grabOffset.y;
    const ax = (tx - body.x) * 40 - body.vx * 10;
    const ay = (ty - body.y) * 40 - body.vy * 10;
    body.vx += ax * dt;
    body.vy += ay * dt;
    // Cap the grab speed so a flung body stays controllable.
    const speed = Math.hypot(body.vx, body.vy);
    if (speed > 1400) {
      body.vx *= 1400 / speed;
      body.vy *= 1400 / speed;
    }
    body.va *= 0.9;
  }
}
