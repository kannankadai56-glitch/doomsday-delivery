/** Head-and-shoulders snapshots of the real 3D driver, for lobby rows and voice chips. */
import * as THREE from 'three';
import type { DriverLook } from '../data/CharacterCatalog';
import { buildDriver } from './DriverMeshBuilder';

const cache = new Map<string, string>();
let studio: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera } | undefined;

export function portrait(look: DriverLook): string {
  const key = JSON.stringify(look);
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  try {
    if (!studio) {
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setSize(96, 96);
      const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xfff0d0, 2);
      sun.position.set(2, 3, -4);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x54405a, 1.8), sun);
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
      camera.position.set(0.5, 1.95, -2.5);
      camera.lookAt(0, 1.82, 0);
      studio = { renderer, scene, camera };
    }
    const driver = buildDriver(look, 'stand');
    studio.scene.add(driver.root);
    studio.renderer.render(studio.scene, studio.camera);
    const url = studio.renderer.domElement.toDataURL();
    studio.scene.remove(driver.root);
    driver.dispose();
    cache.set(key, url);
    return url;
  } catch {
    return ''; // no spare WebGL context: the chip shows the name only
  }
}
