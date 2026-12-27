import { ACCENT, GREY, WATER } from './render.config';
import { MIST_GLSL, vec3 } from './common.glsl';

export const WATER_VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
  vWorld = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

export const WATER_FRAGMENT = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
${MIST_GLSL}

float swell(vec2 at) {
  return sin(at.x * 0.021 + uTime * 0.7) + sin(at.y * 0.027 - uTime * 0.55)
    + sin((at.x + at.y) * 0.016 + uTime * 0.9) + sin((at.x - at.y) * 0.037 - uTime * 1.1) * 0.5;
}

void main() {
  vec3 side = abs(normalize(cross(dFdx(vWorld), dFdy(vWorld))));
  float height = swell(side.y > 0.5 ? vWorld.xz : vec2(vWorld.x + vWorld.z, vWorld.y)) * 1.6;
  float pixel = fwidth(height);
  // Contour lines of a slow swell, like depth lines on a chart.
  float away = abs(fract(height) - 0.5);
  float line = (1.0 - smoothstep(0.03, 0.03 + pixel * 1.5, away)) * (1.0 - smoothstep(0.15, 0.6, pixel));
  vec3 view = normalize(cameraPosition - vWorld);
  float glance = pow(1.0 - abs(dot(view, side)), 4.0);
  vec3 color = mix(${vec3(WATER.deep)}, ${vec3(WATER.flat)}, glance * (1.0 - uSubmerged));
  color = mix(color, ${vec3(WATER.line)}, line * 0.45);
  float alpha = mix(0.66, 0.92, glance);
  color = mix(color, uFog, mistAmount(vWorld));
  gl_FragColor = vec4(color + dither(gl_FragCoord.xy), alpha);
}
`;

export const LABEL_VERTEX = /* glsl */ `
attribute float grey;
varying vec2 vUv;
varying vec3 vWorld;
flat varying float vGrey;
void main() {
  vUv = uv;
  vWorld = position;
  vGrey = grey;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

export const LABEL_FRAGMENT = /* glsl */ `
uniform sampler2D uAtlas;
varying vec2 vUv;
varying vec3 vWorld;
flat varying float vGrey;
${MIST_GLSL}
void main() {
  float cover = texture2D(uAtlas, vUv).r;
  if (cover < 0.02) discard;
  gl_FragColor = vec4(mix(vec3(vGrey), uFog, mistAmount(vWorld)), cover * 0.9);
}
`;

export const SKY_VERTEX = /* glsl */ `
varying vec3 vRay;
void main() {
  vRay = position;
  // The view turns the dome but never moves it, and it sits at the far end of the depth range.
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
}
`;

export const SKY_FRAGMENT = /* glsl */ `
varying vec3 vRay;
${MIST_GLSL}
void main() {
  float height = clamp(normalize(vRay).y, 0.0, 1.0);
  float value = mix(${GREY.horizon}, ${GREY.zenith}, pow(height, 0.7));
  gl_FragColor = vec4(mix(vec3(value), uFog, uSubmerged) + dither(gl_FragCoord.xy), 1.0);
}
`;

/** The light in a gate: rings that run into it, brighter toward its frame. */
export const GATE_VERTEX = /* glsl */ `
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vUv = uv;
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`;

export const GATE_FRAGMENT = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
varying vec2 vUv;
${MIST_GLSL}
void main() {
  vec2 middle = abs(vUv * 2.0 - 1.0);
  float away = max(middle.x, middle.y);
  float ring = pow(0.5 + 0.5 * sin(away * 22.0 + uTime * 5.0), 6.0);
  float light = 0.12 + 0.5 * pow(away, 6.0) + 0.35 * ring * away;
  gl_FragColor = vec4(${vec3(ACCENT)}, light * (1.0 - mistAmount(vWorld)));
}
`;

/** Another player: faint sides with a clear edge. */
export const GHOST_FRAGMENT = /* glsl */ `
varying vec3 vWorld;
varying vec2 vUv;
${MIST_GLSL}
void main() {
  vec2 middle = abs(vUv * 2.0 - 1.0);
  float edge = smoothstep(0.86, 0.94, max(middle.x, middle.y));
  gl_FragColor = vec4(${vec3(ACCENT)}, mix(0.2, 0.7, edge) * (1.0 - mistAmount(vWorld)));
}
`;

export const PORTAL_VERTEX = /* glsl */ `
attribute vec4 cell;
varying vec2 vUv;
varying vec3 vWorld;
flat varying vec4 vCell;
void main() {
  vUv = uv;
  vCell = cell;
  vWorld = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

export const PORTAL_FRAGMENT = /* glsl */ `
uniform sampler2D uPictures;
uniform float uTime;
varying vec2 vUv;
varying vec3 vWorld;
flat varying vec4 vCell;
${MIST_GLSL}
void main() {
  vec2 middle = vUv * 2.0 - 1.0;
  // Distance to the frame: round corners, 0 on the edge and 1 in the middle.
  vec2 corner = max(abs(middle) - 0.8, 0.0) / 0.2;
  float inside = min(1.0 - max(abs(middle.x), abs(middle.y)), 0.2 * (1.0 - length(corner)));
  // Rings run in from the frame and bend the picture a little, like glass that is not quite still.
  float ring = sin(length(middle) * 14.0 + uTime * 2.4);
  vec2 bent = clamp(vUv - middle * (0.05 + 0.006 * ring), 0.01, 0.99);
  vec3 picture = texture2D(uPictures, vCell.xy + vec2(bent.x, 1.0 - bent.y) * vCell.zw).rgb;
  vec3 blue = ${vec3(ACCENT)};
  float glow = exp(-max(inside, 0.0) * 9.0);
  vec3 color = mix(picture, blue, 0.12 + 0.6 * glow) + (0.01 + 0.04 * glow) * ring;
  color = mix(color, vec3(1.0), 1.0 - smoothstep(0.012, 0.03, inside));
  gl_FragColor = vec4(mix(color, uFog, mistAmount(vWorld)), 1.0);
}
`;
