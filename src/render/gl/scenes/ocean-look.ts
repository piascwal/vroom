// Matières et lumière de la scène Sous l'eau (voir `Look` dans shaders.ts). L'eau mange le rouge
// d'abord, puis tout se fond dans sa couleur, plus claire vers la surface.
import type { Look } from '../shaders';

export const OCEAN_LOOK: Look = {
  light: /* glsl */ `
const vec3 SUN = vec3(1.85, 1.95, 1.72), SKY = vec3(0.215, 0.430, 0.500), HAZE = vec3(0.010, 0.185, 0.280);
const float HAZE_DIST = 95.0;
const float SURFACE = 24.0;
// couleur de l'eau dans une direction : claire vers la surface et le soleil, profonde vers le bas
vec3 water(vec3 dir) {
  float up = dir.y, s = max(dot(dir, uSun), 0.0);
  vec3 c = mix(HAZE, vec3(0.045, 0.500, 0.600), smoothstep(-0.02, 0.75, up));
  c = mix(c, vec3(0.006, 0.095, 0.150), smoothstep(0.0, -0.35, up));
  return c + vec3(0.10, 0.28, 0.26) * pow(s, 5.0);
}
vec3 absorb(vec3 c, vec3 p) {
  vec3 v = p - vec3(0, uCam.y, 0); float d = length(v);
  return mix(c * exp(-d * vec3(0.014, 0.005, 0.003)), water(v / d), 1.0 - exp(-pow(d / HAZE_DIST, 1.25)));
}
// réseau de lumière projeté par les vagues : les lignes où deux bruits qui dérivent se croisent
float caustic(vec3 p) {
  vec2 w = vec2(p.x, p.z + uS) - uSun.xz / uSun.y * p.y;
  float a = texture(uNoise, w / 16.0 + vec2(uTime * 0.011, uTime * 0.007)).b, b = texture(uNoise, w.yx / 12.0 + vec2(-uTime * 0.009, uTime * 0.012)).b;
  float c = texture(uNoise, w / 6.0 + vec2(uTime * 0.021, -uTime * 0.016)).b, d = texture(uNoise, w.yx / 8.0 - vec2(uTime * 0.015, uTime * 0.019)).b;
  float one = 1.0 - min(abs(a - b) * 6.5, 1.0), two = 1.0 - min(abs(c - d) * 5.5, 1.0);
  return 0.55 + 1.5 * one * one * (0.30 + 0.70 * two) + 0.7 * two * two * two;
}
`,

  sky: /* glsl */ `
vec3 skyColor(vec2 q, vec3 dir) {
  vec3 c = water(dir);
  if (dir.y > 0.02) {
    // dessous de la surface : elle miroite, et s'efface avec la distance
    vec2 at = dir.xz / dir.y * SURFACE; float far = length(vec3(at, SURFACE));
    vec2 w = at + vec2(0, uS); vec2 t = vec2(uTime * 0.012, uTime * 0.008);
    vec2 slope = texture(uNoise, w / 64.0 + t).rg + texture(uNoise, w.yx / 24.0 - t * 1.7).rg * 0.7 - 0.85;
    float wave = texture(uNoise, w / 48.0 + t * 1.3 + slope * 0.06).b, fine = texture(uNoise, w.yx / 16.0 - t * 2.1 + slope * 0.10).b;
    float shine = pow(1.0 - min(abs(wave - fine) * 4.2, 1.0), 3.0);
    vec3 n = normalize(vec3(slope.x * 1.6, 1.0, slope.y * 1.6)); float glint = pow(max(dot(normalize(dir + n * 0.12), uSun), 0.0), 26.0);
    vec3 top = mix(vec3(0.020, 0.330, 0.430), vec3(0.35, 0.98, 0.98), shine * 0.75 + 0.15 * wave) + vec3(1.1, 1.5, 1.3) * glint * (0.5 + 1.4 * shine);
    c = mix(c, top, exp(-far / 62.0) * smoothstep(0.02, 0.12, dir.y));
  }
  return c;
}
`,

  glare: /* glsl */ `
// rais de lumière qui descendent de la surface
vec3 glare(vec3 dir) {
  vec3 side = normalize(cross(vec3(0, 1, 0), uSun)), top = cross(uSun, side);
  vec2 m = vec2(dot(dir, side), dot(dir, top)); float a = atan(m.x, -m.y), r = length(m);
  float rays = texture(uNoise, vec2(a * 0.42 + uTime * 0.004, 0.17 + uTime * 0.006)).b * 0.6 + texture(uNoise, vec2(a * 1.15 - uTime * 0.007, 0.53)).b * 0.4;
  float fade = smoothstep(0.12, 0.45, r) * exp(-r * 1.5) * smoothstep(-0.30, 0.10, dir.y) * step(0.0, dot(dir, uSun));
  return vec3(0.16, 0.46, 0.44) * smoothstep(0.50, 0.80, rays) * fade * 1.5;
}
`,

  ground: /* glsl */ `
in vec3 vPos; in vec3 vNormal; in float vForest;
void main() {
  float d = length(vPos - vec3(0, uCam.y, 0)), ax = abs(vPos.x), near = exp(-d / 26.0);
  vec2 w = vec2(vPos.x, vPos.z + uS);
  vec4 n1 = texture(uNoise, w / 32.0), n2 = texture(uNoise, w.yx / 8.0 + 0.3), n3 = texture(uNoise, w / 1.5);
  // rides de sable, cassées par endroits
  float bend = (n1.b - 0.5) * 9.0 + (n2.b - 0.5) * 2.2, ph = (w.y * 0.94 + w.x * 0.35 + bend) * 6.2831853 / 0.55, fade = 1.0 - smoothstep(0.6, 2.4, fwidth(ph));
  float ripple = cos(ph) * fade * smoothstep(0.30, 0.55, n2.b + 0.12);
  vec3 sand = mix(vec3(0.56, 0.50, 0.36), vec3(0.72, 0.66, 0.50), n1.b) * (0.80 + 0.40 * n3.a * near + 0.10 * ripple);
  float rocky = smoothstep(0.25, 0.75, vForest + (n2.b - 0.5) * 0.7 + (n3.b - 0.5) * 0.3);
  vec3 crust = mix(vec3(0.120, 0.150, 0.120), vec3(0.300, 0.200, 0.230), smoothstep(0.40, 0.65, n2.b)) * (0.5 + n3.b);
  crust = mix(crust, vec3(0.42, 0.20, 0.30), smoothstep(0.66, 0.76, n3.b * 0.5 + n1.b * 0.5) * 0.7);
  vec3 albedo = mix(sand, crust, rocky);
  vec2 slope = (n2.rg - 0.5) * (0.35 + 1.3 * rocky) + (n3.rg - 0.5) * (0.35 + 1.2 * rocky) * near + vec2(0.10, 0.30) * sin(ph) * fade * (1.0 - rocky);
  vec3 n = normalize(normalize(vNormal) + vec3(slope.x, 0, slope.y));
  float sh = sunlight(vPos, 0.0010);
  vec3 c = albedo * (SUN * max(dot(n, uSun), 0.0) * caustic(vPos) * mix(0.25, 1.0, sh) * 0.62 + SKY * (0.62 + 0.38 * n.y));
  c *= 1.0 - 0.35 * exp(-max(ax - 4.5, 0.0) * 5.0);
  color = vec4(encode(absorb(c, vPos)), 1);
}`,

  road: /* glsl */ `
in vec3 vPos;
float band(float x, float a, float b) { float w = fwidth(x) * 0.75 + 0.004; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
void main() {
  float x = vPos.x, ax = abs(x), s = vPos.z + uS, d = length(vPos - vec3(0, uCam.y, 0)), near = exp(-d / 22.0);
  vec2 w = vec2(x, s);
  vec4 grit = texture(uNoise, w / 2.0), mid = texture(uNoise, w / 4.0 + 0.17), wide = texture(uNoise, vec2(x / 8.0, s / 32.0));
  vec3 base = vec3(0.050, 0.064, 0.072) * (0.74 + 0.56 * mid.b) * (0.40 + 1.2 * mix(0.5, grit.a, 0.35 + 0.65 * near));
  float wear = smoothstep(0.08, 0.34, mid.b * 0.55 + grit.a * 0.45);
  float along = mod(s, 12.0), fw = fwidth(s) * 0.75 + 0.01;
  float dash = band(ax, -1.0, 0.075) * smoothstep(-fw, fw, along) * (1.0 - smoothstep(3.0 - fw, 3.0 + fw, along));
  base = mix(base, vec3(0.62, 0.64, 0.60), max(dash, band(ax, 3.50, 3.65)) * wear * 0.92);
  // langues de sable poussées par le courant, plus épaisses vers les bords
  float drift = smoothstep(0.52, 0.72, wide.b * 0.62 + mid.b * 0.38 + 0.30 * smoothstep(2.6, 4.6, ax) - 0.10);
  base = mix(base, vec3(0.52, 0.47, 0.34) * (0.7 + 0.5 * grit.a), drift * (0.10 + 0.80 * smoothstep(2.4, 4.2, ax)));
  vec3 n = normalize(vec3((grit.r - 0.5) * 0.35 * near, 1.0, (grit.g - 0.5) * 0.35 * near));
  float sh = sunlight(vPos, 0.0010);
  vec3 c = base * (SUN * max(dot(n, uSun), 0.0) * caustic(vPos) * mix(0.25, 1.0, sh) * 0.62 + SKY);
  float a = 1.0 - smoothstep(4.30, 4.70, ax + (mid.b - 0.5) * 0.7);
  color = vec4(encode(absorb(c, vPos)), a);
}`,

  leaf: /* glsl */ `
// à gauche la lame de varech, à droite les rubans de posidonie
vec4 leaf(vec2 uv, vec3 n, out float thin) {
  thin = 0.5;
  if (uv.x > 1.5) return vec4(0.150, 0.110, 0.030, 1);
  vec4 t = texture(uLeaf, vec2(uv.x, 1.0 - uv.y));
  float light = t.r / max(t.a, 0.01);
  if (uv.x > 0.5) { thin = 1.0; return vec4(mix(vec3(0.022, 0.075, 0.036), vec3(0.105, 0.215, 0.080), light), t.a); }
  return vec4(mix(vec3(0.090, 0.085, 0.016), vec3(0.380, 0.310, 0.070), light), t.a);
}
`,

  leafLight: /* glsl */ `
vec3 leafLight(vec3 albedo, vec3 n, float ao, float sh, float thin) {
  // lames minces : la lumière les traverse
  float wrap = 0.42 + 0.58 * abs(dot(n, uSun));
  vec3 c = albedo * (SUN * wrap * mix(0.35, 1.0, sh) * (0.55 + 0.35 * caustic(gPos)) * (0.35 + 0.65 * ao) + SKY * (0.45 + 0.55 * ao));
  return absorb(c, gPos);
}
`,

  solid: /* glsl */ `
uniform float uKind;
in vec3 vPos; in vec3 vNormal; in vec3 vLocal; flat in float vTag;
vec3 coral(float k) {
  k = mod(k, 6.0);
  return k < 1.0 ? vec3(0.86, 0.20, 0.16) : k < 2.0 ? vec3(0.92, 0.42, 0.10) : k < 3.0 ? vec3(0.76, 0.20, 0.46) : k < 4.0 ? vec3(0.90, 0.68, 0.18) : k < 5.0 ? vec3(0.42, 0.22, 0.66) : vec3(0.30, 0.62, 0.40);
}
void main() {
  vec3 n = normalize(vNormal), v = normalize(vPos - vec3(0, uCam.y, 0)), albedo = vec3(0.3), glow = vec3(0);
  if (dot(n, v) > 0.0 && uKind > 5.5) n = -n;                            // nageoires à deux faces
  vec3 m = pow(abs(n), vec3(3.0)); m /= m.x + m.y + m.z; vec3 q = vLocal * 0.45 + vTag * 0.137;
  vec4 a = texture(uNoise, q.yz) * m.x + texture(uNoise, q.zx) * m.y + texture(uNoise, q.xy) * m.z;
  vec4 b = texture(uNoise, q.yz * 4.0) * m.x + texture(uNoise, q.zx * 4.0) * m.y + texture(uNoise, q.xy * 4.0) * m.z;
  float wrap = 0.0;
  if (uKind < 0.5) {
    albedo = mix(vec3(0.200, 0.190, 0.170), vec3(0.130, 0.190, 0.110), smoothstep(0.45, 0.62, a.b) * smoothstep(-0.1, 0.6, n.y));
    albedo = mix(albedo, vec3(0.44, 0.18, 0.28), smoothstep(0.60, 0.68, b.b) * 0.75) * (0.55 + 0.9 * b.b);
    n = normalize(n + vec3(a.r - 0.5, b.r - 0.5, a.g - 0.5) * 1.3);
  } else if (uKind < 1.5) {
    // corail cerveau : un labyrinthe de sillons
    float maze = abs(fract((a.b * 9.0 + b.b * 1.4)) - 0.5) * 2.0;
    albedo = coral(vTag + 3.0) * mix(0.32, 1.0, smoothstep(0.25, 0.65, maze)) * 0.85;
  } else if (uKind < 2.5) { albedo = mix(coral(vTag), vec3(0.95, 0.88, 0.78), smoothstep(0.55, 1.15, vLocal.y) * 0.75) * (0.75 + 0.5 * b.b); wrap = 0.25; }
  else if (uKind < 3.5) { albedo = coral(vTag + 4.0) * (0.55 + 0.7 * b.b) * mix(0.35, 1.0, smoothstep(-0.2, 0.3, dot(n, -v))); wrap = 0.2; }
  else if (uKind < 4.5) { albedo = coral(vTag + 2.0) * (0.7 + 0.5 * a.b); wrap = 0.45; }
  else if (uKind < 5.5) { albedo = mix(coral(vTag + 1.0), vec3(0.80, 0.74, 0.62), 0.35) * (0.55 + 0.8 * b.b); }
  else if (uKind < 6.5) {
    // livrées : jaune à bande noire, bleu à queue jaune, argent, orange rayé de blanc
    float k = mod(vTag, 4.0), z = vLocal.z, y = vLocal.y;
    float line = smoothstep(0.045, 0.030, abs(z - 0.20)), stripe = smoothstep(0.05, 0.035, abs(abs(z - 0.02) - 0.16));
    albedo = k < 1.0 ? mix(vec3(0.95, 0.68, 0.04), vec3(0.02), max(line, smoothstep(-0.36, -0.40, z) * 0.9)) : k < 2.0 ? mix(vec3(0.03, 0.17, 0.80), vec3(0.98, 0.74, 0.05), smoothstep(-0.26, -0.34, z))
      : k < 3.0 ? mix(vec3(0.62, 0.72, 0.76), vec3(0.10, 0.24, 0.34), smoothstep(0.03, 0.12, y)) : mix(vec3(0.98, 0.30, 0.03), vec3(0.95), stripe);
    albedo = mix(albedo, vec3(0.01), smoothstep(0.028, 0.018, length(vec2(z - 0.37, y - 0.035))));
    glow = SUN * 0.22 * pow(max(dot(reflect(v, n), uSun), 0.0), 12.0);
    wrap = 0.35;
  } else if (uKind < 7.5) {
    vec2 g = vLocal.xz * vec2(4.2, 3.6) + vec2(0.0, 0.5 * step(0.5, fract(floor(vLocal.x * 4.2 + 0.5) * 0.5)));
    float seam = min(abs(fract(g.x + 0.5) - 0.5), abs(fract(g.y) - 0.5)), shell = step(0.02, vLocal.y) * step(length(vLocal.xz * vec2(2.2, 1.75)), 1.02);
    albedo = mix(vec3(0.300, 0.330, 0.150) * (0.7 + 0.7 * b.b), mix(vec3(0.38, 0.25, 0.09), vec3(0.10, 0.075, 0.03), smoothstep(0.10, 0.02, seam)), shell);
    if (vLocal.y < -0.02) albedo = vec3(0.62, 0.58, 0.40);
  } else if (uKind < 8.5) {
    albedo = n.y > 0.0 ? mix(vec3(0.035, 0.050, 0.075), vec3(0.42, 0.46, 0.50), smoothstep(0.10, 0.04, abs(vLocal.z - 0.38 - abs(vLocal.x) * 0.25)) * smoothstep(0.5, 0.2, abs(vLocal.x)) * 0.7) : vec3(0.72, 0.76, 0.78);
    wrap = 0.2;
  } else {
    // méduse : translucide, ourlée de lumière
    float edge = pow(1.0 - abs(dot(n, v)), 1.6); vec3 tint = mod(vTag, 2.0) < 1.0 ? vec3(0.90, 0.42, 0.72) : vec3(0.52, 0.62, 1.0);
    vec3 behind = water(v), c = mix(behind, tint * (SKY + SUN * 0.35), 0.22 + 0.62 * edge) + tint * edge * 0.22;
    color = vec4(encode(absorb(c, vPos)), 1); return;
  }
  float sh = uKind < 5.5 ? sunlight(vPos + n * 0.05, 0.0010) : 1.0, lit = max((dot(n, uSun) + wrap) / (1.0 + wrap), 0.0);
  vec3 c = albedo * (SUN * lit * caustic(vPos) * mix(0.25, 1.0, sh) * 0.70 + SKY * (0.68 + 0.34 * n.y)) + glow;
  color = vec4(encode(absorb(c, vPos)), 1);
}`,
};
