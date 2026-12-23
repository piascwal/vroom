// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { fxState, synthState } from '../cockpit/state';
import { ENGINES } from '../engine/profiles';
import { actx, boostEngine, currentProfileKey, cutIgnition, engineBodyGain, exhaustBus, firePulse, fxGain, noiseNode, preBus } from './synth';
import { seededRandom } from './engine-wave';

// panoramique : absent de quelques vieux navigateurs embarqués, un simple gain le remplace
export function makePan(v){
  if(typeof actx.createStereoPanner !== 'function') return actx.createGain();
  const p = actx.createStereoPanner();
  p.pan.value = v;
  return p;
}

// Une détonation dans l'échappement, c'est d'abord une onde de choc : une surpression
// brutale suivie d'une dépression, l'« onde en N », qui dure deux ou trois millisecondes.
// Derrière elle, une poussée d'air (une bosse de pression, pas une oscillation) puis la
// flamme qui finit de brûler dans le tube, en queue turbulente qui papillote. Le tube fait le
// reste : ses résonances (exhaustBus) donnent la hauteur et le corps.
// L'ancienne détonation n'était qu'un bruit filtré qui s'assombrissait : sans front raide, elle
// soufflait au lieu de claquer. Les formes sont calculées une fois, en plusieurs variantes
// pour qu'aucune salve ne répète deux fois le même coup.
let popBank = null, crackleBank = null;
export function buildPopBank(ctx){
  const sr = ctx.sampleRate, rnd = seededRandom(4242);
  const make = (len, fill) => {
    const b = ctx.createBuffer(1, Math.floor(len * sr), sr), d = b.getChannelData(0);
    fill(d);
    let pk = 0; for(let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
    for(let i = 0; i < d.length; i++) d[i] /= pk || 1;
    return b;
  };
  popBank = [];
  for(let v = 0; v < 8; v++){
    const Tn = 0.0015 + rnd() * 0.0025, tauB = 0.005 + rnd() * 0.007, tau = 0.016 + rnd() * 0.03;
    const k = 0.18 + rnd() * 0.35, fl = 25 + rnd() * 40, push = 0.4 + rnd() * 0.35;
    popBank.push(make(0.18, d => {
      let lp = 0;
      for(let i = 0; i < d.length; i++){
        const t = i / sr;
        let y = t < Tn ? 1 - 2 * t / Tn : 0;                                   // onde en N
        y += push * (t / tauB) * Math.exp(1 - t / tauB);                        // poussée d'air
        lp += ((Math.random() * 2 - 1) - lp) * k;
        const flick = 0.55 + 0.45 * Math.abs(Math.sin(t * 2 * Math.PI * fl + v));
        y += lp * 0.6 * Math.exp(-t / tau) * flick * Math.min(1, t / 0.0012);   // flamme
        d[i] = y;
      }
    }));
  }
  // Crépitement : une grappe de petits claquements secs, irréguliers en force et en
  // espacement — le « gargouillis » d'un V8 qui ravale ses gaz au lever de pied
  crackleBank = [];
  for(let v = 0; v < 5; v++){
    crackleBank.push(make(0.34, d => {
      const n = 5 + Math.floor(rnd() * 9);
      let t0 = 0;
      for(let c = 0; c < n; c++){
        t0 += 0.006 + Math.pow(rnd(), 1.6) * 0.04;
        const Tn = 0.0004 + rnd() * 0.0011, a = 0.25 + rnd() * 0.75, s0 = Math.floor(t0 * sr);
        let lp = 0;
        for(let i = 0; i < sr * 0.012 && s0 + i < d.length; i++){
          const t = i / sr;
          lp += ((Math.random() * 2 - 1) - lp) * 0.4;
          d[s0 + i] += a * ((t < Tn ? 1 - 2 * t / Tn : 0) + lp * 0.35 * Math.exp(-t / 0.003));
        }
      }
    }));
  }
}

// Souffle de gaz chassé sous la détonation : c'est le corps grave du pop, mais c'est de
// l'air sous pression, pas une note — un oscillateur à cet endroit sonne immédiatement
// comme une grosse caisse.
// longueur des détonations, réglable à l'atelier : c'est ce qui sépare un crépitement sec
// d'une décharge qui traîne
function popLengthFactor(){
  const pr = ENGINES[currentProfileKey];
  return (pr && pr.popLength != null) ? pr.popLength : 1;
}

function exhaustChuff(t0, amp, length){
  const src = actx.createBufferSource();
  src.buffer = noiseNode.buffer;
  src.loop = true;
  src.playbackRate.value = 0.35 + Math.random() * 0.3;
  const lp = actx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.9;
  lp.frequency.setValueAtTime(380, t0);
  lp.frequency.exponentialRampToValueAtTime(90, t0 + length);
  const g = actx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(Math.max(0.001, amp), t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
  src.connect(lp); lp.connect(g); g.connect(exhaustBus);
  src.start(t0); src.stop(t0 + length + 0.03);
}

// Pétarade : une rafale de gaz imbrûlés qui s'enflamment dans le tube, donc plusieurs
// détonations d'amplitude et d'espacement irréguliers — et non un impact unique, qui est
// exactement ce qu'est un coup de percussion. `weight` > 1 pour l'anti-lag, dont la décharge
// est plus longue et plus grave qu'un crépitement de décélération.
// Plus de creux du volume moteur non plus : ce ducking donnait le pompage caractéristique
// d'une boîte à rythmes. Seul le rupteur coupe vraiment le moteur, et pour une vraie raison.
export function spawnPop(intensity, opts){
  synthState.popFlash = Math.min(1, 0.6 + intensity * 0.6);
  if(!actx || !popBank) return;
  const o = opts || {};
  const weight = o.weight || 1;
  const t0 = Math.max(actx.currentTime, o.at || 0);
  const level = (0.5 + intensity * 0.5) * (o.level != null ? o.level : 1);
  const stretch = popLengthFactor();
  const pick = bank => bank[Math.floor(Math.random() * bank.length)];
  // chaque coup sort d'une des deux sorties d'échappement
  const bang = (t, amp, buf, rate) => {
    const src = actx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate / stretch;
    const g = actx.createGain();
    g.gain.value = amp;
    const pan = makePan((Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.3));
    src.connect(g); g.connect(pan); pan.connect(exhaustBus);
    src.start(t);
  };
  // l'anti-lag joue les mêmes coups plus lentement : plus graves, plus longs
  const base = weight > 1 ? 0.62 : 0.86;
  bang(t0, 1.6 * level * (weight > 1 ? 1.2 : 1), pick(popBank), base + Math.random() * 0.28);
  const extra = Math.floor(Math.random() * (1 + intensity * 1.8 * weight));
  let t = t0;
  for(let i = 0; i < extra; i++){
    t += 0.022 + Math.random() * 0.06;
    bang(t, (0.5 + Math.random() * 0.8) * level, pick(popBank), base + Math.random() * 0.35);
  }
  if(Math.random() < 0.25 + intensity * 0.5){
    bang(t0 + 0.015 + Math.random() * 0.05, (0.6 + Math.random() * 0.5) * level, pick(crackleBank), 0.85 + Math.random() * 0.35);
  }
  // l'anti-lag pousse aussi une langue de flamme : un souffle grave qui suit les coups
  if(weight > 1) exhaustChuff(t0 + 0.01, 0.40 * level * weight, 0.24 * stretch);
}

// Rupteur : ce n'est pas une pétarade, c'est une coupure d'allumage. Le moteur se tait
// réellement pendant quelques dizaines de millisecondes — c'est ce trou, et non un coup de
// percussion, qui fait le « bra-bra-bra » d'un limiteur — puis les gaz accumulés pendant la
// coupure s'enflamment dans le tube au moment où l'allumage revient.
// Cadence réelle : un limiteur coupe et rétablit l'allumage une dizaine de fois par seconde,
// sur quelques centaines de tours seulement. C'est cette vibration rapide — et non trois
// coups bien séparés par seconde — qui fait le bourdonnement saccadé d'un moteur au rupteur.
// Les gaz imbrûlés ne s'enflamment pas à chaque coupure : une sur trois environ claque.
export function spawnLimiterCut(intensity, withPop){
  if(!actx) return;
  const now = actx.currentTime;
  const pr = ENGINES[currentProfileKey];
  const base = (pr && pr.limiterCutMs != null ? pr.limiterCutMs : 40) / 1000;
  const hole = base * (0.8 + Math.random() * 0.4);
  // l'allumage est coupé dans le moteur synthétisé : les cylindres continuent de brasser, le
  // mélange imbrûlé part dans la ligne et claque à la reprise, dans le même tube que le reste
  if(cutIgnition(now, hole, withPop)){
    if(withPop) synthState.popFlash = Math.min(1, 0.6 + intensity * 0.6);
    return hole;
  }
  if(engineBodyGain){
    const g = engineBodyGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(1, now);
    g.linearRampToValueAtTime(0.05, now + 0.005);
    g.setValueAtTime(0.05, now + hole);
    g.linearRampToValueAtTime(1, now + hole + 0.035);
  }
  if(withPop) spawnPop(intensity, { at: now + hole * 0.85, level: 0.75 });
  return hole;
}

export function spawnWhoosh(){
  if(!actx || !noiseNode) return;
  const now = actx.currentTime;
  const dur = 0.32;
  const src = actx.createBufferSource();
  src.buffer = noiseNode.buffer;
  const bp = actx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(3000, now);
  bp.frequency.exponentialRampToValueAtTime(550, now + dur);
  bp.Q.value = 0.9;
  const g = actx.createGain();
  g.gain.setValueAtTime(0.5, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + dur);
  src.connect(bp); bp.connect(g); g.connect(fxGain);
  src.start(now); src.stop(now + dur + 0.02);
}

// Pièce de métal qu'on frappe : quelques modes amortis, chacun avec sa hauteur et sa durée, et
// le contact lui-même (moins d'une milliseconde de bruit).
function metalHit(t0, level, dest, modes){
  const sr = actx.sampleRate, buf = actx.createBuffer(1, Math.floor(sr * 0.14), sr), d = buf.getChannelData(0);
  const ph = modes.map(() => Math.random() * 0.6);
  for(let i = 0; i < d.length; i++){
    const t = i / sr;
    let y = (Math.random() * 2 - 1) * 0.5 * Math.exp(-t / 0.0007);
    modes.forEach(([f, a, tau], k) => { y += a * Math.sin(2 * Math.PI * f * t + ph[k]) * Math.exp(-t / tau); });
    d[i] = y * Math.min(1, t / 0.0002);
  }
  const src = actx.createBufferSource(); src.buffer = buf;
  const g = actx.createGain(); g.gain.value = level;
  src.connect(g); g.connect(dest);
  src.start(t0);
}

// Nitro. Dans l'ordre, ce qu'on entend d'un vrai système au protoxyde :
//   1. le relais, puis l'électrovanne qui s'ouvre d'un coup : un « tchac » de métal, sourd,
//      vissé à la caisse ;
//   2. le liquide sous 60 bars qui se détend dans la rampe : un « pschhh » qui sature
//      d'abord, puis se règle. Il est aspiré par les cylindres : il bat à leur rythme ;
//   3. surtout, le moteur : plus d'oxygène, donc des combustions bien plus violentes
//      (boostEngine) ;
//   4. à la fermeture, l'électrovanne claque et la rampe se vide en soupirant.
let nitroOut = null;    // sortie du jet en cours, pour pouvoir le couper avec le moteur
export function stopNitro(){
  if(!nitroOut) return;
  const now = actx.currentTime;
  nitroOut.gain.setTargetAtTime(0, now, 0.03);
  boostEngine(now, 0);
  nitroOut = null;
}
export function spawnNitro(duration){
  if(!actx || !noiseNode) return;
  const now = actx.currentTime;
  const open = now + 0.045, end = now + Math.max(0.6, duration);
  metalHit(now, 0.16, fxGain, [[2900, 0.5, 0.004], [4700, 0.3, 0.003]]);
  metalHit(open - 0.004, 0.55, fxGain, [[165, 1, 0.022], [430, 0.6, 0.016], [1240, 0.45, 0.011], [2380, 0.3, 0.008], [3900, 0.18, 0.005]]);
  boostEngine(open, end - open);
  const out = nitroOut = actx.createGain();
  out.connect(fxGain);

  // le jet : deux lectures indépendantes du même bruit, une par oreille
  [-0.55, 0.55].forEach((side, k) => {
    const src = actx.createBufferSource();
    src.buffer = noiseNode.buffer; src.loop = true;
    const hp = actx.createBiquadFilter();
    hp.type = 'highpass'; hp.Q.value = 0.5;
    hp.frequency.setValueAtTime(700, open);
    hp.frequency.exponentialRampToValueAtTime(1900, open + 0.5);
    // la buse a sa résonance, qui descend à mesure que la bouteille se refroidit
    const nozzle = actx.createBiquadFilter();
    nozzle.type = 'peaking'; nozzle.Q.value = 1.6; nozzle.gain.value = 9;
    nozzle.frequency.setValueAtTime(5600 + k * 350, open);
    nozzle.frequency.exponentialRampToValueAtTime(3600 + k * 250, open + 0.6);
    nozzle.frequency.linearRampToValueAtTime(3000 + k * 200, end);
    const g = actx.createGain();
    g.gain.setValueAtTime(0.0001, open);
    g.gain.linearRampToValueAtTime(0.30, open + 0.015);
    g.gain.setTargetAtTime(0.075, open + 0.12, 0.16);
    g.gain.setTargetAtTime(0.0001, end, 0.09);            // la rampe se vide
    // aspiré par bouffées
    const gulp = actx.createGain(); gulp.gain.value = 0.55;
    const depth = actx.createGain(); depth.gain.value = 1.6;
    firePulse.connect(depth); depth.connect(gulp.gain);
    const pan = makePan(side);
    src.connect(hp); hp.connect(nozzle); nozzle.connect(gulp); gulp.connect(g); g.connect(pan); pan.connect(out);
    src.start(open, Math.random()); src.stop(end + 0.7);
    src.onended = () => { try{ firePulse.disconnect(depth); }catch(e){} };
  });
  metalHit(end, 0.4, out, [[190, 0.8, 0.018], [520, 0.5, 0.012], [1500, 0.4, 0.008], [2900, 0.2, 0.005]]);
}

// ---- (atelier de test supprimé — la pétarade est intégrée directement à spawnPop) ----

// Démarreur : un moteur ne passe pas de rien au ralenti. Le lanceur tourne une demi-seconde
// — un gémissement d'engrenage dont la vitesse cale à chaque compression — puis le moteur
// prend. Le régime qui s'envole juste après est géré dans la boucle (startFlare).
export const STARTER_S = 0.55;
export function spawnStarter(){
  if(!actx) return;
  const now = actx.currentTime, end = now + STARTER_S;
  const whine = actx.createOscillator();
  whine.type = 'sawtooth';
  whine.frequency.setValueAtTime(150, now);
  whine.frequency.linearRampToValueAtTime(235, now + 0.12);
  whine.frequency.linearRampToValueAtTime(260, end);
  const comp = actx.createOscillator();       // les compressions freinent le lanceur
  comp.type = 'sine';
  comp.frequency.value = 7.5;
  const compPitch = actx.createGain(); compPitch.gain.value = 16;
  comp.connect(compPitch); compPitch.connect(whine.frequency);
  const bp = actx.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = 1050; bp.Q.value = 1.4;
  const g = actx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.16, now + 0.03);
  g.gain.setValueAtTime(0.16, end - 0.05);
  g.gain.linearRampToValueAtTime(0.0001, end + 0.04);
  const compAmp = actx.createGain(); compAmp.gain.value = 0.06;
  comp.connect(compAmp); compAmp.connect(g.gain);
  whine.connect(bp); bp.connect(g); g.connect(fxGain);
  // les coups sourds des compressions elles-mêmes
  const thud = actx.createBufferSource();
  thud.buffer = noiseNode.buffer; thud.loop = true;
  const tlp = actx.createBiquadFilter();
  tlp.type = 'lowpass'; tlp.frequency.value = 170;
  const tg = actx.createGain(); tg.gain.value = 0;
  const thudAmp = actx.createGain(); thudAmp.gain.value = 0.5;
  comp.connect(thudAmp); thudAmp.connect(tg.gain);
  thud.connect(tlp); tlp.connect(tg); tg.connect(g);
  [whine, comp, thud].forEach(n => { n.start(now); n.stop(end + 0.06); });
}

// Tonnerre : un grondement grave qui roule plusieurs secondes, précédé d'un claquement si
// l'éclair est proche. `delay` est l'écart éclair-tonnerre : la distance de la foudre.
export function spawnThunder(delay, strength){
  if(!actx || !fxState.brownBuffer || !synthState.ambienceOn) return;
  const t0 = actx.currentTime + delay;
  const dur = 3.2 + Math.random() * 2.6;
  const near = Math.max(0, 1 - delay / 1.6);       // proche : plus fort, plus sec
  const src = actx.createBufferSource();
  src.buffer = fxState.brownBuffer; src.loop = true;
  src.playbackRate.value = 0.6 + Math.random() * 0.3;
  const lp = actx.createBiquadFilter();
  lp.type = 'lowpass'; lp.Q.value = 0.5;
  lp.frequency.setValueAtTime(260 + near * 900, t0);
  lp.frequency.exponentialRampToValueAtTime(70, t0 + dur);
  const g = actx.createGain();
  const peak = (0.35 + near * 0.45) * strength;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + 0.04 + (1 - near) * 0.25);
  // le roulement : quelques reprises irrégulières dans la décroissance
  let t = t0 + 0.25, lvl = peak;
  while(t < t0 + dur - 0.4){
    lvl *= 0.45 + Math.random() * 0.5;
    g.gain.linearRampToValueAtTime(Math.max(0.001, lvl * (0.5 + Math.random() * 0.9)), t);
    t += 0.22 + Math.random() * 0.5;
  }
  g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
  const pan = makePan((Math.random() * 2 - 1) * 0.6);
  src.connect(lp); lp.connect(g); g.connect(pan); pan.connect(preBus);
  src.start(t0, Math.random() * 3); src.stop(t0 + dur + 0.05);
  if(near > 0.35){                                  // claquement sec de la foudre proche
    const crack = actx.createBufferSource();
    crack.buffer = noiseNode.buffer;
    const cf = actx.createBiquadFilter();
    cf.type = 'bandpass'; cf.frequency.value = 1400; cf.Q.value = 0.5;
    const cg = actx.createGain();
    cg.gain.setValueAtTime(0.0001, t0);
    cg.gain.linearRampToValueAtTime(0.4 * near * strength, t0 + 0.006);
    cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
    crack.connect(cf); cf.connect(cg); cg.connect(pan);
    crack.start(t0, Math.random()); crack.stop(t0 + 0.32);
  }
}

// Bruit brun (intégré) : toute son énergie est dans le grave, c'est la matière du roulement
// des pneus et du tonnerre. Normalisé, puisque l'intégration donne un niveau arbitraire.
export function buildBrownBuffer(ctx){
  const len = ctx.sampleRate * 4;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let v = 0, peak = 0;
  for(let i=0;i<len;i++){
    v = (v + (Math.random()*2 - 1) * 0.02) * 0.998;
    data[i] = v; peak = Math.max(peak, Math.abs(v));
  }
  // fondu des deux bouts l'un vers l'autre : la boucle ne claque pas
  const fadeN = Math.floor(ctx.sampleRate * 0.05);
  for(let i=0;i<fadeN;i++){
    const k = i / fadeN;
    data[i] = data[i] * k + data[len - fadeN + i] * (1 - k);
  }
  for(let i=0;i<len;i++) data[i] /= peak || 1;
  return buffer;
}

// Tirages bloqués : une valeur aléatoire tenue pendant 64 échantillons, puis une autre. Lue
// à une vitesse calée sur la fréquence d'allumage, elle donne UNE valeur par combustion —
// c'est la dispersion cycle à cycle d'un vrai moteur, où aucune explosion ne vaut la
// précédente.
export const JITTER_HOLD = 64;
export function buildJitterBuffer(ctx){
  const steps = 2048;
  const buffer = ctx.createBuffer(1, steps * JITTER_HOLD, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for(let s=0;s<steps;s++){
    const v = Math.random()*2 - 1;
    for(let i=0;i<JITTER_HOLD;i++) data[s * JITTER_HOLD + i] = v;
  }
  return buffer;
}

// Habitacle : réponse impulsionnelle fabriquée, pas enregistrée. Quelques réflexions nettes
// dans les 15 premières millisecondes (vitres, pavillon) puis une queue courte et sourde.
// Gauche et droite sont tirées séparément : c'est ce qui donne de la largeur à un moteur
// par ailleurs monophonique.
export function buildCabinImpulse(ctx){
  const len = Math.floor(ctx.sampleRate * 0.26);
  const buffer = ctx.createBuffer(2, len, ctx.sampleRate);
  for(let ch=0;ch<2;ch++){
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for(let i=0;i<len;i++){
      const t = i / ctx.sampleRate;
      lp += ((Math.random()*2 - 1) - lp) * 0.22;        // queue assourdie
      data[i] = lp * Math.exp(-t / 0.045) * 0.9;
    }
    [[0.0031, 0.7], [0.0057, -0.5], [0.0088, 0.42], [0.0124, -0.3]].forEach(([t, a], k) => {
      const idx = Math.floor((t + (ch ? 0.0009 : 0) * (k + 1)) * ctx.sampleRate);
      if(idx < len) data[idx] += a;
    });
  }
  return buffer;
}

export function buildNoiseBuffer(ctx){
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for(let i=0;i<len;i++){ data[i] = Math.random()*2 - 1; }
  return buffer;
}
