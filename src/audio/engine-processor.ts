// AudioWorklet du moteur : fait tourner EngineVoice dans le fil audio du navigateur.
// Paramètres : rpm, load, cut (rupteur) et boost (nitro), des AudioParam lus une fois par bloc
// de 128 échantillons, et le
// profil moteur envoyé par message à chaque changement de moteur.
import { EngineVoice } from './engine-dsp';
import type { EngineProfile } from '../engine/profiles';

// Types du contexte AudioWorklet, absents de la bibliothèque DOM de TypeScript.
declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor();
}

class EngineProcessor extends AudioWorkletProcessor {
  private voice = new EngineVoice(sampleRate, (Math.random() * 2 ** 31) | 0);

  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 800, minValue: 0, maxValue: 20000, automationRate: 'k-rate' },
      { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'cut', defaultValue: 0, minValue: 0, maxValue: 2, automationRate: 'k-rate' },
      { name: 'boost', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent<{ profile?: EngineProfile }>) => {
      if (e.data.profile) this.voice.setProfile(e.data.profile);
    };
  }

  process(_in: Float32Array[][], outputs: Float32Array[][], params: Record<string, Float32Array>) {
    const out = outputs[0];
    const left = out[0], right = out[1] ?? out[0];
    this.voice.render(left, right, { rpm: params.rpm[0], load: params.load[0], cut: params.cut[0], boost: params.boost[0] });
    return true;
  }
}

registerProcessor('vroom-engine', EngineProcessor);
