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
    [0, ["chaser"], 1],
    [29_999, ["chaser"], 1],
    [30_000, ["chaser", "dasher"], 2],
    [59_999, ["chaser", "dasher"], 2],
    [60_000, ["chaser", "dasher", "shooter"], 3],
    [89_999, ["chaser", "dasher", "shooter"], 3],
    [90_000, ["chaser", "dasher", "shooter", "elite"], 4],
    [119_999, ["chaser", "dasher", "shooter", "elite"], 4],
  ])("returns the expected stage 1 profile at %i ms", (elapsedMs, allowedTypes, spawnsPerSecond) => {
    expect(getSpawnProfile(elapsedMs, 1)).toEqual({
      allowedTypes,
      spawnsPerSecond,
      escapePressure: false,
    });
  });

  it("스테이지 20 생성 예산 배율을 생성 속도에 적용한다", () => {
    const profile = getSpawnProfile(90_000, 20);

    expect(profile).toEqual({
      allowedTypes: ["chaser", "dasher", "shooter", "elite"],
      spawnsPerSecond: expect.any(Number),
      escapePressure: false,
    });
    expect(profile.spawnsPerSecond).toBeCloseTo(11.6);
  });
});

describe("spawnEnemies", () => {
  it("주입 난수로 가장자리에 생성하고 살아 있는 일반 적을 80마리로 제한한다", () => {
    const state = createInitialRunState();
    const profile = getSpawnProfile(90_000, 1);
    const random = { next: () => 0 };

    for (let index = 0; index < 20; index += 1) {
      spawnEnemies(state, profile, random);
    }
    spawnEnemies(state, profile, random);

    expect(state.enemies).toHaveLength(80);
    expect(state.enemies.every((enemy) => enemy.position.x === 24)).toBe(true);
  });

  it("보스와 죽은 일반 적은 살아 있는 일반 적 80마리 상한에서 제외한다", () => {
    const state = createInitialRunState();
    const profile = getSpawnProfile(90_000, 1);
    state.enemies.push({
      id: "boss-existing",
      type: "ground-boss",
      position: { x: 640, y: 96 },
      velocity: { x: 0, y: 0 },
      health: 600,
      maxHealth: 600,
    });

    for (let index = 0; index < 20; index += 1) {
      spawnEnemies(state, profile, { next: () => 0 });
    }

    expect(state.enemies.filter((enemy) => enemy.type === "chaser" && enemy.health > 0)).toHaveLength(80);
    expect(state.enemies).toHaveLength(81);

    state.enemies.find((enemy) => enemy.type === "chaser")!.health = 0;
    spawnEnemies(state, profile, { next: () => 0 });

    expect(state.enemies.filter((enemy) => enemy.type === "chaser" && enemy.health > 0)).toHaveLength(80);
    expect(state.enemies).toHaveLength(82);
  });

  it("일반 적의 health와 maxHealth에 스테이지 체력 배율을 한 번 적용한다", () => {
    const state = createInitialRunState();
    state.stage.number = 6;

    spawnEnemies(state, getSpawnProfile(0, 6), { next: () => 0 });

    expect(state.enemies[0].health).toBeCloseTo(57);
    expect(state.enemies[0].maxHealth).toBeCloseTo(57);
  });

  it("does not spawn outside a running simulation", () => {
    const state = createInitialRunState();
    state.status = "paused";

    spawnEnemies(state, getSpawnProfile(90_000, 1), { next: () => 0 });

    expect(state.enemies).toEqual([]);
  });

  it("보스 단계에서는 일반 적을 생성하거나 누적하지 않는다", () => {
    const state = createInitialRunState();
    const profile = getSpawnProfile(90_000, 1);
    const updateEnemySpawning = getUpdateEnemySpawning();
    state.stage.phase = "boss";

    expect(updateEnemySpawning).toBeTypeOf("function");
    spawnEnemies(state, profile, { next: () => 0 });
    updateEnemySpawning?.(state, profile, 1_000, { next: () => 0 });

    expect(state.enemies).toEqual([]);
    expect(state.spawnAccumulatorMs).toBe(0);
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
    const profile = getSpawnProfile(90_000, 1);
    const updateEnemySpawning = getUpdateEnemySpawning();

    expect(updateEnemySpawning).toBeTypeOf("function");
    if (updateEnemySpawning === undefined) return;

    for (let index = 0; index < 60; index += 1) {
      updateEnemySpawning(state, profile, 1_000 / 60, { next: () => 0 });
    }

    expect(state.enemies).toHaveLength(4);
    expect(state.spawnAccumulatorMs).toBeCloseTo(0);
  });

  it("누적 생성에서도 적 80마리 상한을 지킨다", () => {
    const state = createInitialRunState();
    const profile = getSpawnProfile(90_000, 1);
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
      updateEnemySpawning(state, getSpawnProfile(90_000, 1), deltaMs, { next: () => 0 });

      expect(state).toEqual(before);
    },
  );
});
