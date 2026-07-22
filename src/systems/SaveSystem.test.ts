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

function loadStoredSave(overrides: Record<string, unknown>) {
  const storage = new MemoryStorage();
  storage.setItem(
    SAVE_KEY,
    JSON.stringify({
      schemaVersion: 2,
      parts: 10,
      unlockedUpgradeIds: [],
      ownedStarterWeaponIds: ["basic-laser"],
      equippedStarterWeaponId: "basic-laser",
      bestSurvivalMs: 120_000,
      bestDefeatedEnemies: 20,
      settings: { volume: 0.4, muted: false, screenShake: true },
      ...overrides,
    }),
  );
  return loadSave(storage);
}

describe("loadSave", () => {
  it("저장값이 없으면 호출마다 독립적인 기본 저장 데이터를 반환한다", () => {
    const storage = new MemoryStorage();
    const first = loadSave(storage);
    const second = loadSave(storage);

    first.parts = 99;
    first.unlockedUpgradeIds.push("chain-lightning");
    first.settings.volume = 0;

    expect(second).toEqual(DEFAULT_SAVE);
    expect(first).not.toBe(second);
    expect(first.unlockedUpgradeIds).not.toBe(second.unlockedUpgradeIds);
    expect(first.settings).not.toBe(second.settings);
  });

  it("DEFAULT_SAVE의 최상위와 중첩 배열 및 설정 객체를 모두 동결한다", () => {
    expect(Object.isFrozen(DEFAULT_SAVE)).toBe(true);
    expect(Object.isFrozen(DEFAULT_SAVE.unlockedUpgradeIds)).toBe(true);
    expect(Object.isFrozen(DEFAULT_SAVE.settings)).toBe(true);
  });

  it("DEFAULT_SAVE 중첩 값은 타입 수준에서도 수정할 수 없다", () => {
    if (false) {
      // @ts-expect-error 기본 해금 배열은 읽기 전용이어야 합니다.
      DEFAULT_SAVE.unlockedUpgradeIds.push("chain-lightning");
      // @ts-expect-error 기본 설정은 읽기 전용이어야 합니다.
      DEFAULT_SAVE.settings.volume = 0;
    }

    expect(DEFAULT_SAVE.unlockedUpgradeIds).toEqual(INITIAL_UNLOCKED_UPGRADE_IDS);
  });

  it("getItem 예외가 발생하면 게임을 중단하지 않고 기본값으로 복구한다", () => {
    const storage: StorageLike = {
      getItem: () => {
        throw new Error("저장 데이터를 읽을 수 없습니다");
      },
      setItem: () => undefined,
    };

    const save = loadSave(storage);

    expect(save).toEqual(DEFAULT_SAVE);
    expect(save).not.toBe(DEFAULT_SAVE);
  });

  it("새 저장은 첫 무기 구매용 부품 100개와 빈 무기 상태를 만든다", () => {
    const save = loadSave(new MemoryStorage());

    expect(save).toEqual(expect.objectContaining({
      schemaVersion: 2,
      parts: 100,
      ownedStarterWeaponIds: [],
      equippedStarterWeaponId: null,
    }));
  });

  it("버전 1 저장은 기록을 보존하고 첫 구매 가능 금액만 보충한다", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      SAVE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        researchData: 40,
        unlockedUpgradeIds: ["shield-generator"],
        bestSurvivalMs: 123_456,
        bestDefeatedEnemies: 42,
        settings: { volume: 0.4, muted: true, screenShake: false },
      }),
    );

    expect(loadSave(storage)).toEqual(expect.objectContaining({
      schemaVersion: 2,
      parts: 100,
      ownedStarterWeaponIds: [],
      equippedStarterWeaponId: null,
      unlockedUpgradeIds: [...INITIAL_UNLOCKED_UPGRADE_IDS, "shield-generator"],
      bestSurvivalMs: 123_456,
      bestDefeatedEnemies: 42,
      settings: { volume: 0.4, muted: true, screenShake: false },
    }));
  });

  it("버전 1의 100보다 큰 연구 데이터는 같은 수량의 부품으로 보존한다", () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, JSON.stringify({
      schemaVersion: 1,
      researchData: 275,
      unlockedUpgradeIds: [],
      bestSurvivalMs: 0,
      bestDefeatedEnemies: 0,
      settings: { volume: 0.7, muted: false, screenShake: true },
    }));

    expect(loadSave(storage).parts).toBe(275);
  });

  it("버전 2의 부품 0은 다시 100으로 채우지 않는다", () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, JSON.stringify({
      ...DEFAULT_SAVE,
      parts: 0,
    }));

    expect(loadSave(storage).parts).toBe(0);
  });

  it("보유하지 않은 장착 무기와 알 수 없는 무기 ID를 개별 복구한다", () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, JSON.stringify({
      ...DEFAULT_SAVE,
      ownedStarterWeaponIds: ["rapid-gun", "unknown"],
      equippedStarterWeaponId: "wave-cannon",
    }));

    expect(loadSave(storage)).toEqual(expect.objectContaining({
      ownedStarterWeaponIds: ["rapid-gun"],
      equippedStarterWeaponId: null,
    }));
  });

  it("버전 2 저장의 중복 기본 무기 ID를 한 번만 보존한다", () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, JSON.stringify({
      ...DEFAULT_SAVE,
      ownedStarterWeaponIds: ["basic-laser", "rapid-gun", "basic-laser"],
      equippedStarterWeaponId: "rapid-gun",
    }));

    expect(loadSave(storage)).toEqual(expect.objectContaining({
      ownedStarterWeaponIds: ["basic-laser", "rapid-gun"],
      equippedStarterWeaponId: "rapid-gun",
    }));
  });

  it.each([
    ["JSON 문법 오류", "{"],
    ["객체가 아닌 JSON", "[]"],
    ["지원하지 않는 스키마", JSON.stringify({ schemaVersion: 3 })],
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
        schemaVersion: 2,
        parts: "100",
        unlockedUpgradeIds: ["chain-lightning", "chain-lightning", "unknown-upgrade"],
        ownedStarterWeaponIds: ["basic-laser"],
        equippedStarterWeaponId: "basic-laser",
        bestSurvivalMs: -1,
        bestDefeatedEnemies: Number.POSITIVE_INFINITY,
        settings: { volume: 1.1, muted: "false", screenShake: false },
      }),
    );

    const save = loadSave(storage);

    expect(save.parts).toBe(DEFAULT_SAVE.parts);
    expect(save.bestSurvivalMs).toBe(DEFAULT_SAVE.bestSurvivalMs);
    expect(save.bestDefeatedEnemies).toBe(DEFAULT_SAVE.bestDefeatedEnemies);
    expect(save.unlockedUpgradeIds).toEqual([...INITIAL_UNLOCKED_UPGRADE_IDS, "chain-lightning"]);
    expect(save.settings).toEqual({
      volume: DEFAULT_SAVE.settings.volume,
      muted: DEFAULT_SAVE.settings.muted,
      screenShake: false,
    });
  });

  it("연구 데이터와 최고 처치 수는 MAX_SAFE_INTEGER 경계까지 허용한다", () => {
    const save = loadStoredSave({
      parts: Number.MAX_SAFE_INTEGER,
      bestDefeatedEnemies: Number.MAX_SAFE_INTEGER,
    });

    expect(save.parts).toBe(Number.MAX_SAFE_INTEGER);
    expect(save.bestDefeatedEnemies).toBe(Number.MAX_SAFE_INTEGER);
  });

  it.each([0.5, -1, Number.MAX_SAFE_INTEGER + 1, Number.MAX_VALUE])(
    "연구 데이터 %s는 안전한 0 이상 정수가 아니면 기본값으로 복구한다",
    (parts) => {
      const save = loadStoredSave({ parts });

      expect(save.parts).toBe(DEFAULT_SAVE.parts);
      expect(save.bestDefeatedEnemies).toBe(20);
    },
  );

  it.each([0.5, -1, Number.MAX_SAFE_INTEGER + 1, Number.MAX_VALUE])(
    "최고 처치 수 %s는 안전한 0 이상 정수가 아니면 기본값으로 복구한다",
    (bestDefeatedEnemies) => {
      const save = loadStoredSave({ bestDefeatedEnemies });

      expect(save.bestDefeatedEnemies).toBe(DEFAULT_SAVE.bestDefeatedEnemies);
      expect(save.parts).toBe(10);
    },
  );

  it.each([0, Number.MAX_SAFE_INTEGER])(
    "최고 생존 시간 %s ms는 허용 경계값이다",
    (bestSurvivalMs) => {
      expect(loadStoredSave({ bestSurvivalMs }).bestSurvivalMs).toBe(bestSurvivalMs);
    },
  );

  it.each([0.5, -1, Number.MAX_SAFE_INTEGER + 1, Number.MAX_VALUE])(
    "최고 생존 시간 %s ms는 허용 범위를 벗어나면 기본값으로 복구한다",
    (bestSurvivalMs) => {
      expect(loadStoredSave({ bestSurvivalMs }).bestSurvivalMs).toBe(
        DEFAULT_SAVE.bestSurvivalMs,
      );
    },
  );
});

describe("writeSave", () => {
  it("저장 전에도 같은 정규화를 적용해 안전한 JSON만 기록한다", () => {
    const storage = new MemoryStorage();
    const result = writeSave(storage, {
      schemaVersion: 2,
      parts: -1,
      unlockedUpgradeIds: ["piercing-core", "piercing-core", "unknown-upgrade"] as never[],
      ownedStarterWeaponIds: ["basic-laser", "unknown"] as never[],
      equippedStarterWeaponId: "unknown" as never,
      bestSurvivalMs: Number.NaN,
      bestDefeatedEnemies: 8,
      settings: { volume: 2, muted: false, screenShake: true },
    });

    expect(result).toEqual({ ok: true });
    expect(loadSave(storage)).toEqual({
      schemaVersion: 2,
      parts: DEFAULT_SAVE.parts,
      unlockedUpgradeIds: [...INITIAL_UNLOCKED_UPGRADE_IDS, "piercing-core"],
      ownedStarterWeaponIds: ["basic-laser"],
      equippedStarterWeaponId: null,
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

  it("쓰기에서도 안전하지 않은 정수와 생존 시간 상한 초과를 기본값으로 정규화한다", () => {
    const storage = new MemoryStorage();

    const result = writeSave(storage, {
      schemaVersion: 2,
      parts: 1.5,
      unlockedUpgradeIds: [...INITIAL_UNLOCKED_UPGRADE_IDS],
      ownedStarterWeaponIds: ["basic-laser"],
      equippedStarterWeaponId: "basic-laser",
      bestSurvivalMs: Number.MAX_SAFE_INTEGER + 1,
      bestDefeatedEnemies: Number.MAX_SAFE_INTEGER + 1,
      settings: { volume: 0.5, muted: false, screenShake: true },
    });

    expect(result).toEqual({ ok: true });
    expect(loadSave(storage)).toEqual({
      ...DEFAULT_SAVE,
      unlockedUpgradeIds: [...INITIAL_UNLOCKED_UPGRADE_IDS],
      ownedStarterWeaponIds: ["basic-laser"],
      equippedStarterWeaponId: "basic-laser",
      settings: { volume: 0.5, muted: false, screenShake: true },
    });
  });
});
