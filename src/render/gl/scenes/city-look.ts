// Matières et lumière de la scène Ville (voir `Look` dans shaders.ts). La lumière vient des
// lampadaires, calculés en chaque point d'après leur position régulière, et des phares.
import type { Look } from '../shaders';
import { HEADLIGHTS } from './headlights';

export const CITY_LOOK: Look = {
  light: /* glsl */ `
const vec3 SUN = vec3(0.16, 0.060, 0.070), SKY = vec3(0.050, 0.034, 0.062), HAZE = vec3(0.080, 0.043, 0.056);
const float HAZE_DIST = 900.0;
const vec3 STREET = vec3(0.86, 0.62, 0.38);
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float nearest(float s, float side) { float shift = side < 0.0 ? 16.0 : 0.0; return floor((s - shift) / 32.0 + 0.5) * 32.0 + shift - uS; }
// lampadaires : les deux plus proches de chaque côté, en quinconce tous les 32 m
vec3 streetlights(vec3 p, vec3 n) {
  float sum = 0.0;
  for (int k = 0; k < 2; k++) {
    float side = k == 0 ? 1.0 : -1.0, z = nearest(p.z + uS, side), next = z + (p.z > z ? 32.0 : -32.0);
    vec3 a = vec3(side * 3.3, 9.7, z) - p, b = vec3(side * 3.3, 9.7, next) - p;
    float la = dot(a, a), lb = dot(b, b);
    // la lampe éclaire vers le bas : rien au-dessus d'elle
    sum += max(dot(n, a), 0.0) * max(a.y, 0.0) / (la * la) * 95.0 + max(dot(n, b), 0.0) * max(b.y, 0.0) / (lb * lb) * 95.0;
  }
  return STREET * sum;
}
` + HEADLIGHTS,

  sky: /* glsl */ `
float density(vec2 p) {
  return texture(uNoise, p).b * 0.52 + texture(uNoise, p * 2.7 + 0.21).b * 0.28 + texture(uNoise, p * 6.3 + 0.57).b * 0.20;
}
vec3 skyColor(vec2 q, vec3 dir) {
  float up = max(dir.y, 0.0), s = max(dot(dir, uSun), 0.0), west = pow(s * 0.5 + 0.5, 5.0);
  vec3 sky = mix(vec3(0.0085, 0.0090, 0.0260), vec3(0.052, 0.024, 0.060), exp(-up * 4.0));
  sky = mix(sky, mix(vec3(0.105, 0.052, 0.068), vec3(0.270, 0.105, 0.072), west), exp(-up * 9.0));
  // quelques étoiles, celles qui percent la lueur de la ville
  vec2 sphere = vec2(atan(dir.x, dir.z) + uHeading, asin(clamp(dir.y, -1.0, 1.0))), g = sphere / 0.0349066, id = floor(g);
  float px = uPixel / uCam.x, m = hash(id + 3.0);
  float dist = length((g - id - vec2(hash(id), hash(id + 7.0)) * 0.7 - 0.15) * 0.0349066 * vec2(cos(sphere.y), 1.0)) / px;
  sky += vec3(0.75, 0.80, 1.0) * step(m, 0.20) * (0.12 + 0.6 * pow(hash(id + 5.0), 4.0)) * exp(-dist * dist * 0.8) * smoothstep(0.12, 0.5, up);
  // nuages bas, teintés par en dessous
  float ca = cos(uHeading), sa = sin(uHeading);
  vec2 w = vec2(dir.x * ca + dir.z * sa, dir.z * ca - dir.x * sa) / (up + 0.10), drift = vec2(uTime * 0.0007, 0.0);
  float d0 = density(w * vec2(0.022, 0.046) + 0.13 + drift) + (texture(uNoise, w * 0.0075 + 0.41 + drift).b - 0.5) * 0.5;
  float cloud = smoothstep(0.48, 0.80, d0) * smoothstep(0.03, 0.14, up);
  sky = mix(sky, mix(vec3(0.052, 0.031, 0.054), vec3(0.140, 0.060, 0.062), west) * (0.55 + 1.1 * smoothstep(0.9, 0.5, d0)), cloud * 0.75);
  return sky;
}
`,

  ground: /* glsl */ `
in vec3 vPos; in vec3 vNormal; in float vForest;
void main() {
  float d = length(vPos - vec3(0, uCam.y, 0)), ax = abs(vPos.x);
  vec2 w = vec2(vPos.x, vPos.z + uS);
  vec4 n2 = texture(uNoise, w.yx / 8.0 + 0.3), n3 = texture(uNoise, w / 1.5);
  // rive de béton du tablier, poussière et gravillons ; au-delà, les rues en contrebas
  vec3 albedo = vec3(0.115, 0.112, 0.108) * (0.55 + 0.45 * n2.b + 0.45 * n3.a);
  vec3 n = vec3(0, 1, 0);
  vec3 c = albedo * (SKY + streetlights(vPos, n) + headlights(vPos) * 0.7) * (ax > 5.6 ? 0.25 : 1.0);
  c *= 1.0 - 0.55 * exp(-abs(ax - 5.16) * 7.0);
  color = vec4(encode(haze(c, d)), 1);
}`,

  road: /* glsl */ `
in vec3 vPos;
float band(float x, float a, float b) { float w = fwidth(x) * 0.75 + 0.004; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
void main() {
  float x = vPos.x, ax = abs(x), s = vPos.z + uS, d = length(vPos - vec3(0, uCam.y, 0));
  vec2 w = vec2(x, s);
  vec4 grit = texture(uNoise, w / 2.0), mid = texture(uNoise, w / 4.0 + 0.17), wide = texture(uNoise, vec2(x / 8.0, s / 32.0));
  float near = exp(-d / 22.0);
  vec3 base = vec3(0.031, 0.033, 0.038) * (0.76 + 0.52 * mid.b) * (0.40 + 1.2 * mix(0.5, grit.a, 0.35 + 0.65 * near));
  float lane = min(abs(ax - 1.05), abs(ax - 2.55)), track = exp(-lane * lane / 0.12);
  base *= 1.0 - 0.25 * track;
  // joint de dilatation du viaduc, tous les 32 m
  float joint = abs(mod(s + 12.0, 32.0) - 16.0), jw = fwidth(s);
  base = mix(base, vec3(0.020), (1.0 - smoothstep(0.10, 0.10 + jw + 0.02, joint)) * min(1.0, 0.2 / max(jw, 0.02)));
  float wear = smoothstep(0.10, 0.36, mid.b * 0.55 + grit.a * 0.45);
  float along = mod(s, 12.0), fw = fwidth(s) * 0.75 + 0.01;
  float dash = band(ax, -1.0, 0.075) * smoothstep(-fw, fw, along) * (1.0 - smoothstep(3.0 - fw, 3.0 + fw, along));
  float paint = max(dash, band(ax, 3.50, 3.65)) * wear * 0.94;
  base = mix(base, vec3(0.42, 0.41, 0.39), paint);
  vec2 slope = (grit.rg - 0.5) * 0.45 * near + (mid.rg - 0.5) * 0.10;
  vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
  vec3 c = base * (SKY * 1.2 + streetlights(vPos, n) + headlights(vPos) * (0.62 + paint * (0.9 + d * 0.035)));
  // bitume lustré : chaque lampe s'y étire en une longue traînée vers la voiture
  vec3 v = normalize(vPos - vec3(0, uCam.y, 0)); vec2 r = normalize(v.xz);
  float fres = 0.04 + 0.96 * pow(1.0 - max(-v.y, 0.0), 5.0), polish = (0.30 + 0.70 * track) * (0.35 + 1.1 * wide.b) * (0.55 + 0.9 * grit.b * near + 0.45 * (1.0 - near)) * (1.0 - 0.6 * paint);
  float streak = 0.0;
  for (int k = 0; k < 8; k++) {
    float side = (k & 1) == 0 ? 1.0 : -1.0, z = nearest(vPos.z + uS, side) + 32.0 * float(k >> 1);
    vec3 l = vec3(side * 3.3, 9.7, z) - vPos; float flat_ = length(l.xz);
    float off = (r.x * l.z - r.y * l.x) / max(flat_, 0.5), rise = l.y / max(flat_, 0.5) + v.y / length(v.xz);
    streak += step(0.0, l.z) * exp(-off * off / 0.0022 - rise * rise / 0.10) * (1.0 - smoothstep(60.0, 120.0, l.z));
  }
  c += STREET * streak * fres * polish * 0.75;
  c += vec3(0.150, 0.060, 0.062) * fres * polish * 0.45;
  float a = 1.0 - smoothstep(4.35, 4.70, ax + (mid.b - 0.5) * 0.5);
  color = vec4(encode(haze(c, d)), a);
}`,

  leaf: 'vec4 leaf(vec2 uv, vec3 n, out float thin) { thin = 0.0; return vec4(0); }\n',
  leafLight: 'vec3 leafLight(vec3 albedo, vec3 n, float ao, float sh, float thin) { return albedo; }\n',

  solid: /* glsl */ `
uniform float uKind;
in vec3 vPos; in vec3 vNormal; in vec3 vLocal; flat in float vTag;
float inBox(vec2 p, vec2 c, vec2 h) { vec2 q = abs(p - c) - h; float d = max(q.x, q.y); return clamp(0.5 - d / max(fwidth(d), 1e-4), 0.0, 1.0); }
vec3 facade(vec3 n, float d) {
  float side = abs(n.x) > 0.5 ? 1.0 : 0.0, u = side > 0.5 ? vLocal.z : vLocal.x, v = vLocal.y, kind = uKind - 3.0;
  if (abs(n.y) > 0.5) return vec3(0.020) * (SKY + STREET * 0.03);
  // trois familles : fenêtres percées, bandeaux de bureaux, mur-rideau
  bool office = kind > 0.5 && kind < 1.5, curtain = kind > 3.5;
  vec2 cell = office ? vec2(1.5, 3.6) : curtain ? vec2(1.6, 3.5) : vec2(2.6, 3.1), open = office ? vec2(0.47, 0.27) : curtain ? vec2(0.45, 0.40) : vec2(0.27, 0.25);
  vec2 g = vec2(u, v) / cell, id = floor(g), f = fract(g) - 0.5, w = fwidth(g);
  float seed = vTag + side * 31.0 + sign(n.x + n.z) * 7.0;
  float whole = step(hash(vec2(id.y, seed + 2.0)), office ? 0.38 : curtain ? 0.24 : 0.0), share = whole > 0.5 ? 0.93 : office ? 0.12 : curtain ? 0.20 : 0.32;
  float r = hash(id + seed), on = step(r, share), tone = hash(id + seed + 11.0), power = 0.25 + 0.75 * hash(id + seed + 5.0);
  vec3 tint = office || curtain ? mix(vec3(0.62, 0.80, 1.0), vec3(1.0, 0.86, 0.62), step(0.55, hash(vec2(vTag, 4.0) + (whole > 0.5 ? id.y : tone)))) : tone < 0.66 ? vec3(1.0, 0.62, 0.28) : tone < 0.88 ? vec3(1.0, 0.86, 0.62) : vec3(0.52, 0.72, 1.0);
  // la pièce : plafond clair, rideau tiré à demi derrière certaines fenêtres
  float room = 0.55 + 0.75 * smoothstep(-0.3, 0.3, f.y), curtainEdge = hash(id + seed + 17.0);
  if (!office && !curtain && curtainEdge > 0.55) room *= f.x > curtainEdge - 0.75 ? 0.45 : 1.0;
  float pane = inBox(f, vec2(0), open), far = smoothstep(0.35, 0.9, max(w.x, w.y));
  float mullion = office || curtain ? 1.0 : 1.0 - 0.7 * inBox(f, vec2(0), vec2(0.012, 1.0));
  vec3 wall = (curtain ? vec3(0.030, 0.032, 0.040) : office ? vec3(0.150, 0.145, 0.148) : vec3(0.170, 0.130, 0.112)) * (0.8 + 0.4 * hash(vec2(vTag, 9.0)));
  wall *= 0.78 + 0.44 * texture(uNoise, vec2(u, v) / 12.0).b;
  // lueur des rues, qui monte le long des façades
  vec3 lit = SKY * (0.7 + 0.5 * max(-n.z, 0.0)) + STREET * 0.20 * exp(-max(vPos.y + 9.0, 0.0) / 13.0) + streetlights(vPos, n) * 0.5 + SUN * max(dot(n, uSun), 0.0);
  vec3 v3 = normalize(vec3(0, uCam.y, 0) - vPos), glass = vec3(0.150, 0.062, 0.070) * (0.05 + 0.6 * pow(1.0 - abs(dot(n, v3)), 3.0)) + vec3(0.004, 0.004, 0.006);
  vec3 dark = mix(wall * lit, glass, pane), bright = mix(wall * lit, tint * power * room * mullion * 0.95, pane);
  vec3 c = mix(dark, bright, on);
  // au loin, la trame devient plus fine que le pixel : on en garde la moyenne
  float cover = open.x * open.y * 4.0;
  vec3 mean = mix(wall * lit, glass, cover) + tint * share * cover * 0.42;
  return mix(c, mean, far);
}
void main() {
  vec3 n = normalize(vNormal), albedo, c;
  float d = length(vPos - vec3(0, uCam.y, 0));
  if (uKind > 2.5) {
    color = vec4(encode(haze(facade(n, d), d)), 1); return;
  }
  vec4 grime = texture(uNoise, vec2(vPos.x + vPos.z + uS, vPos.y * 1.5) / 4.0);
  float retro = 0.0;
  if (uKind < 0.5) {
    albedo = vec3(0.30, 0.295, 0.285) * (0.60 + 0.70 * grime.b);
    albedo *= 1.0 - 0.6 * inBox(vec2(abs(abs(vLocal.z) - 2.0), 0.0), vec2(2.0, 0), vec2(0.014, 1.0));     // joints tous les 4 m
    albedo *= mix(0.45, 1.0, smoothstep(0.0, 0.35, vLocal.y + (grime.b - 0.5) * 0.3));
    if (vLocal.y > 0.94) albedo = vec3(0.36);
  } else if (uKind < 1.5) {
    albedo = vec3(0.17, 0.18, 0.19);
    if (n.y < -0.5 && vLocal.y < 9.75 && vLocal.y > 9.0) { color = vec4(encode(vec3(3.0, 2.2, 1.3)), 1); return; }
  } else {
    albedo = vec3(0.20, 0.21, 0.23);
    if (n.z < -0.5 && vLocal.z < -0.3) {
      // panneau vert : liseré, deux lignes de texte stylisées, flèche au-dessus de la voie
      float half_ = sign(vLocal.x); vec2 p = vec2(vLocal.x - half_ * 1.975, vLocal.y - 6.225);
      float rim = 1.0 - inBox(p, vec2(0), vec2(1.65, 0.85));
      float text = max(inBox(p, vec2(-0.55 + 0.1 * half_, 0.36), vec2(0.85 + 0.1 * half_, 0.12)), inBox(p, vec2(-0.75, -0.10), vec2(0.65, 0.12)));
      vec2 q = p - vec2(1.08, -0.02); float tip = abs(q.x) + (q.y + 0.52) * -0.75;
      float arrow = max(inBox(q, vec2(0, 0.14), vec2(0.07, 0.34)), step(-0.50, q.y) * step(q.y, -0.14) * clamp(0.5 - (abs(q.x) - (q.y + 0.50) * 0.75) / max(fwidth(q.x), 1e-4), 0.0, 1.0));
      albedo = mix(vec3(0.012, 0.150, 0.062), vec3(0.72), max(rim, max(text, arrow)));
      retro = 1.0;
    }
  }
  vec3 lamps = headlights(vPos);
  c = albedo * (SKY * (0.7 + 0.3 * n.y) + streetlights(vPos, n) + lamps * (0.25 + 0.75 * max(-n.z, 0.0)) + STREET * 0.035);
  // film réfléchissant des panneaux : visible de très loin dans les phares
  c += retro * albedo * vec3(1.0, 0.95, 0.86) * (0.55 + 0.75 * smoothstep(220.0, 40.0, d));
  color = vec4(encode(haze(c, d)), 1);
}`,
};
