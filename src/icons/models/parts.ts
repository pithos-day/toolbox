import { BoxGeometry, type BufferGeometry, Mesh, PerspectiveCamera, type Texture } from 'three';
import { picoMaterial } from '../pico-material';

export function solid(geometry: BufferGeometry, color: number, map?: Texture): Mesh {
  return new Mesh(geometry, picoMaterial(map ? { color, map } : { color }));
}

export function box(
  size: [number, number, number],
  color: number,
  position: [number, number, number] = [0, 0, 0],
): Mesh {
  const mesh = solid(new BoxGeometry(...size), color);
  mesh.position.set(...position);
  return mesh;
}

export function iconCamera(
  position: [number, number, number],
  target: [number, number, number],
  fov = 30,
): PerspectiveCamera {
  const camera = new PerspectiveCamera(fov, 1, 0.1, 50);
  camera.position.set(...position);
  camera.lookAt(...target);
  return camera;
}
