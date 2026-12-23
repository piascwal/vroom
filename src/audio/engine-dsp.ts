// Moteur à combustion, synthétisé échantillon par échantillon.
//
// L'ancienne synthèse jouait une table d'onde : un cycle moteur calculé une fois, puis répété à
// l'identique. Même désaccordée et modulée, une forme d'onde strictement périodique s'entend
// comme un instrument électronique. Un vrai moteur ne répète jamais deux fois le même cycle.
//
// Ici, chaque combustion est un événement, avec sa force et son instant propres (dispersion
// cycle à cycle, plus forte au ralenti et pied levé). Le trajet du son, dans l'ordre :
//
//   soupape      la bouffée de gaz : un front raide, d'autant plus sec que la charge est forte,
//                puis la vidange du cylindre, plus lente ; de la turbulence portée par le débit
//   collecteur   chaque cylindre a son tube, de longueur propre : les bouffées n'arrivent pas
//                toutes avec le même retard. Une bouffée qui débouche dans un banc encore sous
//                pression sort affaiblie : c'est ce qui fait gronder un V8 à vilebrequin croisé,
//                dont chaque banc s'allume à intervalles inégaux
//   ligne        un guide d'onde par banc (ligne à retard rebouclée), dont la longueur suit la
//                température des gaz ; à forte charge les crêtes, plus chaudes, rattrapent les
//                creux et le front se raidit : c'est le grain rauque d'un moteur en charge
//   bouche       la sortie rayonne la VARIATION de débit, pas le débit : l'aigu sort bien mieux
//                que le grave. Sans cela il ne reste qu'un bourdon à la fréquence d'allumage
//
// À côté de l'échappement : l'admission, qui résonne dans sa boîte à air papillon ouvert, et la
// distribution (soupapes, injecteurs), qu'on entend surtout au ralenti.
//
// Références :
// - S. Baldan et al., « Physically informed car engine sound synthesis for virtual and
//   augmented environments », IEEE SIVE 2015 (cylindres et ligne en guides d'onde, bruit
//   d'admission, silencieux à réflexions partielles).
// - « Pulse-Train-Resonator », arXiv:2603.09391 (2026) : impulsions bipolaires (variation de
//   pression) au calendrier d'allumage réel, décalages par cylindre, résonateurs par banc,
//   turbulence soumise à la charge, coupure d'injection au lever de pied.
// - A. Farnell, « Designing Sound », MIT Press 2010, chapitre moteurs.
//
// Ce fichier est du calcul pur, sans Web Audio : il tourne dans un AudioWorklet
// (./engine-processor.ts) et dans les tests.

import type { EngineProfile } from '../engine/profiles';
import { engineVoicing } from '../engine/profiles';

/** Vitesse du son dans les gaz d'échappement chauds (~400 °C), m/s. */
const C_HOT = 520;
/** Tampon des bouffées en route dans les collecteurs (puissance de deux, ~40 ms à 48 kHz). */
const RUNNER_SIZE = 2048;

/** Bruit gaussien approché (somme de trois uniformes), écart-type ~1. */
function gauss(rnd: () => number): number {
  return (rnd() + rnd() + rnd() - 1.5) * 2;
}
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Ligne à retard circulaire avec lecture fractionnaire. */
class Delay {
  private buf: Float32Array;
  private w = 0;
  constructor(maxSamples: number) { this.buf = new Float32Array(Math.max(4, Math.ceil(maxSamples) + 2)); }
  write(x: number) { this.buf[this.w] = x; this.w = this.w + 1 === this.buf.length ? 0 : this.w + 1; }
  /** Valeur écrite il y a `d` échantillons (d ≥ 1, fractionnaire, borné à la longueur). */
  read(d: number): number {
    const n = this.buf.length;
    const c = d < 1 ? 1 : d > n - 2 ? n - 2 : d;
    const di = Math.floor(c), f = c - di;
    let i0 = this.w - di; if (i0 < 0) i0 += n;
    const i1 = i0 === 0 ? n - 1 : i0 - 1;
    return this.buf[i0] * (1 - f) + this.buf[i1] * f;
  }
}

/**
 * Tube résonant : une onde part, se réfléchit à l'autre bout (avec perte et filtrage) et
 * revient. `reflect` < 0 pour une extrémité ouverte (l'onde revient inversée).
 */
class Tube {
  private line: Delay;
  private lp = 0;
  delay = 100;
  reflect = -0.5;
  damp = 0.4;
  constructor(maxDelay: number) { this.line = new Delay(maxDelay); }
  process(x: number, stretch: number): number {
    const back = this.line.read(this.delay * stretch);
    // pertes en paroi et rayonnement : l'aigu s'éteint plus vite que le grave
    this.lp += (back - this.lp) * this.damp;
    const y = x + this.reflect * this.lp;
    this.line.write(y);
    return y;
  }
}

/** Résonateur à deux pôles (passe-bande), pour la boîte à air et le bloc. */
class Resonator {
  private a1 = 0; private a2 = 0; private g = 0;
  private y1 = 0; private y2 = 0; private x1 = 0; private x2 = 0;
  tune(sr: number, hz: number, q: number) {
    const w = (2 * Math.PI * hz) / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al;
    this.a1 = (-2 * Math.cos(w)) / a0; this.a2 = (1 - al) / a0; this.g = al / a0;
  }
  process(x: number): number {
    const y = this.g * (x - this.x2) - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

interface CylinderPlan {
  /** angle d'allumage nominal, en fraction du cycle de 720° */
  at: number;
  /** banc 0 ou 1 */
  bank: number;
  /** écart de remplissage propre au cylindre */
  trim: number;
  /** temps de parcours de son tube de collecteur, en échantillons */
  runner: number;
}

/** Banc : bouffées en route dans les collecteurs, puis collecteur commun et ligne. */
class Bank {
  /** bouffées déjà parties, rangées à l'échantillon où elles déboucheront */
  arrive = new Float32Array(RUNNER_SIZE);
  /** vidange du cylindre : deux pôles confondus, réponse t·e^(-t/τ) */
  e1 = 0; e2 = 0;
  /** front : même forme, bien plus brève */
  f1 = 0; f2 = 0;
  /** pression restée dans le banc, vue par la bouffée suivante */
  press = 0;
  header: Tube;
  pipe: Tube;
  muffler: Delay;
  mufflerDelay = 40;
  steep = new Delay(64);
  prevOut = 0;
  hp = 0; prevIn = 0; // passe-haut de sortie (pas de continu dans un haut-parleur)
  turb = 0;           // turbulence : bruit adouci
  bang = 0; flame = 0; // détonation dans la ligne : onde de choc, puis flamme
  constructor(sr: number) {
    this.header = new Tube(sr * 0.02);
    this.pipe = new Tube(sr * 0.05);
    this.muffler = new Delay(sr * 0.02);
  }
}

export interface EngineInputs {
  rpm: number;
  /** 0..1 : charge (papillon), décide la force et la netteté des bouffées */
  load: number;
  /** allumage coupé par le rupteur : 0 = non, 1 = coupé, 2 = coupé et ça claquera à la reprise */
  cut?: number;
  /** 0..1 : protoxyde d'azote, plus d'oxygène donc des combustions bien plus violentes */
  boost?: number;
}

export class EngineVoice {
  readonly sr: number;
  private rnd: () => number;
  private plan: CylinderPlan[] = [];
  private banks: Bank[];
  /** position du vilebrequin en cycles de 720° depuis le départ */
  private pos = 0;
  /** ordre d'allumage (index dans `plan`), prochain allumage et son instant tiré, en cycles */
  private order: number[] = [];
  private nextIdx = 0;
  private nextCycle = 1;
  private nextAt = 1;
  /** écriture dans les tampons `arrive` */
  private w = 0;
  // réglages dérivés du profil
  private rough = 0.3;
  private bright = 0.8;
  private mech = 0;
  private growl = 0;
  private burble = 0;
  private noiseAmt = 0.5;
  private collide = 0;
  private rasp = 0.5;
  private intakeAmt = 0.3;
  private body = 1;
  private gain = 1;
  private turbo = false;  // la turbine lisse les bouffées : moins sèches, plus de souffle
  private idleRpm = 800;
  private cylinders = 4;
  // tirages du cycle courant
  private lope = 0;       // ralenti irrégulier (arbre à cames pointu)
  private gurgle = 0;     // pied levé : reste de mélange qui brûle dans la ligne
  // admission et distribution
  private airbox = new Resonator();
  private airbox2 = new Resonator();
  private intake = 0;
  private intakeLp = 0;
  private tick = 0;
  private tickBody = new Resonator();
  // état lissé
  private rpm = 800;
  private load = 0;
  private heat = 0;
  private cut = 0;
  private boost = 0;
  private unburnt = 0;    // mélange passé tel quel à l'échappement pendant une coupure

  constructor(sampleRate: number, seed = 1) {
    this.sr = sampleRate;
    let a = seed >>> 0;
    this.rnd = () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    this.banks = [new Bank(sampleRate), new Bank(sampleRate)];
  }

  setProfile(p: EngineProfile) {
    const N = Math.max(1, Math.round(p.cylinders));
    const v = engineVoicing(p);
    this.cylinders = N;
    this.idleRpm = p.idleRPM;
    this.rough = clamp01(p.roughness ?? 0.3);
    this.bright = Math.max(0.2, Math.min(1.4, p.brightness ?? 0.8));
    this.mech = clamp01(p.mechanical ?? 0);
    this.growl = clamp01(p.growl ?? 0);
    this.burble = clamp01(0.25 + (p.crackle || 0) * 0.75);
    this.turbo = !!p.turbo;
    this.collide = v.collide;
    this.rasp = v.rasp;
    this.intakeAmt = v.intake;
    this.body = v.body;
    this.gain = Math.pow(10, v.gainDb / 20);
    const rumble = clamp01(p.rumble ?? this.rough * 1.1);
    this.noiseAmt = 0.25 + this.rough * 0.35 + (this.turbo ? 0.12 : 0);

    // calendrier d'allumage : régulier, sauf motif fourni (V-twin) ; les V de 6 cylindres et
    // plus répartissent leurs cylindres sur deux bancs. Pour un V8 à vilebrequin croisé
    // (rumble marqué), l'ordre 1-8-4-3-6-5-7-2 donne aux bancs la séquence G D D G D G G D :
    // chaque banc reçoit ses bouffées à intervalles inégaux.
    const base = p.firingPattern && p.firingPattern.length === N ? p.firingPattern : null;
    const crossV8 = N === 8 && rumble >= 0.3;
    const crossBanks = [0, 1, 1, 0, 1, 0, 0, 1];
    // tirages propres au moteur : ses tubes ne changent pas d'une visite à l'autre
    let seed = N * 97 + p.redline;
    const fixed = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed / 0x7fffffff) * 2 - 1; };
    this.plan = [];
    for (let i = 0; i < N; i++) {
      const even = base ? base[i] : i / N;
      const metres = v.runner * (1 + fixed() * v.runnerSpread);
      this.plan.push({
        at: even % 1,
        bank: N >= 6 ? (crossV8 ? crossBanks[i] : i % 2) : 0,
        trim: 1 + fixed() * (0.03 + rumble * 0.10),
        runner: Math.min(RUNNER_SIZE - 4, (metres / C_HOT) * this.sr),
      });
    }
    this.order = this.plan.map((_, i) => i).sort((x, y) => this.plan[x].at - this.plan[y].at);
    this.nextIdx = 0;
    this.nextCycle = Math.floor(this.pos) + 1;
    this.drawNext();

    // ligne d'échappement accordée sur le moteur : sa fréquence propre (pipeHz) est celle
    // utilisée pour les pétarades ; les deux bancs diffèrent de quelques pour cent, comme deux
    // lignes réelles jamais tout à fait identiques.
    const pipeHz = p.pipeHz ?? Math.max(70, Math.min(135, 132 - N * 3));
    this.banks.forEach((b, k) => {
      const spread = k ? 1.035 : 1;
      b.header.delay = Math.max(8, (2 * v.runner * spread / C_HOT) * this.sr);
      b.header.reflect = -0.38 - this.bright * 0.1;
      b.header.damp = 0.35 + this.bright * 0.35;
      b.pipe.delay = Math.max(16, (this.sr / pipeHz) * spread);
      b.pipe.reflect = -0.5;
      b.pipe.damp = 0.16 + this.bright * 0.24;
      b.mufflerDelay = Math.max(4, b.pipe.delay * 0.37);
    });
    this.airbox.tune(this.sr, v.intakeHz, 2.2);
    this.airbox2.tune(this.sr, v.intakeHz * 2.7, 2.6);
    this.tickBody.tune(this.sr, 3100, 1.3);
  }

  /** Tire l'instant du prochain allumage, avec sa dispersion. */
  private drawNext() {
    const i = this.order[this.nextIdx];
    const idle = 1 - Math.min(1, this.rpm / 3000);
    const sigmaDeg = (0.35 + this.rough * 2.4) * (0.4 + idle) * (1.2 - this.load * 0.6);
    this.nextAt = this.nextCycle + this.plan[i].at + (gauss(this.rnd) * sigmaDeg) / 720;
  }

  private newCycle() {
    // ralenti irrégulier des gros arbres à cames : un cycle sur quelques-uns s'essouffle
    this.lope = this.growl > 0 ? this.growl * 0.45 * Math.max(0, this.rnd() * 1.6 - 0.6) : 0;
    // pied levé en régime : par moments, un reste de mélange brûle dans la ligne et ça
    // gargouille ; le reste du temps le moteur ne brasse que de l'air
    const overrun = clamp01((this.rpm / this.idleRpm - 1.5) / 1.2) * clamp01(1 - this.load / 0.15);
    if (this.gurgle > 0.05) this.gurgle *= 0.55 + this.rnd() * 0.4;
    else this.gurgle = this.rnd() < 0.10 + this.burble * 0.16 ? this.burble * (0.5 + this.rnd() * 0.8) : 0;
    this.gurgle *= overrun;
  }

  private fire(i: number, ago: number) {
    const c = this.plan[i];
    const b = this.banks[c.bank];
    const idle = 1 - Math.min(1, this.rpm / 2500);
    // force de la bouffée : la charge décide de la pression à l'ouverture ; pied levé il ne
    // reste que de l'air comprimé, bien plus doux, mais jamais rien
    const nominal = 0.36 + 0.64 * Math.pow(this.load, 0.8);
    const sigma = (0.05 + this.rough * 0.22) * (0.5 + idle) * (1.15 - this.load * 0.6);
    let a = nominal * c.trim * (1 + gauss(this.rnd) * sigma);
    a *= 1 - this.lope * idle;
    // la bouffée débouche contre ce qui reste de pression dans le banc
    a *= 1 - this.collide * Math.min(1, b.press);
    if (this.gurgle > 0.05 && this.rnd() < 0.6) a += this.gurgle * (0.2 + this.rnd() * 0.6);
    if (this.cut > 0) {
      // rupteur : la bougie ne donne plus, le cylindre recrache son mélange sans le brûler
      this.unburnt = Math.min(1, this.unburnt + 0.35);
      a *= 0.07;
    } else {
      a *= 1 + this.boost * (0.22 + this.rnd() * 0.2);
      // reprise : les premières bouffées rallument ce qui traîne dans la ligne
      if (this.unburnt > 0) { a *= 1 + this.unburnt * 0.45; this.unburnt *= 0.45; if (this.unburnt < 0.05) this.unburnt = 0; }
    }
    const amp = Math.max(0, a);
    b.press += amp;
    // départ dans le tube : l'arrivée tombe entre deux échantillons, on la répartit, sinon les
    // instants arrondis sèment des partiels parasites dans l'aigu
    const d = c.runner + 1 - ago, di = Math.floor(d), f = d - di;
    const m = RUNNER_SIZE - 1;
    b.arrive[(this.w + di) & m] += amp * (1 - f);
    b.arrive[(this.w + di + 1) & m] += amp * f;
    // l'admission aspire au même rythme, papillon ouvert ; les soupapes claquent toujours
    this.intake += this.load * (0.8 + this.rnd() * 0.4);
    this.tick += 0.5 + this.rnd() * 0.5;
  }

  /** Le mélange imbrûlé explose dans une des deux lignes. */
  private detonate(force: number) {
    const b = this.banks[this.rnd() < 0.5 ? 0 : 1];
    b.bang += force;
    b.flame += force * (0.6 + this.rnd() * 0.6);
  }

  /** Remplit `left` et `right` ; les entrées sont lissées sur le bloc. */
  render(left: Float32Array, right: Float32Array, input: EngineInputs) {
    const n = left.length;
    const sr = this.sr;
    const cut = input.cut ?? 0;
    // le mélange accumulé pendant la coupure s'enflamme dans l'un des deux échappements
    if (this.cut > 1.5 && cut < 0.5) this.detonate(0.8 + this.rnd() * 0.7);
    this.cut = cut;
    this.boost += (clamp01(input.boost ?? 0) - this.boost) * 0.1;
    const boost = this.boost;
    const rpm0 = this.rpm, load0 = this.load;
    const rpm1 = Math.max(0, input.rpm), load1 = clamp01(input.load);
    // constantes du bloc : elles ne dépendent que de la charge et du régime, qui bougent peu
    // en trois millisecondes
    const pole = (ms: number) => Math.exp(-1000 / (ms * sr));
    const crisp = 0.6 + this.bright * 0.5;
    const slow = this.turbo ? 1.25 : 1;
    const rEnv = pole((0.5 + 0.3 * (1 - load1)) / crisp * slow * (0.65 + 0.35 * Math.min(1, 2500 / Math.max(500, rpm1))));
    const rFront = pole((0.12 + 0.13 * (1 - load1)) / crisp * slow);
    const frontAmt = (0.45 + 0.45 * load1 + 0.35 * boost) * this.bright * (this.turbo ? 0.75 : 1);
    const envGain = Math.E * (1 - rEnv), frontGain = Math.E * (1 - rFront);
    // pression du banc : elle tombe en un sixième de tour environ
    const rPress = Math.exp(-(Math.max(60, rpm1) / 60) * 6 / sr);
    const rIntake = pole(1.1);
    const rTick = pole(0.35);
    const kTurb = 1 - Math.exp(-2 * Math.PI * (1400 + 2600 * load1) / sr);
    const aRad = Math.exp(-2 * Math.PI * 260 / sr);
    const kHeat = 1 - Math.exp(-n / (sr * 0.35));
    this.heat += (load1 - this.heat) * kHeat;
    const stretch = 1.03 - 0.07 * this.heat;   // gaz chauds : son plus rapide, tube « plus court »
    const steepAmt = (this.rasp + 0.4 * boost) * (0.3 + 0.7 * load1) * sr * 0.00006;
    const noise = this.noiseAmt * (0.7 + load1 * 0.7);
    const flow = Math.min(1, rpm1 / 7000) * (0.15 + 0.85 * load1) * 0.05;
    const mask = RUNNER_SIZE - 1;
    const bodyAmt = 0.22 * this.body * (1 + 0.4 * boost);
    const rBang = pole(1.1), rFlame = pole(17);
    // L'énergie croît avec le nombre de bouffées par seconde ; on en compense une partie. Le
    // ralenti reste nettement sous la pleine charge, comme dans la réalité.
    const rate = Math.max(8, (rpm1 / 120) * this.cylinders);
    const nearIdle = 1 - Math.min(1, rpm1 / 2800);
    const out = this.gain * Math.min(1.5, Math.pow(200 / rate, 0.35)) * (1 + 0.8 * nearIdle * (1 - load1));
    const tickAmt = (0.05 + this.mech * 0.16) * (1 - 0.7 * Math.min(1, rpm1 / 4500));

    for (let s = 0; s < n; s++) {
      const t = (s + 1) / n;
      this.rpm = rpm0 + (rpm1 - rpm0) * t;
      this.load = load0 + (load1 - load0) * t;
      // avance du vilebrequin : un cycle = deux tours
      const step = this.rpm / 120 / sr;
      this.pos += step;
      // allumages franchis pendant cet échantillon (plusieurs possibles à très haut régime)
      for (let guard = 0; guard < 4 && this.pos >= this.nextAt; guard++) {
        this.fire(this.order[this.nextIdx], step > 0 ? Math.min(1, (this.pos - this.nextAt) / step) : 0);
        this.nextIdx++;
        if (this.nextIdx >= this.order.length) { this.nextIdx = 0; this.nextCycle++; this.newCycle(); }
        this.drawNext();
      }
      let outL = 0, outR = 0;
      for (let k = 0; k < 2; k++) {
        const b = this.banks[k];
        const x = b.arrive[this.w];
        b.arrive[this.w] = 0;
        b.press *= rPress;
        b.e1 = b.e1 * rEnv + x;
        b.e2 = b.e2 * rEnv + b.e1 * envGain;
        b.f1 = b.f1 * rFront + x;
        b.f2 = b.f2 * rFront + b.f1 * frontGain;
        const white = this.rnd() * 2 - 1;
        b.turb += (white - b.turb) * kTurb;
        // la bouffée : vidange + front, et la turbulence que le débit entraîne
        const puff = b.e2 + b.f2 * frontAmt + b.turb * (b.e2 * noise + flow);
        // détonation de rupteur : elle a lieu dans la ligne, qui lui donne sa hauteur
        b.bang *= rBang; b.flame *= rFlame;
        const boom = b.bang * 2.2 + b.flame * b.turb * 2.4;
        // collecteur, ligne, puis silencieux : une part de l'onde reprise avec retard, en
        // opposition, creuse certaines fréquences comme une chambre de détente
        const h = b.header.process(puff, stretch);
        const y = b.pipe.process(h * 0.7 + boom, stretch);
        b.muffler.write(y);
        const muffled = y - 0.3 * b.muffler.read(b.mufflerDelay * stretch);
        // les crêtes vont plus vite que les creux : lecture en avance quand la pression est haute
        b.steep.write(muffled);
        const bend = muffled > 1.5 ? 1.5 : muffled < -1.5 ? -1.5 : muffled;
        const wave = b.steep.read(2 + steepAmt * (1.5 - bend) * 2);
        // rayonnement : la variation de débit, plus un reste de pression directe pour le corps
        const rad = (wave - aRad * b.prevOut) * 3.2 + wave * bodyAmt;
        b.prevOut = wave;
        // passe-haut ~20 Hz
        b.hp = 0.997 * (b.hp + rad - b.prevIn);
        b.prevIn = rad;
        if (k) outR = b.hp; else outL = b.hp;
      }
      // admission : le débit aspiré fait sonner la boîte à air ; un peu de souffle avec
      this.intake *= rIntake;
      this.intakeLp += (this.intake - this.intakeLp) * 0.15;
      const breath = this.intakeLp * (1 + (this.rnd() * 2 - 1) * 0.5);
      const honk = (this.airbox.process(breath) + 0.5 * this.airbox2.process(breath)) * this.intakeAmt;
      // distribution : un grésillement bref par soupape, coloré par le couvre-culasse
      this.tick *= rTick;
      const clatter = this.tickBody.process(this.tick * (this.rnd() * 2 - 1)) * tickAmt;
      this.w = (this.w + 1) & mask;
      // Depuis l'habitacle on entend les deux lignes presque ensemble : trop séparées, chaque
      // oreille n'entendrait qu'un demi-moteur, une octave trop bas.
      const mid = honk + clatter;
      left[s] = (outL * 0.6 + outR * 0.4 + mid) * out;
      right[s] = (outR * 0.6 + outL * 0.4 + mid) * out;
    }
  }
}
