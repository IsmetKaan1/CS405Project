import * as THREE from 'three/webgpu';
export function makeParticles(scene) {
  const capacity = 480;
  // Week 09 paint.blob() also draws a radial alpha gradient once on a small canvas.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  const halo = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  halo.addColorStop(0, 'rgba(255,255,255,1)');
  halo.addColorStop(0.22, 'rgba(255,255,255,0.9)');
  halo.addColorStop(0.55, 'rgba(255,255,255,0.3)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = halo;
  context.fillRect(0, 0, 64, 64);
  const material = new THREE.MeshBasicNodeMaterial({
    map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.6, 2.6), material, capacity);
  mesh.count = 0;
  // Allocate the colour attribute before the first render, even while the pool is empty.
  mesh.setColorAt(0, new THREE.Color(0xffffff));
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);
  const particles = [], pose = new THREE.Object3D(), outlet = new THREE.Vector3();
  const amber = new THREE.Color(0xffa34d), white = new THREE.Color(0xffefd2);
  const blue = new THREE.Color(0x3678b8), ice = new THREE.Color(0x9bebff);
  let exhaustTime = 0;
  function emit(position, velocity, life, size, tint) {
    if (particles.length < capacity)
      particles.push({ position: position.clone(), velocity, life, max: life, size, tint });
  }
  function explosion(position, radius) {
    for (let i = 0; i < 44; i++) {
      const direction = new THREE.Vector3().randomDirection();
      const start = position.clone().addScaledVector(direction, radius * 0.45);
      emit(start, direction.multiplyScalar(4 + Math.random() * 13), 0.35 + Math.random() * 0.55, radius * (0.06 + 0.12 * Math.random()), i % 4 ? amber : white);
    }
  }
  function update(dt, ship, shipVelocity) {
    exhaustTime += dt;
    while (exhaustTime >= 0.035) {
      exhaustTime -= 0.035;
      for (const nozzle of ship.nozzles) {
        nozzle.getWorldPosition(outlet);
        const v = shipVelocity.clone();
        v.z += 3 + Math.random() * 3;
        v.x += Math.random() - 0.5;
        v.y += Math.random() - 0.5;
        emit(outlet, v, 0.14 + Math.random() * 0.14, 0.075 + Math.random() * 0.045, Math.random() < 0.5 ? ice : blue);
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.position.addScaledVector(p.velocity, dt);
    }
  }
  function faceCamera(camera) {
    let count = 0;
    pose.quaternion.copy(camera.quaternion);
    for (const p of particles) {
      pose.position.copy(p.position);
      pose.scale.setScalar(p.size * p.life / p.max);
      pose.updateMatrix();
      mesh.setMatrixAt(count, pose.matrix);
      mesh.setColorAt(count, p.tint);
      count++;
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor)
      mesh.instanceColor.needsUpdate = true;
  }
  return { explosion, update, faceCamera, clear() { particles.length = 0; mesh.count = 0; exhaustTime = 0; } };
}
