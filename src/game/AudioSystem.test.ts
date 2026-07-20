import { describe, expect, it } from "vitest";
import {
  AudioSystem,
  type AudioBackend,
  type AudioEffect,
  type ToneSpec,
} from "./AudioSystem";

class FakeAudioBackend implements AudioBackend {
  public activateCalls = 0;
  public destroyed = false;
  public masterGains: number[] = [];
  public readonly tones: ToneSpec[] = [];
  public readonly drones: ToneSpec[] = [];

  activate(): void {
    this.activateCalls += 1;
  }

  setMasterGain(value: number): void {
    this.masterGains.push(value);
  }

  playTone(spec: ToneSpec): void {
    this.tones.push(spec);
  }

  startDrone(spec: ToneSpec): void {
    this.drones.push(spec);
  }

  destroy(): void {
    this.destroyed = true;
  }
}

describe("AudioSystem", () => {
  it("첫 사용자 입력 전에는 백엔드와 음향을 시작하지 않는다", () => {
    const backend = new FakeAudioBackend();
    const audio = new AudioSystem(backend, { volume: 0.7, muted: false });

    audio.play("attack");

    expect(backend.activateCalls).toBe(0);
    expect(backend.tones).toEqual([]);
    expect(backend.drones).toEqual([]);
  });

  it("활성화 시 배경 드론을 한 번만 시작한다", () => {
    const backend = new FakeAudioBackend();
    const audio = new AudioSystem(backend, { volume: 0.7, muted: false });

    audio.activate();
    audio.activate();

    expect(backend.activateCalls).toBe(1);
    expect(backend.drones).toEqual([
      expect.objectContaining({ frequency: 55, durationSeconds: null, gain: 0.04 }),
    ]);
  });

  it("공격·피격·돌진·강화·경고·탈출 효과음을 고정된 사양으로 재생한다", () => {
    const backend = new FakeAudioBackend();
    const audio = new AudioSystem(backend, { volume: 0.7, muted: false });
    const effects: readonly AudioEffect[] = ["attack", "hit", "dash", "upgrade", "warning", "escape"];

    audio.activate();
    effects.forEach((effect) => audio.play(effect));

    expect(backend.tones.map(({ frequency, durationSeconds, gain }) => ({
      frequency,
      durationSeconds,
      gain,
    }))).toEqual([
      { frequency: 660, durationSeconds: 0.06, gain: 0.14 },
      { frequency: 110, durationSeconds: 0.16, gain: 0.25 },
      { frequency: 220, durationSeconds: 0.12, gain: 0.18 },
      { frequency: 880, durationSeconds: 0.2, gain: 0.18 },
      { frequency: 180, durationSeconds: 0.25, gain: 0.2 },
      { frequency: 1046.5, durationSeconds: 0.35, gain: 0.22 },
    ]);
  });

  it("볼륨을 0~1로 제한하고 음소거 해제 시 이전 볼륨을 복구한다", () => {
    const backend = new FakeAudioBackend();
    const audio = new AudioSystem(backend, { volume: 0.7, muted: false });

    audio.activate();
    audio.setVolume(2);
    audio.setMuted(true);
    audio.setVolume(0.4);
    audio.setMuted(false);
    audio.setVolume(-1);

    expect(backend.masterGains).toEqual([0.7, 1, 0, 0, 0.4, 0]);
  });

  it("파괴 후에는 재생하지 않고 백엔드 자원을 정리한다", () => {
    const backend = new FakeAudioBackend();
    const audio = new AudioSystem(backend, { volume: 0.7, muted: false });
    audio.activate();

    audio.destroy();
    audio.play("attack");

    expect(backend.destroyed).toBe(true);
    expect(backend.tones).toEqual([]);
  });
});
