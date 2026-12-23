// Matières et lumière de la scène Circuit (voir `Look` dans shaders.ts) : grand soleil d'été.
import type { Look } from '../shaders';

export const CIRCUIT_LOOK: Look = {
  light: /* glsl */ `
const vec3 SUN = vec3(3.4, 3.15, 2.75), SKY = vec3(0.40, 0.58, 0.92), HAZE = vec3(0.62, 0.75, 0.93);
const float HAZE_DIST = 2600.0;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
`,

  sky: /* glsl */ `
float density(vec2 p) {
  return texture(uNoise, p).b * 0.50 + texture(uNoise, p * 2.7 + 0.21).b * 0.27 + texture(uNoise, p * 6.3 + 0.57).b * 0.15 + texture(uNoise, p * 14.0).b * 0.08;
}
vec3 skyColor(vec2 q, vec3 dir) {
  float up = max(dir.y, 0.0), s = max(dot(dir, uSun), 0.0);
  vec3 sky = mix(vec3(0.040, 0.140, 0.46), vec3(0.28, 0.52, 0.90), exp(-up * 4.4));
  sky = mix(sky, HAZE * 1.15, exp(-up * 15.0) * 0.85);
  float ca = cos(uHeading), sa = sin(uHeading);
  vec2 w = vec2(dir.x * ca + dir.z * sa, dir.z * ca - dir.x * sa) / (up + 0.10), drift = vec2(uTime * 0.0007, 0.0);
  float broad = texture(uNoise, w * 0.0090 + 0.55 + drift).b;
  // cumulus de beau temps : un cœur ombré, un bord éclatant du côté du soleil
  vec2 cu = w * 0.029 + 0.37 + drift * 2.0, to = normalize(vec2(uSun.x * ca + uSun.z * sa, uSun.z * ca - uSun.x * sa)) * 0.020;
  float puff = density(cu), ahead = density(cu + to);
  float cumulus = smoothstep(0.55, 0.66, puff + (broad - 0.5) * 0.42) * smoothstep(0.035, 0.13, up);
  float shade = clamp(0.42 + (ahead - puff) * 5.0 + (puff - 0.58) * 1.7, 0.0, 1.0);
  sky = mix(sky, mix(vec3(2.3, 2.22, 2.10), vec3(0.62, 0.72, 0.90), shade), cumulus * 0.95);
  sky += SUN * (pow(s, 1800.0) * 9.0 + pow(s, 50.0) * 0.15 + pow(s, 6.0) * 0.06);
  return sky;
}
`,

  ground: /* glsl */ `
in vec3 vPos; in vec3 vNormal; in float vForest;     // vForest : gazon tondu
void main() {
  float d = length(vPos - vec3(0, uCam.y, 0)), ax = abs(vPos.x);
  vec2 w = vec2(vPos.x, vPos.z + uS);
  vec4 n1 = texture(uNoise, w / 32.0), n2 = texture(uNoise, w.yx / 8.0 + 0.3), n3 = texture(uNoise, w / 1.0);
  float near = exp(-d / 30.0);
  // bandes de tonte de 8 m : l'herbe couchée d'un sens puis de l'autre
  float t = w.y / 8.0, fw = max(fwidth(t), 0.02), stripe = clamp((abs(fract(t * 0.5) - 0.5) - 0.25) / fw + 0.5, 0.0, 1.0);
  stripe = mix(stripe, 0.5, smoothstep(0.4, 1.2, fw));
  vec3 lawn = vec3(0.070, 0.135, 0.030) * mix(0.80, 1.20, stripe), rough = mix(vec3(0.090, 0.140, 0.036), vec3(0.190, 0.190, 0.070), smoothstep(0.35, 0.70, n1.b));
  vec3 albedo = mix(rough, lawn, vForest) * (0.68 + 0.64 * mix(n2.b, n3.a * 0.5 + n3.b * 0.5, 0.65 * near + 0.1));
  // bande peinte en vert derrière le vibreur, puis terre battue au pied du mur
  float aa = fwidth(ax) + 0.01, green = 1.0 - smoothstep(5.86 - aa, 5.86 + aa, ax);
  albedo = mix(albedo, vec3(0.022, 0.150, 0.060) * (0.75 + 0.5 * n3.a), green * (0.90 - 0.35 * smoothstep(0.6, 0.8, n2.b)));
  float foot = exp(-abs(ax - 9.6) * 2.6);
  albedo = mix(albedo, vec3(0.20, 0.165, 0.105) * (0.6 + 0.8 * n3.a), foot * 0.55);
  vec2 slope = ((n2.rg - 0.5) * 0.7 + (n3.rg - 0.5) * 0.9 * near) * (1.0 - green);
  vec3 n = normalize(normalize(vNormal) + vec3(slope.x, 0, slope.y));
  float sh = sunlight(vPos, 0.0016);
  vec3 c = albedo * (SUN * max(dot(n, uSun), 0.0) * sh + SKY * (0.62 + 0.38 * n.y) * 0.80 * (1.0 - 0.45 * foot) + SUN * 0.05);
  color = vec4(encode(haze(c, d)), 1);
}`,

  road: /* glsl */ `
in vec3 vPos;
float band(float x, float a, float b) { float w = fwidth(x) * 0.75 + 0.004; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
void main() {
  float x = vPos.x, ax = abs(x), s = vPos.z + uS, d = length(vPos - vec3(0, uCam.y, 0));
  vec2 w = vec2(x, s);
  vec4 grit = texture(uNoise, w / 2.0), mid = texture(uNoise, w / 4.0 + 0.17), wide = texture(uNoise, vec2(x / 8.0, s / 64.0));
  float near = exp(-d / 20.0);
  vec3 base = vec3(0.056, 0.058, 0.063) * (0.82 + 0.36 * mid.b) * (0.50 + 1.0 * mix(0.5, grit.a, 0.30 + 0.70 * near));
  // trajectoire gommée : noire et lisse ; hors d'elle, des billes de gomme
  float line = x + 0.4 + (texture(uNoise, vec2(0.31, s / 512.0)).b - 0.5) * 2.6;
  float rubber = exp(-line * line / 0.75) * (0.75 + 0.5 * wide.b);
  float lanes = max(exp(-pow(line - 0.78, 2.0) / 0.045), exp(-pow(line + 0.78, 2.0) / 0.045));
  base *= 1.0 - clamp(0.34 * rubber + 0.34 * lanes, 0.0, 0.62);
  base *= 1.0 - 0.40 * smoothstep(0.62, 0.72, grit.b * 0.7 + mid.a * 0.3) * (1.0 - rubber) * smoothstep(1.4, 3.2, ax);
  // traces de freinage, par paires
  float mark = band(abs(x - 0.6 - (hash(vec2(floor(s / 96.0), 3.0)) - 0.5) * 3.0), 0.70, 0.90) * smoothstep(0.30, 0.45, fract(s / 96.0)) * (1.0 - smoothstep(0.62, 0.80, fract(s / 96.0)));
  base *= 1.0 - 0.38 * mark * smoothstep(0.25, 0.6, wide.b + grit.b * 0.3);
  // raccord de coulée au milieu de la piste
  base *= 1.0 - 0.35 * band(ax, -1.0, 0.012) * near;
  float gloss = 0.35 * rubber + 0.3 * lanes;
  base = mix(base, vec3(0.66, 0.66, 0.65) * (0.85 + 0.3 * mid.b), band(ax, 3.48, 3.66) * 0.95);
  // vibreurs : blocs de 2 m, bombés, noircis par les roues
  float kerb = smoothstep(3.70 - fwidth(ax) * 0.7, 3.70 + fwidth(ax) * 0.7, ax);
  float t = s / 4.0, fw = max(fwidth(t), 0.002), red = clamp((abs(fract(t) - 0.5) - 0.25) / fw + 0.5, 0.0, 1.0);
  red = mix(red, 0.5, smoothstep(0.35, 1.0, fw));
  vec3 paint = mix(vec3(0.62, 0.62, 0.60), vec3(0.46, 0.026, 0.020), red) * (0.80 + 0.35 * mid.b);
  paint *= 1.0 - 0.55 * smoothstep(0.50, 0.78, texture(uNoise, vec2(x / 3.0, s / 64.0)).b + 0.10 * grit.a) * (1.0 - smoothstep(3.75, 4.35, ax));
  base = mix(base, paint, kerb);
  float ridge = sin(s * 6.2832 / 0.25) * exp(-d / 9.0), dome = (ax - 4.1) * 0.35;
  vec2 slope = (grit.rg - 0.5) * 0.40 * near + (mid.rg - 0.5) * 0.06;
  vec3 n = normalize(vec3(slope.x, 1.0, slope.y) + kerb * vec3(sign(x) * dome, 0.0, ridge * 0.12));
  float sh = sunlight(vPos, 0.0012);
  vec3 c = base * (SUN * max(dot(n, uSun), 0.0) * sh + SKY * 0.85 + SUN * 0.05);
  vec3 v = normalize(vec3(0, uCam.y, 0) - vPos);
  float fres = 0.03 + 0.97 * pow(1.0 - max(v.y, 0.0), 5.0);
  c += HAZE * fres * (0.10 + 0.30 * gloss + 0.05 * kerb) * mix(0.6, 1.0, sh);
  c += SUN * pow(max(dot(n, normalize(v + uSun)), 0.0), 60.0) * (0.05 + 0.25 * gloss + 0.10 * kerb) * sh;
  // tremblement de chaleur au loin
  c = mix(c, HAZE * 0.92, 0.40 * smoothstep(130.0, 300.0, d) * smoothstep(0.40, 0.60, texture(uNoise, vec2(x / 40.0, d / 160.0 + uS / 512.0)).b) * (1.0 - kerb));
  float a = 1.0 - smoothstep(4.52, 4.52 + 0.03 + fwidth(ax), ax);
  color = vec4(encode(haze(c, d)), a);
}`,

  leaf: /* glsl */ `
// moitié gauche de la texture : feuillages ; moitié droite : herbes
vec4 leaf(vec2 uv, vec3 n, out float thin) {
  thin = 0.0;
  if (uv.x > 1.5) return vec4(0.120, 0.090, 0.065, 1);
  vec4 t = texture(uLeaf, vec2(uv.x, 1.0 - uv.y));
  float light = t.r / max(t.a, 0.01);
  if (uv.x > 0.5) { thin = 1.0; return vec4(mix(vec3(0.050, 0.095, 0.022), vec3(0.145, 0.215, 0.055), light), t.a); }
  thin = 0.5;
  return vec4(mix(vec3(0.028, 0.054, 0.013), vec3(0.120, 0.180, 0.045), light), t.a);
}
`,

  leafLight: /* glsl */ `
vec3 leafLight(vec3 albedo, vec3 n, float ao, float sh, float thin) {
  if (thin > 0.7) return albedo * (SUN * sh * (0.25 + 0.60 * ao) * 0.85 + SKY * (0.35 + 0.65 * ao) * 0.85);
  float wrap = clamp(dot(n, uSun) * 0.62 + 0.38, 0.0, 1.0);
  return albedo * (SUN * (wrap * wrap * 1.05 + 0.06) * sh * mix(0.25, 1.0, ao) + SKY * ao * (0.62 + 0.38 * n.y) * 0.95 + SUN * vec3(0.05, 0.07, 0.01) * ao);
}
`,

  solid: /* glsl */ `
uniform float uKind;
in vec3 vPos; in vec3 vNormal; in vec3 vLocal; flat in float vTag;
float inBox(vec2 p, vec2 c, vec2 h) { vec2 q = abs(p - c) - h; float d = max(q.x, q.y); return clamp(0.5 - d / max(fwidth(d), 1e-4), 0.0, 1.0); }
// chiffres peints au pochoir, dans une case de 0,24 × 0,46 m
float digit(vec2 p, float n) {
  float top = inBox(p, vec2(0, 0.20), vec2(0.12, 0.035)), mid = inBox(p, vec2(0), vec2(0.12, 0.035)), low = inBox(p, vec2(0, -0.20), vec2(0.12, 0.035));
  float ru = inBox(p, vec2(0.09, 0.10), vec2(0.035, 0.13)), rd = inBox(p, vec2(0.09, -0.10), vec2(0.035, 0.13));
  float lu = inBox(p, vec2(-0.09, 0.10), vec2(0.035, 0.13)), ld = inBox(p, vec2(-0.09, -0.10), vec2(0.035, 0.13));
  if (n < 0.5) return max(max(top, low), max(max(ru, rd), max(lu, ld)));
  if (n < 1.5) return max(inBox(p, vec2(0.02, 0), vec2(0.04, 0.235)), inBox(p, vec2(-0.04, 0.16), vec2(0.05, 0.035)));
  if (n < 2.5) return max(max(max(top, mid), low), max(ru, ld));
  return max(max(max(top, mid), low), max(ru, rd));
}
vec3 brand(float k) {
  k = mod(k, 6.0);
  return k < 0.5 ? vec3(0.66, 0.030, 0.026) : k < 1.5 ? vec3(0.014, 0.115, 0.45) : k < 2.5 ? vec3(0.86, 0.52, 0.030) : k < 3.5 ? vec3(0.016) : k < 4.5 ? vec3(0.80) : vec3(0.010, 0.27, 0.095);
}
vec3 ink(float k) { k = mod(k, 6.0); return k < 0.5 ? vec3(0.85) : k < 1.5 ? vec3(0.86, 0.52, 0.03) : k < 2.5 ? vec3(0.016) : k < 3.5 ? vec3(0.86, 0.52, 0.03) : k < 4.5 ? vec3(0.66, 0.03, 0.026) : vec3(0.85); }
void main() {
  vec3 n = normalize(vNormal), albedo = vec3(0.5);
  float d = length(vPos - vec3(0, uCam.y, 0)), a = 1.0, open = 1.0, shine = 0.0, sh = -1.0;
  vec4 grime = texture(uNoise, vec2(vPos.x + vPos.z + uS, vPos.y * 1.5) / 4.0);
  if (uKind < 0.5) {
    // mur : béton, panneau peint côté piste
    float z = vLocal.z, face = step(0.5, -sign(vPos.x) * n.x), id = floor(hash(vec2(floor((vPos.z + uS) / 12.0), sign(vPos.x))) * 6.0);
    float ad = face * inBox(vec2(z, vLocal.y), vec2(0.0, 0.54), vec2(5.62, 0.38));
    vec2 m = vec2(z * sign(vPos.x), vLocal.y);
    float logo = max(inBox(m, vec2(-1.5, 0.54), vec2(2.8, 0.12)), inBox(m, vec2(3.1, 0.54), vec2(0.9, 0.22)));
    albedo = vec3(0.50, 0.50, 0.48) * (0.70 + 0.55 * grime.b);
    albedo = mix(albedo, mix(brand(id), ink(id), logo), ad);
    albedo *= mix(0.62, 1.0, smoothstep(0.0, 0.30, vLocal.y + (grime.b - 0.5) * 0.25)) * (1.0 - 0.5 * inBox(vec2(z, 0), vec2(6.0, 0), vec2(0.02, 1.0)));
    if (vLocal.y > 0.985) albedo = vec3(0.66);
    shine = 0.10 * ad;
  } else if (uKind < 1.5) { albedo = vec3(0.30, 0.33, 0.36); shine = 0.25;
  } else if (uKind < 2.5) {
    // pneus : gomme, ou colonnes peintes
    float col = floor(vLocal.z / 0.64 + 3.0);
    albedo = vTag > 0.5 ? (mod(col, 2.0) < 0.5 ? vec3(0.60, 0.035, 0.028) : vec3(0.74)) : vec3(0.026, 0.027, 0.029);
    albedo *= 0.65 + 0.6 * grime.b;
    float seam = abs(fract(vLocal.y / 0.225) - 0.5) * 2.0;
    open = 1.0 - 0.6 * smoothstep(0.75, 1.0, seam) * step(abs(n.y), 0.7); shine = 0.06;
    if (n.y > 0.5 && length(vec2(vLocal.x, fract(vLocal.z / 0.64) * 0.64 - 0.32)) < 0.18) open = 0.2;
  } else if (uKind < 3.5) {
    // poste de commissaire
    albedo = vec3(0.78, 0.79, 0.80);
    if (vLocal.x > 0.87) albedo = vec3(0.020, 0.36, 0.085);
    else if (vLocal.x > 0.80 && vLocal.y < 3.4 && abs(vLocal.z + 0.3) < 0.05) albedo = vec3(0.12, 0.13, 0.15);
    else if (vLocal.y > 2.09) albedo = vec3(0.22, 0.24, 0.27);
    else {
      vec2 p = vec2(abs(n.x) > 0.5 ? vLocal.z : vLocal.x, vLocal.y);
      albedo = mix(albedo, vec3(0.86, 0.24, 0.020), inBox(p, vec2(0, 0.64), vec2(2.0, 0.11)));
      float glass = inBox(p, vec2(0, 1.45), vec2(0.50, 0.30)); albedo = mix(albedo, vec3(0.020, 0.030, 0.040), glass); shine = 0.6 * glass;
    }
  } else if (uKind < 4.5) {
    albedo = vec3(0.10);
    if (n.z < -0.5 && vLocal.y > 0.86) {
      vec2 p = vec2(vLocal.x, vLocal.y - 1.29);
      float text = max(digit(p + vec2(0.34, 0), vTag), max(digit(p, 0.0), digit(p - vec2(0.34, 0), 0.0)));
      albedo = mix(vec3(0.030), vec3(0.84), inBox(p, vec2(0), vec2(0.56, 0.39))); albedo = mix(albedo, vec3(0.020), text);
    }
  } else if (uKind < 5.5) {
    albedo = vec3(0.42, 0.45, 0.48); shine = 0.3;
    if (vLocal.y > 26.0) {
      vec2 q = vec2(vLocal.x + 2.05, vLocal.y - 26.12) / vec2(0.82, 0.85), f = fract(q) - 0.5;
      float lamp = step(n.z, -0.5) * (1.0 - smoothstep(0.34, 0.42, length(f))); albedo = mix(vec3(0.11), vec3(0.85, 0.90, 0.95), lamp); shine = lamp;
    }
  } else if (uKind < 7.5) {
    float row = floor(vLocal.x / 0.85 + 0.001);
    if (uKind < 6.5) {
      albedo = vec3(0.56, 0.57, 0.58) * (0.8 + 0.4 * grime.b);
      if (vLocal.x < -0.01) albedo = mix(vec3(0.62), brand(floor((vLocal.z + 27.0) / 9.0)), inBox(vec2(vLocal.z, vLocal.y), vec2(0, 1.55), vec2(26.8, 0.55)));
      else if (vLocal.y > 12.0) { albedo = vec3(0.80, 0.82, 0.84); open = n.y < 0.0 ? 0.45 : 1.0; }
      else if (vLocal.y > 0.9 && vLocal.x < 12.7) albedo = vec3(0.045, 0.125, 0.34);
    } else {
      // spectateurs : une silhouette par siège, un siège sur huit reste vide
      float u = vLocal.z / 0.54, id = floor(u), r = hash(vec2(id, row + 3.0)), y = vLocal.y - (1.5 + row * 0.52);
      vec2 p = vec2((fract(u) - 0.5) * 0.54 + (r - 0.5) * 0.08, y - 0.12 * hash(vec2(id, row + 9.0)));
      float head = length((p - vec2(0, 0.74)) / vec2(0.095, 0.120)) - 1.0, body = length(max(abs(p - vec2(0, 0.32)) - vec2(0.10, 0.22), 0.0)) - 0.09;
      float far = smoothstep(0.35, 0.9, fwidth(u));
      a = mix(max(step(head, 0.0), step(body, 0.0)), 0.62 * step(y, 0.85), far) * step(0.12, r);
      vec3 shirt = brand(floor(hash(vec2(id, row)) * 6.0)); shirt = mix(shirt, vec3(0.75), step(0.72, hash(vec2(id, row + 5.0))));
      vec3 skin = mix(vec3(0.42, 0.22, 0.13), vec3(0.075, 0.040, 0.024), step(0.75, hash(vec2(id, row + 7.0)))), hair = vec3(0.045, 0.028, 0.018);
      albedo = head < 0.0 ? mix(skin, hair, step(0.78, p.y)) : shirt * (0.75 + 0.5 * r);
      if (a < 0.05) discard;
      n = normalize(vec3(n.x, 0.8, n.z));
    }
    // l'auvent garde le haut des gradins à l'ombre
    // (l'auvent couvre 1,5 m < x < 14 m vers 14,5 m de haut ; lean : vers où penchent les rayons)
    float lean = uSun.x * sign(vPos.x) / uSun.y, hit = vLocal.x + (14.5 - vLocal.y) * lean;
    sh = vLocal.y > 12.0 ? 1.0 : 1.0 - smoothstep(1.2, 1.8, hit) * (1.0 - smoothstep(13.5, 14.5, hit));
  } else if (uKind < 8.5) { color = vec4(encode(haze(vec3(0.17, 0.19, 0.21), d)), 1); return;
  } else {
    // grillage : losanges de près, simple voile de loin
    vec2 p = vec2(vLocal.z + vLocal.y, vLocal.z - vLocal.y) / 0.085, w = fwidth(p), l = abs(fract(p) - 0.5);
    vec2 line = clamp((0.055 - l) / max(w, 1e-3) + 0.5, 0.0, 1.0);
    a = mix(max(line.x, line.y), 0.20, smoothstep(0.25, 0.7, max(w.x, w.y)));
    if (a < 0.05) discard;
    albedo = vec3(0.34, 0.37, 0.40);
  }
  if (sh < 0.0) sh = sunlight(vPos + n * 0.08, 0.0018);
  vec3 v = normalize(vec3(0, uCam.y, 0) - vPos);
  vec3 bounce = vec3(0.10, 0.19, 0.05) * SUN * 0.20 * (0.5 - 0.5 * n.y);
  vec3 c = albedo * (SUN * max(dot(n, uSun), 0.0) * sh + (SKY * (0.6 + 0.4 * n.y) * 0.95 + bounce) * open + SUN * 0.03 * open);
  c += shine * (HAZE * pow(1.0 - max(dot(n, v), 0.0), 4.0) * 0.5 + SUN * pow(max(dot(n, normalize(v + uSun)), 0.0), 40.0) * 0.5 * sh);
  color = vec4(encode(haze(c, d)), a);
}`,
};
