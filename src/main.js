import * as THREE from 'three/webgpu';
import { makeShip, poseShip } from './ship.js?v=5';
import { createWorld } from './world.js';
import { makeAsteroids } from './asteroids.js?v=5';
import { FlightCamera } from './cameras.js?v=3';
import { makeLasers, shipTouches } from './combat.js?v=5';
import { makeParticles } from './particles.js';
import { makeRadar } from './radar.js?v=5';
const $ = id => document.getElementById(id);
const screens = {
  start: ['SPACE RACER', 'Earthbound', 'Reach Earth with at least one life. Destroy or dodge the asteroids ahead.', 'Launch flight'],
  paused: ['FLIGHT HOLD', 'Paused', 'Your flight is suspended.', 'Resume'],
  won: ['ARRIVAL CONFIRMED', 'Earth reached', '', 'Fly again'],
  lost: ['SIGNAL LOST', 'Flight over', '', 'Try again']
};
class SpaceRacer {
  async start() {
    this.renderer = new THREE.WebGPURenderer({ canvas: $('view'), antialias: true });
    await this.renderer.init();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.18, 12000);
    [this.world, this.ship, this.field] = await Promise.all([
      createWorld(this.scene), makeShip(), makeAsteroids(this.scene)
    ]);
    this.scene.add(this.ship.root);
    this.rig = new FlightCamera(this.camera, this.ship.root);
    this.lasers = makeLasers(this.scene);
    this.particles = makeParticles(this.scene);
    this.radar = makeRadar(this.renderer, $('radar-frame'), this.field.rocks);
    this.velocity = new THREE.Vector3();
    this.centre = new THREE.Vector3();
    this.keys = new Set();
    this.arrivalRadius = this.world.earth.geometry.parameters.radius * 1.5;
    for (const id of ['hud', 'radar-panel'])
      $(id).hidden = false;
    $('status').hidden = true;
    this.bindInput();
    const resize = () => {
      this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
      this.renderer.setSize(innerWidth, innerHeight);
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
      this.radar.resize();
    };
    resize();
    addEventListener('resize', resize);
    this.reset(false);
    let last = performance.now();
    this.renderer.setAnimationLoop(() => {
      const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      this.frame(dt);
    });
  }

  reset(launch) {
    this.speed = 36;
    this.lives = 3;
    this.score = 0;
    this.time = 0;
    this.immunity = 0;
    this.folded = false;
    this.dragging = false;
    this.keys.clear();
    this.velocity.set(0, 0, 0);
    this.ship.root.position.set(0, 0, 0);
    this.ship.hull.rotation.set(0, 0, 0);
    this.ship.hull.visible = true;
    this.ship.canopy.visible = true;
    this.ship.fold = 0;
    poseShip(this.ship, 0, false, 0);
    this.world.earth.rotation.y = -1.95;
    if (launch) this.field.reset();
    this.particles.clear();
    this.lasers.clear();
    this.rig.reset();
    this.setMode(launch ? 'intro' : 'start');
    if (launch)
      this.rig.intro(0);
  }

  setMode(mode) {
    this.mode = mode;
    document.body.dataset.mode = mode;
    $('flight-info').hidden = mode === 'start';
    const screen = screens[mode];
    $('overlay').hidden = !screen;
    if (screen) {
      const [label, title, message, action] = screen;
      $('eyebrow').textContent = label;
      $('heading').textContent = title;
      $('message').textContent = message || 'Final score · ' + this.score;
      $('controls').hidden = mode !== 'start';
      $('action').firstChild.textContent = action + ' ';
    }
  }

  action() {
    if (this.mode === 'paused')
      this.setMode('playing');
    else if (['start', 'lost', 'won'].includes(this.mode))
      this.reset(true);
  }

  bindInput() {
    $('action').addEventListener('click', () => { $('action').blur(); this.action(); });
    addEventListener('keydown', e => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(e.code))
        e.preventDefault();
      this.keys.add(e.code);
      if (e.repeat)
        return;
      if (e.code === 'Enter')
        this.action();
      if (e.code === 'KeyR')
        this.reset(true);
      if (e.code === 'KeyF' && ['start', 'playing'].includes(this.mode))
        this.folded = !this.folded;
      if (e.code === 'KeyC' && this.mode === 'playing')
        this.rig.switchView(this.velocity);
      if (e.code === 'KeyP' && ['playing', 'paused'].includes(this.mode))
        this.setMode(this.mode === 'playing' ? 'paused' : 'playing');
      if (e.code === 'KeyG') {
        if (this.mode === 'god') {
          this.rig.startReturn();
          this.setMode('returning');
        }
        else if (['playing', 'paused'].includes(this.mode)) {
          this.beforeGod = this.mode;
          this.rig.enterFree();
          this.setMode('god');
        }
      }
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.dragging = false; });
    const canvas = $('view');
    canvas.addEventListener('pointerdown', e => {
      if (this.mode === 'god') {
        this.dragging = true;
        canvas.setPointerCapture(e.pointerId);
      }
    });
    canvas.addEventListener('pointermove', e => {
      if (this.dragging && this.mode === 'god')
        this.rig.turn(e.movementX, e.movementY);
    });
    canvas.addEventListener('lostpointercapture', () => { this.dragging = false; });
    canvas.addEventListener('pointerup', () => { this.dragging = false; });
  }

  distance() {
    return Math.max(0, this.ship.root.position.distanceTo(this.world.earth.position) - this.arrivalRadius);
  }

  horizontalInput() {
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    return Number(right) - Number(left);
  }

  verticalInput() {
    return Number(this.keys.has('ArrowUp')) - Number(this.keys.has('ArrowDown'));
  }

  moveAcross(axis, targetSpeed, limit, dt) {
    const p = this.ship.root.position;
    const previous = this.velocity[axis];
    // Ease off near the edge so holding a key does not end in an abrupt stop.
    targetSpeed = THREE.MathUtils.clamp(targetSpeed, 2 * (-limit - p[axis]), 2 * (limit - p[axis]));
    const next = THREE.MathUtils.damp(previous, targetSpeed, 10, dt);
    p[axis] = THREE.MathUtils.clamp(p[axis] + (previous + next) * 0.5 * dt, -limit, limit);
    this.velocity[axis] = next;
  }

  updateFlight(dt) {
    const held = code => Number(this.keys.has(code));
    this.speed = THREE.MathUtils.clamp(this.speed + dt * 18 * (held('KeyW') - held('KeyS')), 24, 48);
    const steer = this.horizontalInput(), lift = this.verticalInput();
    const p = this.ship.root.position;
    const maxSteerSpeed = 15;
    const crossSpeed = maxSteerSpeed / Math.max(1, Math.hypot(steer, lift));
    this.moveAcross('x', steer * crossSpeed, 30, dt);
    this.moveAcross('y', lift * crossSpeed, 20, dt);
    p.z -= this.speed * dt;
    this.velocity.z = -this.speed;
    this.time += dt;
    this.immunity = Math.max(0, this.immunity - dt);
    poseShip(this.ship, dt, this.folded, this.velocity.x / maxSteerSpeed, this.velocity.y / maxSteerSpeed);
    this.world.earth.rotation.y += 0.035 * dt;
    this.field.update(this.time);
    this.lasers.update(dt, this.keys.has('Space'), p, this.velocity, this.field.rocks, rock => {
      this.field.hide(rock);
      this.particles.explosion(rock.body.position, rock.radius);
      this.score++;
    });
    if (this.immunity === 0) {
      const rock = this.field.rocks.find(r => r.active && shipTouches(this.ship, r));
      if (rock) {
        this.field.hide(rock);
        this.particles.explosion(rock.body.position, rock.radius);
        this.lives--;
        this.immunity = 2;
      }
    }
    this.particles.update(dt, this.ship, this.velocity);
    this.rig.follow(dt, this.velocity);
    if (this.lives === 0)
      this.setMode('lost');
    else if (this.distance() === 0)
      this.setMode('won');
  }

  frame(realDt) {
    // As in Week 09 run(): free-camera time keeps running while game time is frozen.
    const gameDt = this.mode === 'playing' ? realDt : 0;
    if (gameDt > 0)
      this.updateFlight(gameDt);
    else if (this.mode === 'intro') {
      if (this.rig.intro(realDt))
        this.setMode('playing');
    }
    else if (this.mode === 'god')
      this.rig.free(realDt, this.keys);
    else if (this.mode === 'returning') {
      if (this.rig.returnFromFree(realDt))
        this.setMode(this.beforeGod);
    }
    else if (this.mode === 'start') {
      poseShip(this.ship, realDt, this.folded, this.horizontalInput(), this.verticalInput());
      this.particles.update(realDt, this.ship, this.velocity);
      this.world.earth.rotation.y += 0.035 * realDt;
    }
    const freeCamera = this.mode === 'god' || this.mode === 'returning';
    const inCockpit = this.rig.view === 'cockpit' && !freeCamera;
    this.ship.canopy.visible = !inCockpit;
    this.ship.hull.visible = freeCamera || this.immunity <= 0 || Math.floor(this.immunity * 10) % 2 === 0;
    $('cockpit').hidden = !inCockpit;
    document.body.dataset.hit = String(this.immunity > 0 && Math.floor(this.immunity * 10) % 2 === 0);
    this.camera.updateMatrixWorld();
    const aim = this.centre.copy(this.ship.root.position);
    aim.y += 0.42;
    aim.z -= 100;
    aim.project(this.camera);
    $('reticle').style.left = (50 + 50 * aim.x) + '%';
    $('reticle').style.top = (50 - 50 * aim.y) + '%';
    $('lives').textContent = String(this.lives);
    $('score').textContent = String(this.score);
    $('distance').textContent = String(Math.ceil(this.distance()));
    $('flight-info').textContent = this.mode === 'god' ? 'GOD MODE · Drag to look · WASD move · Q/E height · Shift fast · G return'
      : this.mode === 'returning' ? 'RETURNING TO FLIGHT'
        : Math.round(this.speed) + ' m/s · ' + this.rig.view.toUpperCase() + ' · ' + (this.folded ? 'WINGS RAISED' : 'WINGS LEVEL');
    this.world.sky.position.copy(this.camera.position);
    this.particles.faceCamera(this.camera);
    this.radar.draw(this.scene, this.camera, this.ship.root);
  }
}
new SpaceRacer().start().catch(error => {
  console.error(error);
  $('status').hidden = false;
  $('status').textContent = 'Unable to start flight. See the browser console.';
});
