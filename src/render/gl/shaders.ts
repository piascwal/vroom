// Shaders communs aux paysages en 3D : projection, ombres, voile de distance, plantes.
// Chaque scène fournit ses matières et sa lumière dans un `Look`.
//
// Repère : x = écart latéral, y = hauteur, z = distance devant la voiture, en mètres. La
// projection est celle du canevas 2D (voir camera.ts) : mêmes focale, hauteur d'œil, horizon et
// courbure, pour que les véhicules dessinés en 2D par-dessus restent posés sur la route.

/** Ce qu'une scène apporte : des morceaux de GLSL insérés dans les programmes communs. */
export interface Look {
  /** Constantes SUN, SKY, HAZE (couleurs linéaires) et HAZE_DIST (mètres) ; `uPano`, `uHeading` et `uTime` y sont lisibles. */
  light: string;
  /** `vec3 skyColor(vec2 q, vec3 dir)` */
  sky: string;
  /** Programmes de fragment complets du sol (s'il y en a un), de la route et des objets pleins. */
  ground?: string; road: string; solid: string;
  /** `vec4 leaf(vec2 uv, vec3 n, out float extra)` : matière d'une feuille ; `extra` est propre à la scène. */
  leaf?: string;
  /** `vec3 leafLight(vec3 albedo, vec3 n, float ao, float sh, float extra)` ; le point éclairé est `gPos`. */
  leafLight?: string;
  /** `vec3 glare(vec3 dir)` : éblouissement ajouté par-dessus toute l'image, si la scène en a un. */
  glare?: string;
}

// scènes sans plantes
const NO_LEAF = 'vec4 leaf(vec2 uv, vec3 n, out float extra) { extra = 0.0; return vec4(0); }\n';
const NO_LIGHT = 'vec3 leafLight(vec3 albedo, vec3 n, float ao, float sh, float extra) { return albedo; }\n';

const COMMON = /* glsl */ `
uniform vec4 uCam;      // focale (px), hauteur de l'œil (m), horizon (px depuis le haut), distance du bas de l'écran (m)
uniform vec3 uView;     // largeur, hauteur (px), courbure du virage au loin (px)
uniform vec3 uSun;      // direction du soleil dans le repère de la voiture
uniform float uS;       // mètres parcourus, modulo 3072 (multiple de tous les motifs répétés)
uniform mat4 uShadowMat;
uniform float uTime;    // secondes
uniform vec3 uFlash;    // éclair : force 0..1, écart latéral (tangente de l'angle), numéro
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
uniform float uWind;    // écart de la cime des plantes, en fraction de leur hauteur
float gust(vec3 foot) {
  float s = (foot.z + uS) * 6.2831853 / 3072.0;
  return uWind * (0.7 + sin(uTime * 1.9 + foot.x * 0.13 + s * 20.0) + 0.5 * sin(uTime * 4.3 + foot.x * 0.7 + s * 61.0));
}
`;

const fragment = (look: Look): string => COMMON + /* glsl */ `
uniform sampler2D uNoise;      // rg : pente, b : hauteur, a : grain
uniform sampler2D uPano;
uniform vec2 uPanoState;       // opacité, hauteur angulaire de l'image (rad ; 0 : pas d'horizon à poser sur le ciel)
uniform float uHeading, uPixel;
` + look.light + /* glsl */ `
uniform sampler2DShadow uShadow;
out vec4 color;
vec3 gPos;                      // point éclairé, pour les plantes (voir leafLight)
vec3 encode(vec3 c) {
  c *= 0.72;
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
vec3 haze(vec3 c, float d) { return mix(c, HAZE, 1.0 - exp(-pow(d / HAZE_DIST, 1.2))); }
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

export const skyFragment = (look: Look): string => fragment(look) + /* glsl */ `
` + look.sky + /* glsl */ `
void main() {
  vec2 px = vec2(gl_FragCoord.x, 0.0) * uPixel;
  px.y = uView.y - gl_FragCoord.y * uPixel;
  vec2 q = vec2(px.x - uView.x * 0.5, uCam.z - px.y) / uCam.x;
  vec3 dir = normalize(vec3(q.x, q.y, 1.0));
  float az = atan(q.x) + uHeading, el = atan(q.y, sqrt(1.0 + q.x * q.x));
  vec3 sky = skyColor(q, dir);
  vec3 c = encode(sky);
  if (uPanoState.y <= 0.0) { color = vec4(c, 1); return; }
  vec4 m = texture(uPano, vec2(az / 6.2831853 + 0.5, 1.0 - max(el, 0.0005) / uPanoState.y));
  float inside = step(el, uPanoState.y * 0.995);
  c = mix(c, min(m.rgb / max(m.a, 0.001) * (1.0 + 0.9 * uFlash.x), 1.0), m.a * inside * uPanoState.x);
  color = vec4(c, 1);
}`;

export const GROUND_VS = VERTEX + /* glsl */ `
uniform highp sampler2D uHeights;     // r : hauteur, g : couverture ; une ligne par pas de route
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
  // aucun sommet derrière la voiture : les triangles qui la traversent passaient devant la route
  vPos = vec3(uLats[c], h.r, max(uGrid.x + float(r) * uGrid.z, 0.2));
  vNormal = vec3(-gx, 1.0, -gz);
  vForest = h.g;
  gl_Position = project(vPos);
}`;

export const groundFragment = (look: Look): string => fragment(look) + (look.ground ?? '');

export const ROAD_VS = VERTEX + /* glsl */ `
uniform vec3 uGrid;
out vec3 vPos;
void main() {
  // bande de deux colonnes, resserrée près de la voiture ; un écran tout en hauteur voit jusqu'à 0,6 m
  int r = gl_VertexID / 2;
  float t = float(r) / 160.0;
  vPos = vec3((gl_VertexID % 2 == 0 ? -4.75 : 4.75), 0.0, 0.3 + 640.0 * t * t);
  gl_Position = project(vPos);
}`;

export const roadFragment = (look: Look): string => fragment(look) + look.road;

export const PLANT_VS = VERTEX + /* glsl */ `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal; layout(location=2) in vec2 aUv; layout(location=3) in float aAo;
layout(location=4) in vec4 iPlace;    // x, y, z du pied, hauteur
layout(location=5) in vec3 iKind;     // miroir, teinte, opacité
uniform float uChunkZ, uRange;        // origine des z ; portée des herbes (0 : pas de limite)
out vec3 vPos; out vec3 vNormal; out vec2 vUv; out float vAo; out float vTone; out float vFade; out vec3 vShade;
void main() {
  vec3 q = vec3(aPos.x * iKind.x, aPos.y, aPos.z);
  vNormal = vec3(aNormal.x * iKind.x, aNormal.yz);
  if (uRange <= 0.0) {
    // la plante garde la face que montrait son image au moment où elle a pris sa place (vers 42 m)
    float s = clamp(iPlace.x / 42.0, -1.0, 1.0), c = sqrt(1.0 - s * s);
    q = vec3(q.x * c + q.z * s, q.y, q.z * c - q.x * s);
    vNormal = vec3(vNormal.x * c + vNormal.z * s, vNormal.y, vNormal.z * c - vNormal.x * s);
  }
  vec3 foot = iPlace.xyz + vec3(0, 0, uChunkZ);
  float keep = uRange > 0.0 ? 1.0 - smoothstep(uRange * 0.55, uRange, length(foot)) : 1.0;
  if (keep <= 0.0) { gl_Position = vec4(0, 0, 2, 1); return; }
  // les herbes plient bien plus que les arbres
  q.x += gust(foot) * q.y * q.y * (uRange > 0.0 ? 7.0 : 1.0);
  vPos = foot + q * iPlace.w * vec3(1, keep, 1);
  vShade = vPos + uSun * iPlace.w * 0.20;
  vUv = aUv; vAo = aAo; vTone = iKind.y; vFade = iKind.z;
  gl_Position = project(vPos);
}`;

export const plantFragment = (look: Look): string => fragment(look) + (look.leafLight ?? NO_LIGHT) + /* glsl */ `
uniform sampler2D uLeaf;
in vec3 vPos; in vec3 vNormal; in vec2 vUv; in float vAo; in float vTone; in float vFade; in vec3 vShade;
` + (look.leaf ?? NO_LEAF) + /* glsl */ `
void main() {
  vec3 n = normalize(vNormal);
  float extra; vec4 t = leaf(vUv, n, extra);
  float a = clamp((t.a - 0.42) / max(fwidth(t.a), 0.05) + 0.5, 0.0, 1.0) * vFade;
  if (a < 0.05) discard;
  float d = length(vPos - vec3(0, uCam.y, 0));
  gPos = vPos;
  vec3 c = leafLight(t.rgb * (0.75 + 0.5 * vTone), n, vAo, sunlight(vShade, 0.0), extra);
  color = vec4(encode(haze(c, d)), a);
}`;

// Cuisson de l'imposteur : la géométrie vue de face, en deux images (matière, normales)
export const BAKE_VS = /* glsl */ `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal; layout(location=2) in vec2 aUv; layout(location=3) in float aAo;
uniform float uHalf;
out vec3 vNormal; out vec2 vUv; out float vAo;
void main() { vNormal = aNormal; vUv = aUv; vAo = aAo; gl_Position = vec4(aPos.x / uHalf, aPos.y / 1.02 * 2.0 - 1.0, aPos.z, 1); }`;
export const bakeFragment = (look: Look): string => /* glsl */ `
uniform sampler2D uLeaf;
in vec3 vNormal; in vec2 vUv; in float vAo;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB;
` + (look.leaf ?? NO_LEAF) + /* glsl */ `
void main() {
  vec3 n = normalize(vNormal);
  float extra; vec4 t = leaf(vUv, n, extra);
  if (t.a < 0.42) discard;
  oA = vec4(sqrt(t.rgb), 1); oB = vec4(n.xy * 0.5 + 0.5, vAo, extra);
}`;

export const FAR_VS = VERTEX + /* glsl */ `
layout(location=4) in vec4 iPlace;    // latéral, hauteur du pied, position dans la tranche, hauteur
layout(location=5) in vec3 iKind;     // variante, miroir, teinte
uniform float uChunkZ, uHalves[VARIANTS];
uniform vec2 uFade;                   // distances de fondu avec la géométrie proche
uniform highp sampler2DShadow uShadow;
out vec2 vUv; out vec4 vTone; out float vDist; out vec3 vRight; out vec3 vPos;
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
  vec3 p = foot + vRight * (k.x * 2.0 - 1.0) * uHalves[int(iKind.x)] * H + vec3(0, k.y * 1.02 * H, 0);
  p.x += gust(foot) * k.y * k.y * H;
  vUv = vec2((iKind.x + (iKind.y > 0.0 ? k.x : 1.0 - k.x)) / float(VARIANTS), k.y);
  float sh = lit(foot + vec3(0, (0.15 + 0.75 * k.y) * H, 0) + uSun * H * 0.24);
  vTone = vec4(iKind.z, fade, sh, iKind.y);
  vDist = d; vPos = p;
  gl_Position = project(p);
}`;

export const farFragment = (look: Look): string => fragment(look) + (look.leafLight ?? NO_LIGHT) + /* glsl */ `
uniform sampler2D uFarA, uFarB;
in vec2 vUv; in vec4 vTone; in float vDist; in vec3 vRight; in vec3 vPos;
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
  gPos = vPos;
  vec3 c = leafLight(needles * (0.75 + 0.5 * vTone.x), n, clamp(m.b, 0.0, 1.0), vTone.z, clamp(m.a, 0.0, 1.0));
  color = vec4(encode(haze(c, vDist)), a);
}`;

// Carte d'ombres : chaque plante y est son imposteur, tourné vers le soleil
export const SHADOW_VS = COMMON + /* glsl */ `
layout(location=4) in vec4 iPlace; layout(location=5) in vec3 iKind;
uniform float uChunkZ, uHalves[VARIANTS];
out vec2 vUv;
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 r = normalize(vec2(uSun.z, -uSun.x));
  vec3 p = vec3(iPlace.x, iPlace.y, uChunkZ + iPlace.z) + vec3(r.x, 0, r.y) * (k.x * 2.0 - 1.0) * uHalves[int(iKind.x)] * iPlace.w + vec3(0, k.y * 1.02 * iPlace.w, 0);
  vUv = vec2((iKind.x + k.x) / float(VARIANTS), k.y);
  gl_Position = vec4((uShadowMat * vec4(p, 1)).xyz * 2.0 - 1.0, 1);
}`;
export const SHADOW_FS = /* glsl */ `
uniform sampler2D uFarA; in vec2 vUv;
void main() { if (texture(uFarA, vUv).a < 0.4) discard; }`;

// Objets pleins : rochers, jalons, bottes de foin…
export const SOLID_VS = VERTEX + /* glsl */ `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal;
layout(location=4) in vec4 iPlace; layout(location=5) in vec2 iTurn;
uniform float uThin;                                  // fils : demi-épaisseur minimale, en pixels CSS
uniform float uSpin;                                  // rotation sur soi-même (rad/s), propre à chaque objet selon son numéro
uniform vec4 uSwim;                                   // nage : rayon du cercle (m), vitesse (rad/s), ondulation du corps, battement des ailes (< 0 : pulsation)
uniform vec2 uOutline;                                // contour dessiné : épaisseur (fraction de la taille), plafond (px CSS) ; 0 : l'objet lui-même
out vec3 vPos; out vec3 vNormal; out vec3 vLocal; flat out float vTag;     // vTag : numéro libre de l'objet ; vLocal : position dans l'objet, avant rotation
void main() {
  float turn = iTurn.x + uTime * uSpin * (fract(iTurn.y * 0.381966) * 2.0 - 1.0);
  vec3 a = aPos, foot = iPlace.xyz;
  if (uSwim.y > 0.0) {
    // les objets de même numéro tournent ensemble : c'est ce qui tient un banc de poissons
    float way = mod(iTurn.y, 2.0) < 0.5 ? 1.0 : -1.0, at = uTime * uSwim.y * way + iTurn.y * 2.4, beat = foot.x * 1.7 + foot.y * 3.1;
    foot += uSwim.x * vec3(sin(at), 0.10 * sin(at * 2.0 + 1.0), cos(at));
    turn += at + way * 1.5707963;
    a.x += uSwim.z * sin(uTime * 9.0 + beat + a.z * 5.0) * (0.55 - a.z);
    if (uSwim.w > 0.0) a.y += uSwim.w * abs(a.x) * sin(uTime * 1.5 + beat - abs(a.x) * 0.8);
    else a.xz *= 1.0 - uSwim.w * sin(uTime * 2.2 + beat + a.y * 2.0);
  }
  float c = cos(turn), s = sin(turn);
  vec3 q = vec3(a.x * c + a.z * s, a.y, a.z * c - a.x * s);
  vNormal = vec3(aNormal.x * c + aNormal.z * s, aNormal.y, aNormal.z * c - aNormal.x * s);
  vPos = foot + q * iPlace.w;
  // la normale d'un fil est son travers : il garde ainsi une épaisseur visible, sans pointillés
  if (uThin > 0.0) vPos += vNormal * max(0.013, uThin * vPos.z / uCam.x);
  if (uOutline.x > 0.0) {
    // coque gonflée, dont le shader ne garde que l'envers ; trop fine pour être vue, on s'en passe
    float px = min((0.010 + uOutline.x * iPlace.w) * uCam.x / max(vPos.z, 0.5), uOutline.y);
    if (px < 0.3) { gl_Position = vec4(0, 0, 2, 1); return; }
    vPos += normalize(vNormal) * px * max(vPos.z, 0.5) / uCam.x;
  }
  vLocal = aPos; vTag = iTurn.y;
  gl_Position = project(vPos);
}`;
export const solidFragment = (look: Look): string => fragment(look) + look.solid;

export const SOLID_SHADOW_VS = COMMON + /* glsl */ `
layout(location=0) in vec3 aPos; layout(location=4) in vec4 iPlace; layout(location=5) in vec2 iTurn;
void main() {
  float c = cos(iTurn.x), s = sin(iTurn.x);
  vec3 p = iPlace.xyz + vec3(aPos.x * c + aPos.z * s, aPos.y, aPos.z * c - aPos.x * s) * iPlace.w;
  gl_Position = vec4((uShadowMat * vec4(p, 1)).xyz * 2.0 - 1.0, 1);
}`;
export const SOLID_SHADOW_FS = /* glsl */ `void main() {}`;

export const glareFragment = (look: Look): string => fragment(look) + look.glare + /* glsl */ `
void main() {
  vec2 q = vec2(gl_FragCoord.x * uPixel - uView.x * 0.5, uCam.z - uView.y + gl_FragCoord.y * uPixel) / uCam.x;
  color = vec4(clamp(glare(normalize(vec3(q, 1.0))), 0.0, 1.0), 1);
}`;

// Particules (flocons, poussières), dans un volume qui se referme sur lui-même autour de la voiture
export const FLAKE_VS = VERTEX + /* glsl */ `
layout(location=0) in vec4 aSeed;
uniform float uPixel, uFall;
out float vA;
void main() {
  vec3 box = vec3(26, 9, 32);
  float sway = sin(uTime * (0.6 + aSeed.w) + aSeed.x * 40.0) * 0.5;
  vec3 p = vec3(aSeed.x * box.x + sway + uTime * 0.5, aSeed.y * box.y - uTime * uFall * (0.7 + aSeed.w * 0.5), aSeed.z * box.z - uS);
  p = mod(p, box) + vec3(-box.x * 0.5, 0.05, 1.6);
  gl_Position = project(p);
  float size = (0.018 + 0.022 * aSeed.w) * uCam.x / p.z;
  gl_PointSize = clamp(size / uPixel, 1.5, 26.0);
  vA = min(1.0, size / uPixel / 1.5) * smoothstep(box.z, box.z * 0.6, p.z) * smoothstep(1.6, 4.5, p.z) * 0.85;
}`;
export const FLAKE_FS = /* glsl */ `
uniform vec3 uTint; in float vA; out vec4 color;
void main() { float r = length(gl_PointCoord - 0.5) * 2.0; color = vec4(uTint, (1.0 - smoothstep(0.25, 1.0, r)) * vA); }`;

// Pluie : des traits de la longueur parcourue pendant une pose, donc couchés vers nous quand on roule vite
export const RAIN_VS = VERTEX + /* glsl */ `
layout(location=0) in vec4 aSeed;
uniform float uPixel, uSpeed;         // uSpeed : m/s
uniform vec3 uTint;
out vec3 vTint; out float vA;
void main() {
  const vec3 BOX = vec3(22, 10, 32); const float POSE = 0.022;
  vec3 fall = vec3(1.6 + aSeed.w, -8.5 - 2.5 * aSeed.w, -uSpeed);
  vec3 p = mod(vec3(aSeed.x * BOX.x + uTime * fall.x, aSeed.y * BOX.y + uTime * fall.y, aSeed.z * BOX.z - uS), BOX) + vec3(-BOX.x * 0.5, 0.0, 0.7);
  vec3 q = p - fall * POSE;
  vec4 a = project(p), b = project(q);
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1), way = (b.xy / b.w - a.xy / a.w) * uView.xy;
  vec4 c = k.y > 0.5 ? b : a;
  float width = 0.0050 * uCam.x / c.w, seen = max(width, uPixel * 1.3);          // px CSS
  c.xy += normalize(vec2(-way.y, way.x) + 1e-5) * (k.x - 0.5) * 2.0 * seen / uView.xy * c.w;
  gl_Position = p.z < 0.75 ? vec4(0, 0, 2, 1) : c;
  float beam = exp(-pow(p.x / p.z, 2.0) * 7.0) * exp(-pow((p.y - 0.65) / p.z, 2.0) * 16.0) / (1.0 + p.z * p.z / 160.0);
  vTint = uTint * (0.55 + 1.5 * beam) + vec3(0.75, 0.85, 1.0) * uFlash.x;
  vA = sqrt(min(1.0, width / seen)) * smoothstep(32.0, 18.0, p.z) * smoothstep(0.75, 2.2, p.z) * mix(0.45, 1.0, k.x) * 0.72;
}`;
export const RAIN_FS = /* glsl */ `
in vec3 vTint; in float vA; out vec4 color;
void main() { color = vec4(min(vTint, 1.0), vA); }`;

// Points lumineux : catadioptres pris dans les phares, lampes. Un cœur net et un halo.
export const GLOW_VS = VERTEX + /* glsl */ `
layout(location=0) in vec4 aPlace;    // x, y, z, rayon (m)
layout(location=1) in vec4 aTint;     // couleur, distance à laquelle l'éclat a diminué de moitié
uniform float uPixel, uRange;
out vec3 vTint; out float vCore;
void main() {
  gl_Position = project(aPlace.xyz);
  float core = max(aPlace.w * uCam.x / aPlace.z / uPixel, 0.8);     // rayon du cœur, en pixels réels
  gl_PointSize = clamp(core * 16.0, 10.0, 220.0);
  vCore = core / gl_PointSize * 2.0;
  float q = aPlace.z / aTint.w;
  vTint = aTint.rgb / (1.0 + q * q) * smoothstep(uRange, uRange * 0.7, aPlace.z) * smoothstep(2.0, 5.0, aPlace.z);
}`;
export const GLOW_FS = /* glsl */ `
in vec3 vTint; in float vCore; out vec4 color;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float halo = exp(-r * 6.0) * (1.0 - smoothstep(0.7, 1.0, r));
  float core = 1.0 - smoothstep(vCore * 0.7, vCore * 1.5, r);
  color = vec4(clamp(vTint * (halo * 0.55 + core), 0.0, 1.0) + min(vTint, 1.0) * core * 0.3, 1);
}`;
