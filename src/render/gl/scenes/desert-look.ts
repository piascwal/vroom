// Matières et lumière de la scène Désert (voir `Look` dans shaders.ts) : fin d'après-midi, air sec.
import type { Look } from '../shaders';

export const DESERT_LOOK: Look = {
  light: /* glsl */ `
const vec3 SUN = vec3(3.7, 2.95, 2.1), SKY = vec3(0.42, 0.56, 0.84), HAZE = vec3(0.80, 0.70, 0.62);
const float HAZE_DIST = 2600.0;
`,

  sky: /* glsl */ `
float density(vec2 p) {
  return texture(uNoise, p).b * 0.52 + texture(uNoise, p * 2.7 + 0.21).b * 0.26 + texture(uNoise, p * 6.3 + 0.57).b * 0.14 + texture(uNoise, p * 14.0).b * 0.08;
}
vec3 skyColor(vec2 q, vec3 dir) {
  float up = max(dir.y, 0.0), s = max(dot(dir, uSun), 0.0);
  vec3 sky = mix(vec3(0.045, 0.165, 0.47), vec3(0.30, 0.52, 0.84), exp(-up * 4.8));
  sky = mix(sky, vec3(0.98, 0.86, 0.72), exp(-up * 13.0) * 0.85);
  float ca = cos(uHeading), sa = sin(uHeading);
  vec2 w = vec2(dir.x * ca + dir.z * sa, dir.z * ca - dir.x * sa) / (up + 0.08), drift = vec2(uTime * 0.0006, 0.0);
  // cirrus étirés, très hauts
  vec2 fil = vec2(w.x * 0.95 + w.y * 0.30, w.y - w.x * 0.30);
  float broad = texture(uNoise, w * 0.0080 + 0.17 + drift).b;
  float cirrus = texture(uNoise, fil * vec2(0.009, 0.050) + drift).b * 0.55 + texture(uNoise, fil * vec2(0.034, 0.21) + 0.4).b * 0.45;
  sky = mix(sky, vec3(1.32, 1.26, 1.18), smoothstep(0.44, 0.92, cirrus * 0.62 + broad * 0.48) * 0.46 * smoothstep(0.03, 0.16, up));
  // petits cumulus de beau temps, à base plate
  vec2 cu = w * 0.040 + 0.71 + drift * 2.0, to = normalize(vec2(uSun.x * ca + uSun.z * sa, uSun.z * ca - uSun.x * sa)) * 0.022;
  float puff = density(cu), ahead = density(cu + to), cumulus = smoothstep(0.66, 0.76, puff + (broad - 0.5) * 0.25) * smoothstep(0.05, 0.15, up);
  float shade = clamp(0.45 + (ahead - puff) * 4.5 + (puff - 0.66) * 1.8, 0.0, 1.0);
  sky = mix(sky, mix(vec3(2.1, 1.95, 1.72), vec3(0.74, 0.76, 0.88), shade), cumulus * 0.9);
  sky += SUN * (pow(s, 1800.0) * 9.0 + pow(s, 60.0) * 0.18 + pow(s, 6.0) * 0.07);
  return sky;
}
`,

  ground: /* glsl */ `
in vec3 vPos; in vec3 vNormal; in float vForest;     // vForest : lit à sec
void main() {
  float d = length(vPos - vec3(0, uCam.y, 0)), ax = abs(vPos.x);
  vec2 w = vec2(vPos.x, vPos.z + uS);
  vec4 n1 = texture(uNoise, w / 48.0), n2 = texture(uNoise, w.yx / 8.0 + 0.3), n3 = texture(uNoise, w / 1.5);
  float near = exp(-d / 38.0);
  vec3 sand = mix(vec3(0.57, 0.340, 0.175), vec3(0.50, 0.245, 0.112), smoothstep(0.35, 0.70, n1.b));
  vec3 albedo = mix(sand, vec3(0.40, 0.245, 0.140), vForest * 0.75);
  albedo *= 0.80 + 0.40 * mix(n2.b, n3.b, 0.5 * near + 0.15);
  // gravier et croûte craquelée
  float gravel = smoothstep(0.56, 0.72, n2.b + (n3.a - 0.5) * 0.5 * near);
  albedo = mix(albedo, vec3(0.42, 0.26, 0.17) * (0.5 + 1.0 * n3.a), gravel * 0.6);
  float crack = abs(texture(uNoise, w / 4.0 + 0.6).b - 0.5);
  albedo *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.010 + fwidth(crack), crack)) * near * vForest;
  // rides de vent, là où le sable est nu
  float phase = w.y * 5.2 + w.x * 1.6 + n2.b * 9.0, soft = 1.0 - smoothstep(0.4, 1.6, fwidth(phase));
  float ripple = cos(phase) * soft * (1.0 - gravel) * (1.0 - vForest) * smoothstep(0.42, 0.62, n1.b);
  vec2 slope = (n1.rg - 0.5) * 0.5 + (n2.rg - 0.5) * 0.9 + (n3.rg - 0.5) * 0.9 * near + vec2(0.28, 0.92) * ripple * 0.22;
  vec3 n = normalize(normalize(vNormal) + vec3(slope.x, 0, slope.y));
  float sh = sunlight(vPos, 0.0014);
  // au loin, la broussaille ne se distingue plus : elle assombrit le sol par taches
  albedo = mix(albedo, vec3(0.20, 0.165, 0.085), 0.45 * vForest * smoothstep(60.0, 200.0, d) * smoothstep(0.40, 0.62, n2.b));
  vec3 c = albedo * (SUN * max(dot(n, uSun), 0.0) * sh + SKY * (0.62 + 0.38 * n.y) * 0.62 + SUN * 0.05);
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
  // enrobé cuit par le soleil, presque gris clair, plus sombre sous les roues
  vec3 base = vec3(0.112, 0.102, 0.093) * (0.78 + 0.46 * mid.b) * (0.45 + 1.1 * mix(0.5, grit.a, 0.35 + 0.65 * near));
  float lane = min(abs(ax - 1.05), abs(ax - 2.55)), track = exp(-lane * lane / 0.13);
  base *= 1.0 - 0.30 * track;
  // fissures rebouchées au goudron
  float crack = abs(texture(uNoise, w / 8.0 + 0.6).b - 0.5), across = abs(texture(uNoise, vec2(x / 16.0, s / 3.0)).b - 0.5);
  float seam = max((1.0 - smoothstep(0.0, 0.007 + fwidth(crack), crack)) * smoothstep(0.42, 0.62, wide.b), (1.0 - smoothstep(0.0, 0.010 + fwidth(across), across)) * smoothstep(0.60, 0.72, wide.b));
  base = mix(base, vec3(0.030), seam * 0.55 * exp(-d / 45.0));
  float wear = smoothstep(0.16, 0.46, mid.b * 0.55 + grit.a * 0.45);
  float along = mod(s, 12.0), fw = fwidth(s) * 0.75 + 0.01;
  float dash = band(ax, -1.0, 0.075) * smoothstep(-fw, fw, along) * (1.0 - smoothstep(3.0 - fw, 3.0 + fw, along));
  base = mix(base, vec3(0.74, 0.42, 0.045), dash * wear * 0.92);
  base = mix(base, vec3(0.70, 0.68, 0.63), band(ax, 3.50, 3.65) * wear * 0.88);
  // sable poussé par le vent, en langues qui mordent la chaussée
  float rim = smoothstep(3.55, 4.6, ax + (mid.b - 0.5) * 1.2 + (wide.b - 0.5) * 1.5 + (grit.b - 0.5) * 0.6);
  float drift = smoothstep(0.60, 0.88, texture(uNoise, vec2(x / 13.0 + s / 48.0, s / 6.0)).b * 0.6 + wide.b * 0.3 + grit.b * 0.1) * (0.12 + 0.7 * smoothstep(1.6, 4.0, ax));
  float sand = clamp(max(rim, drift), 0.0, 1.0);
  base = mix(base, vec3(0.55, 0.325, 0.165) * (0.75 + 0.5 * grit.a), sand * 0.92);
  vec2 slope = (grit.rg - 0.5) * 0.45 * near + (mid.rg - 0.5) * (0.10 + 0.25 * sand);
  vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
  float sh = sunlight(vPos, 0.0012);
  vec3 c = base * (SUN * max(dot(n, uSun), 0.0) * sh + SKY * 0.72 + SUN * 0.05);
  vec3 v = normalize(vec3(0, uCam.y, 0) - vPos);
  float fres = 0.03 + 0.97 * pow(1.0 - max(v.y, 0.0), 5.0);
  c += vec3(0.80, 0.78, 0.74) * fres * 0.16 * (0.5 + 0.5 * track) * (1.0 - sand) * mix(0.6, 1.0, sh);
  // mirage : l'air brûlant renvoie le ciel, en flaques qui reculent avec la voiture
  float pool = smoothstep(95.0, 230.0, d) * smoothstep(0.36, 0.56, texture(uNoise, vec2(x / 40.0, d / 160.0 + uS / 512.0)).b + smoothstep(200.0, 420.0, d) * 0.3);
  c = mix(c, vec3(0.60, 0.72, 0.90), pool * 0.62 * (1.0 - smoothstep(3.4, 4.4, ax)));
  float a = 1.0 - smoothstep(4.35, 4.70, ax + (mid.b - 0.5) * 0.5);
  color = vec4(encode(haze(c, d)), a);
}`,

  leaf: /* glsl */ `
// u > 2.5 : peau de cactus (v : du creux à l'arête d'une côte) ; à gauche les feuilles, à droite les herbes
vec4 leaf(vec2 uv, vec3 n, out float thin) {
  thin = 0.0;
  if (uv.x > 2.5) return vec4(mix(vec3(0.075, 0.135, 0.045), vec3(0.255, 0.345, 0.130), uv.y) + vec3(0.20, 0.16, 0.10) * smoothstep(0.88, 1.0, uv.y), 1);
  if (uv.x > 1.5) return vec4(0.17, 0.115, 0.075, 1);
  vec4 t = texture(uLeaf, vec2(uv.x, 1.0 - uv.y));
  float light = t.r / max(t.a, 0.01);
  if (uv.x > 0.5) { thin = 1.0; return vec4(mix(vec3(0.24, 0.165, 0.075), vec3(0.62, 0.47, 0.24), light), t.a); }
  thin = 0.5;
  return vec4(mix(vec3(0.085, 0.085, 0.040), vec3(0.310, 0.300, 0.150), light), t.a);
}
`,

  leafLight: /* glsl */ `
vec3 leafLight(vec3 albedo, vec3 n, float ao, float sh, float thin) {
  float ndl = dot(n, uSun), soft = clamp(ndl * 0.6 + 0.4, 0.0, 1.0);
  // une peau de cactus s'ombre franchement, un feuillage laisse filtrer la lumière
  float sun = mix(max(ndl, 0.0), soft * soft + 0.15, min(thin * 2.0, 1.0));
  vec3 bounce = vec3(0.50, 0.30, 0.16) * SUN * 0.16 * (0.55 - 0.45 * n.y);
  return albedo * (SUN * sun * sh * mix(0.35, 1.0, ao) + (SKY * (0.60 + 0.40 * n.y) * 0.75 + bounce) * mix(0.4, 1.0, ao));
}
`,

  solid: /* glsl */ `
uniform float uKind;
in vec3 vPos; in vec3 vNormal; in vec3 vLocal;
void main() {
  vec3 n = normalize(vNormal), albedo;
  float d = length(vPos - vec3(0, uCam.y, 0)), sky = 1.0;
  if (uKind > 2.5) { color = vec4(encode(haze(vec3(0.030, 0.026, 0.024), d)), 1); return; }
  if (uKind > 1.5) {
    vec4 t = texture(uNoise, vec2((vLocal.x + vLocal.z) * 1.4, vLocal.y * 0.11));
    albedo = vec3(0.230, 0.150, 0.095) * (0.45 + 1.1 * t.b);
  } else {
    // grès : strates serrées, un peu inclinées, et patine sombre sur le dessus
    vec4 t = texture(uNoise, vec2(vPos.x + vPos.y * 0.4, vPos.z + uS - vPos.y * 0.7) / 3.0);
    float bed = texture(uNoise, vec2(0.37, vLocal.y * 0.42 + vLocal.x * 0.03 + t.b * 0.05)).b;
    n = normalize(n + vec3(t.r - 0.5, (bed - 0.5) * 0.9, t.g - 0.5) * 0.7);
    albedo = mix(vec3(0.40, 0.150, 0.070), vec3(0.62, 0.315, 0.165), bed) * (0.60 + 0.80 * t.b);
    if (uKind > 0.5) albedo = mix(albedo, vec3(0.42, 0.30, 0.21), 0.6);
    sky = 0.45 + 0.55 * smoothstep(-0.5, 0.4, vLocal.y);
  }
  float sh = sunlight(vPos + vNormal * 0.10, 0.0016);
  vec3 bounce = vec3(0.50, 0.30, 0.16) * SUN * 0.14 * (0.5 - 0.5 * n.y);
  vec3 c = albedo * (SUN * max(dot(n, uSun), 0.0) * sh + (SKY * (0.6 + 0.4 * n.y) * 0.75 + bounce) * sky + SUN * 0.03);
  color = vec4(encode(haze(c, d)), 1);
}`,
};
