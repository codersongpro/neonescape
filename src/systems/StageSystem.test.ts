import { describe, expect, it } from "vitest";
import { createInitialRunState } from "../core/state";
import {
  completeDefeatedBoss,
  getDifficulty,
  getStageDefinition,
  spawnStageBoss,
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

  it("running에서 시작한 틱은 호출 시 choosing-upgrade여도 스테이지 시간에 포함한다", () => {
    const state = createInitialRunState();
    state.status = "choosing-upgrade";

    expect(updateStageClock(state, 16.67, true)).toBe(false);
    expect(state.stage.elapsedMs).toBeCloseTo(16.67);
    expect(state.stage.phase).toBe("survive");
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

describe("spawnStageBoss", () => {
  it("지상 보스는 스테이지 난이도 체력으로 한 번만 생성된다", () => {
    const state = createInitialRunState();
    state.stage.phase = "boss";

    const first = spawnStageBoss(state);
    const second = spawnStageBoss(state);

    expect(first).toEqual([{ type: "boss-spawned", enemyId: "boss-0", mode: "ground" }]);
    expect(second).toEqual([]);
    expect(state.stage.bossId).toBe("boss-0");
    expect(state.nextEnemyId).toBe(1);
    expect(state.enemies).toEqual([
      expect.objectContaining({
        id: "boss-0",
        type: "ground-boss",
        position: { x: 640, y: 96 },
        health: 600,
        maxHealth: 600,
      }),
    ]);
  });

  it("비행 스테이지에는 비행 보스를 생성하고 스테이지 보스 체력을 적용한다", () => {
    const state = createInitialRunState();
    state.stage.number = 2;
    state.stage.mode = "flight";
    state.stage.phase = "boss";

    expect(spawnStageBoss(state)).toEqual([
      { type: "boss-spawned", enemyId: "boss-0", mode: "flight" },
    ]);
    expect(state.enemies[0]).toEqual(
      expect.objectContaining({ type: "flight-boss", health: 810, maxHealth: 810 }),
    );
  });

  it("running 보스 단계가 아니거나 bossId가 있으면 상태를 바꾸지 않는다", () => {
    const surviveState = createInitialRunState();
    const pausedBossState = createInitialRunState();
    pausedBossState.stage.phase = "boss";
    pausedBossState.status = "paused";
    const existingBossState = createInitialRunState();
    existingBossState.stage.phase = "boss";
    existingBossState.stage.bossId = "boss-existing";

    for (const state of [surviveState, pausedBossState, existingBossState]) {
      const before = structuredClone(state);
      expect(spawnStageBoss(state)).toEqual([]);
      expect(state).toEqual(before);
    }
  });

  it("running에서 시작한 틱은 호출 시 choosing-upgrade여도 보스를 생성한다", () => {
    const state = createInitialRunState();
    state.stage.phase = "boss";
    state.status = "choosing-upgrade";

    expect(spawnStageBoss(state, true)).toEqual([
      { type: "boss-spawned", enemyId: "boss-0", mode: "ground" },
    ]);
    expect(state.stage.bossId).toBe("boss-0");
  });
});

describe("completeDefeatedBoss", () => {
  it("죽은 보스와 일반 적·적 투사체를 정리하고 보스 완료 이벤트를 순서대로 반환한다", () => {
    const state = createInitialRunState();
    state.stage.phase = "boss";
    spawnStageBoss(state);
    state.enemies[0].health = 0;
    state.enemies.push({
      id: "enemy-existing",
      type: "chaser",
      position: { x: 24, y: 24 },
      velocity: { x: 0, y: 0 },
      health: 30,
      maxHealth: 30,
    });
    state.projectiles = [
      {
        id: "player-0",
        type: "player",
        position: { x: 640, y: 360 },
        velocity: { x: 1, y: 0 },
        health: 1,
        damage: 10,
        targetId: null,
        remainingPierces: 0,
        chainTargets: 0,
        chainDamageMultiplier: 0,
        hitEnemyIds: [],
        remainingLifetimeMs: 1_000,
      },
      {
        id: "enemy-0",
        type: "enemy",
        position: { x: 640, y: 96 },
        velocity: { x: 0, y: 1 },
        health: 1,
        damage: 20,
        targetId: null,
        remainingPierces: 0,
        chainTargets: 0,
        chainDamageMultiplier: 0,
        hitEnemyIds: [],
        remainingLifetimeMs: 1_000,
      },
    ];

    expect(completeDefeatedBoss(state)).toEqual([
      { type: "boss-defeated", enemyId: "boss-0", mode: "ground" },
      { type: "shop-opened" },
    ]);
    expect(state.enemies).toEqual([]);
    expect(state.projectiles.map((projectile) => projectile.id)).toEqual(["player-0"]);
    expect(state.stage.bossId).toBeNull();
    expect(state.status).toBe("shopping");
  });

  it("PickupSystem이 보스를 이미 제거했어도 완료하고 두 번째 호출은 멱등적이다", () => {
    const state = createInitialRunState();
    state.stage.phase = "boss";
    state.stage.bossId = "boss-7";

    expect(completeDefeatedBoss(state)).toEqual([
      { type: "boss-defeated", enemyId: "boss-7", mode: "ground" },
      { type: "shop-opened" },
    ]);
    const completed = structuredClone(state);

    expect(completeDefeatedBoss(state)).toEqual([]);
    expect(state).toEqual(completed);
  });

  it("bossId와 같은 보스가 살아 있으면 상태를 바꾸지 않는다", () => {
    const state = createInitialRunState();
    state.stage.phase = "boss";
    spawnStageBoss(state);
    const before = structuredClone(state);

    expect(completeDefeatedBoss(state)).toEqual([]);
    expect(state).toEqual(before);
  });
});
