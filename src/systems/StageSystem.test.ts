import { describe, expect, it } from "vitest";
import { createInitialRunState } from "../core/state";
import {
  getDifficulty,
  getStageDefinition,
  updateStageClock,
} from "./StageSystem";

describe("getStageDefinition", () => {
  it.each([
    [1, "ground", "lab-floor", 0],
    [2, "flight", "neon-sky", 0],
    [3, "ground", "rain-alley", 0],
    [4, "flight", "asteroid-field", 0],
    [5, "ground", "robot-factory", 0],
    [6, "flight", "enemy-fleet", 0],
    [7, "ground", "lab-floor", 1],
    [12, "flight", "enemy-fleet", 1],
    [13, "ground", "lab-floor", 2],
  ] as const)(
    "스테이지 %i 정의를 순환한다",
    (stageNumber, mode, backgroundKey, cycle) => {
      expect(getStageDefinition(stageNumber)).toEqual({
        stageNumber,
        mode,
        backgroundKey,
        cycle,
      });
    },
  );

  it.each([
    0,
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
    Number.MIN_SAFE_INTEGER - 1,
  ])("유효하지 않은 스테이지 번호 %s를 1로 정규화한다", (stageNumber) => {
    expect(getStageDefinition(stageNumber)).toEqual(getStageDefinition(1));
  });

  it("MAX_SAFE_INTEGER 스테이지는 유효한 경계값으로 유지한다", () => {
    const definition = getStageDefinition(Number.MAX_SAFE_INTEGER);

    expect(definition.stageNumber).toBe(Number.MAX_SAFE_INTEGER);
    expect(definition.cycle).toBe(
      Math.floor((Number.MAX_SAFE_INTEGER - 1) / 6),
    );
  });
});

describe("getDifficulty", () => {
  it.each([
    [1, 1, 1, 1, 600],
    [6, 1.9, 1.6, 1.5, 1_650],
    [31, 6.4, 4.6, 4, 6_900],
    [32, 6.58, 4.72, 4, 7_110],
  ])(
    "스테이지 %i 난이도 공식을 적용한다",
    (
      stageNumber,
      enemyHealthMultiplier,
      enemyDamageMultiplier,
      spawnBudgetMultiplier,
      bossHealth,
    ) => {
      const difficulty = getDifficulty(stageNumber);

      expect(difficulty.enemyHealthMultiplier).toBeCloseTo(
        enemyHealthMultiplier,
      );
      expect(difficulty.enemyDamageMultiplier).toBeCloseTo(
        enemyDamageMultiplier,
      );
      expect(difficulty.spawnBudgetMultiplier).toBeCloseTo(
        spawnBudgetMultiplier,
      );
      expect(difficulty.bossHealth).toBeCloseTo(bossHealth);
    },
  );

  it.each([
    0,
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
    Number.MIN_SAFE_INTEGER - 1,
  ])("유효하지 않은 스테이지 번호 %s를 기본 난이도로 정규화한다", (stageNumber) => {
    expect(getDifficulty(stageNumber)).toEqual(getDifficulty(1));
  });
});

describe("updateStageClock", () => {
  it("running 생존 상태에서만 스테이지 시간을 누적한다", () => {
    const state = createInitialRunState();

    expect(updateStageClock(state, 16.67)).toBe(false);
    expect(state.stage.elapsedMs).toBeCloseTo(16.67);
    expect(state.stage.phase).toBe("survive");
  });

  it("120000ms 경계에서 보스 단계로 바꾸고 true를 한 번만 반환한다", () => {
    const state = createInitialRunState();
    state.stage.elapsedMs = 119_999;

    expect(updateStageClock(state, 1)).toBe(true);
    expect(state.stage.elapsedMs).toBe(120_000);
    expect(state.stage.phase).toBe("boss");
    expect(updateStageClock(state, 1)).toBe(false);
    expect(state.stage.elapsedMs).toBe(120_000);
  });

  it("큰 delta가 경계를 넘어도 시간을 120000ms로 제한한다", () => {
    const state = createInitialRunState();
    state.stage.elapsedMs = 119_999;

    expect(updateStageClock(state, 10_000)).toBe(true);
    expect(state.stage.elapsedMs).toBe(120_000);
    expect(state.stage.phase).toBe("boss");
  });

  it.each([
    "choosing-upgrade",
    "shopping",
    "paused",
    "lost",
  ] as const)("%s 상태에서는 스테이지 시간을 바꾸지 않는다", (status) => {
    const state = createInitialRunState();
    state.status = status;
    const before = structuredClone(state);

    expect(updateStageClock(state, 1_000)).toBe(false);
    expect(state).toEqual(before);
  });

  it("boss 단계에서는 스테이지 시간을 바꾸지 않는다", () => {
    const state = createInitialRunState();
    state.stage.phase = "boss";
    const before = structuredClone(state);

    expect(updateStageClock(state, 1_000)).toBe(false);
    expect(state).toEqual(before);
  });

  it.each([
    0,
    -1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ])("유효하지 않은 deltaMs %s에서는 상태를 바꾸지 않는다", (deltaMs) => {
    const state = createInitialRunState();
    const before = structuredClone(state);

    expect(updateStageClock(state, deltaMs)).toBe(false);
    expect(state).toEqual(before);
  });
});
