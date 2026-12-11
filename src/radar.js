import * as THREE from 'three/webgpu';
// Week 09 step 10: an overhead orthographic view is rendered into a texture.
export function makeRadar(renderer, frame, rocks) {
  const map = new THREE.Scene();
  map.background = new THREE.Color(0x101d25);
  const height = 72;
  const camera = new THREE.OrthographicCamera(-height, height, height, -height, 1, 250);
  camera.up.set(0, 0, -1);
  // Read the legend colours once so the map and its key always agree.
  const style = getComputedStyle(frame);
  const colour = name => new THREE.Color(style.getPropertyValue(name).trim());
  const above = colour('--above'), level = colour('--level'), below = colour('--below');
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 8), new THREE.MeshBasicNodeMaterial(), rocks.length);
  dots.setColorAt(0, level);
  dots.frustumCulled = false;
  map.add(dots);
  const marker = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5.5, 3), new THREE.MeshBasicNodeMaterial({ color: 0x9dedee }));
  marker.rotation.x = -Math.PI / 2;
  map.add(marker);
  const stamp = new THREE.Object3D();
  stamp.rotation.x = -Math.PI / 2;
  const target = new THREE.RenderTarget(256, 256);
  // The display plane's V axis runs opposite to the top-down radar image.
  target.texture.repeat.y = -1;
  target.texture.offset.y = 1;
  const display = new THREE.Scene();
  const displayCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  displayCamera.position.z = 1;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicNodeMaterial({ map: target.texture, depthTest: false, depthWrite: false }));
  display.add(quad);
  let rect;
  function resize() { rect = frame.getBoundingClientRect(); }
  resize();
  function draw(scene, gameCamera, ship) {
    const centreZ = ship.position.z - 48;
    camera.position.set(ship.position.x, 120, centreZ);
    camera.lookAt(ship.position.x, 0, centreZ);
    marker.position.set(ship.position.x, 1, ship.position.z);
    let count = 0;
    for (const rock of rocks) {
      const p = rock.body.position;
      if (!rock.active || Math.abs(p.z - centreZ) > height + rock.radius || Math.abs(p.x - ship.position.x) > height + rock.radius)
        continue;
      stamp.position.set(p.x, 0, p.z);
      stamp.scale.setScalar(Math.max(1.4, rock.radius * 0.68));
      stamp.updateMatrix();
      const dy = p.y - (ship.position.y + 0.42);
      dots.setMatrixAt(count, stamp.matrix);
      dots.setColorAt(count, dy > rock.radius ? above : dy < -rock.radius ? below : level);
      count++;
    }
    dots.count = count;
    dots.instanceMatrix.needsUpdate = true;
    dots.instanceColor.needsUpdate = true;
    renderer.setRenderTarget(target);
    renderer.render(map, camera);
    renderer.setRenderTarget(null);
    renderer.render(scene, gameCamera);
    // Draw the finished texture into the HUD viewport; preserve the main colour buffer.
    renderer.autoClear = false;
    renderer.setViewport(rect.left, rect.top, rect.width, rect.height);
    renderer.render(display, displayCamera);
    renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
    renderer.autoClear = true;
  }
  return { draw, resize };
}
