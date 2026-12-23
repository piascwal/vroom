// Matières et lumière de la scène Pixel World (voir `Look` dans shaders.ts). Chaque bloc d'un
// mètre porte seize carreaux par côté, tirés au sort dans quelques teintes franches ; aucune
// texture lissée. Au loin, quand un carreau devient plus petit qu'un pixel, on garde sa moyenne.
import type { Look } from '../shaders';

export const PIXEL_LOOK: Look = {
  light: /* glsl */ `
const vec3 SUN = vec3(2.55, 2.32, 1.86), SKY = vec3(0.56, 0.66, 0.84), HAZE = vec3(0.36, 0.66, 1.16);
const float HAZE_DIST = 760.0;
float hash(vec2 p) { p = mod(p, 1024.0); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// tirage par carreau, ramené à trois paliers ; uv en mètres
float texel(vec2 uv, float seed) {
  vec2 g = uv * 16.0; float fw = max(fwidth(g.x), fwidth(g.y));
  float fine = floor(hash(floor(g) + seed) * 4.0) / 3.0, coarse = hash(floor(uv) + seed * 3.0);
  return mix(fine, 0.5, smoothstep(0.45, 1.1, fw)) * 0.8 + mix(coarse, 0.5, smoothstep(0.5, 1.2, fw / 16.0)) * 0.2;
}
`,

  sky: /* glsl */ `
bool cloudy(vec2 id) {
  float broad = textureLod(uNoise, (floor(id / 3.0) + 0.5) * 3.0 / 64.0, 0.0).b, r = hash(id + 5.0);
  return broad + (r - 0.5) * 0.16 > 0.665;
}
vec3 skyColor(vec2 q, vec3 dir) {
  float up = max(dir.y, 0.0), band = floor(up * 44.0) / 44.0;             // paliers francs, comme en pixel art
  vec3 sky = mix(vec3(0.36, 0.66, 1.16), vec3(0.055, 0.22, 0.84), 1.0 - exp(-band * 4.2));
  // soleil carré, sa lueur aussi ; dessiné plus bas que la lumière, pour rester dans le cadre
  vec3 s = normalize(vec3(uSun.x, uSun.y * 0.215, uSun.z)), side = normalize(cross(vec3(0, 1, 0), s)), top = cross(s, side);
  if (dot(dir, s) > 0.0) {
    vec2 m = abs(vec2(dot(dir, side), dot(dir, top))); float edge = max(m.x, m.y), px = uPixel / uCam.x;
    float glow = floor(clamp(1.0 - (edge - 0.045) / 0.075, 0.0, 1.0) * 4.0) / 4.0;
    sky += vec3(0.60, 0.50, 0.26) * glow * 0.42;
    sky = mix(sky, edge < 0.034 ? vec3(3.2, 3.0, 2.2) : vec3(2.6, 2.15, 0.95), 1.0 - smoothstep(0.045 - px, 0.045, edge));
  }
  // nuages : une couche de grands blocs, qu'on traverse case par case
  vec3 r = normalize(vec3(q.x - uView.z / uCam.x, q.y, 1.0));
  if (r.y > 0.012) {
    const float LOW = 92.0, THICK = 7.0, CELL = 16.0;
    vec2 at = r.xz / r.y * LOW + vec2(0.0, uS) + vec2(uTime * 1.2, 0.0), way = r.xz / r.y, id = floor(at / CELL);
    float far = length(r.xz / r.y * LOW), climb = 0.0; vec3 tint = vec3(0); bool hit = cloudy(id);
    if (hit) tint = vec3(0.86, 0.95, 1.10);
    vec2 sgn = sign(way), inv = 1.0 / max(abs(way), vec2(1e-4)), next = ((id + max(sgn, 0.0)) * CELL - at) * sgn * inv;
    for (int i = 0; i < 7 && !hit; i++) {
      bool x = next.x < next.y; climb = x ? next.x : next.y;
      if (climb > THICK) break;
      if (x) { id.x += sgn.x; next.x += CELL * inv.x; } else { id.y += sgn.y; next.y += CELL * inv.y; }
      if (cloudy(id)) { hit = true; tint = x ? vec3(1.10, 1.18, 1.28) : vec3(0.98, 1.07, 1.20); }
    }
    if (hit) sky = mix(sky, tint * 1.7, 0.92 * smoothstep(2600.0, 700.0, far));
  }
  // collines de blocs à l'horizon, sur deux rangs
  float az = atan(dir.x, dir.z) + uHeading, el = atan(dir.y, length(dir.xz));
  for (int k = 0; k < 2; k++) {
    float cell = k == 0 ? 0.0130900 : 0.0218166, i = floor(az / cell), w = k == 0 ? 0.020 : 0.031;   // 480 puis 288 marches par tour
    float n = float(k == 0 ? 480 : 288), wave = textureLod(uNoise, vec2((mod(i, n) + 0.5) / n * 3.0, 0.31 + 0.4 * float(k)), 0.0).b;
    float h = floor((k == 0 ? wave * 0.150 - 0.020 : wave * 0.115 - 0.030) / w * 3.0) * w / 3.0;
    if (el < h) {
      float leaf = floor(hash(vec2(mod(i, n), floor(el / w * 3.0) + 40.0 * float(k))) * 3.0) / 2.0;
      vec3 c = mix(vec3(0.050, 0.150, 0.030), vec3(0.085, 0.215, 0.045), leaf);
      sky = mix(c * 1.5, HAZE, k == 0 ? 0.72 : 0.56);
    }
  }
  return mix(sky, HAZE, exp(-max(el, 0.0) * 90.0) * 0.5);
}
`,

  road: /* glsl */ `
in vec3 vPos;
void main() {
  float x = vPos.x, ax = abs(x), s = vPos.z + uS, d = length(vPos - vec3(0, uCam.y, 0));
  if (ax > 4.0) discard;
  vec2 w = vec2(x + 8.0, s), slab = floor(w / 2.0), in_ = fract(w / 2.0) * 32.0; float fw = max(fwidth(w.x), fwidth(w.y)) * 16.0;
  float t = texel(w, 1.0), tone = mod(slab.x + slab.y, 2.0);
  vec3 c = vec3(0.052, 0.054, 0.060) * (0.84 + 0.28 * t) * (1.0 + 0.16 * tone);
  // joint d'un carreau entre les dalles de deux mètres
  float joint = step(min(min(in_.x, in_.y), 32.0 - max(in_.x, in_.y)), 1.0);
  c *= 1.0 - 0.30 * joint * (1.0 - smoothstep(0.5, 1.5, fw));
  c *= 1.0 - 0.26 * step(0.86, hash(slab + 9.0));
  float along = mod(s, 12.0), px = fwidth(x);
  float dash = (1.0 - smoothstep(0.125 - px * 0.5, 0.125 + px * 0.5, ax)) * step(along, 3.0), rim = smoothstep(3.75 - px * 0.5, 3.75 + px * 0.5, ax);
  c = mix(c, vec3(0.62, 0.62, 0.60) * (0.80 + 0.25 * t), max(dash, rim * 0.62));
  float sh = sunlight(vPos, 0.0012);
  c *= SUN * uSun.y * sh + SKY * 0.62;
  color = vec4(encode(haze(c, d)), 1);
}`,

  solid: /* glsl */ `
uniform float uKind;
in vec3 vPos; in vec3 vNormal; in vec3 vLocal; flat in float vTag;
vec3 pick(vec3 a, vec3 b, float t) { return mix(a, b, t); }
void main() {
  float mat = floor(length(vNormal) + 0.5) - 1.0; vec3 n = normalize(vNormal);
  // l'axe de la face est lu avant rotation : la dérivée de vLocal s'annule le long de la normale
  vec3 fx = abs(dFdx(vLocal)) + abs(dFdy(vLocal)); float d = length(vPos - vec3(0, uCam.y, 0));
  bool flat_ = abs(n.y) > 0.5; vec2 uv = flat_ ? vLocal.xz : vec2(fx.x > fx.z ? vLocal.x : vLocal.z, vLocal.y);
  uv += 64.0; vec3 c; float ao = 1.0;
  if (uKind < -0.5) {
    // terrain : herbe dessus, terre sur les flancs avec une frange d'herbe
    vec2 at = vec2(vLocal.x + 512.0, vLocal.z + vTag * 64.0);
    float t = texel(flat_ ? at : uv + vec2(vTag * 7.0, 0.0), 2.0), meadow = textureLod(uNoise, floor(at / 4.0) * 4.0 / 128.0, 0.0).b;
    vec3 grass = pick(vec3(0.064, 0.150, 0.026), vec3(0.120, 0.255, 0.046), t) * mix(vec3(0.82, 0.90, 0.9), vec3(1.25, 1.08, 0.9), floor(meadow * 5.0) / 4.0);
    if (flat_) c = grass;
    else {
      float down = 1.0 - fract(vLocal.y - 0.001), fringe = (3.0 + floor(hash(vec2(floor(uv.x * 16.0), 3.0)) * 3.0)) / 16.0;
      c = pick(vec3(0.150, 0.078, 0.036), vec3(0.250, 0.142, 0.070), t);
      // seul le bloc du dessus porte l'herbe ; ceux du dessous sont de terre
      if (down < fringe) c = grass * 0.92;
    }
  } else {
    float t = texel(uv, vTag);
    if (mat < 0.5) {
      if (uKind < 2.5) c = flat_ ? vec3(0.27, 0.17, 0.085) : pick(vec3(0.085, 0.050, 0.024), vec3(0.190, 0.118, 0.058), mix(floor(hash(vec2(floor(uv.x * 16.0), vTag)) * 3.0) / 2.0, t, 0.4));   // écorce
      else if (uKind < 7.5) c = pick(vec3(0.200, 0.112, 0.045), vec3(0.330, 0.200, 0.090), mix(t, floor(hash(vec2(floor(uv.y * 16.0), vTag)) * 3.0) / 2.0, 0.6));   // planches
      else {
        // pierres : des moellons cernés de joints sombres
        vec2 g = floor(uv * 16.0); float row = floor(g.y / 4.0), stone = hash(vec2(floor((g.x + mod(row, 2.0) * 3.0) / 6.0), row) + vTag), fw = fwidth(uv.x) * 16.0;
        float gap = max(step(mod(g.y, 4.0), 0.5), step(mod(g.x + mod(row, 2.0) * 3.0, 6.0), 0.5));
        c = vec3(0.215, 0.215, 0.225) * (0.62 + 0.45 * floor(stone * 4.0) / 3.0 + 0.18 * t) * (1.0 - 0.5 * gap * (1.0 - smoothstep(0.5, 1.5, fw)));
      }
    } else if (mat < 1.5) {
      // feuilles : des creux sombres entre les carreaux, tant qu'on les distingue
      vec2 g = uv * 16.0; float fw = max(fwidth(g.x), fwidth(g.y)), r = hash(floor(g) + vTag);
      float hole = step(r, 0.17) * (1.0 - smoothstep(0.45, 1.1, fw));
      c = (1.0 - 0.62 * hole) * pick(vec3(0.032, 0.115, 0.016), vec3(0.090, 0.260, 0.034), t) * mix(vec3(0.85, 0.95, 1.0), vec3(1.30, 1.10, 0.8), floor(fract(vTag * 0.37) * 4.0) / 3.0);
      ao = 0.80;
    } else {
      float person = fract(vTag * 0.618);
      vec3 shirt = person < 0.2 ? vec3(0.48, 0.055, 0.042) : person < 0.4 ? vec3(0.048, 0.205, 0.062) : person < 0.6 ? vec3(0.044, 0.112, 0.36) : person < 0.8 ? vec3(0.34, 0.145, 0.026) : vec3(0.160, 0.068, 0.28);
      c = mat < 2.5 ? vec3(0.74, 0.74, 0.70) : mat < 3.5 ? vec3(0.036, 0.030, 0.026) : mat < 4.5 ? vec3(0.66, 0.36, 0.35) : mat < 5.5 ? vec3(0.74, 0.68, 0.50)
        : mat < 6.5 ? vec3(0.84, 0.36, 0.41) : mat < 7.5 ? vec3(0.62, 0.20, 0.25) : mat < 8.5 ? vec3(0.018) : mat < 9.5 ? (person < 0.5 ? vec3(0.56, 0.32, 0.18) : vec3(0.25, 0.122, 0.056))
        : mat < 10.5 ? (person < 0.35 ? vec3(0.022, 0.014, 0.009) : person < 0.7 ? vec3(0.070, 0.036, 0.017) : vec3(0.200, 0.105, 0.029)) : mat < 11.5 ? shirt : mat < 12.5 ? shirt * 0.72 : vec3(0.040, 0.058, 0.108);
      c *= 0.84 + 0.30 * t;
      if (mat > 13.5) { color = vec4(encode(mix(vec3(2.6, 1.0, 0.16), vec3(3.2, 2.3, 0.9), t)), 1); return; }
    }
  }
  // lumière de jeu de blocs : une teinte par orientation, et les ombres portées
  float face = n.y > 0.5 ? 1.0 : n.y < -0.5 ? 0.45 : 0.74 + 0.12 * abs(n.x);
  float sh = sunlight(vPos + n * 0.06, 0.0010);
  c *= (SUN * max(dot(n, uSun), 0.0) * sh + SKY * face * 0.72 + vec3(0.10, 0.12, 0.05) * (1.0 - n.y) * 0.8) * ao;
  color = vec4(encode(haze(c, d)), 1);
}`,
};
