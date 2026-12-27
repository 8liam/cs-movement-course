/** A colour from the config as a shader writes it. */
export function vec3(color: readonly [red: number, green: number, blue: number]): string {
  return `vec3(${color.map((part) => part.toFixed(3)).join(', ')})`;
}

/** Shared by every surface: the mist, the height fade over pits and the light under water. */
export const MIST_GLSL = /* glsl */ `
uniform vec2 uMist;        // top, bottom
uniform vec3 uMistFall;    // how much it sinks per unit of x and z, and at the world's middle
uniform float uSubmerged;  // 0 or 1
uniform float uFogDensity;
uniform vec3 uFog;

float mistAmount(vec3 world) {
  float reach = distance(world, cameraPosition) * uFogDensity;
  float far = 1.0 - exp(-reach * reach);
  float height = world.y + dot(uMistFall, vec3(world.xz, 1.0));
  float below = 1.0 - smoothstep(uMist.y, uMist.x, height);
  return max(far, below * (1.0 - uSubmerged));
}

// Half a grey step of noise. Slow gradients in pure grey show bands without it.
float dither(vec2 pixel) {
  return (fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
}
`;
