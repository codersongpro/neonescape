import { describe, expect, it } from "vitest";
import { createInitialRunState } from "../core/state";
import type { EnemyState, PickupState } from "../core/types";
import { updatePickups } from "./PickupSystem";

function defeatedEnemy(id: string, type: EnemyState["type"], x: number, y: number): EnemyState {
  return { id, type, position: { x, y }, velocity: { x: 0, y: 0 }, health: 0, maxHealth: 0 };
}

function pickup(id: string, x: number, y: number, experienceValue = 1): PickupState {
  return { id, position: { x, y }, experienceValue, collected: false };
}

describe("updatePickups", () => {
  it("처치된 적 순서대로 이벤트와 에너지 조각을 한 번씩 만들고 연구값을 누적한다", () => {
    const state = createInitialRunState();
    state.enemies = [
      defeatedEnemy("normal", "chaser", 200, 200),
      defeatedEnemy("elite", "elite", 300, 300),
    ];

    const events = updatePickups(state);

    expect(events).toEqual([
      { type: "enemy-defeated", enemyId: "normal" },
      { type: "enemy-defeated", enemyId: "elite" },
    ]);
    expect(state.enemies).toEqual([]);
    expect(state.pickups.map((current) => current.experienceValue)).toEqual([1, 5]);
    expect(state.researchData).toBe(6);
    expect(state.defeatedEnemies).toBe(2);

    expect(updatePickups(state)).toEqual([]);
    expect(state.researchData).toBe(6);
    expect(state.defeatedEnemies).toBe(2);
  });

  it("collects an in-range fragment once and delegates experience gain", () => {
    const state = createInitialRunState();
    state.pickups = [pickup("near", 650, 360)];

    updatePickups(state);

    expect(state.pickups).toEqual([]);
    expect(state.player.experience).toBe(1);
  });

  it("does not collect the same pickup id twice in one update", () => {
    const state = createInitialRunState();
    state.pickups = [pickup("duplicate", 650, 360), pickup("duplicate", 650, 360)];

    updatePickups(state);

    expect(state.player.experience).toBe(1);
  });

  it("레벨업 직전 여러 조각 중 남은 조각을 다음 프레임까지 보존한다", () => {
    const state = createInitialRunState();
    state.player.experience = 9;
    state.pickups = [pickup("level-up", 650, 360), pickup("preserved", 650, 360)];

    updatePickups(state);

    expect(state.player.level).toBe(2);
    expect(state.status).toBe("choosing-upgrade");
    expect(state.player.experience).toBe(0);
    expect(state.pickups.map((current) => current.id)).toEqual(["preserved"]);
  });

  it("uses the upgraded pickup radius", () => {
    const state = createInitialRunState();
    state.pickups = [pickup("far", 705, 360)];

    updatePickups(state);
    expect(state.pickups).toHaveLength(1);

    state.player.combat.pickupRadius *= 1.3;
    updatePickups(state);
    expect(state.pickups).toEqual([]);
  });

  it("does not mutate a non-running state", () => {
    const state = createInitialRunState();
    state.status = "paused";
    state.pickups = [pickup("near", 650, 360)];
    const before = structuredClone(state);

    updatePickups(state);

    expect(state).toEqual(before);
  });
});
