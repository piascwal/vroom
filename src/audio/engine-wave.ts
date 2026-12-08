import type { EngineProfile } from '../engine/profiles';

// suite pseudo-aléatoire reproductible : deux chargements du même moteur doivent donner
// exactement le même calendrier d'allumage, sinon le timbre change à chaque visite
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return function(){
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Calendrier d'allumage sur un cycle complet (720°, deux tours en quatre temps) : position
// 0..1 et poids de chaque cylindre. Un moteur parfaitement régulier ne produit que des
// multiples entiers de la fréquence d'allumage — c'est le sifflement de synthé qu'on avait.
// En décalant un banc sur deux et en donnant à chaque cylindre son propre remplissage, on
// fait apparaître les demi-ordres : le rombissement.
export function firingSchedule(profile: EngineProfile, seed: number): { phases: number[]; amps: number[] } {
  const N = Math.max(1, Math.round(profile.cylinders));
  const rnd = seededRandom(seed);
  const rumble = Math.max(0, Math.min(1, profile.rumble != null ? profile.rumble : (profile.roughness || 0) * 1.1));
  const spacing = 1 / N;
  const base = (profile.firingPattern && profile.firingPattern.length === N) ? profile.firingPattern : null;
  const phases: number[] = [], amps: number[] = [];
  for(let i=0;i<N;i++){
    const even = base ? base[i] : i * spacing;
    const bank = (i % 2) ? rumble * spacing * 0.34 : 0;              // décalage systématique d'un banc
    const scatter = (rnd() * 2 - 1) * rumble * spacing * 0.12;       // dispersion cylindre à cylindre
    phases.push((((even + bank + scatter) % 1) + 1) % 1);
    amps.push(1 + ((i % 2) ? -1 : 1) * rumble * 0.22 + (rnd() * 2 - 1) * rumble * 0.12);
  }
  return { phases, amps };
}

// Table d'onde du moteur : le train d'impulsions de combustion d'un cycle entier, obtenu par
// série de Fourier puis joué par un seul oscillateur à la fréquence du cycle (rpm/120).
// `sharp` distingue la pleine charge (impulsion brève, spectre étendu, ça claque) du pied
// levé (impulsion molle et sourde). C'est ce changement de timbre selon la charge — et pas
// seulement de volume — qui fait entendre un moteur plutôt qu'une sirène.
// Calcul pur, sans Web Audio : c'est ce que les tests comparent à la version d'origine.
export function engineWaveSpectrum(profile: EngineProfile, sharp: boolean, seed: number): { real: Float32Array; imag: Float32Array } {
  const N = Math.max(1, Math.round(profile.cylinders));
  const H = 384;
  const real = new Float32Array(H + 1);
  const imag = new Float32Array(H + 1);
  const sched = firingSchedule(profile, seed);
  const bright = 0.45 + (profile.brightness != null ? profile.brightness : 0.8) * 0.55;
  // ordre de coupure de l'impulsion ; plafonné, sinon un 12-cylindres brillant poussait ses
  // harmoniques jusqu'à 7 kHz et sifflait au lieu de chanter
  const kc = Math.min(sharp ? 6.2 * N * bright : 2.6 * N * bright, 70);
  const poles = sharp ? 2.0 : 3.0;

  // les harmoniques cochées dans l'atelier deviennent des accents sur les ordres
  // correspondants de la fréquence d'allumage (0.5 = demi-ordre, soit le grondement)
  const emphasis = new Float32Array(H + 1).fill(1);
  const harms = (profile.harmonics && profile.harmonics.length) ? profile.harmonics : [1];
  harms.forEach((h, idx) => {
    const k0 = h * N;
    const boost = 0.8 / Math.pow(idx + 1, 0.5);
    const lo = Math.max(1, Math.floor(k0 - 3)), hi = Math.min(H, Math.ceil(k0 + 3));
    for(let k=lo;k<=hi;k++){
      const d = (k - k0) / 0.8;
      emphasis[k] += boost * Math.exp(-d * d);
    }
  });

  for(let k=1;k<=H;k++){
    const env = Math.pow(1 + Math.pow(k / kc, 2), -poles / 2) * emphasis[k];
    if(env < 1e-4) continue;
    let re = 0, im = 0;
    for(let i=0;i<N;i++){
      const ph = 2 * Math.PI * k * sched.phases[i];
      re += sched.amps[i] * Math.cos(ph);
      im -= sched.amps[i] * Math.sin(ph);
    }
    real[k] = re * env;
    imag[k] = im * env;
  }
  return { real, imag };
}

export function buildEngineWave(ctx: BaseAudioContext, profile: EngineProfile, sharp: boolean, seed: number): PeriodicWave {
  const { real, imag } = engineWaveSpectrum(profile, sharp, seed);
  return ctx.createPeriodicWave(real, imag);
}
