import * as THREE from 'three/webgpu';
import { abs, asin, atan, dFdx, dFdy, fract, positionGeometry, select, texture, vec2 } from 'three/tsl';

// Week 09, step 05: longitude and latitude of a unit direction in object space.
function sphUV(d) {
  return vec2(
    atan(d.z.negate(), d.x).div(2 * Math.PI).add(0.5), // East reads to the right from outside Earth.
    asin(d.y.clamp(-1, 1)).div(Math.PI).add(0.5)
  );
}

// Week 09, step 05: the shifted longitude is continuous across the original seam.
function wrapped(map, st) {
  const shifted = vec2(fract(st.x.add(0.5)), st.y);
  const pick = derivative => select(
    abs(derivative(st).x).lessThan(abs(derivative(shifted).x)),
    derivative(st), derivative(shifted)
  );
  // Sample the original UV. The smaller gradients give the mip filter the correct footprint.
  return texture(map, st).grad(pick(dFdx), pick(dFdy));
}

export async function createWorld(scene) {
  const loader = new THREE.TextureLoader();
  const [earthMap, starMap] = await Promise.all([
    loader.loadAsync('./assets/worldmap.jpg'),
    loader.loadAsync('./assets/stars.png')
  ]);
  for (const map of [earthMap, starMap]) {
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping; // Longitude wraps. Latitude ends at the poles.
  }

  const uv = sphUV(positionGeometry.normalize());
  const earthMaterial = new THREE.MeshStandardNodeMaterial({ roughness: 0.85 });
  earthMaterial.colorNode = wrapped(earthMap, uv);
  const earth = new THREE.Mesh(new THREE.SphereGeometry(800, 96, 48), earthMaterial);
  earth.position.z = -4800;
  earth.rotation.y = -1.95;
  scene.add(earth);

  // The sky is seen from inside and supplies its own colour, independent of the sun.
  const skyMaterial = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false });
  skyMaterial.colorNode = wrapped(starMap, uv);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 64, 32), skyMaterial);
  sky.renderOrder = -1;
  scene.add(sky);

  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sun.position.set(-4, 2, 2); // Parallel rays arrive from the upper left.
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xbacfe8, 0x465570, 0.07));
  return { earth, sky };
}
