import { describe, expect, it } from "vitest";
import { createInitialRunState } from "../core/state";
import type { RandomSource, RunState } from "../core/types";
import * as RunDirector from "./RunDirector";

const { getSpawnProfile, spawnEnemies } = RunDirector;

function getUpdateEnemySpawning():
  | ((state: RunState, profile: ReturnType<typeof getSpawnProfile>, deltaMs: number, random: RandomSource) => void)
  | undefined {
  return (RunDirector as typeof RunDirector & {
    updateEnemySpawning?: (
      state: RunState,
      profile: ReturnType<typeof getSpawnProfile>,
      deltaMs: number,
      random: RandomSource,
    ) => void;
  }).updateEnemySpawning;
}

describe("getSpawnProfile", () => {
  it.each([
    [0, ["chaser"], 1, false],
    [39_999, ["chaser"], 1, false],
    [40_000, ["chaser", "dasher"], 2, false],
    [90_000, ["chaser", "dasher", "shooter"], 3, false],
    [150_000, ["chaser", "dasher", "shooter", "elite"], 4, false],
    [210_000, ["chaser", "dasher", "shooter", "elite"], 5, true],
    [240_000, ["chaser", "dasher", "shooter", "elite"], 5, true],
  ])("returns the expected profile at %i ms", (elapsedMs, allowedTypes, spawnsPerSecond, escapePressure) => {
    expect(getSpawnProfile(elapsedMs)).toEqual({ allowedTypes, spawnsPerSecond, escapePressure });
  });
});

describe("spawnEnemies", () => {
  it("uses injected randomness, spawns at an arena edge, and never exceeds 80 enemies", () => {
    const state = createInitialRunState();
    const profile = getSpawnProfile(210_000);
    const random = { next: () => 0 };

    spawnEnemies(state, profile, random);

    expect(state.enemies).toHaveLength(profile.spawnsPerSecond);
    expect(state.enemies.every((enemy) => enemy.position.x === 24)).toBe(true);

    while (state.enemies.length < 80) {
      spawnEnemies(state, profile, random);
    }
    spawnEnemies(state, profile, random);

    expect(state.enemies).toHaveLength(80);
  });

  it("does not spawn outside a running simulation", () => {
    const state = createInitialRunState();
    state.status = "paused";

    spawnEnemies(state, getSpawnProfile(210_000), { next: () => 0 });

    expect(state.enemies).toEqual([]);
  });

  it("비정상 난수를 안전한 범위로 정규화한다", () => {
    const state = createInitialRunState();
    const values = [Number.NaN, 2, -1, Number.POSITIVE_INFINITY];

    spawnEnemies(
      state,
      { allowedTypes: ["chaser", "elite"], spawnsPerSecond: 1, escapePressure: false },
      { next: () => values.shift() ?? Number.NaN },
    );

    expect(state.enemies).toHaveLength(1);
    expect(state.enemies[0].type).toBe("chaser");
    expect(Number.isFinite(state.enemies[0].position.x)).toBe(true);
    expect(Number.isFinite(state.enemies[0].position.y)).toBe(true);
    expect(state.enemies[0].position.x).toBeGreaterThanOrEqual(24);
    expect(state.enemies[0].position.x).toBeLessThanOrEqual(1_256);
    expect(state.enemies[0].position.y).toBeGreaterThanOrEqual(24);
    expect(state.enemies[0].position.y).toBeLessThanOrEqual(696);
  });
});

describe("updateEnemySpawning", () => {
  it("60Hz로 1초를 누적하면 초당 생성량만큼만 적을 만든다", () => {
    const state = createInitialRunState();
    const profile = getSpawnProfile(210_000);
    const updateEnemySpawning = getUpdateEnemySpawning();

    expect(updateEnemySpawning).toBeTypeOf("function");
    if (updateEnemySpawning === undefined) return;

    for (let index = 0; index < 60; index += 1) {
      updateEnemySpawning(state, profile, 1_000 / 60, { next: () => 0 });
    }

    expect(state.enemies).toHaveLength(5);
    expect(state.spawnAccumulatorMs).toBeCloseTo(0);
  });

  it("누적 생성에서도 적 80마리 상한을 지킨다", () => {
    const state = createInitialRunState();
    const profile = getSpawnProfile(210_000);
    const updateEnemySpawning = getUpdateEnemySpawning();

    expect(updateEnemySpawning).toBeTypeOf("function");
    if (updateEnemySpawning === undefined) return;

    updateEnemySpawning(state, profile, 10_000, { next: () => 0 });
    updateEnemySpawning(state, profile, 10_000, { next: () => 0 });

    expect(state.enemies).toHaveLength(80);
    expect(state.spawnAccumulatorMs).toBeCloseTo(0);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, 10_001])(
    "유효하지 않은 스폰 delta %s는 전체 상태를 바꾸지 않는다",
    (deltaMs) => {
      const state = createInitialRunState();
      const updateEnemySpawning = getUpdateEnemySpawning();
      const before = structuredClone(state);

      expect(updateEnemySpawning).toBeTypeOf("function");
      if (updateEnemySpawning === undefined) return;
      updateEnemySpawning(state, getSpawnProfile(210_000), deltaMs, { next: () => 0 });

      expect(state).toEqual(before);
    },
  );
});
