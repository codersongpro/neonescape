import { describe, expect, it } from "vitest";
import { GAME_CONFIG } from "../core/config";
import { createInitialRunState } from "../core/state";
import type { StarterWeaponId } from "../core/types";
import type { SaveData } from "./SaveSystem";
import {
  applyStarterWeaponStats,
  equipStarterWeapon,
  purchaseStarterWeapon,
} from "./StarterWeaponSystem";

function createSave(overrides: Partial<SaveData> = {}): SaveData {
  return {
    schemaVersion: 2,
    parts: 100,
    unlockedUpgradeIds: [],
    ownedStarterWeaponIds: [],
    equippedStarterWeaponId: null,
    bestSurvivalMs: 0,
    bestDefeatedEnemies: 0,
    settings: { volume: 0.7, muted: false, screenShake: true },
    ...overrides,
  };
}

describe("StarterWeaponSystem", () => {
  it("무기를 구매하면 비용을 차감하고 보유·장착한다", () => {
    const save = createSave({ parts: 100 });

    expect(purchaseStarterWeapon(save, "rapid-gun")).toBe(true);
    expect(save.parts).toBe(0);
    expect(save.ownedStarterWeaponIds).toEqual(["rapid-gun"]);
    expect(save.equippedStarterWeaponId).toBe("rapid-gun");
  });

  it("알 수 없는 문자열 구매 요청은 저장값을 바꾸지 않는다", () => {
    const save = createSave({ parts: 100 });
    const before = structuredClone(save);

    expect(purchaseStarterWeapon(save, "unknown-weapon")).toBe(false);
    expect(save).toEqual(before);
  });

  it("중복 구매와 부품 부족 구매는 저장값을 바꾸지 않는다", () => {
    const owned = createSave({
      parts: 100,
      ownedStarterWeaponIds: ["basic-laser"],
      equippedStarterWeaponId: "basic-laser",
    });
    const poor = createSave({ parts: 99 });
    const ownedBefore = structuredClone(owned);
    const poorBefore = structuredClone(poor);

    expect(purchaseStarterWeapon(owned, "basic-laser")).toBe(false);
    expect(purchaseStarterWeapon(poor, "wave-cannon")).toBe(false);
    expect(owned).toEqual(ownedBefore);
    expect(poor).toEqual(poorBefore);
  });

  it("보유한 무기만 비용 없이 장착한다", () => {
    const save = createSave({
      parts: 0,
      ownedStarterWeaponIds: ["basic-laser", "wave-cannon"],
      equippedStarterWeaponId: "basic-laser",
    });

    expect(equipStarterWeapon(save, "wave-cannon")).toBe(true);
    expect(save.parts).toBe(0);
    expect(save.equippedStarterWeaponId).toBe("wave-cannon");
  });

  it("알 수 없는 문자열과 미보유 무기 장착 요청은 저장값을 바꾸지 않는다", () => {
    const save = createSave({
      parts: 100,
      ownedStarterWeaponIds: ["basic-laser"],
      equippedStarterWeaponId: "basic-laser",
    });
    const before = structuredClone(save);

    expect(equipStarterWeapon(save, "unknown-weapon")).toBe(false);
    expect(equipStarterWeapon(save, "rapid-gun")).toBe(false);
    expect(save).toEqual(before);
  });

  it("장착 무기 배율을 기본 전투 능력치에 적용한다", () => {
    const state = createInitialRunState();

    applyStarterWeaponStats(state, "rapid-gun" as StarterWeaponId);

    expect(state.player.combat.attackDamage).toBe(GAME_CONFIG.attackDamage * 0.75);
    expect(state.player.combat.attackIntervalMs).toBe(
      GAME_CONFIG.attackIntervalMs * 0.65,
    );
  });
});
