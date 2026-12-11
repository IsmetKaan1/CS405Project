import * as THREE from 'three/webgpu';

// Like the Week 09 car: move the root, articulate a joint, and keep its parts in local space.
export async function makeShip() {
  const loader = new THREE.TextureLoader();
  const [panels, emission] = await Promise.all([
    loader.loadAsync('./assets/panels.png'), loader.loadAsync('./assets/nozzle.png')
  ]);
  panels.colorSpace = emission.colorSpace = THREE.SRGBColorSpace;
  const skin = new THREE.MeshStandardNodeMaterial({ map: panels, roughness: 0.54, metalness: 0.15 });
  const steel = new THREE.MeshStandardNodeMaterial({ color: 0x495964, roughness: 0.62 });
  const glass = new THREE.MeshStandardNodeMaterial({ color: 0x345565, metalness: 0.22, roughness: 0.22 });
  const glow = new THREE.MeshStandardNodeMaterial({
    color: 0x172c38, emissive: 0x73dfff, emissiveMap: emission, emissiveIntensity: 2
  });
  const root = new THREE.Group();
  root.name = 'ship';
  function part(parent, name, geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  // The centre section retains the dimensions of the Week 09 car tub.
  const hull = part(root, 'hull', new THREE.BoxGeometry(0.78, 0.48, 1.70), skin, 0, 0.42, 0.05);
  const nose = part(hull, 'nose', new THREE.ConeGeometry(0.50, 1.48, 8), skin, 0, -0.01, -1.49);
  nose.rotation.x = -Math.PI / 2;
  nose.scale.z = 0.57;
  const canopy = part(hull, 'canopy', new THREE.SphereGeometry(1, 20, 12), glass, 0, 0.24, -0.40);
  canopy.scale.set(0.32, 0.21, 0.75);

  // Draw the planform in XZ. Mirroring the left joint reuses the same wing geometry.
  const outline = new THREE.Shape();
  outline.moveTo(0, -0.66);
  outline.lineTo(1.55, 0.45);
  outline.lineTo(1.46, 0.74);
  outline.lineTo(0, 0.56);
  outline.closePath();
  const wingGeometry = new THREE.ExtrudeGeometry(outline, { depth: 0.09, bevelEnabled: false });
  wingGeometry.rotateX(Math.PI / 2);
  const vertices = wingGeometry.attributes.position;
  const uvs = wingGeometry.attributes.uv;
  for (let i = 0; i < vertices.count; i++) {
    uvs.setXY(i, (vertices.getZ(i) + 0.66) / 1.4, vertices.getX(i) / 1.55);
  }
  const jacket = new THREE.CylinderGeometry(0.19, 0.24, 1.10, 16);
  jacket.rotateX(Math.PI / 2);
  // Store each small sphere in the local coordinates of the part it follows.
  const hitSpheres = [];
  function sphere(parent, x, y, z, radius) {
    hitSpheres.push({ parent, local: new THREE.Vector3(x, y, z), radius,
      centre: new THREE.Vector3(), previous: new THREE.Vector3() });
  }
  sphere(hull, 0, 0, -2.12, 0.11);
  sphere(hull, 0, 0, -1.66, 0.22);
  sphere(hull, 0, 0, -1.08, 0.34);
  sphere(hull, 0, 0.06, -0.45, 0.41);
  sphere(hull, 0, 0, 0.39, 0.44);
  const joints = [], nozzles = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.name = side > 0 ? 'rightHinge' : 'leftHinge';
    pivot.position.set(side * 0.39, 0, 0);
    pivot.scale.x = side;
    hull.add(pivot);
    const wing = part(pivot, 'wing', wingGeometry, skin, 0, 0, 0);
    const fin = part(wing, 'tip fin', new THREE.BoxGeometry(0.055, 0.23, 0.36), skin, 1.44, 0.08, 0.48);
    fin.rotation.z = -0.18;
    const engine = part(wing, 'engine', jacket, steel, 1.05, -0.09, 0.36);
    const nozzle = part(engine, 'nozzle', new THREE.CircleGeometry(0.18, 20), glow, 0, 0, 0.555);
    sphere(wing, 0.54, -0.045, 0.09, 0.26);
    sphere(engine, 0, 0, -0.29, 0.24);
    sphere(engine, 0, 0, 0.31, 0.24);
    sphere(wing, 1.41, 0, 0.53, 0.21);
    joints.push(pivot);
    nozzles.push(nozzle);
  }
  return { root, hull, canopy, joints, nozzles, hitSpheres, fold: 0 };
}

export function poseShip(ship, dt, folded, steer, lift = 0) {
  // Only the hinge rotates. The engine and its exhaust outlet inherit that rotation.
  const target = folded ? Math.PI / 5 : 0;
  ship.fold = THREE.MathUtils.damp(ship.fold, target, 6, dt);
  ship.joints[0].rotation.z = -ship.fold;
  ship.joints[1].rotation.z = ship.fold;
  const bank = -steer * THREE.MathUtils.degToRad(10);
  const pitch = lift * THREE.MathUtils.degToRad(4);
  ship.hull.rotation.z = THREE.MathUtils.damp(ship.hull.rotation.z, bank, 9, dt);
  ship.hull.rotation.x = THREE.MathUtils.damp(ship.hull.rotation.x, pitch, 9, dt);
  ship.root.updateMatrixWorld(true);
  for (const s of ship.hitSpheres) {
    s.previous.copy(s.centre);
    s.centre.copy(s.local).applyMatrix4(s.parent.matrixWorld);
    if (dt === 0) s.previous.copy(s.centre);
  }
}
