import * as THREE from 'three/webgpu';
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const chase = { eye: v(0, 2.15, 5.8), aim: v(0, 0.90, -9) };
const cockpit = { eye: v(0, 0.78, -0.52), aim: v(0, 0.73, -9) };
// Bernstein's cubic and its time derivative. The derivative is in world units per second.
function cubic(points, t, out) {
  const s = 1 - t;
  return out.copy(points[0]).multiplyScalar(s * s * s)
    .addScaledVector(points[1], 3 * s * s * t).addScaledVector(points[2], 3 * s * t * t)
    .addScaledVector(points[3], t * t * t);
}

function velocity(points, t, duration, out) {
  const s = 1 - t, k = 3 / duration;
  return out.copy(points[0]).multiplyScalar(-s * s * k)
    .addScaledVector(points[1], (s * s - 2 * s * t) * k)
    .addScaledVector(points[2], (2 * s * t - t * t) * k).addScaledVector(points[3], t * t * k);
}

function controls(start, end, initialVelocity, finalVelocity, duration) {
  return [start.clone(), start.clone().addScaledVector(initialVelocity, duration / 3),
    end.clone().addScaledVector(finalVelocity, -duration / 3), end.clone()];
}

function advance(path, dt) {
  path.elapsed = Math.min(path.duration, path.elapsed + dt);
  return path.elapsed / path.duration;
}

export class FlightCamera {
  constructor(camera, ship) {
    this.camera = camera;
    this.ship = ship;
    this.eye = camera.position;
    this.aim = new THREE.Vector3();
    this.eyeVelocity = new THREE.Vector3();
    this.aimVelocity = new THREE.Vector3();
    this.zero = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.view = 'chase';
    this.path = null;
    this.elapsed = 0;
    this.eye.copy(chase.eye).add(this.ship.position);
    this.aim.copy(chase.aim).add(this.ship.position);
    this.eyeVelocity.set(0, 0, 0);
    this.aimVelocity.set(0, 0, 0);
    this.camera.lookAt(this.aim);
  }

  intro(dt) {
    // Equal segment durations and matching tangents at the common control point give C1 continuity.
    const joint = v(4.0, 2.75, 2.2), incoming = v(5.6, 2.9, -0.3);
    const outgoing = joint.clone().multiplyScalar(2).sub(incoming);
    const curves = [
      [v(0.4, 1.6, -4.5), v(2.0, 1.65, -4.5), incoming, joint],
      [joint, outgoing, chase.eye, chase.eye]
    ];
    const duration = 1.1;
    this.elapsed = Math.min(2 * duration, this.elapsed + dt);
    const segment = this.elapsed < duration ? 0 : 1;
    const t = (this.elapsed - segment * duration) / duration;
    cubic(curves[segment], t, this.eye).add(this.ship.position);
    const firstAim = v(0, 0.4, 0), lastAim = chase.aim;
    cubic([firstAim, firstAim, lastAim, lastAim], this.elapsed / (2 * duration), this.aim).add(this.ship.position);
    this.camera.lookAt(this.aim);
    return this.elapsed >= 2 * duration;
  }

  makePath(eye, aim, eyeEnd, aimEnd, velocityAtEnd, duration, local, shipVelocity) {
    const eyeVelocity = this.eyeVelocity.clone(), aimVelocity = this.aimVelocity.clone();
    if (local) {
      eyeVelocity.sub(shipVelocity);
      aimVelocity.sub(shipVelocity);
    }
    this.path = {
      eye: controls(eye, eyeEnd, eyeVelocity, velocityAtEnd, duration),
      aim: controls(aim, aimEnd, aimVelocity, velocityAtEnd, duration),
      elapsed: 0, duration, local
    };
  }

  sample(dt, shipVelocity, remainingFrameTime = 0) {
    const p = this.path;
    const t = advance(p, dt);
    cubic(p.eye, t, this.eye);
    cubic(p.aim, t, this.aim);
    velocity(p.eye, t, p.duration, this.eyeVelocity);
    velocity(p.aim, t, p.duration, this.aimVelocity);
    if (p.local) {
      // The ship has already moved for this entire frame. Sample its position at the segment boundary.
      this.eye.add(this.ship.position).addScaledVector(shipVelocity, -remainingFrameTime);
      this.aim.add(this.ship.position).addScaledVector(shipVelocity, -remainingFrameTime);
      this.eyeVelocity.add(shipVelocity);
      this.aimVelocity.add(shipVelocity);
    }
    this.camera.lookAt(this.aim);
    if (t === 1)
      this.path = null;
    return t === 1;
  }

  switchView(shipVelocity) {
    this.view = this.view === 'chase' ? 'cockpit' : 'chase';
    const target = this.view === 'chase' ? chase : cockpit;
    this.makePath(this.eye.clone().sub(this.ship.position), this.aim.clone().sub(this.ship.position), target.eye, target.aim, this.zero, 0.7, true, shipVelocity);
  }

  follow(dt, shipVelocity) {
    let remaining = dt;
    // A frame can cross a Bézier joint. Spend the rest of it on the next segment.
    while (remaining > 0) {
      if (!this.path && this.view === 'cockpit') {
        this.eye.copy(cockpit.eye).add(this.ship.position);
        this.aim.copy(cockpit.aim).add(this.ship.position);
        this.eyeVelocity.copy(shipVelocity);
        this.aimVelocity.copy(shipVelocity);
        this.camera.lookAt(this.aim);
        return;
      }
      if (!this.path) {
        const duration = 0.06;
        // Trail the ship's actual X/Y path. Only predict forward travel to keep the viewing distance steady.
        const anchor = this.ship.position.clone().addScaledVector(shipVelocity, -remaining);
        anchor.z += shipVelocity.z * duration;
        this.makePath(this.eye, this.aim, chase.eye.clone().add(anchor), chase.aim.clone().add(anchor), shipVelocity, duration, false, shipVelocity);
      }
      const step = Math.min(remaining, this.path.duration - this.path.elapsed);
      remaining -= step;
      this.sample(step, shipVelocity, remaining);
    }
  }

  enterFree() {
    this.saved = { eye: this.eye.clone(), aim: this.aim.clone(), path: this.path,
      eyeVelocity: this.eyeVelocity.clone(), aimVelocity: this.aimVelocity.clone() };
    this.path = null;
    const dir = this.camera.getWorldDirection(new THREE.Vector3());
    this.yaw = Math.atan2(dir.x, dir.z);
    this.pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
  }

  turn(dx, dy) {
    this.yaw -= dx * 0.004;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.004, -1.5, 1.5);
  }

  free(dt, keys) {
    // Adapted from Week 09 CameraRig.updateFree. Space has no ground-height limit.
    const forward = v(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = v(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const move = v(0, 0, 0);
    if (keys.has('KeyW'))
      move.add(forward);
    if (keys.has('KeyS'))
      move.sub(forward);
    if (keys.has('KeyD'))
      move.add(right);
    if (keys.has('KeyA'))
      move.sub(right);
    if (keys.has('KeyE'))
      move.y++;
    if (keys.has('KeyQ'))
      move.y--;
    const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 60 : 15;
    this.eyeVelocity.copy(move.normalize()).multiplyScalar(speed);
    this.eye.addScaledVector(this.eyeVelocity, dt);
    this.aim.copy(this.eye).add(forward);
    this.aimVelocity.copy(this.eyeVelocity);
    this.camera.lookAt(this.aim);
  }

  startReturn() {
    const local = point => point.clone().sub(this.ship.position);
    const duration = 0.85;
    // Interpolate distance and angles so opposite views never pull the target through the eye.
    const look = ({ eye, aim }) => {
      const { radius, phi, theta } = new THREE.Spherical().setFromVector3(aim.clone().sub(eye));
      return v(radius, phi, theta);
    };
    const start = look(this), end = look(this.saved);
    const turn = end.z - start.z;
    end.z = start.z + Math.atan2(Math.sin(turn), Math.cos(turn)); // Shortest yaw across ±π.
    this.path = {
      eye: controls(local(this.eye), local(this.saved.eye), this.eyeVelocity, this.zero, duration),
      look: [start, start, end, end],
      elapsed: 0, duration
    };
  }

  returnFromFree(dt) {
    const p = this.path;
    const t = advance(p, dt);
    cubic(p.eye, t, this.eye).add(this.ship.position);
    const { x: radius, y: phi, z: theta } = cubic(p.look, t, this.aim);
    this.aim.setFromSphericalCoords(radius, phi, theta).add(this.eye);
    this.camera.lookAt(this.aim);
    if (t < 1)
      return false;
    this.path = this.saved.path;
    this.eyeVelocity.copy(this.saved.eyeVelocity);
    this.aimVelocity.copy(this.saved.aimVelocity);
    this.saved = null;
    return true;
  }
}
