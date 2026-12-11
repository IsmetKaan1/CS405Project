import * as THREE from 'three/webgpu';
// Parameter of the first contact on a finite segment. Infinity means a miss.
export function segmentSphere(start, end, centre, radius) {
  const dx = end.x - start.x, dy = end.y - start.y, dz = end.z - start.z;
  const x = start.x - centre.x, y = start.y - centre.y, z = start.z - centre.z;
  const c = x * x + y * y + z * z - radius * radius;
  if (c <= 0)
    return 0;
  const a = dx * dx + dy * dy + dz * dz, b = x * dx + y * dy + z * dz;
  const discriminant = b * b - a * c;
  if (!a || discriminant < 0 || b > 0)
    return Infinity;
  const t = (-b - Math.sqrt(discriminant)) / a;
  return t >= 0 && t <= 1 ? t : Infinity;
}

// Undo the instance transform. One local sphere then follows the rock's
// rotation and all three scale axes. Small surface bumps are ignored.
const inverse = new THREE.Matrix4(), zero = new THREE.Vector3();
const from = new THREE.Vector3(), to = new THREE.Vector3();
const rockRadius = 0.93;

export function segmentRock(start, end, rock) {
  if (segmentSphere(start, end, rock.body.position, rock.radius) === Infinity)
    return Infinity;
  inverse.copy(rock.body.matrix).invert();
  from.copy(start).applyMatrix4(inverse);
  to.copy(end).applyMatrix4(inverse);
  return segmentSphere(from, to, zero, rockRadius);
}

export function shipTouches(ship, rock) {
  // Allow for the nose (2.3 m) and one frame of travel (up to 2.4 m).
  if (Math.abs(ship.root.position.z - rock.body.position.z) > rock.radius + 4.7)
    return false;
  inverse.copy(rock.body.matrix).invert();
  const scale = rock.body.scale;
  const minScale = Math.min(scale.x, scale.y, scale.z);
  for (const s of ship.hitSpheres) {
    from.copy(s.previous).applyMatrix4(inverse);
    to.copy(s.centre).applyMatrix4(inverse);
    // Use the widest local radius of the small ship sphere.
    if (segmentSphere(from, to, zero, rockRadius + s.radius / minScale) !== Infinity)
      return true;
  }
  return false;
}

export function makeLasers(scene) {
  const geometry = new THREE.CylinderGeometry(0.07, 0.07, 3.8, 6);
  geometry.rotateX(Math.PI / 2);
  const material = new THREE.MeshBasicNodeMaterial({ color: 0xacffff });
  const bolts = [], end = new THREE.Vector3();
  let cooldown = 0;
  function clear() {
    for (const bolt of bolts)
      scene.remove(bolt);
    bolts.length = 0;
    cooldown = 0;
  }
  function update(dt, shooting, origin, velocity, rocks, hit) {
    // A 0.19 s interval can end between frames. Keep the fraction left over.
    const firstStep = dt - cooldown;
    let fired;
    if (shooting && firstStep > 1e-9) {
      const bolt = new THREE.Mesh(geometry, material);
      bolt.position.copy(origin).addScaledVector(velocity, -firstStep);
      bolt.position.y += 0.42;
      bolt.position.z -= 2.3;
      bolt.userData.life = 1.4;
      bolt.userData.speed = 180 - velocity.z;
      scene.add(bolt);
      bolts.push(bolt);
      fired = bolt;
      cooldown += 0.19;
    }
    cooldown = Math.max(0, cooldown - dt);
    for (let i = bolts.length - 1; i >= 0; i--) {
      const bolt = bolts[i];
      const step = Math.min(bolt === fired ? firstStep : dt, bolt.userData.life);
      end.copy(bolt.position);
      end.z -= bolt.userData.speed * step;
      let closest = Infinity, target;
      for (const rock of rocks) {
        if (!rock.active)
          continue;
        const t = segmentRock(bolt.position, end, rock);
        if (t < closest) {
          closest = t;
          target = rock;
        }
      }
      bolt.userData.life -= step;
      if (target)
        hit(target);
      if (target || bolt.userData.life <= 0) {
        scene.remove(bolt);
        bolts.splice(i, 1);
      }
      else
        bolt.position.copy(end);
    }
  }
  return { clear, update };
}
