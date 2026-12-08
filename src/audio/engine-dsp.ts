// Moteur à combustion, synthétisé échantillon par échantillon.
//
// L'ancienne synthèse jouait une table d'onde : un cycle moteur calculé une fois, puis répété à
// l'identique. Même désaccordée et modulée, une forme d'onde strictement périodique s'entend
// comme un instrument électronique. Un vrai moteur ne répète jamais deux fois le même cycle.
//
// Ici, chaque combustion est un événement : à l'ouverture de la soupape d'échappement, une
// bouffée de gaz sous pression entre dans le collecteur. Elle a sa propre force et son propre
// instant, tirés autour de la valeur nominale (dispersion cycle à cycle, plus forte au ralenti
// et pied levé). Ces bouffées traversent ensuite la ligne d'échappement, modélisée par des
// guides d'onde : des lignes à retard rebouclées dont la longueur est celle du tube, qui
// donnent au son ses résonances et son « corps ». Chaque banc de cylindres a son collecteur,
// et une ligne par côté : sur un V8 à vilebrequin croisé, les deux bancs reçoivent leurs
// bouffées à intervalles inégaux, d'où le grondement caractéristique.
//
// Références :
// - S. Baldan et al., « Physically informed car engine sound synthesis for virtual and
//   augmented environments », IEEE SIVE 2015 (cylindres et ligne en guides d'onde, bruit
//   d'admission, silencieux à réflexions partielles).
// - « Pulse-Train-Resonator », arXiv:2603.09391 (2026) : impulsions par cylindre au calendrier
//   d'allumage réel, décalages par cylindre, résonateurs de type Karplus-Strong par banc puis
//   ligne commune, bruit de combustion soumis à la charge.
// - A. Farnell, « Designing Sound », MIT Press 2010, chapitre moteurs.
//
// Ce fichier est du calcul pur, sans Web Audio : il tourne dans un AudioWorklet
// (./engine-processor.ts) et dans les tests.

import type { EngineProfile } from '../engine/profiles';

/** Vitesse du son dans les gaz d'échappement chauds (~400 °C), m/s. */
const C_HOT = 520;

/** Bruit gaussien approché (somme de trois uniformes), écart-type ~1. */
function gauss(rnd: () => number): number {
  return (rnd() + rnd() + rnd() - 1.5) * 2;
}

/** Ligne à retard circulaire avec lecture fractionnaire. */
class Delay {
  private buf: Float32Array;
  private w = 0;
  constructor(maxSamples: number) { this.buf = new Float32Array(Math.max(4, Math.ceil(maxSamples) + 2)); }
  write(x: number) { this.buf[this.w] = x; this.w = (this.w + 1) % this.buf.length; }
  /** Valeur écrite il y a `d` échantillons (d ≥ 1, fractionnaire). */
  read(d: number): number {
    const n = this.buf.length;
    const di = Math.floor(d), f = d - di;
    const i0 = (this.w - di + n * 2) % n, i1 = (i0 - 1 + n) % n;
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
  delay: number;
  constructor(maxDelay: number, delay: number, public reflect: number, public damp: number) {
    this.line = new Delay(maxDelay);
    this.delay = delay;
  }
  process(x: number): number {
    const back = this.line.read(this.delay);
    // pertes en paroi et rayonnement : l'aigu s'éteint plus vite que le grave
    this.lp += (back - this.lp) * this.damp;
    const y = x + this.reflect * this.lp;
    this.line.write(y);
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
}

/** Banc : enveloppe de bouffée (gamma) + son collecteur + sa ligne. */
class Bank {
  // enveloppe de bouffée : filtre à deux pôles confondus excité par une impulsion,
  // réponse t·e^(-t/τ) — montée franche, décroissance exponentielle
  e1 = 0; e2 = 0; r = 0.97;
  pending = 0;        // part de la bouffée reportée à l'échantillon suivant (instant fractionnaire)
  // admission : même principe, plus lent
  i1 = 0; i2 = 0;
  tick = 0;           // cliquetis de distribution, décroissance très courte
  header: Tube;
  pipe: Tube;
  muffler: Delay;
  mufflerDelay = 40;
  hp = 0; prevIn = 0; // passe-haut de sortie (pas de continu dans un haut-parleur)
  turb = 0;           // turbulence : bruit adouci, l'essentiel est sous 1,5 kHz
  prevOut = 0;
  constructor(sr: number) {
    this.header = new Tube(sr * 0.02, 100, -0.5, 0.5);
    this.pipe = new Tube(sr * 0.05, 400, -0.55, 0.35);
    this.muffler = new Delay(sr * 0.02);
  }
}

export interface EngineInputs {
  rpm: number;
  /** 0..1 : charge (papillon), décide la force et la netteté des bouffées */
  load: number;
}

export class EngineVoice {
  readonly sr: number;
  private rnd: () => number;
  private plan: CylinderPlan[] = [];
  private cyl = 4;
  private banks: Bank[];
  /** position du vilebrequin en cycles de 720° depuis le départ */
  private pos = 0;
  /** ordre d'allumage (index dans `plan`), prochain allumage et son instant tiré, en cycles */
  private order: number[] = [];
  private nextIdx = 0;
  private nextCycle = 1;
  private nextAt = 1;
  // réglages dérivés du profil
  private rough = 0.3;
  private bright = 0.8;
  private mech = 0;
  private growl = 0;
  private noiseAmt = 0.5;
  private lope = 0;
  private turbo = false;  // la turbine lisse les bouffées : moins sèches, plus de souffle       // ralenti irrégulier (arbre à cames pointu) : force du cycle courant
  // état lissé
  private rpm = 800;
  private load = 0;
  private level = 0.6;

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
    this.cyl = N;
    this.rough = Math.max(0, Math.min(1, p.roughness ?? 0.3));
    this.bright = Math.max(0.2, Math.min(1.4, p.brightness ?? 0.8));
    this.mech = Math.max(0, Math.min(1, p.mechanical ?? 0));
    this.growl = Math.max(0, Math.min(1, p.growl ?? 0));
    this.turbo = !!p.turbo;
    const rumble = Math.max(0, Math.min(1, p.rumble ?? this.rough * 1.1));
    this.noiseAmt = 0.10 + this.rough * 0.22 + (this.turbo ? 0.08 : 0);

    // calendrier d'allumage : régulier, sauf motif fourni (V-twin) ; les V de 6 cylindres et
    // plus répartissent leurs cylindres sur deux bancs. Pour un V8 à vilebrequin croisé
    // (rumble marqué), l'ordre 1-8-4-3-6-5-7-2 donne aux bancs la séquence G D D G D G G D :
    // chaque banc reçoit ses bouffées à intervalles inégaux.
    const base = p.firingPattern && p.firingPattern.length === N ? p.firingPattern : null;
    const crossV8 = N === 8 && rumble >= 0.3;
    const crossBanks = [0, 1, 1, 0, 1, 0, 0, 1];
    const plan: CylinderPlan[] = [];
    for (let i = 0; i < N; i++) {
      const even = base ? base[i] : i / N;
      // un banc légèrement en retard : demi-ordres, comme l'ancienne synthèse
      const skew = N > 1 && i % 2 ? rumble * (1 / N) * 0.12 : 0;
      plan.push({
        at: (even + skew) % 1,
        bank: N >= 6 ? (crossV8 ? crossBanks[i] : i % 2) : (N === 2 ? 0 : i % 2),
        trim: 1 + (this.rnd() * 2 - 1) * (0.04 + rumble * 0.08),
      });
    }
    this.plan = plan;
    this.order = plan.map((_, i) => i).sort((x, y) => plan[x].at - plan[y].at);
    this.nextIdx = 0;
    this.nextCycle = Math.floor(this.pos) + 1;
    this.drawNext();

    // ligne d'échappement accordée sur le moteur. Collecteurs : ~0,5 m pour un petit moteur
    // nerveux, ~0,8 m pour un gros. Ligne principale : sa fréquence propre (pipeHz) est celle
    // utilisée pour les pétarades ; les deux bancs diffèrent de quelques pour cent, comme deux
    // lignes réelles jamais tout à fait identiques.
    const pipeHz = p.pipeHz ?? Math.max(70, Math.min(135, 132 - N * 3));
    const headerLen = 0.45 + Math.min(0.45, N * 0.035);
    this.banks.forEach((b, k) => {
      const spread = k ? 1.035 : 1;
      b.header.delay = Math.max(8, (2 * headerLen * spread / C_HOT) * this.sr);
      b.header.reflect = -0.42 - this.bright * 0.1;
      b.header.damp = 0.25 + this.bright * 0.35;
      b.pipe.delay = Math.max(16, (this.sr / pipeHz) * spread);
      b.pipe.reflect = -0.5 - (1 - this.bright) * 0.12;
      b.pipe.damp = 0.12 + this.bright * 0.2;
      b.mufflerDelay = Math.max(4, b.pipe.delay * 0.37);
    });
  }

  /** Tire l'instant du prochain allumage, avec sa dispersion. */
  private drawNext() {
    const i = this.order[this.nextIdx];
    const idle = 1 - Math.min(1, this.rpm / 3000);
    const sigmaDeg = (0.35 + this.rough * 2.4) * (0.4 + idle) * (1.2 - this.load * 0.6);
    this.nextAt = this.nextCycle + this.plan[i].at + (gauss(this.rnd) * sigmaDeg) / 720;
  }

  /** Nouveau cycle : ralenti irrégulier des gros arbres à cames, un cycle sur quelques-uns s'essouffle. */
  private newCycle() {
    this.lope = this.growl > 0 ? this.growl * 0.45 * Math.max(0, this.rnd() * 1.6 - 0.6) : 0;
  }

  private fire(i: number, ago: number) {
    const c = this.plan[i];
    const b = this.banks[c.bank];
    const idle = 1 - Math.min(1, this.rpm / 2500);
    // force de la bouffée : la charge décide de la pression à l'ouverture ; pied levé il ne
    // reste que de l'air comprimé, bien plus doux, mais jamais rien
    const nominal = 0.42 + 0.58 * Math.pow(this.load, 0.85);
    const sigma = (0.04 + this.rough * 0.18) * (0.5 + idle) * (1.15 - this.load * 0.5);
    let a = nominal * c.trim * (1 + gauss(this.rnd) * sigma);
    // ralenti « coupé » des moteurs à gros arbre à cames : des cycles creux, irréguliers
    a *= 1 - this.lope * idle;
    // netteté : bouffée brève et sèche en charge, molle pied levé
    const tauMs = (0.55 + 1.5 * (1 - this.load)) / (0.6 + this.bright * 0.5) * (this.turbo ? 1.35 : 1);
    b.r = Math.exp(-1000 / (tauMs * this.sr));
    const amp = Math.max(0, a);
    b.e1 += amp * ago;
    b.pending += amp * (1 - ago);
    // cliquetis : la soupape qui se referme
    b.tick += this.mech * (0.6 + this.rnd() * 0.4);
    // admission (même banc), un demi-cycle plus tard dans la réalité ; on la déclenche ici
    // avec un retard nul mais une enveloppe lente, c'est son grain qui compte
    b.i1 += this.load * (0.8 + this.rnd() * 0.4);
  }

  /** Remplit `left` et `right` ; les entrées sont lissées sur le bloc. */
  render(left: Float32Array, right: Float32Array, input: EngineInputs) {
    const n = left.length;
    const sr = this.sr;
    const rpm0 = this.rpm, load0 = this.load;
    const rpm1 = Math.max(0, input.rpm), load1 = Math.max(0, Math.min(1, input.load));
    const [L, R] = this.banks;
    for (let s = 0; s < n; s++) {
      const t = (s + 1) / n;
      this.rpm = rpm0 + (rpm1 - rpm0) * t;
      this.load = load0 + (load1 - load0) * t;
      // avance du vilebrequin : un cycle = deux tours
      this.pos += this.rpm / 120 / sr;
      // allumages franchis pendant cet échantillon (plusieurs possibles à très haut régime)
      const step = this.rpm / 120 / sr;
      for (let guard = 0; guard < 4 && this.pos >= this.nextAt; guard++) {
        // l'allumage a eu lieu entre deux échantillons : on le répartit sur deux, sinon les
        // instants arrondis à l'échantillon sèment des partiels parasites dans l'aigu
        this.fire(this.order[this.nextIdx], step > 0 ? Math.min(1, (this.pos - this.nextAt) / step) : 0);
        this.nextIdx++;
        if (this.nextIdx >= this.order.length) { this.nextIdx = 0; this.nextCycle++; this.newCycle(); }
        this.drawNext();
      }
      let outL = 0, outR = 0;
      for (let k = 0; k < 2; k++) {
        const b = k ? R : L;
        // enveloppe gamma : deux pôles confondus en r
        const e = b.e1 * b.r + b.pending;
        b.pending = 0;
        b.e1 = e; // premier pôle
        b.e2 = b.e2 * b.r + e * (1 - b.r) * 6;
        const env = b.e2;
        // admission, plus lente
        b.i1 *= 0.9985;
        b.i2 = b.i2 * 0.996 + b.i1 * 0.004;
        b.tick *= 0.86;
        const white = this.rnd() * 2 - 1;
        b.turb += (white - b.turb) * 0.2;
        // la bouffée : pression (enveloppe) + turbulence (bruit modulé par l'enveloppe)
        const puff = env * (1 + b.turb * 2.2 * this.noiseAmt * (0.6 + this.load * 0.6)) + b.tick * white * 0.12;
        const intake = b.i2 * b.turb * 0.12;
        // collecteur puis ligne
        const h = b.header.process(puff);
        const y = b.pipe.process(h * 0.7);
        // silencieux : une part de l'onde reprise avec retard, en opposition — creuse
        // certaines fréquences comme le ferait une chambre de détente
        b.muffler.write(y);
        const muffled = y - 0.35 * b.muffler.read(b.mufflerDelay);
        // rayonnement en bout de tube : dérivée partielle (l'aigu sort mieux que le grave)
        const rad = muffled - 0.3 * b.prevOut;
        b.prevOut = muffled;
        // passe-haut 20 Hz
        b.hp = 0.997 * (b.hp + rad - b.prevIn);
        b.prevIn = rad;
        const v = b.hp + intake;
        if (k) outR += v; else outL += v;
      }
      // deux sorties : chaque banc d'un côté, avec un peu de l'autre. L'énergie croît avec le
      // nombre de bouffées par seconde ; on en compense une partie pour que le ralenti ne
      // disparaisse pas (le volume selon le régime est réglé plus loin, dans synth.ts)
      const comp = Math.min(2.4, Math.sqrt(3000 / Math.max(500, this.rpm)));
      left[s] = (outL * 0.78 + outR * 0.22) * this.level * comp;
      right[s] = (outR * 0.78 + outL * 0.22) * this.level * comp;
    }
  }
}
