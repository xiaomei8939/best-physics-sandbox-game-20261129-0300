// Hand-written 2D rigid-body physics: circles and boxes, impulse solver with
// friction and restitution, positional correction, sleeping. Fixed time step,
// no dependencies, no randomness — determinism comes from the caller.
import { WORLD } from './config.js';

let nextId = 1;

export function makeBody(shape, options) {
  const mat = options.material;
  const body = {
    id: nextId,
    shape, // 'circle' | 'box'
    x: options.x,
    y: options.y,
    angle: options.angle ?? 0,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    va: options.va ?? 0,
    r: options.r ?? 0, // circle radius
    hw: options.hw ?? 0, // box half width
    hh: options.hh ?? 0, // box half height
    restitution: mat.restitution,
    friction: mat.friction,
    material: options.materialName,
    fill: mat.fill,
    edge: mat.edge,
    balloon: options.balloon ?? false,
    static: options.static ?? false,
    sleep: false,
    sleepTime: 0,
    group: options.group ?? null, // challenge bookkeeping, e.g. 'castle'
    homeX: options.x,
    homeY: options.y,
    colorIndex: options.colorIndex ?? -1,
  };
  nextId += 1;
  if (body.static) {
    body.invMass = 0;
    body.invI = 0;
    body.mass = Infinity;
  } else {
    const area = shape === 'circle'
      ? Math.PI * body.r * body.r
      : 4 * body.hw * body.hh;
    body.mass = area * mat.density * 0.001;
    body.invMass = 1 / body.mass;
    const inertia = shape === 'circle'
      ? 0.5 * body.mass * body.r * body.r
      : (body.mass * (4 * body.hw * body.hw + 4 * body.hh * body.hh)) / 12;
    body.invI = 1 / inertia;
  }
  return body;
}

export function makeStaticBox(x, y, hw, hh) {
  return makeBody('box', {
    x, y, hw, hh, static: true,
    material: { density: 0, restitution: 0.1, friction: 0.6, fill: '', edge: '' },
    materialName: 'static',
  });
}

function bodyRadius(body) {
  return body.shape === 'circle' ? body.r : Math.hypot(body.hw, body.hh);
}

export class Physics {
  constructor() {
    this.bodies = [];
    this.gravityScale = 1;
    this.wind = 0; // px/s^2, positive blows right
    this.timeScale = 1;
    this.paused = false;
    this.onImpact = null; // (strength, x, y) => void, for sound + particles
  }

  add(body) {
    if (this.bodies.length >= WORLD.maxBodies) return null;
    this.bodies.push(body);
    return body;
  }

  remove(body) {
    const i = this.bodies.indexOf(body);
    if (i >= 0) this.bodies.splice(i, 1);
  }

  clear() {
    // Bounds statics survive; preset scenery statics do not (Clear must
    // empty the scene, and undo/save snapshots carry the scenery).
    this.bodies = this.bodies.filter((b) => b.static && !b.scenery);
  }

  wakeAll() {
    for (const b of this.bodies) {
      b.sleep = false;
      b.sleepTime = 0;
    }
  }

  // One fixed step. `sand` is the particle system (may be null): bodies push
  // sand out of the way through a callback the world wires up.
  step(dt, sand) {
    if (this.paused) return;
    const g = WORLD.gravity * this.gravityScale * dt;
    for (const b of this.bodies) {
      if (b.static || b.sleep) continue;
      // Balloons float up instead of falling; everything else falls.
      const gy = b.balloon ? -g * 0.55 : g;
      b.vy += gy;
      b.vx += this.wind * dt;
      if (b.balloon) {
        // Gentle drag so balloons rise steadily instead of accelerating away.
        b.vx *= 0.995;
        b.vy = Math.max(b.vy, -140);
      }
      // A whisper of air drag keeps stacks from jittering forever.
      b.vx *= 0.9995;
      b.vy *= 0.9995;
      b.va *= 0.999;
    }
    for (const b of this.bodies) {
      if (b.static || b.sleep) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.va * dt;
    }
    const contacts = [];
    this.collectContacts(contacts);
    for (let iter = 0; iter < 20; iter += 1) {
      for (const c of contacts) this.solveVelocity(c);
    }
    for (const c of contacts) this.correctPosition(c);
    if (sand) sand.collideBodies(this.bodies);
    this.updateSleep(dt);
  }

  updateSleep(dt) {
    for (const b of this.bodies) {
      if (b.static) continue;
      const speed2 = b.vx * b.vx + b.vy * b.vy;
      if (speed2 < 64 && Math.abs(b.va) < 0.08) {
        b.sleepTime += dt;
        if (b.sleepTime > 0.6) {
          b.sleep = true;
          b.vx = 0; b.vy = 0; b.va = 0;
        }
      } else {
        b.sleepTime = 0;
      }
    }
  }

  wake(body) {
    body.sleep = false;
    body.sleepTime = 0;
  }

  collectContacts(out) {
    const list = this.bodies;
    for (let i = 0; i < list.length; i += 1) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j += 1) {
        const b = list[j];
        if (a.static && b.static) continue;
        if (a.sleep && b.sleep) continue;
        const ra = bodyRadius(a);
        const rb = bodyRadius(b);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (dx * dx + dy * dy > (ra + rb) * (ra + rb)) continue;
        if (a.shape === 'circle' && b.shape === 'circle') this.circleCircle(a, b, out);
        else if (a.shape === 'circle') this.circleBox(b, a, out);
        else if (b.shape === 'circle') this.circleBox(a, b, out);
        else this.boxBox(a, b, out);
      }
    }
  }

  circleCircle(a, b, out) {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let dist = Math.hypot(dx, dy);
    const minDist = a.r + b.r;
    // Speculative contact: generate the contact up to 2px before the bodies
    // touch, so the solver cancels the approach velocity instead of letting
    // a gap open and the stack separate (a resting stack's interfaces must
    // never lose contact — a lost contact means free fall for the body above).
    if (dist >= minDist + 2) return;
    if (dist < 0.001) { dx = 1; dy = 0; dist = 0.001; }
    const nx = dx / dist;
    const ny = dy / dist;
    out.push({
      a, b, nx, ny,
      px: a.x + nx * a.r, py: a.y + ny * a.r,
      pen: minDist - dist, rest: Math.min(a.restitution, b.restitution),
    });
  }

  // `box` is the box, `circle` the circle. Contact normal points box -> circle.
  circleBox(box, circle, out) {
    const cos = Math.cos(-box.angle);
    const sin = Math.sin(-box.angle);
    const dx = circle.x - box.x;
    const dy = circle.y - box.y;
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    const cx = Math.max(-box.hw, Math.min(box.hw, lx));
    const cy = Math.max(-box.hh, Math.min(box.hh, ly));
    let nx; let ny; let pen; let px; let py;
    if (cx === lx && cy === ly) {
      // Circle centre is inside the box: push out along the smallest exit.
      const ex = box.hw - Math.abs(lx);
      const ey = box.hh - Math.abs(ly);
      if (ex < ey) {
        nx = lx > 0 ? 1 : -1; ny = 0; pen = ex + circle.r;
      } else {
        nx = 0; ny = ly > 0 ? 1 : -1; pen = ey + circle.r;
      }
      px = circle.x; py = circle.y;
      // Rotate the local normal back to world space.
      const wnx = nx * Math.cos(box.angle) - ny * Math.sin(box.angle);
      const wny = nx * Math.sin(box.angle) + ny * Math.cos(box.angle);
      out.push({ a: box, b: circle, nx: wnx, ny: wny, px, py, pen, rest: Math.min(box.restitution, circle.restitution) });
      return;
    }
    const ddx = lx - cx;
    const ddy = ly - cy;
    const dist = Math.hypot(ddx, ddy);
    // Speculative contact (see circleCircle): keep the contact for a small
    // gap so the solver can stop the approach before any penetration.
    if (dist >= circle.r + 2) return;
    // World-space normal: rotate the local delta by the box angle.
    const wdx = ddx * Math.cos(box.angle) - ddy * Math.sin(box.angle);
    const wdy = ddx * Math.sin(box.angle) + ddy * Math.cos(box.angle);
    nx = wdx / dist;
    ny = wdy / dist;
    pen = circle.r - dist;
    px = box.x + (cx * Math.cos(box.angle) - cy * Math.sin(box.angle));
    py = box.y + (cx * Math.sin(box.angle) + cy * Math.cos(box.angle));
    out.push({ a: box, b: circle, nx, ny, px, py, pen, rest: Math.min(box.restitution, circle.restitution) });
  }

  boxBox(a, b, out) {
    const axes = [];
    for (const body of [a, b]) {
      const c = Math.cos(body.angle);
      const s = Math.sin(body.angle);
      axes.push({ x: c, y: s, body });
      axes.push({ x: -s, y: c, body });
    }
    let minPen = Infinity;
    let minAxis = null;
    for (const axis of axes) {
      const ra = this.projectRadius(a, axis);
      const rb = this.projectRadius(b, axis);
      const d = (b.x - a.x) * axis.x + (b.y - a.y) * axis.y;
      const pen = ra + rb - Math.abs(d);
      // Speculative contact (see circleCircle): a 2px gap still counts, so
      // a resting stack's interfaces never drop out of the solver.
      if (pen < -2) return;
      if (pen < minPen) {
        minPen = pen;
        const sign = d < 0 ? -1 : 1;
        minAxis = { x: axis.x * sign, y: axis.y * sign, body: axis.body };
      }
    }
    // Reference face is on the body that owns the min axis; the other body
    // supplies the incident face, clipped to the reference face's sides.
    // The clip needs the normal from the reference body toward the incident
    // one; the contact itself always carries the normal from a to b.
    const refBody = minAxis.body;
    const incBody = refBody === a ? b : a;
    const refNx = refBody === a ? minAxis.x : -minAxis.x;
    const refNy = refBody === a ? minAxis.y : -minAxis.y;
    const points = this.clipIncidentFace(refBody, incBody, refNx, refNy, minPen);
    for (const p of points) {
      out.push({
        a, b, nx: minAxis.x, ny: minAxis.y, px: p.x, py: p.y, pen: p.sep,
        rest: Math.min(a.restitution, b.restitution),
      });
    }
  }

  projectRadius(body, axis) {
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    const ax1 = Math.abs(axis.x * c + axis.y * s);
    const ax2 = Math.abs(axis.x * -s + axis.y * c);
    return body.hw * ax1 + body.hh * ax2;
  }

  // Incident face of `inc` against the reference face of `ref` (normal n from
  // ref toward inc). Returns contact points with their separations.
  // `fallbackPen` is the SAT penetration, used only when clipping leaves no
  // point (a small face straddling the reference face's edge).
  clipIncidentFace(ref, inc, nx, ny, fallbackPen) {
    // Reference face: the face of ref whose outward normal is n. Its plane
    // sits at the support distance along n from ref's centre.
    const rc = Math.cos(ref.angle);
    const rs = Math.sin(ref.angle);
    const localNx = nx * rc + ny * rs;
    const localNy = -nx * rs + ny * rc;
    const normalAlongX = Math.abs(localNx) > Math.abs(localNy);
    const refOffset = ref.hw * Math.abs(localNx) + ref.hh * Math.abs(localNy);
    const planePoint = { x: ref.x + nx * refOffset, y: ref.y + ny * refOffset };
    // The reference face's tangent (along the face) and half length.
    const tangent = normalAlongX ? { x: -rs, y: rc } : { x: rc, y: rs };
    const sideExtent = normalAlongX ? ref.hh : ref.hw;

    // Incident face: the face of inc most anti-parallel to n. Its outward
    // normal is the local axis with the largest |component| along -n.
    const ic = Math.cos(inc.angle);
    const is = Math.sin(inc.angle);
    const iLocalNx = nx * ic + ny * is;
    const iLocalNy = -nx * is + ny * ic;
    const incAlongX = Math.abs(iLocalNx) > Math.abs(iLocalNy);
    const sign = incAlongX
      ? (iLocalNx > 0 ? -1 : 1)
      : (iLocalNy > 0 ? -1 : 1);
    // World-space outward normal of the incident face.
    const faceNormal = incAlongX
      ? { x: sign * ic, y: sign * is }
      : { x: sign * -is, y: sign * ic };
    const faceHalf = incAlongX ? inc.hh : inc.hw; // span across the face
    const faceTangent = incAlongX ? { x: -is, y: ic } : { x: ic, y: is };
    const faceCentre = {
      x: inc.x + faceNormal.x * (incAlongX ? inc.hw : inc.hh),
      y: inc.y + faceNormal.y * (incAlongX ? inc.hw : inc.hh),
    };
    let segment = [
      { x: faceCentre.x + faceTangent.x * faceHalf, y: faceCentre.y + faceTangent.y * faceHalf },
      { x: faceCentre.x - faceTangent.x * faceHalf, y: faceCentre.y - faceTangent.y * faceHalf },
    ];
    // Clip against the reference face's side planes, then keep points below
    // the reference plane.
    segment = this.clipSegment(segment, tangent, sideExtent, ref);
    const out = [];
    const seps = segment.map((p) => (p.x - planePoint.x) * nx + (p.y - planePoint.y) * ny);
    for (let i = 0; i < segment.length; i += 1) {
      const p = segment[i];
      const sep = seps[i];
      const otherSep = seps.length > 1 ? seps[1 - i] : Infinity;
      // A point counts if it is near the plane (<= 2.5px), or if it is the
      // raised corner of a face whose other corner is already in contact
      // (<= 8px) — that keeps a tilted box's raised corner in the solve so
      // the box lands flat instead of spinning on one corner. A whole face
      // hovering more than 2.5px up counts for nothing: it must fall until
      // a corner is genuinely near the plane, or boxes would hover in air.
      if (sep <= 2.5 || (otherSep <= 2.5 && sep <= 8)) {
        out.push({ x: p.x, y: p.y, sep: -sep });
      }
    }
    if (out.length === 0) {
      // No clipped point (the incident face sits past the reference face's
      // edge): fall back to the face centre, clamped onto the reference face,
      // with the SAT penetration — never invent a contact at the midpoint.
      // But only when the faces actually overlap: a whole face hovering
      // above the plane must fall until a corner is genuinely near, or
      // bodies would hover in mid-air held by a phantom contact.
      if (fallbackPen < -0.5) return out;
      const along = (faceCentre.x - ref.x) * tangent.x + (faceCentre.y - ref.y) * tangent.y;
      const clamped = Math.max(-sideExtent, Math.min(sideExtent, along));
      const px = ref.x + tangent.x * clamped + nx * refOffset;
      const py = ref.y + tangent.y * clamped + ny * refOffset;
      out.push({ x: px, y: py, sep: fallbackPen });
    }
    return out;
  }

  clipSegment(segment, tangent, extent, centre) {
    // Keep the part of the open segment within +/-extent of the centre along
    // the tangent (Sutherland clipping, one plane at a time). Every point of
    // the segment is visited, so both endpoints survive when they are inside.
    let kept = segment;
    for (const sign of [1, -1]) {
      // Keep sign * ((p - centre) . tangent) <= extent: the +extent plane on
      // one side, the -extent plane on the other.
      const dist = (p) => sign * ((p.x - centre.x) * tangent.x + (p.y - centre.y) * tangent.y) - extent;
      const next = [];
      for (let i = 0; i < kept.length; i += 1) {
        const p = kept[i];
        const dp = dist(p);
        if (dp <= 0) next.push(p);
        if (i + 1 < kept.length) {
          const q = kept[i + 1];
          const dq = dist(q);
          if ((dp <= 0) !== (dq <= 0)) {
            const t = dp / (dp - dq);
            next.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
          }
        }
      }
      kept = next;
      if (kept.length === 0) break;
    }
    return kept;
  }

  solveVelocity(c) {
    const { a, b } = c;
    const rx1 = c.px - a.x;
    const ry1 = c.py - a.y;
    const rx2 = c.px - b.x;
    const ry2 = c.py - b.y;
    const vax = a.vx - a.va * ry1;
    const vay = a.vy + a.va * rx1;
    const vbx = b.vx - b.va * ry2;
    const vby = b.vy + b.va * rx2;
    const rvx = vbx - vax;
    const rvy = vby - vay;
    const vn = rvx * c.nx + rvy * c.ny;
    if (vn > 0) return; // separating
    // A sleeping body is a rock for this step: it takes no impulse and its
    // velocity must not silently accumulate while it is frozen in place
    // (that stored velocity used to blow the stack apart on wake-up).
    const am = a.sleep ? 0 : a.invMass;
    const bm = b.sleep ? 0 : b.invMass;
    const aI = a.sleep ? 0 : a.invI;
    const bI = b.sleep ? 0 : b.invI;
    const rn1 = rx1 * c.ny - ry1 * c.nx;
    const rn2 = rx2 * c.ny - ry2 * c.nx;
    const kn = am + bm + aI * rn1 * rn1 + bI * rn2 * rn2;
    if (kn === 0) return;
    // Restitution only kicks in for a real hit, not for resting contact.
    const rest = vn < -60 ? c.rest : 0;
    let jn = (-(1 + rest) * vn) / kn;
    const jx = jn * c.nx;
    const jy = jn * c.ny;
    if (!a.sleep) this.applyImpulse(a, -jx, -jy, rx1, ry1);
    if (!b.sleep) this.applyImpulse(b, jx, jy, rx2, ry2);
    if (this.onImpact && -vn > 120) this.onImpact(-vn, c.px, c.py);
    // Friction: Coulomb, capped by the normal impulse just applied. The
    // relative velocity is recomputed AFTER the normal impulse — using the
    // pre-impulse velocity here would chase a spin that no longer exists.
    const rvx2 = (b.vx - b.va * ry2) - (a.vx - a.va * ry1);
    const rvy2 = (b.vy + b.va * rx2) - (a.vy + a.va * rx1);
    const tx = -c.ny;
    const ty = c.nx;
    const vt = rvx2 * tx + rvy2 * ty;
    const rt1 = rx1 * ty - ry1 * tx;
    const rt2 = rx2 * ty - ry2 * tx;
    const kt = am + bm + aI * rt1 * rt1 + bI * rt2 * rt2;
    if (kt === 0) return;
    const mu = Math.sqrt(a.friction * b.friction);
    let jt = -vt / kt;
    jt = Math.max(-mu * jn, Math.min(mu * jn, jt));
    if (!a.sleep) this.applyImpulse(a, -jt * tx, -jt * ty, rx1, ry1);
    if (!b.sleep) this.applyImpulse(b, jt * tx, jt * ty, rx2, ry2);
    // A hard hit wakes a sleeping body it touches.
    if (-vn > 40) {
      if (a.sleep) this.wake(a);
      if (b.sleep) this.wake(b);
    }
  }

  applyImpulse(body, jx, jy, rx, ry) {
    if (body.invMass === 0) return;
    body.vx += jx * body.invMass;
    body.vy += jy * body.invMass;
    body.va += body.invI * (rx * jy - ry * jx);
  }

  correctPosition(c) {
    const { a, b } = c;
    // Sleeping bodies are rocks: they do not move in the correction either.
    const am = a.sleep ? 0 : a.invMass;
    const bm = b.sleep ? 0 : b.invMass;
    const totalInv = am + bm;
    if (totalInv === 0) return;
    const percent = 0.8;
    const slop = 0.5;
    const mag = (Math.max(c.pen - slop, 0) / totalInv) * percent;
    const cx = c.nx * mag;
    const cy = c.ny * mag;
    if (am > 0) { a.x -= cx * am; a.y -= cy * am; }
    if (bm > 0) { b.x += cx * bm; b.y += cy * bm; }
  }
}
