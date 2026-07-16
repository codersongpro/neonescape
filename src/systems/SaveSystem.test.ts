import { describe, expect, it } from "vitest";
import {
  DEFAULT_SAVE,
  INITIAL_UNLOCKED_UPGRADE_IDS,
  SAVE_KEY,
  loadSave,
  type StorageLike,
  writeSave,
} from "./SaveSystem";

class MemoryStorage implements StorageLike {
  readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

describe("loadSave", () => {
  it("저장값이 없으면 호출마다 독립적인 기본 저장 데이터를 반환한다", () => {
    const storage = new MemoryStorage();
    const first = loadSave(storage);
    const second = loadSave(storage);

    first.researchData = 99;
    first.unlockedUpgradeIds.push("chain-lightning");
    first.settings.volume = 0;

    expect(second).toEqual(DEFAULT_SAVE);
    expect(first).not.toBe(second);
    expect(first.unlockedUpgradeIds).not.toBe(second.unlockedUpgradeIds);
    expect(first.settings).not.toBe(second.settings);
  });

  it("정상 저장값을 읽고 초기 해금 강화는 항상 유지한다", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      SAVE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        researchData: 321,
        unlockedUpgradeIds: ["shield-generator"],
        bestSurvivalMs: 123_456,
        bestDefeatedEnemies: 42,
        settings: { volume: 0.4, muted: true, screenShake: false },
      }),
    );

    expect(loadSave(storage)).toEqual({
      schemaVersion: 1,
      researchData: 321,
      unlockedUpgradeIds: [...INITIAL_UNLOCKED_UPGRADE_IDS, "shield-generator"],
      bestSurvivalMs: 123_456,
      bestDefeatedEnemies: 42,
      settings: { volume: 0.4, muted: true, screenShake: false },
    });
  });

  it.each([
    ["JSON 문법 오류", "{"],
    ["객체가 아닌 JSON", "[]"],
    ["지원하지 않는 스키마", JSON.stringify({ schemaVersion: 2 })],
  ])("%s는 전체 기본값으로 복구한다", (_title, raw) => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, raw);

    expect(loadSave(storage)).toEqual(DEFAULT_SAVE);
  });

  it("유효하지 않은 개별 필드만 기본값으로 복구하고 알 수 없는 강화는 제거한다", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      SAVE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        researchData: "100",
        unlockedUpgradeIds: ["chain-lightning", "chain-lightning", "unknown-upgrade"],
        bestSurvivalMs: -1,
        bestDefeatedEnemies: Number.POSITIVE_INFINITY,
        settings: { volume: 1.1, muted: "false", screenShake: false },
      }),
    );

    const save = loadSave(storage);

    expect(save.researchData).toBe(DEFAULT_SAVE.researchData);
    expect(save.bestSurvivalMs).toBe(DEFAULT_SAVE.bestSurvivalMs);
    expect(save.bestDefeatedEnemies).toBe(DEFAULT_SAVE.bestDefeatedEnemies);
    expect(save.unlockedUpgradeIds).toEqual([...INITIAL_UNLOCKED_UPGRADE_IDS, "chain-lightning"]);
    expect(save.settings).toEqual({
      volume: DEFAULT_SAVE.settings.volume,
      muted: DEFAULT_SAVE.settings.muted,
      screenShake: false,
    });
  });
});

describe("writeSave", () => {
  it("저장 전에도 같은 정규화를 적용해 안전한 JSON만 기록한다", () => {
    const storage = new MemoryStorage();
    const result = writeSave(storage, {
      schemaVersion: 1,
      researchData: -1,
      unlockedUpgradeIds: ["piercing-core", "piercing-core", "unknown-upgrade"] as never[],
      bestSurvivalMs: Number.NaN,
      bestDefeatedEnemies: 8,
      settings: { volume: 2, muted: false, screenShake: true },
    });

    expect(result).toEqual({ ok: true });
    expect(loadSave(storage)).toEqual({
      schemaVersion: 1,
      researchData: DEFAULT_SAVE.researchData,
      unlockedUpgradeIds: [...INITIAL_UNLOCKED_UPGRADE_IDS, "piercing-core"],
      bestSurvivalMs: DEFAULT_SAVE.bestSurvivalMs,
      bestDefeatedEnemies: 8,
      settings: { ...DEFAULT_SAVE.settings },
    });
  });

  it("저장소 예외는 한글 경고로 반환하고 입력 데이터를 바꾸지 않는다", () => {
    const storage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error("저장소를 사용할 수 없습니다");
      },
    };
    const data = loadSave(new MemoryStorage());
    const before = structuredClone(data);

    const result = writeSave(storage, data);

    expect(result).toEqual({
      ok: false,
      event: { type: "save-warning", message: "저장에 실패했습니다. 게임은 계속 진행됩니다." },
    });
    expect(data).toEqual(before);
  });
});
