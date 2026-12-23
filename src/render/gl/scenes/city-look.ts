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

  solid: /* glsl */ `
uniform float uKind;
in vec3 vPos; in vec3 vNormal; in vec3 vLocal; flat in float vTag;
float inBox(vec2 p, vec2 c, vec2 h) { vec2 q = abs(p - c) - h; float d = max(q.x, q.y); return clamp(0.5 - d / max(fwidth(d), 1e-4), 0.0, 1.0); }
// Même chose dans une case répétée : la finesse vient de la trame continue, car celle de fract saute aux bords.
float inCell(vec2 p, vec2 w, vec2 c, vec2 h) { vec2 q = clamp(0.5 - (abs(p - c) - h) / max(w, vec2(1e-4)), 0.0, 1.0); return q.x * q.y; }
// Une pièce derrière la vitre : on suit le regard jusqu'au mur, au plafond ou au sol qu'il touche.
// p : entrée dans la pièce (m, depuis son coin bas), ray : regard (le long du mur, haut, profondeur)
vec3 room(vec2 p, vec3 ray, vec3 size, float r1, float r2, bool office) {
  vec3 at = vec3(p, 0.0), t = (mix(vec3(0), size, step(0.0, ray)) - at) / (ray + sign(ray + 1e-6) * 1e-5);
  float near = min(t.x, min(t.y, t.z)); vec3 h = at + ray * near;
  vec3 paint = office ? vec3(0.80, 0.82, 0.84) : r1 < 0.35 ? vec3(0.86, 0.74, 0.58) : r1 < 0.6 ? vec3(0.62, 0.70, 0.66) : r1 < 0.8 ? vec3(0.82, 0.60, 0.50) : vec3(0.84, 0.82, 0.78), c = paint;
  if (near == t.y) c = ray.y > 0.0 ? vec3(0.95) : office ? vec3(0.24, 0.27, 0.32) : vec3(0.42, 0.26, 0.15);
  else if (near == t.z) {
    // mur du fond : porte, tableau ou étagère, selon la pièce
    vec2 q = h.xy - vec2(size.x * (0.25 + 0.5 * r2), 0.0);
    if (r1 > 0.45) c = mix(c, vec3(0.30, 0.18, 0.11), step(abs(q.x), 0.42) * step(q.y, 2.1));
    else c = mix(c, mix(vec3(0.20, 0.30, 0.42), vec3(0.62, 0.30, 0.18), r2), step(abs(q.x), 0.55) * step(abs(q.y - 1.65), 0.38));
  }
  // meubles bas, en silhouette à mi-profondeur
  float mid = size.z * (0.35 + 0.3 * r2) / max(ray.z, 0.05); vec2 m = p + ray.xy * mid;
  if (mid < near && m.y < (office ? 0.95 : 0.55 + 0.6 * r1) && abs(m.x - size.x * (0.3 + 0.4 * r1)) < size.x * 0.28) { c = vec3(0.10, 0.085, 0.075); h = vec3(m, ray.z * mid); }
  vec3 bulb = vec3(size.x * 0.5, size.y - 0.35, size.z * 0.45), to = bulb - h; float glow = 1.5 / (0.8 + dot(to, to) * 0.45);
  if (near == t.y && ray.y > 0.0) glow = office ? 0.55 + 2.2 * step(abs(fract(h.x / 1.2) - 0.5), 0.12) * step(0.5, h.z) : 0.45 + 2.6 * exp(-dot(to.xz, to.xz) * 9.0);
  return c * glow;
}
vec3 brick(vec2 p, vec3 tone, float px) {
  float row = floor(p.y / 0.085); vec2 b = vec2(p.x / 0.25 + 0.5 * mod(row, 2.0), p.y / 0.085), f = abs(fract(b) - 0.5);
  float joint = max(smoothstep(0.44, 0.49, f.x), smoothstep(0.36, 0.46, f.y)), seen = 1.0 - smoothstep(0.010, 0.032, px);
  return tone * mix(1.0, (0.72 + 0.56 * hash(vec2(floor(b.x), row))), seen) * mix(1.0, 0.6, 0.18 + (joint - 0.18) * seen);
}
vec3 facade(vec3 n, float d) {
  bool across = abs(n.x) > 0.5; float u = across ? vLocal.z : vLocal.x, v = vLocal.y, kind = uKind - 3.0;
  if (abs(n.y) > 0.5) return vec3(0.045) * (0.6 + 0.8 * texture(uNoise, vLocal.xz / 9.0).b) * (SKY + STREET * 0.05);
  bool office = kind > 0.5 && kind < 1.5, curtain = kind > 3.5, stone = kind > 1.5 && kind < 2.5, flats = kind < 0.5;
  // mêmes trames que BAY et FLOOR dans buildings.ts
  vec2 cell = office ? vec2(1.5, 3.6) : curtain ? vec2(1.6, 3.5) : vec2(2.6, 3.1), open = office ? vec2(0.47, 0.30) : curtain ? vec2(0.47, 0.41) : stone ? vec2(0.24, 0.31) : vec2(0.27, 0.28);
  vec2 g = vec2(u, v) / cell, id = floor(g), f = fract(g) - 0.5, w = fwidth(g);
  float seed = vTag + (across ? 31.0 : 0.0) + sign(n.x + n.z) * 7.0, far = smoothstep(0.35, 0.9, max(w.x, w.y)), px = fwidth(u) + fwidth(v);
  // bureaux : une pièce court sur trois travées, et des étages entiers restent allumés
  float whole = step(hash(vec2(id.y, seed + 2.0)), office ? 0.34 : curtain ? 0.20 : 0.0), share = whole > 0.5 ? 0.90 : office ? 0.14 : curtain ? 0.18 : 0.34;
  float span = office || curtain ? 3.0 : 1.0; vec2 unit = vec2(floor(id.x / span), id.y);
  float r = hash(unit + seed), on = step(r, share), tone = hash(unit + seed + 11.0), power = 0.30 + 0.70 * hash(unit + seed + 5.0), drape = hash(id + seed + 17.0);
  vec3 tint = office || curtain ? mix(vec3(0.66, 0.84, 1.0), vec3(1.0, 0.84, 0.60), step(0.55, hash(vec2(vTag, 4.0 + (whole > 0.5 ? id.y : tone * 9.0))))) : tone < 0.70 ? vec3(1.0, 0.64, 0.32) : tone < 0.92 ? vec3(1.0, 0.84, 0.60) : vec3(0.48, 0.66, 1.0);
  vec3 eye = normalize(vPos - vec3(0, uCam.y, 0));
  // sens du mur à l'écran : l'immeuble peut avoir fait un demi-tour
  float world = across ? vPos.z : vPos.x, turn = sign(dFdx(u) * dFdx(world) + dFdy(u) * dFdy(world));
  vec3 ray = vec3((across ? eye.z : eye.x) * turn, eye.y, max(-dot(eye, n), 0.03));
  // --- murs
  float dye = hash(vec2(vTag, 9.0)); vec2 p = vec2(u, v); vec3 wall;
  if (office) wall = vec3(0.250, 0.245, 0.240) * (0.75 + 0.35 * dye);
  else if (curtain) wall = vec3(0.045, 0.050, 0.062);
  else if (stone) {
    float row = floor(v / 0.62); vec2 b = abs(fract(vec2(u / 1.3 + 0.5 * mod(row, 2.0), v / 0.62)) - 0.5) * vec2(1.3, 0.62);
    wall = vec3(0.400, 0.355, 0.300) * (0.82 + 0.30 * dye) * (1.0 - 0.45 * max(smoothstep(0.632, 0.645, b.x), smoothstep(0.292, 0.305, b.y)) * (1.0 - smoothstep(0.03, 0.12, px)));
  } else wall = brick(p, dye < 0.35 ? vec3(0.275, 0.125, 0.088) : dye < 0.6 ? vec3(0.255, 0.165, 0.110) : dye < 0.8 ? vec3(0.360, 0.270, 0.190) : vec3(0.210, 0.110, 0.095), px);
  float grime = texture(uNoise, p / 12.0).b, streaks = texture(uNoise, vec2(u / 2.0, v / 26.0)).b;
  wall *= (0.70 + 0.60 * grime) * (0.80 + 0.40 * streaks);
  // --- encadrement : linteau et appui clairs, et l'ombre de l'embrasure
  float pane = inCell(f, w, vec2(0), open), sill = 0.0;
  if (!office && !curtain) {
    vec2 e = open + vec2(0.045, 0.030); sill = max(inCell(f, w, vec2(0, -open.y - 0.025), vec2(e.x + 0.02, 0.022)), inCell(f, w, vec2(0, open.y + 0.040), vec2(e.x, 0.040)));
    wall = mix(wall, vec3(0.42, 0.39, 0.35) * (0.7 + 0.5 * grime), sill);
    wall *= 1.0 - 0.45 * inCell(f, w, vec2(0, -open.y - 0.075), vec2(open.x + 0.05, 0.028));
  }
  // lueurs : les rues montent le long des murs, les lampadaires de la voie, le couchant
  vec3 lit = SKY * (1.1 + 0.6 * max(-n.z, 0.0)) + STREET * (0.10 + 0.26 * exp(-max(vPos.y + 9.0, 0.0) / 24.0)) + streetlights(vPos, n) * 0.6 + SUN * 1.4 * max(dot(n, uSun), 0.0);
  // projecteurs posés sur les ressauts de la tour de pierre
  if (stone) { float base = v > 46.5 ? 46.5 : v > 31.0 ? 31.0 : -20.0; lit += vec3(1.0, 0.66, 0.34) * 0.85 * exp(-(v - base) / 7.0) * (0.55 + 0.45 * cos(u * 6.2831853 / 5.2)); }
  // --- fenêtres : châssis, vitre qui reflète le ciel, et la pièce derrière
  float frame;
  if (office || curtain) frame = max(1.0 - inCell(f, w, vec2(0), open - 0.02), inCell(f, w, vec2(0, open.y - 0.17), vec2(1.0, 0.012)));
  else frame = max(max(1.0 - inCell(f, w, vec2(0), open - vec2(0.022, 0.018)), inCell(f, w, vec2(0), vec2(0.011, 1.0))), inCell(f, w, vec2(0, 0.10), vec2(1.0, 0.010)));
  float fres = 0.05 + 0.75 * pow(1.0 - abs(dot(n, eye)), 3.0);
  vec3 up = reflect(eye, n), glass = mix(vec3(0.150, 0.066, 0.076), vec3(0.018, 0.016, 0.036), smoothstep(0.0, 0.55, up.y)) * fres * (0.6 + 0.8 * texture(uNoise, vec2(u, v) / 24.0 + up.xy * 0.2).b) + vec3(0.004, 0.004, 0.006);
  vec3 size = vec3(cell.x * span, cell.y, office || curtain ? 6.5 : 4.2); vec2 entry = vec2((g.x - unit.x * span) * cell.x, (f.y + 0.5) * cell.y);
  vec3 inside = room(entry, ray, size, tone, hash(unit + seed + 23.0), office || curtain) * tint * power;
  if (office || curtain) { float blind = open.y - 0.75 * open.y * step(0.45, drape) * drape; inside = mix(inside, tint * power * (0.50 + 0.14 * sin(v * 60.0) * (1.0 - smoothstep(0.02, 0.06, px))), step(blind, f.y)); }
  else {
    // rideaux aux deux bords, voilage chez certains
    float open_ = drape < 0.25 ? 0.0 : 0.07 + 0.16 * drape, fold = 0.75 + 0.25 * sin(f.x * 95.0);
    inside = mix(inside, tint * power * vec3(0.85, 0.62, 0.48) * 0.42 * fold, step(open_, abs(f.x)) * step(0.10, drape));
    if (tone > 0.92) inside *= 0.75 + 0.35 * sin(uTime * 3.0 + r * 90.0) * sin(uTime * 7.3 + r * 40.0);      // un téléviseur
  }
  vec3 shown = mix(glass, inside * 1.05 + glass * 0.6, on), wood = (curtain || office ? vec3(0.05) : vec3(0.20, 0.19, 0.18)) * lit;
  // l'embrasure porte ombre en haut de la vitre
  shown *= 1.0 - 0.35 * smoothstep(open.y - 0.05, open.y, f.y);
  vec3 c = mix(wall * lit, mix(shown, wood, frame), pane);
  // au loin, la trame devient plus fine que le pixel : on en garde la moyenne
  float cover = open.x * open.y * 4.0;
  vec3 mean = mix(wall * lit, glass, cover) + tint * share * cover * 0.36;
  return mix(c, mean, far);
}
// enseignes : HOTEL en lettres de néon, ou un panneau publicitaire sur le toit des bureaux
vec3 signs(vec3 n) {
  float k = mod(vTag, 4.0); vec3 back = vec3(0.020, 0.018, 0.024);
  if (abs(n.z) < 0.5) return back;
  if (uKind > 5.0) {
    if (k > 1.5) discard;                                               // un immeuble de brique sur deux
    vec3 neon = k < 0.5 ? vec3(1.0, 0.16, 0.12) : vec3(0.20, 0.75, 1.0);
    vec2 q = vec2((vLocal.x - 17.1) * -sign(vLocal.z + 9.825), 23.6 - vLocal.y) / vec2(1.0, 11.2);  // x -1..1, y 0..1 vers le bas
    float letter = floor(q.y * 5.0); vec2 g = vec2(q.x * 0.5 + 0.5, fract(q.y * 5.0)) * vec2(7.0, 9.0) - 1.0, id = floor(g);
    const int ROWS_[35] = int[35](17, 17, 17, 31, 17, 17, 17, 14, 17, 17, 17, 17, 17, 14, 31, 4, 4, 4, 4, 4, 4, 31, 16, 16, 30, 16, 16, 31, 16, 16, 16, 16, 16, 16, 31);
    float ink = 0.0;
    if (id.x >= 0.0 && id.x < 5.0 && id.y >= 0.0 && id.y < 7.0 && letter >= 0.0 && letter < 5.0) ink = float((ROWS_[int(letter) * 7 + int(id.y)] >> (4 - int(id.x))) & 1);
    float edge = max(step(0.93, abs(q.x)), max(step(q.y, 0.012), step(0.988, q.y)));
    return back + neon * (ink * 1.9 + edge * 1.2 + 0.045);
  }
  if (n.z > 0.0) return back;
  // le dos local du panneau fait face à la route quand l'immeuble a fait demi-tour
  vec2 q = vec2(vLocal.x * -sign(vLocal.z + 8.56) / 7.0, (vLocal.y - 51.05) / 2.35);
  float frame = max(step(0.985, abs(q.x)), step(0.95, abs(q.y)));
  vec3 a = k < 0.5 ? vec3(0.95, 0.20, 0.16) : k < 1.5 ? vec3(0.10, 0.45, 0.95) : k < 2.5 ? vec3(0.98, 0.62, 0.10) : vec3(0.12, 0.68, 0.42), c = a * (0.55 + 0.25 * q.y);
  // affiche : une grande pastille, un trait de titre et deux lignes
  vec2 disc = (q - vec2(-0.62, 0.0)) * vec2(7.0, 2.35);
  c = mix(c, vec3(1.0, 0.95, 0.85), smoothstep(1.55, 1.50, length(disc)));
  c = mix(c, a * 0.5, smoothstep(0.95, 0.90, length(disc + vec2(-0.25, 0.1))));
  c = mix(c, vec3(1.0, 0.97, 0.92), max(inBox(q, vec2(0.28, 0.34), vec2(0.52, 0.20)), max(inBox(q, vec2(0.18, -0.18), vec2(0.42, 0.07)), inBox(q, vec2(0.08, -0.48), vec2(0.32, 0.07)))));
  return mix(c * 0.85, back, frame);
}
// corniches, balcons, métal des toits, cuves de bois
vec3 fittings(vec3 n, float matter) {
  float kind = uKind - 3.0; vec4 a = texture(uNoise, vec2(vLocal.x + vLocal.z, vLocal.y) / 5.0); vec3 c;
  if (matter < 2.5) c = (kind > 3.5 ? vec3(0.13, 0.14, 0.16) : kind > 1.5 && kind < 2.5 ? vec3(0.43, 0.385, 0.33) : vec3(0.33, 0.315, 0.295)) * (0.65 + 0.65 * a.b);
  else if (matter < 3.5) c = vec3(0.115, 0.120, 0.130) * (0.7 + 0.6 * a.b);
  else if (matter < 4.5) { float stave = abs(fract((atan(vLocal.z, vLocal.x) + vLocal.x * 0.7) * 9.0) - 0.5); c = vec3(0.230, 0.140, 0.085) * (0.6 + 0.5 * a.b) * (0.6 + 0.4 * smoothstep(0.02, 0.10, stave)); }
  else {
    // garde-corps : des barreaux, qui se fondent en gris quand ils deviennent trop fins
    float s = (abs(n.x) > 0.5 ? vLocal.z : vLocal.x) / 0.13, w = fwidth(s), hole = step(0.22, abs(fract(s) - 0.5));
    if (w < 0.6) { if (hole > 0.5) discard; } else if (fract(dot(floor(gl_FragCoord.xy), vec2(0.5, 0.25))) > 0.45) discard;
    c = vec3(0.10, 0.10, 0.11);
  }
  vec3 lit = SKY * (1.1 + 0.7 * n.y + 0.4 * max(-n.z, 0.0)) + STREET * (0.10 + 0.26 * exp(-max(vPos.y + 9.0, 0.0) / 24.0)) * (0.8 - 0.4 * n.y) + streetlights(vPos, n) * 0.6 + SUN * 1.4 * max(dot(n, uSun), 0.0);
  if (kind > 1.5 && kind < 2.5) { float v = vLocal.y, base = v > 46.6 ? 46.5 : v > 31.1 ? 31.0 : -20.0; lit += vec3(1.0, 0.66, 0.34) * 0.95 * exp(-(v - base) / 7.0) * (0.75 - 0.25 * n.y); }
  if (kind > 3.5 && matter < 2.5) lit += vec3(0.30, 0.55, 1.0) * 0.8 * step(vLocal.y, 90.0) * step(n.y, 0.5) * step(kind < 4.5 ? 73.0 : 87.0, vLocal.y);         // couronne éclairée
  return c * lit;
}
void main() {
  vec3 n = normalize(vNormal), albedo, c;
  float d = length(vPos - vec3(0, uCam.y, 0));
  if (uKind > 2.5) {
    float matter = floor(length(vNormal) + 0.5);
    color = vec4(encode(haze(matter < 1.5 ? facade(n, d) : matter > 4.5 && matter < 5.5 ? signs(n) : fittings(n, matter), d)), 1); return;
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
