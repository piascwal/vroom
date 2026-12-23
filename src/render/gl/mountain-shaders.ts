// Shaders de la scène Montagne.
//
// Repère : x = écart latéral, y = hauteur, z = distance devant la voiture, en mètres. La
// projection est celle du canevas 2D (voir camera.ts) : mêmes focale, hauteur d'œil, horizon et
// courbure, pour que les véhicules dessinés en 2D par-dessus restent posés sur la route.

const COMMON = /* glsl */ `
uniform vec4 uCam;      // focale (px), hauteur de l'œil (m), horizon (px depuis le haut), distance du bas de l'écran (m)
uniform vec3 uView;     // largeur, hauteur (px), courbure du virage au loin (px)
uniform vec3 uSun;      // direction du soleil dans le repère de la voiture
uniform float uS;       // mètres parcourus, modulo 3072 (multiple de tous les motifs répétés)
uniform mat4 uShadowMat;
const vec3 SUN = vec3(3.3, 2.95, 2.45), SKY = vec3(0.42, 0.62, 0.98), HAZE = vec3(0.60, 0.74, 0.90);
`;

const VERTEX = COMMON + /* glsl */ `
vec4 project(vec3 p) {
  float far = max(0.0, (1.0 - uCam.w / max(p.z, uCam.w)) - 0.62) / 0.38;
  float bend = uView.z * pow(far, 3.2);
  const float NEAR = 0.5, FAR = 900.0;
  return vec4(2.0 * (uCam.x * p.x + bend * p.z) / uView.x,
              p.z * (1.0 - 2.0 * uCam.z / uView.y) + 2.0 * uCam.x * (p.y - uCam.y) / uView.y,
              (p.z * (FAR + NEAR) - 2.0 * FAR * NEAR) / (FAR - NEAR), p.z);
}
`;

const FRAGMENT = COMMON + /* glsl */ `
uniform sampler2DShadow uShadow;
uniform sampler2D uNoise;      // rg : pente, b : hauteur, a : grain
out vec4 color;
vec3 encode(vec3 c) {
  c *= 0.72;
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
vec3 haze(vec3 c, float d) { return mix(c, HAZE, 1.0 - exp(-pow(d / 2300.0, 1.2))); }
// ombre portée adoucie ; hors de la carte, on est au soleil
float sunlight(vec3 p, float bias) {
  vec3 q = (uShadowMat * vec4(p, 1.0)).xyz;
  vec2 e = abs(q.xy - 0.5);
  float edge = smoothstep(0.42, 0.495, max(e.x, e.y));
  if (edge >= 1.0 || q.z > 1.0) return 1.0;
  q.z -= bias;
  const float t = 1.1 / 2048.0;
  float l = texture(uShadow, q) * 2.0
    + texture(uShadow, q + vec3(t, t, 0)) + texture(uShadow, q + vec3(-t, t, 0))
    + texture(uShadow, q + vec3(t, -t, 0)) + texture(uShadow, q + vec3(-t, -t, 0));
  return mix(l / 6.0, 1.0, edge);
}
`;

export const SKY_VS = /* glsl */ `
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1), 0.99999, 1); }`;

export const SKY_FS = FRAGMENT + /* glsl */ `
uniform sampler2D uPano;
uniform vec2 uPanoState;       // opacité, hauteur angulaire de l'image (rad)
uniform float uHeading, uTime, uPixel;
float density(vec2 p) {
  return texture(uNoise, p).b * 0.52 + texture(uNoise, p * 2.7 + 0.21).b * 0.26 + texture(uNoise, p * 6.3 + 0.57).b * 0.14 + texture(uNoise, p * 14.0).b * 0.08;
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, 0.0) * uPixel;
  px.y = uView.y - gl_FragCoord.y * uPixel;
  vec2 q = vec2(px.x - uView.x * 0.5, uCam.z - px.y) / uCam.x;
  vec3 dir = normalize(vec3(q.x, q.y, 1.0));
  float az = atan(q.x) + uHeading, el = atan(q.y, sqrt(1.0 + q.x * q.x));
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
  vec3 c = encode(sky);
  vec4 m = texture(uPano, vec2(az / 6.2831853 + 0.5, 1.0 - max(el, 0.0005) / uPanoState.y));
  float inside = step(el, uPanoState.y * 0.995);
  c = mix(c, m.rgb / max(m.a, 0.001), m.a * inside * uPanoState.x);
  color = vec4(c, 1);
}`;

export const GROUND_VS = VERTEX + /* glsl */ `
uniform highp sampler2D uHeights;     // r : hauteur, g : densité de la forêt ; une ligne par pas de route
uniform float uLats[COLS];
uniform vec3 uGrid;                   // z de la première ligne, première ligne dans l'anneau, pas (m)
out vec3 vPos; out vec3 vNormal; out float vForest;
vec2 at(int c, int r) {
  return texelFetch(uHeights, ivec2(clamp(c, 0, COLS - 1), (int(uGrid.y) + clamp(r, 0, ROWS - 1)) % ROWS), 0).rg;
}
void main() {
  int c = gl_VertexID % COLS, r = gl_VertexID / COLS;
  vec2 h = at(c, r);
  int c0 = max(c - 1, 0), c1 = min(c + 1, COLS - 1), r0 = max(r - 1, 0), r1 = min(r + 1, ROWS - 1);
  float gx = (at(c1, r).r - at(c0, r).r) / (uLats[c1] - uLats[c0]);
  float gz = (at(c, r1).r - at(c, r0).r) / (float(r1 - r0) * uGrid.z);
  vPos = vec3(uLats[c], h.r, uGrid.x + float(r) * uGrid.z);
  vNormal = vec3(-gx, 1.0, -gz);
  vForest = h.g;
  gl_Position = project(vPos);
}`;

export const GROUND_FS = FRAGMENT + /* glsl */ `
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
}`;

export const ROAD_VS = VERTEX + /* glsl */ `
uniform vec3 uGrid;
out vec3 vPos;
void main() {
  // bande de deux colonnes, resserrée près de la voiture
  int r = gl_VertexID / 2;
  float t = float(r) / 160.0;
  vPos = vec3((gl_VertexID % 2 == 0 ? -4.75 : 4.75), 0.0, 1.0 + 640.0 * t * t);
  gl_Position = project(vPos);
}`;

export const ROAD_FS = FRAGMENT + /* glsl */ `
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
}`;

const FIR_LIGHT = /* glsl */ `
vec3 firLight(vec3 needles, vec3 n, float ao, float sh, float snow) {
  float ndl = dot(n, uSun);
  // un feuillage laisse filtrer un peu de lumière : l'ombre propre n'est jamais franche
  float sun = clamp(ndl * 0.62 + 0.38, 0.0, 1.0); sun *= sun;
  vec3 albedo = mix(needles, vec3(0.84, 0.87, 0.92), snow);
  return albedo * (SUN * sun * sh * mix(0.30, 1.0, ao) + SKY * ao * (0.62 + 0.38 * n.y) * 0.85 + SUN * 0.03 * ao);
}
`;
const NEEDLES = /* glsl */ `
// couleur d'une branche d'après la texture (rouge : clarté, vert : neige retenue)
vec4 branch(vec2 uv, vec3 n, out float snow) {
  if (uv.x > 1.5) { snow = 0.0; return vec4(0.040, 0.030, 0.024, 1); }
  vec4 t = texture(uBranch, vec2(uv.x, 1.0 - uv.y));
  snow = clamp(t.g / max(t.a, 0.01), 0.0, 1.0) * smoothstep(0.10, 0.60, n.y);
  return vec4(mix(vec3(0.007, 0.015, 0.012), vec3(0.040, 0.066, 0.036), t.r / max(t.a, 0.01)), t.a);
}
`;

export const FIR_VS = VERTEX + /* glsl */ `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal; layout(location=2) in vec2 aUv; layout(location=3) in float aAo;
layout(location=4) in vec4 iPlace;    // x, y, z du pied, hauteur
layout(location=5) in vec3 iKind;     // miroir, teinte, opacité
out vec3 vPos; out vec3 vNormal; out vec2 vUv; out float vAo; out float vTone; out float vFade; out vec3 vShade;
void main() {
  vec3 q = vec3(aPos.x * iKind.x, aPos.y, aPos.z);
  vNormal = vec3(aNormal.x * iKind.x, aNormal.yz);
  vPos = iPlace.xyz + q * iPlace.w;
  vShade = vPos + uSun * iPlace.w * 0.20;
  vUv = aUv; vAo = aAo; vTone = iKind.y; vFade = iKind.z;
  gl_Position = project(vPos);
}`;

export const FIR_FS = FRAGMENT + FIR_LIGHT + /* glsl */ `
uniform sampler2D uBranch;
in vec3 vPos; in vec3 vNormal; in vec2 vUv; in float vAo; in float vTone; in float vFade; in vec3 vShade;
` + NEEDLES + /* glsl */ `
void main() {
  vec3 n = normalize(vNormal);
  float snow; vec4 t = branch(vUv, n, snow);
  float a = clamp((t.a - 0.42) / max(fwidth(t.a), 0.05) + 0.5, 0.0, 1.0) * vFade;
  if (a < 0.05) discard;
  float d = length(vPos - vec3(0, uCam.y, 0));
  vec3 c = firLight(t.rgb * (0.75 + 0.5 * vTone), n, vAo, sunlight(vShade, 0.0), snow);
  color = vec4(encode(haze(c, d)), a);
}`;

// Cuisson de l'imposteur : la géométrie vue de face, en deux images (matière, normales)
export const BAKE_VS = /* glsl */ `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal; layout(location=2) in vec2 aUv; layout(location=3) in float aAo;
uniform float uHalf;
out vec3 vNormal; out vec2 vUv; out float vAo;
void main() { vNormal = aNormal; vUv = aUv; vAo = aAo; gl_Position = vec4(aPos.x / uHalf, aPos.y / 1.02 * 2.0 - 1.0, aPos.z, 1); }`;
export const BAKE_FS = /* glsl */ `
uniform sampler2D uBranch;
in vec3 vNormal; in vec2 vUv; in float vAo;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB;
` + NEEDLES + /* glsl */ `
void main() {
  vec3 n = normalize(vNormal);
  float snow; vec4 t = branch(vUv, n, snow);
  if (t.a < 0.42) discard;
  oA = vec4(sqrt(t.rgb), 1); oB = vec4(n.xy * 0.5 + 0.5, vAo, snow);
}`;

export const FAR_VS = VERTEX + /* glsl */ `
layout(location=4) in vec4 iPlace;    // latéral, hauteur du pied, position dans la tranche, hauteur
layout(location=5) in vec3 iKind;     // variante, miroir, teinte
uniform float uChunkZ, uHalf, uVariants;
uniform vec2 uFade;                   // distances de fondu avec la géométrie proche
uniform highp sampler2DShadow uShadow;
out vec2 vUv; out vec4 vTone; out float vDist; out vec3 vRight;
float lit(vec3 p) {
  vec3 q = (uShadowMat * vec4(p, 1.0)).xyz;
  if (any(greaterThan(abs(q.xy - 0.5), vec2(0.47)))) return 1.0;
  return textureLod(uShadow, q, 0.0);
}
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec3 foot = vec3(iPlace.x, iPlace.y, uChunkZ + iPlace.z);
  float d = length(foot.xz);
  float fade = smoothstep(uFade.x, uFade.y, d);
  if (foot.z < 0.5 || fade <= 0.0) { gl_Position = vec4(0, 0, 2, 1); return; }
  vec2 to = foot.xz / d;
  vRight = vec3(to.y, 0, -to.x);
  float H = iPlace.w;
  vec3 p = foot + vRight * (k.x * 2.0 - 1.0) * uHalf * H + vec3(0, k.y * 1.02 * H, 0);
  vUv = vec2((iKind.x + (iKind.y > 0.0 ? k.x : 1.0 - k.x)) / uVariants, k.y);
  float sh = lit(foot + vec3(0, (0.15 + 0.75 * k.y) * H, 0) + uSun * H * 0.24);
  vTone = vec4(iKind.z, fade, sh, iKind.y);
  vDist = d;
  gl_Position = project(p);
}`;

export const FAR_FS = FRAGMENT + FIR_LIGHT + /* glsl */ `
uniform sampler2D uFarA, uFarB;
in vec2 vUv; in vec4 vTone; in float vDist; in vec3 vRight;
void main() {
  vec4 t = texture(uFarA, vUv);
  // le mip-map grignote la découpe : on la regonfle avec la distance
  float cut = mix(0.42, 0.24, smoothstep(40.0, 220.0, vDist));
  float a = clamp((t.a - cut) / max(fwidth(t.a), 0.08) + 0.5, 0.0, 1.0) * vTone.y;
  if (a < 0.06) discard;
  vec4 m = texture(uFarB, vUv) / max(t.a, 0.01);
  vec2 q = m.rg * 2.0 - 1.0; q.x *= vTone.w;
  vec3 n = normalize(vRight * q.x + vec3(0, q.y, 0) + vec3(-vRight.z, 0, vRight.x) * -sqrt(max(0.0, 1.0 - dot(q, q))));
  vec3 needles = t.rgb / max(t.a, 0.01); needles *= needles;
  vec3 c = firLight(needles * (0.75 + 0.5 * vTone.x), n, clamp(m.b, 0.0, 1.0), vTone.z, clamp(m.a, 0.0, 1.0));
  color = vec4(encode(haze(c, vDist)), a);
}`;

// Carte d'ombres : chaque sapin y est son imposteur, tourné vers le soleil
export const SHADOW_VS = COMMON + /* glsl */ `
layout(location=4) in vec4 iPlace; layout(location=5) in vec3 iKind;
uniform float uChunkZ, uHalf, uVariants;
out vec2 vUv;
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 r = normalize(vec2(uSun.z, -uSun.x));
  vec3 p = vec3(iPlace.x, iPlace.y, uChunkZ + iPlace.z) + vec3(r.x, 0, r.y) * (k.x * 2.0 - 1.0) * uHalf * iPlace.w + vec3(0, k.y * 1.02 * iPlace.w, 0);
  vUv = vec2((iKind.x + k.x) / uVariants, k.y);
  gl_Position = vec4((uShadowMat * vec4(p, 1)).xyz * 2.0 - 1.0, 1);
}`;
export const SHADOW_FS = /* glsl */ `
uniform sampler2D uFarA; in vec2 vUv;
void main() { if (texture(uFarA, vUv).a < 0.4) discard; }`;

// Objets pleins : rochers et jalons à neige
export const SOLID_VS = VERTEX + /* glsl */ `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal;
layout(location=4) in vec4 iPlace; layout(location=5) in vec2 iTurn;
out vec3 vPos; out vec3 vNormal; out float vUp;
void main() {
  float c = cos(iTurn.x), s = sin(iTurn.x);
  vec3 q = vec3(aPos.x * c + aPos.z * s, aPos.y, aPos.z * c - aPos.x * s);
  vNormal = vec3(aNormal.x * c + aNormal.z * s, aNormal.y, aNormal.z * c - aNormal.x * s);
  vPos = iPlace.xyz + q * iPlace.w;
  vUp = aPos.y;
  gl_Position = project(vPos);
}`;
export const SOLID_FS = FRAGMENT + /* glsl */ `
uniform float uPole;
in vec3 vPos; in vec3 vNormal; in float vUp;
void main() {
  vec3 n = normalize(vNormal), albedo;
  float d = length(vPos - vec3(0, uCam.y, 0));
  if (uPole > 0.5) {
    albedo = vUp > 2.22 ? vec3(0.85) : mod(vUp, 0.8) < 0.4 ? vec3(0.72, 0.12, 0.022) : vec3(0.030);
  } else {
    vec4 t = texture(uNoise, vec2(vPos.x + vPos.y * 0.4, vPos.z + uS - vPos.y * 0.7) / 2.0);
    n = normalize(n + vec3(t.r - 0.5, 0.0, t.g - 0.5) * 0.6);
    albedo = vec3(0.17, 0.165, 0.165) * (0.45 + 1.0 * t.b);
    albedo = mix(albedo, vec3(0.86, 0.885, 0.92), smoothstep(0.40, 0.60, vNormal.y + (t.b - 0.5) * 0.7));
  }
  float sh = sunlight(vPos + vNormal * 0.05, 0.002);
  vec3 c = albedo * (SUN * max(dot(n, uSun), 0.0) * sh + SKY * (0.6 + 0.4 * n.y) + SUN * 0.06);
  color = vec4(encode(haze(c, d)), 1);
}`;

// Flocons : poudrerie légère, dans un volume qui se referme sur lui-même autour de la voiture
export const FLAKE_VS = VERTEX + /* glsl */ `
layout(location=0) in vec4 aSeed;
uniform float uTime, uPixel;
out float vA;
void main() {
  vec3 box = vec3(26, 9, 32);
  float sway = sin(uTime * (0.6 + aSeed.w) + aSeed.x * 40.0) * 0.5;
  vec3 p = vec3(aSeed.x * box.x + sway + uTime * 0.5, aSeed.y * box.y - uTime * (0.7 + aSeed.w * 0.5), aSeed.z * box.z - uS);
  p = mod(p, box) + vec3(-box.x * 0.5, 0.05, 1.6);
  gl_Position = project(p);
  float size = (0.018 + 0.022 * aSeed.w) * uCam.x / p.z;
  gl_PointSize = clamp(size / uPixel, 1.5, 26.0);
  vA = min(1.0, size / uPixel / 1.5) * smoothstep(box.z, box.z * 0.6, p.z) * smoothstep(1.6, 4.5, p.z) * 0.85;
}`;
export const FLAKE_FS = /* glsl */ `
in float vA; out vec4 color;
void main() { float r = length(gl_PointCoord - 0.5) * 2.0; color = vec4(0.98, 0.99, 1.0, (1.0 - smoothstep(0.25, 1.0, r)) * vA); }`;
