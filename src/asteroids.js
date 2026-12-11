import * as THREE from 'three/webgpu';
// Week 09 buildScenery() packs many transforms and colours into one InstancedMesh.
export async function makeAsteroids(scene) {
  const loader = new THREE.TextureLoader();
  const [map, bumpMap] = await Promise.all([
    loader.loadAsync('./assets/rock-color.png'), loader.loadAsync('./assets/rock-height.png')
  ]);
  map.colorSpace = THREE.SRGBColorSpace; // The height map keeps its linear data values.
  const geometry = new THREE.IcosahedronGeometry(1, 2);
  const vertices = geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const r = 0.91 + 0.09 * Math.sin(5 * x + 3 * y) * Math.cos(4 * z - x) + 0.08 * Math.sin(3 * y - z);
    vertices.setXYZ(i, r * x, r * y, r * z);
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardNodeMaterial({ map, bumpMap, bumpScale: 0.16, roughness: 0.94 });
  const rocks = [];
  const sections = 6, perSection = 31;
  const mesh = new THREE.InstancedMesh(geometry, material, 3 + sections * perSection);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const rng = THREE.MathUtils.seededRandom;
  const jitter = amplitude => (2 * rng() - 1) * amplitude;

  function place(x, y, z, size, driftX = 0, driftY = 0) {
    const body = new THREE.Object3D();
    body.position.set(x, y, z);
    body.rotation.set(rng() * 6, rng() * 6, rng() * 6);
    const shape = rocks.length % 3;
    if (rocks.length < 3 || shape === 0)
      body.scale.set(size, size * (0.75 + rng() * 0.35), size * (0.8 + rng() * 0.35));
    else if (shape === 1)
      body.scale.set(size * 1.22, size * (0.78 + jitter(0.1)), size * (0.84 + jitter(0.1)));
    else
      body.scale.set(size, size * (0.61 + jitter(0.08)), size * (1 + jitter(0.14)));
    const scale = body.scale;
    rocks.push({
      body, origin: body.position.clone(), initialRotation: body.rotation.clone(),
      // The largest possible vertex radius is 0.91 + 0.09 + 0.08.
      radius: 1.08 * Math.max(scale.x, scale.y, scale.z),
      spin: 0.12 + 0.5 * rng(), phase: rng() * 6, driftX, driftY, active: true
    });
  }

  function reset(seed = Math.floor(Math.random() * 4294967296)) {
    // Keep the opening readable, then vary the rest of the route on each restart.
    rocks.length = 0;
    rng(405);
    place(-8, 3, -20, 2);
    place(11, -3, -37, 3);
    place(0, 0.42, -90, 3.3);
    rng(seed);
    const lanes = [];
    for (let section = 0; section < sections; section++) {
      // Spread 25 rocks across the full flight area in random depth order.
      const cells = Array.from({ length: 25 }, (_, i) => i);
      const offset = 1 + Math.floor(rng() * 4);
      for (let slot = 0; slot < perSection; slot++) {
        const z = -135 - (section * perSection + slot) * 18.4 + jitter(5);
        if (slot % 5 === offset) {
          // Cover the centre, edges and corners over the course of the run.
          if (!lanes.length)
            for (let i = 0; i < 9; i++) lanes.push(i);
          const [lane] = lanes.splice(Math.floor(rng() * lanes.length), 1);
          // Scatter rocks across each lane instead of lining them up with the laser.
          const column = lane % 3 - 1;
          const x = column * 27.5 + jitter(column === 0 ? 3.8 : 1.15);
          const y = (Math.floor(lane / 3) - 1) * 19 + 0.42 + jitter(1.15);
          place(x, y, z, 3.1 + rng() * 0.8);
        }
        else {
          const [cell] = cells.splice(Math.floor(rng() * cells.length), 1);
          const x = (cell % 5 - 2) * 12 + jitter(6);
          const y = (Math.floor(cell / 5) - 2) * 8 + jitter(4);
          const dx = rng() < 0.42 ? 2 + rng() * 3 : 0;
          const dy = rng() < 0.42 ? 1.5 + rng() * 2 : 0;
          place(x, y, z, 1.3 + rng() * 2.8, dx, dy);
        }
      }
    }
    const tint = new THREE.Color();
    rocks.forEach((rock, i) => {
      const hue = rng() < 0.35 ? 0.58 + jitter(0.035) : 0.065 + jitter(0.045);
      mesh.setColorAt(i, tint.setHSL(hue, 0.06 + rng() * 0.22, 0.48 + rng() * 0.46));
    });
    mesh.instanceColor.needsUpdate = true;
    update(0);
  }

  function update(time) {
    rocks.forEach((rock, i) => {
      if (!rock.active) return;
      const { body, origin, spin, phase, initialRotation } = rock;
      body.position.x = origin.x + rock.driftX * Math.sin(time * 0.55 + phase);
      body.position.y = origin.y + rock.driftY * Math.cos(time * 0.7 + phase);
      body.rotation.x = initialRotation.x + spin * 0.6 * time;
      body.rotation.y = initialRotation.y + spin * time;
      body.updateMatrix();
      mesh.setMatrixAt(i, body.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  function hide(rock) {
    rock.active = false;
    mesh.setMatrixAt(rocks.indexOf(rock), hidden);
    mesh.instanceMatrix.needsUpdate = true;
  }
  reset();
  return { rocks, update, reset, hide };
}
