import { type Color, ShaderMaterial, type Texture, Vector3 } from 'three';

/**
 * picoCAD 風のフラットシェーディング。
 * 光源はカメラに対して固定し、面の法線は画面上の微分から求める。
 * 色は sRGB の値のまま計算し、あとで palette.ts の減色に通す。
 */
const vertexShader = /* glsl */ `
varying vec3 vViewPosition;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vViewPosition = -mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
}
`;

const fragmentShader = /* glsl */ `
uniform vec3 color;
#ifdef USE_PICO_MAP
uniform sampler2D map;
#endif
varying vec3 vViewPosition;
varying vec2 vUv;

const vec3 LIGHT = normalize(vec3(-0.45, 0.8, 0.55));

void main() {
  vec3 normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
  float diffuse = max(dot(normal, LIGHT), 0.0);
  float shade = 0.55 + 0.6 * diffuse;
  vec3 albedo = color;
#ifdef USE_PICO_MAP
  albedo *= texture2D(map, vUv).rgb;
  // テクスチャを貼った面は、形が模様に埋もれないよう縁を暗くする
  vec2 border = min(vUv, 1.0 - vUv);
  if (min(border.x, border.y) < 0.07) albedo *= 0.35;
#endif
  gl_FragColor = vec4(min(albedo * shade, vec3(1.0)), 1.0);
}
`;

interface PicoMaterialOptions {
  /** 0xRRGGBB（sRGB） */
  color: number;
  map?: Texture;
}

function hexToVector(hex: number): Vector3 {
  return new Vector3(((hex >> 16) & 0xff) / 255, ((hex >> 8) & 0xff) / 255, (hex & 0xff) / 255);
}

export function picoMaterial({ color, map }: PicoMaterialOptions): ShaderMaterial {
  const uniforms: Record<string, { value: Vector3 | Color | Texture }> = {
    color: { value: hexToVector(color) },
  };
  if (map) {
    uniforms.map = { value: map };
  }
  return new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    defines: map ? { USE_PICO_MAP: '' } : {},
  });
}
