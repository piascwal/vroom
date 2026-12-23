// Matières et lumière de la scène Espace (voir `Look` dans shaders.ts).
// Les planètes sont de vraies sphères, calculées en chaque pixel du ciel ; leurs surfaces, les
// anneaux et la galaxie viennent d'un atlas (tools/paysages/planetes.mjs). La même fonction sert
// au reflet dans le verre de la piste.
import type { Look } from '../shaders';

export const SPACE_LOOK: Look = {
  light: /* glsl */ `
const vec3 SUN = vec3(2.6, 2.45, 2.25), SKY = vec3(0.020, 0.028, 0.048), HAZE = vec3(0.004, 0.006, 0.014), CYAN = vec3(0.16, 0.66, 1.0);
const float HAZE_DIST = 2400.0;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// l'étoile du système est en haut à gauche ; pour l'éclairage on la ramène un peu derrière nous,
// sinon toutes les planètes ne montreraient que leur nuit
vec3 starlight() { return normalize(vec3(uSun.x * 1.25, uSun.y + 0.22, uSun.z - 1.42)); }

// tuile de l'atlas ; lod choisi à la main, la dérivée automatique casse à la couture
vec4 tile(float k, vec2 uv, float lod) {
  float m = 0.75 * exp2(lod) / 1024.0;
  return textureLod(uPano, vec2((k + clamp(uv.x, m, 1.0 - m)) / 8.0, clamp(uv.y, m, 1.0 - m)), lod);
}
vec3 linear(vec3 c) { return c * c * (0.3 * c + 0.7); }

const float STEP = 2560.0, START = 2420.0;      // une planète tous les 2560 m, cinq fois plus vite que la route ; au départ, on arrive sur celle aux anneaux
// xy : écart latéral et hauteur du centre, z : rayon, w : tuile
const vec4 BODIES[6] = vec4[6](
  vec4(1240, 330, 470, 0), vec4(-620, 280, 190, 2), vec4(430, 330, 105, 5),
  vec4(-1010, 60, 520, 1), vec4(620, 90, 230, 4), vec4(-760, 380, 280, 3));

// peint les planètes visibles dans la direction d sur le fond c ; px : angle d'un pixel
vec3 planets(vec3 c, vec3 d, float px) {
  vec3 L = starlight();
  float first = ceil(((uS + START) * 5.0 - 1500.0) / STEP);
  for (float k = 4.0; k >= 0.0; k--) {
    float slot = first + k; vec4 body = BODIES[int(mod(slot, 6.0))];
    vec3 at = vec3(body.xy, slot * STEP - (uS + START) * 5.0); float R = body.z, far = length(at);
    float show = uPanoState.x * smoothstep(9600.0, 7600.0, far), b = dot(at, d), reach = body.w < 0.5 ? 2.35 : 1.25;
    float h = length(at - d * b) / R, w = px * far / R;
    if (show <= 0.0 || b < 0.0 || h > reach) continue;
    vec3 col = vec3(0); float cover = clamp((1.0 - h) / w + 0.5, 0.0, 1.0), t = b;
    vec3 up = normalize(vec3(-0.30, 0.92, -0.26));                                    // axe des pôles et des anneaux
    if (body.w > 0.5) up = normalize(vec3(0.34 * sin(body.w * 2.3), 1.0, 0.10));
    vec3 side = normalize(cross(up, vec3(0, 0, 1))), front = cross(side, up);
    if (cover > 0.0) {
      t = b - R * sqrt(max(1.0 - h * h, 0.0));
      vec3 n = normalize(d * t - at);
      float lon = atan(dot(n, side), -dot(n, front)), lat = asin(clamp(dot(n, up), -1.0, 1.0)), face = max(-dot(n, d), 0.0);
      float texel = w * 210.0 / max(face, 0.25);
      vec2 uv = vec2(lon / 4.8869 + 0.5, 0.5 - lat / 3.14159265);
      col = linear(tile(body.w, uv, clamp(log2(texel), 0.0, 6.0)).rgb);
      // grain ajouté quand la planète est assez proche pour dépasser la finesse de l'atlas
      float grain = texture(uNoise, uv * (body.w < 1.5 || body.w == 3.0 ? vec2(3.0, 14.0) : vec2(9.0, 7.0))).b;
      col *= 1.0 + (grain - 0.5) * 0.5 * smoothstep(1.2, 0.3, texel);
      float lam = dot(n, L), day = smoothstep(-0.06, 0.20, lam) * max(lam, 0.0) + 0.02 * smoothstep(-0.25, 0.1, lam);
      if (body.w < 0.5) {
        // ombre des anneaux sur la planète
        float rise = dot(L, up), s = -dot(n, up) / rise; vec3 q = n + L * s; float r = (length(q) - 1.32) / 0.96;
        if (s > 0.0 && r > 0.0 && r < 1.0) day *= 1.0 - 0.75 * tile(6.0, vec2(r, 0.5), 3.0).a;
      }
      if (body.w == 2.0) {
        // reflet de l'étoile sur les océans
        float sea = smoothstep(0.02, 0.10, col.b - col.r); vec3 half_ = normalize(L - d);
        col += vec3(1.0, 0.85, 0.65) * sea * pow(max(dot(n, half_), 0.0), 60.0) * 0.5;
      }
      col *= SUN * day * (body.w < 1.5 || body.w == 3.0 ? 0.55 + 0.45 * face : 1.0) * 0.72;
      vec3 air = body.w == 2.0 ? vec3(0.20, 0.48, 1.0) : body.w == 3.0 ? vec3(0.30, 0.62, 0.95) : body.w == 4.0 ? vec3(0.70, 0.34, 0.18) * 0.5 : vec3(0);
      col += air * pow(1.0 - face, 2.6) * smoothstep(-0.15, 0.45, lam) * 1.1;
    } else if (body.w > 1.5 && body.w < 4.5) {
      // lueur de l'atmosphère, au-dehors du disque
      vec3 n = normalize(d * b - at), air = body.w == 2.0 ? vec3(0.20, 0.48, 1.0) : body.w == 3.0 ? vec3(0.28, 0.55, 0.85) : vec3(0.40, 0.20, 0.12);
      c += air * exp(-(h - 1.0) * 26.0) * smoothstep(-0.35, 0.6, dot(n, L)) * 0.75 * show;
    }
    vec4 ring = vec4(0); bool before = false;
    if (body.w < 0.5) {
      float hit = dot(at, up) / dot(d, up); vec3 q = (d * hit - at) / R; float r = (length(q) - 1.32) / 0.96;
      if (hit > 0.0 && r > 0.0 && r < 1.0) {
        ring = tile(6.0, vec2(r, 0.5), clamp(log2(w * 1066.0 / max(abs(dot(d, up)), 0.2)), 0.0, 7.0));
        ring.rgb = linear(ring.rgb / max(ring.a, 0.01));
        float along = dot(q, L), miss = length(q - L * along);
        float shade = along < 0.0 ? smoothstep(0.97, 1.03, miss) : 1.0;
        ring.rgb *= SUN * (0.03 + 0.50 * shade); before = hit < t;
      }
    }
    if (!before) c = mix(c, ring.rgb, ring.a * show);
    c = mix(c, col, cover * show);
    if (before) c = mix(c, ring.rgb, ring.a * show);
  }
  return c;
}
vec2 sphereOf(vec3 d) { return vec2(atan(d.x, d.z) + uHeading, asin(clamp(d.y, -1.0, 1.0))); }
vec3 galaxy(vec2 sphere) {
  vec2 uv = vec2(fract(sphere.x / 6.2831853 + 0.5), 0.5 - sphere.y / 3.14159265);
  vec3 g = linear(tile(7.0, uv, 0.0).rgb);
  // l'atlas est grossier à cette échelle : un filé plus fin lui rend du détail
  float fine = texture(uNoise, sphere * vec2(1.2732, 1.7)).b * 0.6 + texture(uNoise, sphere * vec2(3.8197, 5.0)).b * 0.4;
  return g * (0.55 + 0.9 * fine) * 0.34 * uPanoState.x;
}
vec3 halo(vec3 d) {
  float a = acos(clamp(dot(d, uSun), -1.0, 1.0));
  return vec3(1.0, 0.92, 0.80) * (smoothstep(0.0165, 0.0135, a) * 6.0 + exp(-a * 34.0) * 0.9 + exp(-a * 9.0) * 0.10);
}
`,

  sky: /* glsl */ `
vec3 stars(vec2 sphere, float cell, float share, float px, float seed) {
  vec2 g = sphere / cell, id = floor(g), at = vec2(hash(id + seed), hash(id + seed + 7.3)) * 0.7 + 0.15;
  float r = hash(id + seed + 3.1), m = hash(id + seed + 11.7);
  if (r > share) return vec3(0);
  float d = length((g - id - at) * cell * vec2(cos(sphere.y), 1.0)) / px, power = 0.10 + 0.9 * pow(m, 6.0), t = hash(id + seed + 5.0);
  vec3 hue = t < 0.5 ? mix(vec3(0.66, 0.80, 1.2), vec3(1), t * 2.0) : mix(vec3(1), vec3(1.25, 0.86, 0.56), t * 2.0 - 1.0);
  return hue * power * (exp(-d * d / (0.7 + 1.2 * power)) + 0.06 * power * exp(-d * 0.42));
}
// étoiles filantes : au plus une par tranche de 3 s, un trait bref qui s'éteint
vec3 meteor(vec2 q, float px) {
  float slot = floor(uTime / 3.0), t = fract(uTime / 3.0) * 3.0, r = hash(vec2(slot, 3.0)), life = 0.5 + 0.6 * hash(vec2(slot, 5.0));
  if (r > 0.7 || t > life) return vec3(0);
  float way = hash(vec2(slot, 9.0)) < 0.5 ? -1.0 : 1.0, tilt = 0.35 + 0.6 * hash(vec2(slot, 13.0));
  vec2 dir = vec2(way * cos(tilt), -sin(tilt)), head = vec2((hash(vec2(slot, 17.0)) - 0.5) * 1.3, 0.10 + 0.30 * hash(vec2(slot, 21.0))) + dir * t * 0.75, v = q - head;
  float back = -dot(v, dir), off = abs(dot(v, vec2(-dir.y, dir.x))) / px, len = 0.05 + 0.13 * min(1.0, t * 4.0);
  return vec3(0.85, 0.93, 1.0) * exp(-off * off / 1.6) * step(0.0, back) * exp(-back / len * 3.0) * sin(3.1416 * t / life) * 1.6;
}
vec3 skyColor(vec2 q, vec3 dir) {
  vec2 sphere = sphereOf(dir); float px = uPixel / uCam.x;
  vec3 g = galaxy(sphere), sky = vec3(0.0018, 0.0026, 0.0070) + g;
  float thick = clamp(dot(g, vec3(9.0)), 0.0, 1.0);
  sky += stars(sphere, 0.0314159, 0.42, px, 1.0) * 1.5 + stars(sphere, 0.0125664, 0.14 + 0.5 * thick, px, 40.0) * 0.7 + stars(sphere, 0.0062832, 0.10 + 0.55 * thick, px, 90.0) * 0.28;
  // comète : la queue de poussière se courbe, celle d'ions fuit l'étoile en ligne droite
  vec2 v = sphere - vec2(0.62, 0.34); float along = dot(v, vec2(0.90, 0.436)), off = dot(v, vec2(-0.436, 0.90));
  float tail = step(0.0, along) * exp(-along * 5.0), wide = 0.004 + along * 0.10, bend = off + along * along * 0.55;
  sky += vec3(0.90, 0.88, 0.80) * tail * exp(-bend * bend / (wide * wide)) * 0.16 + vec3(0.35, 0.62, 1.0) * tail * exp(-off * off / (wide * wide * 0.10 + 1e-6)) * 0.14;
  sky += vec3(0.85, 0.95, 1.0) * (exp(-length(v) * 260.0) * 2.0 + exp(-length(v) * 60.0) * 0.18);
  sky += halo(dir) + meteor(q, px);
  // les planètes suivent la piste dans les virages, comme tout ce qui la borde
  return planets(sky, normalize(vec3(q.x - uView.z / uCam.x, q.y, 1.0)), px);
}
`,

  road: /* glsl */ `
in vec3 vPos;
float line(float x, float w) { float f = fwidth(x); return (1.0 - smoothstep(w, w + f * 1.2 + 0.002, abs(x))) * min(1.0, w * 2.5 / max(f, 0.004) + 0.25); }
void main() {
  float x = vPos.x, ax = abs(x), s = vPos.z + uS, d = length(vPos - vec3(0, uCam.y, 0));
  if (ax > 4.26) discard;
  float px = uPixel / uCam.x;
  vec3 v = normalize(vPos - vec3(0, uCam.y, 0));
  // verre sombre : on y voit les planètes et la galaxie se refléter, un peu brouillées
  vec4 soft = texture(uNoise, vec2(x, s) / 16.0), fine = texture(uNoise, vec2(x, s) / 3.0);
  vec3 n = normalize(vec3((soft.r - 0.5) * 0.05 + (fine.r - 0.5) * 0.02, 1.0, (soft.g - 0.5) * 0.05 + (fine.g - 0.5) * 0.02)), r = reflect(v, n);
  r.y = abs(r.y);
  vec3 seen = planets(galaxy(sphereOf(r)) + min(halo(r), vec3(1.5)), r, px * 3.0);
  float fres = 0.06 + 0.94 * pow(1.0 - max(-v.y, 0.0), 4.0);
  vec3 c = vec3(0.0065, 0.0110, 0.0230) * (0.75 + 0.5 * soft.b) + seen * fres * 0.62;
  // trame : une dalle tous les 8 m, éclairée par la tranche
  float slab = abs(mod(s + 4.0, 8.0) - 4.0), cross_ = line(slab, 0.010), lanes = max(line(ax - 2.1, 0.006), line(ax, 0.006));
  float frost = exp(-slab * 2.2) * 0.35 + exp(-abs(ax - 2.1) * 5.0) * 0.12;
  float dim = exp(-d / 120.0);
  c += CYAN * (cross_ * 0.34 + lanes * 0.22 + frost * 0.030) * (0.25 + 0.75 * dim);
  float along = mod(s, 12.0), fw = fwidth(s) * 0.75 + 0.01, wx = fwidth(x);
  float dash = (1.0 - smoothstep(0.085 - wx, 0.085 + wx, ax)) * smoothstep(-fw, fw, along) * (1.0 - smoothstep(3.0 - fw, 3.0 + fw, along));
  c = mix(c, vec3(0.34, 0.86, 1.05) * 0.85, dash * 0.85);
  c += CYAN * exp(-ax * 5.0) * 0.05 * smoothstep(5.0, 2.0, abs(along - 1.5));
  // bords : tube de lumière et sa nappe sur le verre ; flaques des balises
  c += CYAN * (exp(-(4.2 - ax) * 2.6) * 0.17 + exp(-(4.2 - ax) * 14.0) * 0.45);
  float post = abs(mod(s + 16.0, 32.0) - 16.0); vec2 p = vec2(ax - 4.55, post);
  c += CYAN * 0.30 / (1.0 + dot(p, p) * 1.4);
  c = mix(c, vec3(0.34, 0.92, 1.20), smoothstep(4.17 - wx, 4.17 + wx, ax));
  color = vec4(encode(haze(c, d)), 1);
}`,

  solid: /* glsl */ `
uniform float uKind;
in vec3 vPos; in vec3 vNormal; in vec3 vLocal; flat in float vTag;
void main() {
  vec3 n = normalize(vNormal), L = starlight(), v = normalize(vPos - vec3(0, uCam.y, 0));
  float d = length(vPos - vec3(0, uCam.y, 0));
  vec3 c;
  if (uKind < 0.5) {
    c = vLocal.y > -0.12 ? vec3(0.26, 0.80, 1.10) : vec3(0.045, 0.060, 0.085) * (SKY * 3.0 + SUN * max(dot(n, L), 0.0) + CYAN * 0.6);
  } else if (uKind < 1.5) {
    if (vLocal.y > 1.205) c = vec3(0.75, 1.2, 1.4);
    else c = vec3(0.10, 0.12, 0.15) * (SKY * 3.0 + SUN * max(dot(n, L), 0.0) + CYAN * (0.35 + 0.9 * smoothstep(0.5, 1.2, vLocal.y)));
  } else {
    // roche : grain et petits cratères, sur trois plans mêlés selon la normale
    vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z; vec3 q = vLocal * 0.55 + vTag * 0.137;
    vec4 a = texture(uNoise, q.yz) * w.x + texture(uNoise, q.zx) * w.y + texture(uNoise, q.xy) * w.z;
    vec4 b = texture(uNoise, q.yz * 3.7) * w.x + texture(uNoise, q.zx * 3.7) * w.y + texture(uNoise, q.xy * 3.7) * w.z;
    vec3 bump = vec3(a.r - 0.5, b.r - 0.5, a.g - 0.5) * 1.1 + vec3(b.g - 0.5, a.r - 0.5, b.r - 0.5) * 0.9;
    n = normalize(n + bump);
    vec3 tint = mix(vec3(0.200, 0.170, 0.145), vec3(0.150, 0.150, 0.158), fract(vTag * 0.31));
    vec3 albedo = tint * (0.45 + 0.75 * a.b + 0.45 * b.b);
    float lam = dot(n, L), rim = pow(1.0 - max(-dot(n, v), 0.0), 3.0);
    c = albedo * (SKY * 0.7 + SUN * 0.85 * smoothstep(-0.05, 0.25, lam) * max(lam, 0.0)) + vec3(0.016, 0.022, 0.040) * rim;
    // les blocs les plus proches prennent un peu du bleu de la piste
    vec2 near = vec2(max(abs(vPos.x) - 4.2, 0.0), vPos.y);
    c += albedo * CYAN * 2.2 / (1.0 + dot(near, near) * 0.25) * max(0.3 - 0.7 * n.x * sign(vPos.x), 0.0);
    c *= smoothstep(640.0, 480.0, vPos.z);
  }
  color = vec4(encode(haze(c, d)), 1);
}`,
};
