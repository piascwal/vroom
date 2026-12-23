// Matières et lumière de la scène Cartoon (voir `Look` dans shaders.ts). Les couleurs y sont écrites
// telles qu'à l'écran : ombre et lumière sont deux aplats, sans le rendu photographique d'`encode`.
import type { Look } from '../shaders';

export const CARTOON_LOOK: Look = {
  light: /* glsl */ `
const vec3 SUN = vec3(1.0), SKY = vec3(0.5), HAZE = vec3(0.5, 0.7, 0.8);
const float HAZE_DIST = 420.0;
const vec3 INK = vec3(0.105, 0.090, 0.185), AIR = vec3(0.700, 0.905, 0.985);
// la lumière est un peu ramenée vers nous : à contre-jour, tous les aplats seraient dans l'ombre
vec3 key() { return normalize(uSun * vec3(1.35, 1.0, 0.0) + vec3(0, 0.12, -0.62)); }
float cut(float x, float at) { float w = fwidth(x) * 0.8 + 0.002; return smoothstep(at - w, at + w, x); }
vec3 shade(vec3 c) { return c * vec3(0.60, 0.62, 0.86) + vec3(0.0, 0.0, 0.035); }
vec3 toon(vec3 c, vec3 n, float sh) {
  float l = dot(n, key());
  vec3 lit = mix(c, min(c * 1.10 + 0.07, 1.0), cut(l, 0.72));
  return mix(shade(c), lit, cut(l, 0.06) * cut(sh, 0.5));
}
vec3 far(vec3 c, float d) { return mix(c, AIR, 0.80 * (1.0 - exp(-pow(d / HAZE_DIST, 1.5)))); }
// l'inverse d'encode, pour le ciel : le moteur l'applique après skyColor
vec3 undo(vec3 s) {
  s = clamp(s, 0.0, 1.0); vec3 y = min(mix(s / 12.92, pow((s + 0.055) / 1.055, vec3(2.4)), step(0.04045, s)), 0.995);
  vec3 a = 2.43 * y - 2.51, b = 0.59 * y - 0.03;
  return (-b - sqrt(max(b * b - 0.56 * a * y, 0.0))) / (2.0 * a) / 0.72;
}
`,

  sky: /* glsl */ `
// chaîne de collines rondes tout autour de l'horizon : hauteur (tangente de l'angle)
float knolls(float az, float count, float high, float seed) {
  float x = az / 6.2831853 * count, h = 0.0;
  for (float k = -1.0; k < 2.0; k++) {
    float i = mod(floor(x) + k + count, count), r = fract(sin(i * 12.9898 + seed) * 43758.5453), u = (x - floor(x) - k - 0.5) / (0.75 + 0.35 * r);
    h = max(h, high * (0.55 + 0.45 * r) * sqrt(max(1.0 - u * u, 0.0)));
  }
  return h;
}
vec3 skyColor(vec2 q, vec3 dir) {
  float el = q.y / sqrt(1.0 + q.x * q.x), az = atan(q.x) + uHeading;
  vec3 c = mix(vec3(0.800, 0.955, 1.0), vec3(0.340, 0.735, 0.985), smoothstep(0.0, 0.30, el));
  c = mix(c, vec3(0.130, 0.520, 0.930), smoothstep(0.25, 0.95, el));
  // soleil : un disque et des rayons pointus qui tournent doucement
  vec2 m = q - uSun.xy / max(uSun.z, 0.05); float r = length(m), a = atan(m.y, m.x) / 6.2831853 * 14.0 + uTime * 0.10;
  float tip = 1.0 - abs(fract(a) - 0.5) * 2.0, w = fwidth(r) + 0.0005, ahead = step(0.05, uSun.z);
  float disc = smoothstep(0.082 + w, 0.082 - w, r), rays = smoothstep(w, -w, r - (0.098 + 0.062 * tip * (0.75 + 0.25 * mod(floor(a), 2.0)))) * smoothstep(0.098 - w, 0.098 + w, r) * smoothstep(0.12, 0.24, tip);
  c = mix(c, vec3(1.0, 0.985, 0.80), 0.55 * exp(-r * 5.0) * ahead);
  c = mix(c, vec3(1.0, 0.80, 0.16), rays * ahead);
  c = mix(c, mix(vec3(1.0, 0.86, 0.22), vec3(1.0, 0.94, 0.48), smoothstep(0.004, -0.004, length(m - vec2(-0.012, 0.014)) - 0.060)), disc * ahead);
  // collines lointaines, chacune ourlée d'un trait
  float px = uPixel / uCam.x * 1.3;
  float h1 = knolls(az, 34.0, 0.125, 1.7), h2 = knolls(az, 46.0, 0.070, 5.1);
  c = mix(c, vec3(0.500, 0.800, 0.840), smoothstep(px, -px, el - h1));
  c = mix(c, vec3(0.330, 0.620, 0.720), smoothstep(px, 0.0, abs(el - h1) - px * 0.6) * 0.8);
  c = mix(c, vec3(0.560, 0.850, 0.610), smoothstep(px, -px, el - h2));
  c = mix(c, vec3(0.340, 0.660, 0.500), smoothstep(px, 0.0, abs(el - h2) - px * 0.6) * 0.8);
  return undo(c);
}
`,

  ground: /* glsl */ `
in vec3 vPos; in vec3 vNormal; in float vForest;
void main() {
  float d = length(vPos - vec3(0, uCam.y, 0)), ax = abs(vPos.x); vec2 w = vec2(vPos.x, vPos.z + uS);
  vec3 n = normalize(vNormal);
  // deux verts en grandes taches molles, un troisième sur les hauteurs
  float blotch = textureLod(uNoise, w / 64.0, 3.0).b * 0.7 + textureLod(uNoise, w.yx / 48.0 + 0.4, 3.0).b * 0.3;
  vec3 c = mix(vec3(0.440, 0.785, 0.255), vec3(0.530, 0.850, 0.300), cut(blotch, 0.50));
  c = mix(c, vec3(0.640, 0.900, 0.350), cut(vPos.y + (blotch - 0.5) * 8.0, 7.0));
  float l = dot(n, key()), sh = sunlight(vPos, 0.0012);
  c = mix(shade(c) * vec3(0.95, 1.10, 0.90), c, cut(sh, 0.5));
  c = mix(c * vec3(0.80, 0.88, 0.86), c, cut(l, 0.52));
  // liseré plus sombre contre la route
  c = mix(c * 0.80, c, cut(ax + (blotch - 0.5) * 1.2, 5.25));
  color = vec4(far(c, d), 1);
}`,

  road: /* glsl */ `
in vec3 vPos;
float band(float x, float a, float b) { float w = fwidth(x) * 0.75 + 0.004; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
void main() {
  float x = vPos.x, ax = abs(x), s = vPos.z + uS, d = length(vPos - vec3(0, uCam.y, 0));
  float blotch = textureLod(uNoise, vec2(x, s) / 16.0, 2.5).b;
  vec3 c = mix(vec3(0.300, 0.310, 0.430), vec3(0.335, 0.345, 0.470), cut(blotch, 0.52));
  // tirets aux bouts ronds, cernés comme le reste
  float along = mod(s, 12.0) - 2.0, dash = length(vec2(max(abs(along) - 1.85, 0.0), x)), fade = 1.0 - smoothstep(60.0, 160.0, d), w = max(fwidth(x), fwidth(s) * step(1.85, abs(along)) * 0.5) * 0.75 + 0.003;
  c = mix(c, INK, smoothstep(0.19 + w, 0.19 - w, dash) * fade);
  c = mix(c, vec3(1.0, 0.975, 0.880), smoothstep(0.14 + w, 0.14 - w, dash));
  c = mix(c, INK, max(band(ax, 3.62, 3.68), band(ax, 3.96, 4.60)) * (0.35 + 0.65 * fade));
  c = mix(c, vec3(1.0, 0.975, 0.880), band(ax, 3.68, 3.96));
  c = mix(c, vec3(0.930, 0.760, 0.460), band(ax, 4.03, 4.52));
  c = mix(shade(c), c, cut(sunlight(vPos, 0.0012), 0.5));
  float edge = fwidth(ax) * 0.75 + 0.004;
  color = vec4(far(c, d), 1.0 - smoothstep(4.60 - edge, 4.60 + edge, ax));
}`,

  solid: /* glsl */ `
uniform float uKind; uniform vec2 uOutline;
in vec3 vPos; in vec3 vNormal; in vec3 vLocal; flat in float vTag;
float pick(float k) { return fract(vTag * 0.618034 + k); }
vec3 bloom(float r) { return r < 0.25 ? vec3(1.0, 0.985, 0.95) : r < 0.5 ? vec3(1.0, 0.45, 0.62) : r < 0.75 ? vec3(1.0, 0.80, 0.18) : vec3(0.66, 0.48, 0.98); }
void main() {
  vec3 to = vPos - vec3(0, uCam.y, 0), n = normalize(vNormal); float d = length(to), matter = floor(length(vNormal) + 0.5); vec3 v = to / d;
  bool cloud = uKind > 8.5 && uKind < 9.5;
  if (uOutline.x > 0.0) {
    if (dot(n, v) < 0.0) discard;                                        // seul l'envers de la coque dépasse
    color = vec4(far(cloud ? vec3(0.440, 0.640, 0.860) : INK, d), 1); return;
  }
  // l'ombre portée ne marque que les petits objets : sur les houppiers elle cacherait tout l'aplat clair
  vec3 c = vec3(0.5); float sh = uKind < 5.5 ? 1.0 : sunlight(vPos + n * 0.08, 0.0014);
  if (uKind < 4.5) {
    float r = pick(0.0);
    vec3 leaves = uKind > 1.5 && uKind < 2.5 ? mix(vec3(0.120, 0.600, 0.420), vec3(0.200, 0.690, 0.380), step(0.5, r))
      : r < 0.40 ? vec3(0.300, 0.720, 0.250) : r < 0.70 ? vec3(0.200, 0.640, 0.330) : r < 0.88 ? vec3(0.560, 0.800, 0.200) : uKind < 1.5 ? vec3(1.0, 0.560, 0.660) : vec3(0.980, 0.680, 0.200);
    c = matter < 1.5 ? vec3(0.620, 0.400, 0.240) : leaves;
  } else if (uKind < 5.5) {
    c = vec3(1.0, 0.930, 0.800);
    if (matter > 5.5 && matter < 6.5) {
      vec3 p = normalize((vLocal - vec3(0, 0.56, 0)) / vec3(0.46, 0.42, 0.46)); float spot = 1.0;
      // pois : un au sommet, deux couronnes
      spot = min(spot, distance(p, vec3(0, 1, 0)) - 0.10);
      float a = atan(p.z, p.x), k1 = (floor(a / 1.2566) + 0.5) * 1.2566, k2 = (floor(a / 0.8976) + 0.5) * 0.8976;
      spot = min(spot, distance(p, vec3(cos(k1) * 0.66, 0.75, sin(k1) * 0.66)) - 0.17);
      spot = min(spot, distance(p, vec3(cos(k2) * 0.95, 0.30, sin(k2) * 0.95)) - 0.13);
      vec3 cap = pick(0.3) < 0.6 ? vec3(0.940, 0.230, 0.220) : pick(0.3) < 0.8 ? vec3(0.980, 0.560, 0.160) : vec3(0.560, 0.360, 0.900);
      c = vLocal.y < 0.545 ? vec3(0.960, 0.840, 0.680) : mix(vec3(1.0, 0.975, 0.920), cap, cut(spot, 0.06));
    }
  } else if (uKind < 7.5) {
    c = matter < 3.5 ? vec3(0.250, 0.660, 0.230) : matter < 4.5 ? bloom(pick(0.1)) : pick(0.1) > 0.5 && pick(0.1) < 0.75 ? vec3(0.920, 0.440, 0.140) : vec3(1.0, 0.800, 0.160);
  } else if (uKind < 8.5) c = vec3(0.720, 0.735, 0.820);
  else if (cloud) {
    c = mix(vec3(0.790, 0.885, 0.985), vec3(1.0), cut(vLocal.y - 0.025 * sin(vLocal.x * 9.0 + vTag), 0.055));     // dessous à peine teinté
    color = vec4(mix(c, AIR, 0.35 * smoothstep(150.0, 640.0, d)), 1); return;
  } else {
    float a = atan(vLocal.z, vLocal.x) / 6.2831853 * 12.0, r = pick(0.2);
    vec3 one = r < 0.34 ? vec3(0.950, 0.270, 0.270) : r < 0.67 ? vec3(0.180, 0.560, 0.930) : vec3(0.620, 0.360, 0.880), two = r < 0.34 ? vec3(1.0, 0.850, 0.300) : r < 0.67 ? vec3(1.0, 0.960, 0.880) : vec3(1.0, 0.620, 0.280);
    c = vLocal.y < 0.12 ? vec3(0.760, 0.500, 0.260) : mix(one, two, step(1.0, mod(a + 12.0, 2.0)));
    sh = 1.0;
  }
  color = vec4(far(toon(c, n, sh), d), 1);
}`,
};
