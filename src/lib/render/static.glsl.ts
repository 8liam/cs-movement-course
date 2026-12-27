import { FACE_KIND, GLASS, GREY, WATER } from './render.config';
import { MIST_GLSL, vec3 } from './common.glsl';

const kind = (value: number): string => (value + 0.5).toFixed(1);

export const STATIC_VERTEX = /* glsl */ `
attribute vec4 edges;
attribute vec4 lines;
attribute vec4 corners;
attribute float kind;
attribute vec2 ruling;
uniform mat4 uSunMatrix;
varying vec3 vWorld;
varying vec4 vEdges;
varying vec3 vSun;
flat varying vec3 vNormal;
flat varying vec4 vLines;
flat varying vec4 vCorners;
flat varying float vKind;
varying vec2 vRuling;

void main() {
  vWorld = position;
  vNormal = normal;
  vEdges = edges;
  vLines = lines;
  vCorners = corners;
  vKind = kind;
  vRuling = ruling;
  // Off the surface before projecting, so a face never shades itself.
  vSun = (uSunMatrix * vec4(position + normal * 3.0, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

export const STATIC_FRAGMENT = /* glsl */ `
precision highp sampler2DShadow;
uniform sampler2DShadow uSunDepth;
uniform vec2 uSunTexel;
uniform vec3 uSunDirection;
varying vec3 vWorld;
varying vec4 vEdges;
varying vec3 vSun;
flat varying vec3 vNormal;
flat varying vec4 vLines;
flat varying vec4 vCorners;
flat varying float vKind;
varying vec2 vRuling;
${MIST_GLSL}

float sunlight() {
  if (dot(vNormal, uSunDirection) <= 0.0) return 0.0;
  float lit = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      lit += texture(uSunDepth, vec3(vSun.xy + vec2(x, y) * 1.6 * uSunTexel, vSun.z - 0.0006));
    }
  }
  return lit / 9.0;
}

// One line of the given width (in units) at every multiple of the period.
// Never thinner than a pixel, and gone before it turns into noise.
float ruled(float at, float period, float width) {
  float pixel = fwidth(at);
  float drawn = max(width, pixel);
  float away = abs(fract(at / period + 0.5) - 0.5) * period;
  float cover = 1.0 - smoothstep(drawn * 0.5, drawn * 0.5 + pixel, away);
  return cover * min(1.0, width / drawn + 0.35) * (1.0 - smoothstep(0.12, 0.4, pixel / period));
}

float grid(vec2 at, float period, float width) {
  return max(ruled(at.x, period, width), ruled(at.y, period, width));
}

void main() {
  vec3 n = vNormal;
  float sun = max(dot(n, uSunDirection), 0.0) * sunlight();
  float light = 0.6 + 0.12 * n.y + 0.035 * n.x + 0.38 * sun;

  // Corners where faces meet gather shade, like a card model on a table.
  vec4 near = exp(-max(vEdges, 0.0) / 44.0) * vCorners;
  light *= 1.0 - 0.3 * (1.0 - (1.0 - near.x) * (1.0 - near.y) * (1.0 - near.z) * (1.0 - near.w));

  bool flatTop = n.y >= 0.7;
  vec3 side = abs(n.x) > abs(n.z) ? vWorld.zyx : vWorld.xyz;
  float paint = 1.0;
  float marks = 0.0;

  if (vKind < ${kind(FACE_KIND.goal - 1)}) {
    // Walls, floors, blocks and start pads: pale, ruled every 64 units.
    if (flatTop) {
      paint = vKind > ${kind(FACE_KIND.block)} ? 0.86 : 1.0;
      marks = max(0.1 * grid(vWorld.xz, 64.0, 0.8), 0.2 * grid(vWorld.xz, 256.0, 1.6));
    } else {
      paint = vKind < ${kind(FACE_KIND.wall)} ? 1.0 : 0.94;
      marks = max(0.05 * grid(side.xy, 64.0, 0.8), 0.12 * ruled(side.x, 256.0, 1.6));
    }
  } else if (vKind < ${kind(FACE_KIND.goal)}) {
    // Finish pad: dark with pale diagonal stripes.
    paint = 0.27;
    if (flatTop) {
      float stripe = ruled((vWorld.x + vWorld.z) * 0.7071, 64.0, 22.0);
      paint = mix(paint, 0.98, stripe);
    }
  } else if (vKind < ${kind(FACE_KIND.surf)}) {
    // Surf: dark, ruled along the ramp to show its run and across it to show the speed.
    paint = 0.31;
    marks = -max(
      0.4 * ruled(vRuling.x, 64.0, 1.0),
      0.75 * ruled(vRuling.y, 256.0, 3.0)
    );
  } else {
    // Ladder: pale rungs and rails on a dark plate.
    float edge = min(min(vEdges.x, vEdges.y), min(vEdges.z, vEdges.w));
    float rung = n.y > 0.5 ? 0.0 : ruled(vWorld.y + 8.0, 16.0, 4.0);
    paint = mix(0.16, 1.0, max(rung, 1.0 - smoothstep(2.5, 3.0, edge)));
  }

  float value = light * paint;
  value = marks < 0.0 ? mix(value, 0.85, -marks) : value * (1.0 - marks);

  // Drawn edges, about a pixel wide on each side of a corner.
  vec4 pixel = max(fwidth(vEdges), vec4(0.0001));
  vec4 drawn = max(pixel, vec4(0.35));
  vec4 line = (1.0 - smoothstep(drawn * 0.6, drawn * 0.6 + pixel, vEdges)) * vLines;
  float edge = max(max(line.x, line.y), max(line.z, line.w));
  float strength = vKind > ${kind(FACE_KIND.goal)} ? 0.35 : 0.72;
  value = mix(value, ${GREY.ink}, edge * strength);

  float cover = 1.0;
#ifdef GLASS
  // Grey and thin, with lines that say how far away it is.
  float pane = grid(side.xy, 256.0, 2.0);
  value = mix(${GLASS.grey}, 0.2, max(pane, edge));
  // Far panes fade out, or many behind each other would hide the way.
  float away = smoothstep(${GLASS.near}, ${GLASS.far}, distance(cameraPosition, vWorld));
  cover = mix(mix(${GLASS.pane}, ${GLASS.line}, pane), ${GLASS.edge}, edge);
  cover *= mix(1.0, ${GLASS.rest}, away) * (1.0 - mistAmount(vWorld));
#endif
  vec3 color = value * mix(vec3(1.0), ${vec3(WATER.tint)}, uSubmerged);
  color = mix(color, uFog, mistAmount(vWorld));
  gl_FragColor = vec4(color + dither(gl_FragCoord.xy), cover);
}
`;
