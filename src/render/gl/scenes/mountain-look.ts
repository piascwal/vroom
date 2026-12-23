// Matières et lumière de la scène Montagne : les fragments de shader que road-scene.ts insère
// dans les programmes communs (voir `Look` dans shaders.ts).
import type { Look } from '../shaders';

export const MOUNTAIN_LOOK: Look = {
  light: /* glsl */ `
const vec3 SUN = vec3(3.3, 2.95, 2.45), SKY = vec3(0.42, 0.62, 0.98), HAZE = vec3(0.60, 0.74, 0.90);
const float HAZE_DIST = 2300.0;
`,

  sky: /* glsl */ `
float density(vec2 p) {
  return texture(uNoise, p).b * 0.52 + texture(uNoise, p * 2.7 + 0.21).b * 0.26 + texture(uNoise, p * 6.3 + 0.57).b * 0.14 + texture(uNoise, p * 14.0).b * 0.08;
}
vec3 skyColor(vec2 q, vec3 dir) {
  float up = max(dir.y, 0.0);
  vec3 sky = mix(vec3(0.030, 0.105, 0.36), vec3(0.34, 0.56, 0.88), exp(-up * 4.6));
  sky = mix(sky, HAZE * 1.12, exp(-up * 15.0) * 0.8);
  // voile de cirrus et quelques cumulus, posés sur un plafond plat
  float ca = cos(uHeading), sa = sin(uHeading);
  vec2 w = vec2(dir.x * ca + dir.z * sa, dir.z * ca - dir.x * sa) / (up + 0.09);
  vec2 drift = vec2(uTime * 0.0006, 0.0);
  // cirrus : des filaments étirés dans le lit du vent, très légers
  vec2 fil = vec2(w.x * 0.9 + w.y * 0.35, w.y - w.x * 0.35);
  float broad = texture(uNoise, w * 0.0085 + 0.37 + drift).b;
  float cirrus = texture(uNoise, fil * vec2(0.010, 0.055) + drift).b * 0.6 + texture(uNoise, fil * vec2(0.031, 0.17) + 0.4).b * 0.4;
  float veil = smoothstep(0.42, 0.95, cirrus * 0.6 + broad * 0.5) * 0.30;
  // cumulus : quatre octaves, puis la même densité lue un peu plus près du soleil pour l'ombrer
  vec2 cu = w * 0.034 + 0.13 + drift * 2.0, toSun = normalize(vec2(uSun.x * ca + uSun.z * sa, uSun.z * ca - uSun.x * sa)) * 0.022;
  float puff = density(cu), ahead = density(cu + toSun);
  float cumulus = smoothstep(0.60, 0.72, puff + (broad - 0.5) * 0.30) * smoothstep(0.04, 0.16, up);
  float shade = clamp(0.5 + (ahead - puff) * 4.5 + (puff - 0.6) * 1.6, 0.0, 1.0);
  sky = mix(sky, vec3(1.25, 1.30, 1.38), veil * smoothstep(0.02, 0.16, up));
  sky = mix(sky, mix(vec3(2.1, 2.02, 1.92), vec3(0.62, 0.74, 0.96), shade), cumulus * 0.92);
  float s = max(dot(dir, uSun), 0.0);
  sky += SUN * (pow(s, 1800.0) * 9.0 + pow(s, 60.0) * 0.20 + pow(s, 7.0) * 0.10);
  return sky;
}
`,

  ground: /* glsl */ `
in vec3 vPos; in vec3 vNormal; in float vForest;
void main() {
  float d = length(vPos - vec3(0, uCam.y, 0));
  vec2 w = vec2(vPos.x, vPos.z + uS);
  // trois échelles de modelé : congères, croûte de vent, grain
  vec4 n1 = texture(uNoise, w / 16.0), n2 = texture(uNoise, w.yx / 4.0 + 0.3), n3 = texture(uNoise, w / 1.0);
  float near = exp(-d / 45.0);
  vec2 slope = (n1.rg - 0.5) * 1.5 + (n2.rg - 0.5) * 1.5 * mix(0.35, 1.0, near) + (n3.rg - 0.5) * 0.9 * near;
  vec3 n = normalize(normalize(vNormal) + vec3(slope.x, 0, slope.y));
  float sh = sunlight(vPos, 0.0016);
  // au-delà de la carte d'ombres, un sous-bois reste sombre
  float under = 1.0 - 0.62 * vForest * mix(0.45, 1.0, smoothstep(60.0, 120.0, d));
  float ndl = max(dot(n, uSun), 0.0);
  float ao = mix(0.80, 1.0, n1.b) * mix(1.0, 0.72, vForest);
  vec3 albedo = vec3(0.80, 0.825, 0.86);
  // bourrelets du chasse-neige : la neige y est salie par la route
  float dirt = (1.0 - smoothstep(4.5, 6.3, abs(vPos.x) + (n2.b - 0.5) * 1.6)) * 0.55;
  albedo = mix(albedo, vec3(0.50, 0.49, 0.48), dirt * smoothstep(0.35, 0.75, n3.b * 0.5 + n2.a * 0.5));
  // aiguilles et brindilles tombées sous les arbres
  albedo *= 1.0 - 0.45 * vForest * smoothstep(0.62, 0.80, n2.b);
  vec3 c = albedo * (SUN * ndl * sh * under * 0.80 + SKY * (0.62 + 0.38 * n.y) * ao * 0.74 + SUN * 0.035);
  // cristaux : quelques grains renvoient le soleil droit vers l'œil
  if (d < 40.0) {
    vec2 cell = floor(w * 38.0);
    float r = fract(sin(dot(mod(cell, 977.0), vec2(12.9898, 78.233))) * 43758.5453);
    float blink = fract(r * 57.0 + dot(normalize(vPos), vec3(9.0, 13.0, 5.0)));
    c += SUN * step(0.985, r) * smoothstep(0.86, 1.0, blink) * sh * (1.0 - smoothstep(12.0, 40.0, d)) * 1.3;
  }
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
  // enrobé : granulats clairs dans un liant sombre, blanchi par le sel hors des passages de roues
  vec3 base = vec3(0.060, 0.062, 0.066) * (0.72 + 0.62 * mid.b) * (0.35 + 1.3 * mix(0.5, grit.a, 0.35 + 0.65 * near));
  float lane = min(abs(ax - 1.05), abs(ax - 2.55));
  float track = exp(-lane * lane / 0.11);
  float salt = (1.0 - track) * smoothstep(0.30, 0.75, wide.b * 0.6 + mid.b * 0.4);
  base = mix(base, vec3(0.16, 0.165, 0.175), salt * 0.34);
  float wet = track * smoothstep(0.36, 0.66, wide.b + (mid.b - 0.5) * 0.4);
  base *= 1.0 - 0.45 * wet;
  // fissures colmatées au bitume
  float crack = abs(texture(uNoise, w / 8.0 + 0.6).b - 0.5);
  base *= 1.0 - 0.30 * (1.0 - smoothstep(0.0, 0.005 + fwidth(crack), crack)) * near * smoothstep(0.45, 0.7, wide.b);
  // marquage usé par les lames du chasse-neige
  float wear = smoothstep(0.16, 0.46, mid.b * 0.55 + grit.a * 0.45);
  float along = mod(s, 12.0), fw = fwidth(s) * 0.75 + 0.01;
  float dash = band(ax, -1.0, 0.075) * smoothstep(-fw, fw, along) * (1.0 - smoothstep(3.0 - fw, 3.0 + fw, along));
  float edge = band(ax, 3.50, 3.65);
  base = mix(base, vec3(0.66, 0.67, 0.68), max(dash, edge) * wear * 0.92);
  // neige : elle mord sur les bords, et le vent en étire des langues en travers
  float rim = smoothstep(3.55, 4.55, ax + (mid.b - 0.5) * 1.25 + (wide.b - 0.5) * 1.1 + (grit.b - 0.5) * 0.7 + (grit.a - 0.5) * 0.35 * near);
  float wisp = smoothstep(0.56, 0.86, texture(uNoise, vec2(x / 11.0 + s / 64.0, s / 4.0)).b * 0.55 + wide.b * 0.25 + grit.b * 0.20) * (0.10 + 0.6 * smoothstep(1.5, 4.0, ax)) * (1.0 - 0.7 * track);
  float snow = clamp(max(rim, wisp), 0.0, 1.0);
  base = mix(base, vec3(0.80, 0.83, 0.87), snow);
  vec2 slope = (grit.rg - 0.5) * 0.50 * near + (mid.rg - 0.5) * (0.10 + 0.4 * snow);
  vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
  float sh = sunlight(vPos, 0.0014);
  vec3 c = base * (SUN * max(dot(n, uSun), 0.0) * sh + SKY * 0.95 + SUN * 0.05);
  // reflet : le ciel bas aux angles rasants, surtout là où la neige a fondu
  vec3 v = normalize(vec3(0, uCam.y, 0) - vPos);
  float fres = 0.03 + 0.97 * pow(1.0 - max(v.y, 0.0), 5.0);
  c += HAZE * fres * (0.05 + 0.34 * wet) * (1.0 - snow) * mix(0.55, 1.0, sh);
  vec3 hv = normalize(v + uSun);
  c += SUN * pow(max(dot(n, hv), 0.0), 90.0) * (0.15 + wet) * (1.0 - snow) * sh;
  // le tapis de neige du bord se fond dans le bourrelet
  float a = 1.0 - smoothstep(4.35, 4.70, ax + (mid.b - 0.5) * 0.5);
  color = vec4(encode(haze(c, d)), a);
}`,

  leaf: /* glsl */ `
// couleur d'une branche d'après la texture (rouge : clarté, vert : neige retenue)
vec4 leaf(vec2 uv, vec3 n, out float snow) {
  if (uv.x > 1.5) { snow = 0.0; return vec4(0.040, 0.030, 0.024, 1); }
  vec4 t = texture(uLeaf, vec2(uv.x, 1.0 - uv.y));
  snow = clamp(t.g / max(t.a, 0.01), 0.0, 1.0) * smoothstep(0.10, 0.60, n.y);
  return vec4(mix(vec3(0.007, 0.015, 0.012), vec3(0.040, 0.066, 0.036), t.r / max(t.a, 0.01)), t.a);
}
`,

  leafLight: /* glsl */ `
vec3 leafLight(vec3 needles, vec3 n, float ao, float sh, float snow) {
  float ndl = dot(n, uSun);
  // un feuillage laisse filtrer un peu de lumière : l'ombre propre n'est jamais franche
  float sun = clamp(ndl * 0.62 + 0.38, 0.0, 1.0); sun *= sun;
  vec3 albedo = mix(needles, vec3(0.84, 0.87, 0.92), snow);
  return albedo * (SUN * sun * sh * mix(0.30, 1.0, ao) + SKY * ao * (0.62 + 0.38 * n.y) * 0.85 + SUN * 0.03 * ao);
}
`,

  solid: /* glsl */ `
uniform float uKind;
in vec3 vPos; in vec3 vNormal; in vec3 vLocal;
void main() {
  vec3 n = normalize(vNormal), albedo;
  float d = length(vPos - vec3(0, uCam.y, 0));
  if (uKind > 0.5) {
    albedo = vLocal.y > 2.22 ? vec3(0.85) : mod(vLocal.y, 0.8) < 0.4 ? vec3(0.72, 0.12, 0.022) : vec3(0.030);
  } else {
    vec4 t = texture(uNoise, vec2(vPos.x + vPos.y * 0.4, vPos.z + uS - vPos.y * 0.7) / 2.0);
    n = normalize(n + vec3(t.r - 0.5, 0.0, t.g - 0.5) * 0.6);
    albedo = vec3(0.17, 0.165, 0.165) * (0.45 + 1.0 * t.b);
    albedo = mix(albedo, vec3(0.86, 0.885, 0.92), smoothstep(0.40, 0.60, vNormal.y + (t.b - 0.5) * 0.7));
  }
  float sh = sunlight(vPos + vNormal * 0.05, 0.002);
  vec3 c = albedo * (SUN * max(dot(n, uSun), 0.0) * sh + SKY * (0.6 + 0.4 * n.y) + SUN * 0.06);
  color = vec4(encode(haze(c, d)), 1);
}`,

};
