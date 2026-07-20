export type AudioEffect = "attack" | "hit" | "dash" | "upgrade" | "warning" | "escape";

export interface ToneSpec {
  frequency: number;
  durationSeconds: number | null;
  gain: number;
  wave: OscillatorType;
  endFrequency?: number;
}

export interface AudioBackend {
  activate(): void;
  setMasterGain(value: number): void;
  playTone(spec: ToneSpec): void;
  startDrone(spec: ToneSpec): void;
  destroy(): void;
}

export interface AudioSettings {
  volume: number;
  muted: boolean;
}

const EFFECT_SPECS: Readonly<Record<AudioEffect, ToneSpec>> = Object.freeze({
  attack: { frequency: 660, durationSeconds: 0.06, gain: 0.14, wave: "square" },
  hit: { frequency: 110, durationSeconds: 0.16, gain: 0.25, wave: "sawtooth" },
  dash: {
    frequency: 220,
    endFrequency: 440,
    durationSeconds: 0.12,
    gain: 0.18,
    wave: "triangle",
  },
  upgrade: { frequency: 880, durationSeconds: 0.2, gain: 0.18, wave: "sine" },
  warning: { frequency: 180, durationSeconds: 0.25, gain: 0.2, wave: "square" },
  escape: { frequency: 1046.5, durationSeconds: 0.35, gain: 0.22, wave: "sine" },
});

const DRONE_SPEC: ToneSpec = Object.freeze({
  frequency: 55,
  durationSeconds: null,
  gain: 0.04,
  wave: "sine",
});

export class AudioSystem {
  private active = false;
  private destroyed = false;
  private muted: boolean;
  private volume: number;

  constructor(
    private readonly backend: AudioBackend,
    settings: AudioSettings,
  ) {
    this.volume = clampVolume(settings.volume);
    this.muted = settings.muted;
  }

  activate(): void {
    if (this.active || this.destroyed) return;

    this.active = true;
    this.backend.activate();
    this.applyMasterGain();
    this.backend.startDrone(DRONE_SPEC);
  }

  play(effect: AudioEffect): void {
    if (!this.active || this.destroyed) return;
    this.backend.playTone(EFFECT_SPECS[effect]);
  }

  setMuted(value: boolean): void {
    this.muted = value;
    this.applyMasterGain();
  }

  setVolume(value: number): void {
    this.volume = clampVolume(value);
    this.applyMasterGain();
  }

  destroy(): void {
    if (this.destroyed) return;

    this.destroyed = true;
    this.backend.destroy();
  }

  private applyMasterGain(): void {
    if (!this.active || this.destroyed) return;
    this.backend.setMasterGain(this.muted ? 0 : this.volume);
  }
}

export class WebAudioBackend implements AudioBackend {
  private context?: AudioContext;
  private masterGain?: GainNode;
  private drone?: OscillatorNode;
  private desiredMasterGain = 0;

  activate(): void {
    if (this.context === undefined) {
      this.context = new AudioContext();
      this.masterGain = this.context.createGain();
      this.masterGain.gain.value = this.desiredMasterGain;
      this.masterGain.connect(this.context.destination);
    }

    void this.context.resume();
  }

  setMasterGain(value: number): void {
    this.desiredMasterGain = clampVolume(value);
    if (this.context === undefined || this.masterGain === undefined) return;

    this.masterGain.gain.setValueAtTime(this.desiredMasterGain, this.context.currentTime);
  }

  playTone(spec: ToneSpec): void {
    if (
      this.context === undefined ||
      this.masterGain === undefined ||
      spec.durationSeconds === null
    ) {
      return;
    }

    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const toneGain = this.context.createGain();
    oscillator.type = spec.wave;
    oscillator.frequency.setValueAtTime(spec.frequency, now);
    if (spec.endFrequency !== undefined) {
      oscillator.frequency.linearRampToValueAtTime(spec.endFrequency, now + spec.durationSeconds);
    }
    toneGain.gain.setValueAtTime(spec.gain, now);
    toneGain.gain.linearRampToValueAtTime(0, now + spec.durationSeconds);
    oscillator.connect(toneGain);
    toneGain.connect(this.masterGain);
    oscillator.start(now);
    oscillator.stop(now + spec.durationSeconds);
  }

  startDrone(spec: ToneSpec): void {
    if (this.context === undefined || this.masterGain === undefined || this.drone !== undefined) {
      return;
    }

    const droneGain = this.context.createGain();
    droneGain.gain.value = spec.gain;
    this.drone = this.context.createOscillator();
    this.drone.type = spec.wave;
    this.drone.frequency.value = spec.frequency;
    this.drone.connect(droneGain);
    droneGain.connect(this.masterGain);
    this.drone.start();
  }

  destroy(): void {
    this.drone?.stop();
    this.drone = undefined;
    if (this.context !== undefined) void this.context.close();
    this.context = undefined;
    this.masterGain = undefined;
  }
}

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}
