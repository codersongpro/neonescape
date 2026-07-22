import { describe, expect, it } from "vitest";
import { GAME_CONFIG } from "./config";
import { GameSession, FIXED_STEP_MS } from "./GameSession";
import type {
  ActionState,
  EnemyState,
  ProjectileState,
  RunState,
} from "./types";
import type { SaveData } from "../systems/SaveSystem";

const NO_ACTIONS: ActionState = {
  move: { x: 0, y: 0 },
  dashPressed: false,
  pausePressed: false,
  upgradeChoice: null,
};

function createSaveData(overrides: Partial<SaveData> = {}): SaveData {
  return {
    schemaVersion: 2,
    parts: 100,
    unlockedUpgradeIds: ["overcharge", "rapid-fire", "dash-drive", "pickup-field", "bio-repair"],
    ownedStarterWeaponIds: ["basic-laser"],
    equippedStarterWeaponId: "basic-laser",
    bestSurvivalMs: 0,
    bestDefeatedEnemies: 0,
    settings: { volume: 0.7, muted: false, screenShake: true },
    ...overrides,
  };
}

function createSession(): GameSession {
  return new GameSession(createSaveData(), { next: () => 0 });
}

function getMutableState(session: GameSession): RunState {
  return session.getState() as RunState;
}

function stepTicks(
  session: GameSession,
  count: number,
): readonly ReturnType<GameSession["step"]>[] {
  return Array.from({ length: count }, () => session.step(FIXED_STEP_MS, NO_ACTIONS));
}

function enemy(id: string, health = 10, type: EnemyState["type"] = "chaser"): EnemyState {
  return {
    id,
    type,
    position: { x: 100, y: 100 },
    velocity: { x: 0, y: 0 },
    health,
    maxHealth: Math.max(health, 10),
  };
}

function playerProjectile(id: string): ProjectileState {
  return {
    id,
    type: "player",
    position: { x: 300, y: 300 },
    velocity: { x: 1, y: 0 },
    health: 1,
    damage: 10,
    targetId: null,
    remainingPierces: 0,
    chainTargets: 0,
    chainDamageMultiplier: 0,
    hitEnemyIds: [],
    remainingLifetimeMs: 1_000,
  };
}

function triggerBossDefeatWithLevelUp(session: GameSession, bossId: string): void {
  const state = getMutableState(session);
  state.stage.phase = "boss";
  state.stage.bossId = bossId;
  state.enemies = [enemy(bossId, 0, "ground-boss")];
  state.player.experience = 9;
  state.pickups = [{
    id: `${bossId}-level-up`,
    position: { ...state.player.position },
    experienceValue: 1,
    collected: false,
  }];

  expect(session.step(FIXED_STEP_MS, NO_ACTIONS).map((event) => event.type)).toEqual([
    "level-up",
    "enemy-defeated",
  ]);
  expect(session.getState().status).toBe("choosing-upgrade");
}

describe("GameSession", () => {
  it("장착 무기를 새 게임과 반복 재시작에 각각 한 번만 적용한다", () => {
    const saveData = createSaveData({ equippedStarterWeaponId: "wave-cannon" });
    const session = new GameSession(saveData, { next: () => 0 });

    expect(session.getState().player.combat.attackDamage).toBe(GAME_CONFIG.attackDamage * 1.6);
    expect(session.getState().player.combat.attackIntervalMs).toBe(
      GAME_CONFIG.attackIntervalMs * 1.5,
    );

    session.restart(saveData);
    expect(session.getState().player.combat.attackDamage).toBe(GAME_CONFIG.attackDamage * 1.6);
    expect(session.getState().player.combat.attackIntervalMs).toBe(
      GAME_CONFIG.attackIntervalMs * 1.5,
    );

    session.restart();
    expect(session.getState().player.combat.attackDamage).toBe(GAME_CONFIG.attackDamage * 1.6);
    expect(session.getState().player.combat.attackIntervalMs).toBe(
      GAME_CONFIG.attackIntervalMs * 1.5,
    );
  });

  it("장착 무기가 없으면 새 게임과 재시작에 기본 능력치를 유지한다", () => {
    const session = new GameSession(
      createSaveData({ equippedStarterWeaponId: null }),
      { next: () => 0 },
    );

    expect(session.getState().player.combat.attackDamage).toBe(GAME_CONFIG.attackDamage);
    expect(session.getState().player.combat.attackIntervalMs).toBe(GAME_CONFIG.attackIntervalMs);

    session.restart();
    expect(session.getState().player.combat.attackDamage).toBe(GAME_CONFIG.attackDamage);
    expect(session.getState().player.combat.attackIntervalMs).toBe(GAME_CONFIG.attackIntervalMs);
  });

  it("고정 틱 하나를 처리하면 전체 시간과 스테이지 시간이 정확히 1000/60ms 진행된다", () => {
    const session = createSession();

    session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(session.getState().runElapsedMs).toBe(FIXED_STEP_MS);
    expect(session.getState().stage.elapsedMs).toBe(FIXED_STEP_MS);
  });

  it("1초 실시간 입력에서는 최대 다섯 틱만 처리하고 초과 누적 시간을 버린다", () => {
    const session = createSession();

    session.step(1_000, NO_ACTIONS);
    session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(session.getState().runElapsedMs).toBeCloseTo(FIXED_STEP_MS * 6);
    expect(session.getState().stage.elapsedMs).toBeCloseTo(FIXED_STEP_MS * 6);
  });

  it("다섯 틱 입력의 첫 틱에 레벨업하면 이벤트를 유지하고 한 틱 뒤 중단한다", () => {
    const session = createSession();
    const state = getMutableState(session);
    state.player.experience = 9;
    state.pickups = [{
      id: "batched-level-up",
      position: { ...state.player.position },
      experienceValue: 1,
      collected: false,
    }];

    const events = session.step(FIXED_STEP_MS * 5, NO_ACTIONS);

    expect(events).toEqual([{ type: "level-up", level: 2 }]);
    expect(session.getState().status).toBe("choosing-upgrade");
    expect(session.getState().runElapsedMs).toBe(FIXED_STEP_MS);
    expect(session.getState().stage.elapsedMs).toBe(FIXED_STEP_MS);

    expect(session.selectUpgrade(0)).toEqual([
      { type: "upgrade-applied", upgradeId: "overcharge" },
    ]);
    session.step(FIXED_STEP_MS / 2, NO_ACTIONS);
    expect(session.getState().runElapsedMs).toBe(FIXED_STEP_MS);
    expect(session.getState().stage.elapsedMs).toBe(FIXED_STEP_MS);
  });

  it("120초 경계의 레벨업 전환 틱에도 스테이지 시간을 반영하고 보스를 생성한다", () => {
    const session = createSession();
    const state = getMutableState(session);
    state.stage.elapsedMs = GAME_CONFIG.stageDurationMs - FIXED_STEP_MS;
    state.player.experience = 9;
    state.pickups = [{
      id: "boundary-level-up",
      position: { ...state.player.position },
      experienceValue: 1,
      collected: false,
    }];

    const events = session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(events.map((event) => event.type)).toEqual(["level-up", "boss-spawned"]);
    expect(session.getState().status).toBe("choosing-upgrade");
    expect(session.getState().stage.elapsedMs).toBe(GAME_CONFIG.stageDurationMs);
    expect(session.getState().stage.phase).toBe("boss");
    expect(session.getState().stage.bossId).toBe("boss-0");
  });

  it("다섯 틱 입력의 첫 틱에 보스를 완료하면 이벤트 순서를 유지하고 한 틱 뒤 중단한다", () => {
    const session = createSession();
    const state = getMutableState(session);
    state.stage.phase = "boss";
    state.stage.bossId = "batched-boss";
    state.enemies = [enemy("batched-boss", 0, "ground-boss")];

    const events = session.step(FIXED_STEP_MS * 5, NO_ACTIONS);

    expect(events.map((event) => event.type)).toEqual([
      "enemy-defeated",
      "boss-defeated",
      "shop-opened",
    ]);
    expect(session.getState().status).toBe("shopping");
    expect(session.getState().runElapsedMs).toBe(FIXED_STEP_MS);

    expect(session.advanceStage()).toEqual([
      { type: "stage-started", stageNumber: 2, mode: "flight" },
    ]);
    session.step(FIXED_STEP_MS / 2, NO_ACTIONS);
    expect(session.getState().runElapsedMs).toBe(FIXED_STEP_MS);
    expect(session.getState().stage.elapsedMs).toBe(0);
  });

  it("다섯 틱 입력의 첫 틱에 패배하면 run-ended를 한 번만 반환하고 한 틱 뒤 중단한다", () => {
    const session = createSession();
    getMutableState(session).player.health = 0;

    const events = session.step(FIXED_STEP_MS * 5, NO_ACTIONS);

    expect(events.filter((event) => event.type === "run-ended")).toHaveLength(1);
    expect(session.getState().status).toBe("lost");
    expect(session.getState().runElapsedMs).toBe(FIXED_STEP_MS);
    expect(session.getState().stage.elapsedMs).toBe(FIXED_STEP_MS);
    expect(session.step(FIXED_STEP_MS, NO_ACTIONS)).toEqual([]);

    session.restart();
    session.step(FIXED_STEP_MS / 2, NO_ACTIONS);
    expect(session.getState().runElapsedMs).toBe(0);
    expect(session.getState().stage.elapsedMs).toBe(0);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1])(
    "비정상 실시간 입력 %s는 누적 시간과 상태를 바꾸지 않는다",
    (realDeltaMs) => {
      const session = createSession();
      const before = structuredClone(session.getState());

      expect(session.step(realDeltaMs, NO_ACTIONS)).toEqual([]);
      expect(session.getState()).toEqual(before);
    },
  );

  it("일시정지 입력은 틱 시작 전에 처리되어 그 호출의 시간을 진행시키지 않는다", () => {
    const session = createSession();

    session.step(FIXED_STEP_MS, { ...NO_ACTIONS, pausePressed: true });

    expect(session.getState().status).toBe("paused");
    expect(session.getState().runElapsedMs).toBe(0);
    expect(session.getState().stage.elapsedMs).toBe(0);
  });

  it("60Hz 스폰은 현재 스테이지 프로필을 사용해 1초에 적 한 마리만 생성한다", () => {
    const session = createSession();

    stepTicks(session, 60);

    expect(session.getState().enemies).toHaveLength(1);
    expect(session.getState().enemies[0]?.id).toBe("enemy-0");
  });

  it("경험치 레벨업은 해금 후보 세 장을 만들고 선택 후 전투를 재개한다", () => {
    const session = createSession();
    const state = getMutableState(session);
    state.player.experience = 9;
    state.pickups.push({
      id: "level-up",
      position: { ...state.player.position },
      experienceValue: 1,
      collected: false,
    });

    const levelUpEvents = session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(levelUpEvents).toEqual([{ type: "level-up", level: 2 }]);
    expect(session.getState().status).toBe("choosing-upgrade");
    expect(session.getState().runElapsedMs).toBe(FIXED_STEP_MS);
    expect(session.getState().stage.elapsedMs).toBe(FIXED_STEP_MS);
    expect(session.getState().upgradeChoices).toEqual(["overcharge", "rapid-fire", "dash-drive"]);

    expect(session.step(FIXED_STEP_MS, NO_ACTIONS)).toEqual([]);
    expect(session.getState().runElapsedMs).toBe(FIXED_STEP_MS);
    expect(session.getState().stage.elapsedMs).toBe(FIXED_STEP_MS);

    expect(session.selectUpgrade(2)).toEqual([
      { type: "upgrade-applied", upgradeId: "dash-drive" },
    ]);
    expect(session.getState().status).toBe("running");
    expect(session.getState().upgradeChoices).toEqual([]);
  });

  it("강화 선택 입력은 고정 틱 진행 전에 처리한다", () => {
    const session = createSession();
    const state = getMutableState(session);
    state.status = "choosing-upgrade";
    state.runElapsedMs = 15;
    state.stage.elapsedMs = 10;
    state.upgradeChoices = ["dash-drive"];

    const events = session.step(FIXED_STEP_MS, { ...NO_ACTIONS, upgradeChoice: 0 });

    expect(events).toEqual([{ type: "upgrade-applied", upgradeId: "dash-drive" }]);
    expect(session.getState().status).toBe("running");
    expect(session.getState().runElapsedMs).toBe(15);
    expect(session.getState().stage.elapsedMs).toBe(10);
  });

  it.each(["choosing-upgrade", "shopping", "paused", "lost"] as const)(
    "%s 상태에서 새 step은 전체 시간과 스테이지 시간을 진행시키지 않는다",
    (status) => {
      const session = createSession();
      const state = getMutableState(session);
      state.status = status;
      state.runElapsedMs = 25;
      state.stage.elapsedMs = 20;

      expect(session.step(FIXED_STEP_MS, NO_ACTIONS)).toEqual([]);
      expect(session.getState().runElapsedMs).toBe(25);
      expect(session.getState().stage.elapsedMs).toBe(20);
    },
  );

  it("120초 경계를 넘긴 같은 틱에 보스를 생성하고 처치하면 상점을 연다", () => {
    const session = createSession();
    const state = getMutableState(session);
    state.stage.elapsedMs = GAME_CONFIG.stageDurationMs - FIXED_STEP_MS;

    const boundaryEvents = session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(boundaryEvents).toEqual([
      { type: "boss-spawned", enemyId: "boss-0", mode: "ground" },
    ]);
    expect(state.stage.phase).toBe("boss");
    expect(state.stage.bossId).toBe("boss-0");

    const boss = state.enemies.find((current) => current.id === state.stage.bossId);
    if (boss === undefined) throw new Error("현재 스테이지 보스가 필요합니다.");
    boss.health = 0;

    const defeatedEvents = session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(defeatedEvents.map((event) => event.type)).toEqual([
      "enemy-defeated",
      "boss-defeated",
      "shop-opened",
    ]);
    expect(session.getState().status).toBe("shopping");
  });

  it("틱 시작 보스 ID와 다른 적의 처치 이벤트로는 보스 완료를 판정하지 않는다", () => {
    const session = createSession();
    const state = getMutableState(session);
    state.stage.phase = "boss";
    state.stage.bossId = "missing-boss";
    state.enemies = [enemy("regular-defeated", 0)];

    const events = session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(events).toEqual([{ type: "enemy-defeated", enemyId: "regular-defeated" }]);
    expect(session.getState().status).toBe("running");
    expect(session.getState().stage.bossId).toBe("missing-boss");
  });

  it("보스 사망과 레벨업이 같은 틱이면 강화 선택 직후 보스 완료 이벤트를 이어서 반환한다", () => {
    const session = createSession();
    const state = getMutableState(session);
    state.stage.phase = "boss";
    state.stage.bossId = "boss-level-up";
    state.enemies = [enemy("boss-level-up", 0, "ground-boss")];
    state.player.experience = 9;
    state.pickups = [{
      id: "level-up",
      position: { ...state.player.position },
      experienceValue: 1,
      collected: false,
    }];

    const tickEvents = session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(tickEvents.map((event) => event.type)).toEqual(["level-up", "enemy-defeated"]);
    expect(session.getState().status).toBe("choosing-upgrade");
    expect(session.getState().stage.bossId).toBe("boss-level-up");
    expect(session.getState().enemies).toEqual([]);

    expect(session.selectUpgrade(0).map((event) => event.type)).toEqual([
      "upgrade-applied",
      "boss-defeated",
      "shop-opened",
    ]);
    expect(session.getState().status).toBe("shopping");
  });

  it("matching enemy-defeated 이벤트가 없으면 보스 배열 부재만으로 상점을 열지 않는다", () => {
    const session = createSession();
    const state = getMutableState(session);
    state.status = "choosing-upgrade";
    state.upgradeChoices = ["overcharge"];
    state.stage.phase = "boss";
    state.stage.bossId = "boss-without-event";
    state.enemies = [];

    expect(session.selectUpgrade(0)).toEqual([
      { type: "upgrade-applied", upgradeId: "overcharge" },
    ]);
    expect(session.getState().status).toBe("running");
    expect(session.getState().stage.bossId).toBe("boss-without-event");
  });

  it("pending 보스 ID가 현재 bossId와 다르면 버리고 이후에도 상점을 열지 않는다", () => {
    const session = createSession();
    triggerBossDefeatWithLevelUp(session, "boss-stale");
    const state = getMutableState(session);
    state.stage.bossId = "boss-current";

    expect(session.selectUpgrade(0)).toEqual([
      { type: "upgrade-applied", upgradeId: "overcharge" },
    ]);
    expect(session.getState().status).toBe("running");
    expect(session.getState().stage.bossId).toBe("boss-current");

    state.status = "choosing-upgrade";
    state.upgradeChoices = ["rapid-fire"];
    state.stage.bossId = "boss-stale";
    expect(session.selectUpgrade(0)).toEqual([
      { type: "upgrade-applied", upgradeId: "rapid-fire" },
    ]);
    expect(session.getState().status).toBe("running");
  });

  it("restart는 이전 실행의 pending 보스 처치를 다음 실행으로 넘기지 않는다", () => {
    const session = createSession();
    triggerBossDefeatWithLevelUp(session, "boss-before-restart");

    session.restart();
    const state = getMutableState(session);
    state.status = "choosing-upgrade";
    state.upgradeChoices = ["overcharge"];
    state.stage.phase = "boss";
    state.stage.bossId = "boss-before-restart";
    state.enemies = [];

    expect(session.selectUpgrade(0)).toEqual([
      { type: "upgrade-applied", upgradeId: "overcharge" },
    ]);
    expect(session.getState().status).toBe("running");
  });

  it("advanceStage는 이전 스테이지의 pending 보스 처치를 다음 스테이지로 넘기지 않는다", () => {
    const session = createSession();
    triggerBossDefeatWithLevelUp(session, "boss-before-advance");
    getMutableState(session).status = "shopping";

    expect(session.advanceStage()).toEqual([
      { type: "stage-started", stageNumber: 2, mode: "flight" },
    ]);
    const state = getMutableState(session);
    state.status = "choosing-upgrade";
    state.upgradeChoices = ["overcharge"];
    state.stage.phase = "boss";
    state.stage.bossId = "boss-before-advance";
    state.enemies = [];

    expect(session.selectUpgrade(0)).toEqual([
      { type: "upgrade-applied", upgradeId: "overcharge" },
    ]);
    expect(session.getState().status).toBe("running");
  });

  it("체력이 0인 틱을 전체 시간에 포함하고 정수 시간의 패배 이벤트를 한 번만 반환한다", () => {
    const session = createSession();
    const state = getMutableState(session);
    state.stage.number = 3;
    state.runElapsedMs = 1_250;
    state.defeatedEnemies = 7;
    state.researchData = 99;
    state.player.health = 0;

    const firstEvents = session.step(FIXED_STEP_MS, NO_ACTIONS);
    const secondEvents = session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(firstEvents).toContainEqual({
      type: "run-ended",
      result: {
        status: "lost",
        stageNumber: 3,
        elapsedMs: Math.floor(1_250 + FIXED_STEP_MS),
        defeatedEnemies: 7,
        earnedParts: 99,
      },
    });
    expect(secondEvents).toEqual([]);
    expect(session.getState().status).toBe("lost");
    expect(session.getState().runElapsedMs).toBe(1_250 + FIXED_STEP_MS);
  });

  it("240초를 지나도 체력이 남아 있으면 실행을 강제로 끝내지 않는다", () => {
    const session = createSession();
    const state = getMutableState(session);
    state.runElapsedMs = 240_000;
    state.stage.phase = "boss";

    const events = session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(events.some((event) => event.type === "run-ended")).toBe(false);
    expect(session.getState().status).toBe("running");
    expect(session.getState().runElapsedMs).toBe(240_000 + FIXED_STEP_MS);
  });

  it("상점에서 다음 비행 스테이지로 전환하며 전투장만 초기화하고 성장과 순간 쿨다운은 유지한다", () => {
    const session = createSession();
    session.step(FIXED_STEP_MS / 2, NO_ACTIONS);
    const state = getMutableState(session);
    state.status = "shopping";
    state.runElapsedMs = 500;
    state.spawnAccumulatorMs = 75;
    state.nextEnemyId = 11;
    state.nextProjectileId = 12;
    state.nextPickupId = 13;
    state.defeatedEnemies = 4;
    state.researchData = 9;
    state.player.position = { x: 10, y: 20 };
    state.player.lastMove = { x: 0, y: -1 };
    state.player.health = 41;
    state.player.experience = 7;
    state.player.level = 3;
    state.player.upgradeStacks.overcharge = 2;
    state.player.combat.attackDamage = 123;
    state.player.attackCooldownMs = 101;
    state.player.dashCooldownMs = 102;
    state.player.dashRemainingMs = 103;
    state.player.invulnerabilityMs = 104;
    state.player.shieldCooldownMs = 105;
    state.enemies = [enemy("leftover")];
    state.projectiles = [playerProjectile("leftover")];
    state.pickups = [{
      id: "leftover",
      position: { x: 50, y: 50 },
      experienceValue: 1,
      collected: false,
    }];

    expect(session.advanceStage()).toEqual([
      { type: "stage-started", stageNumber: 2, mode: "flight" },
    ]);

    expect(session.getState().stage).toEqual({
      number: 2,
      mode: "flight",
      phase: "survive",
      elapsedMs: 0,
      backgroundKey: "neon-sky",
      bossId: null,
    });
    expect(session.getState().status).toBe("running");
    expect(session.getState().player.position).toEqual({ x: 640, y: 360 });
    expect(session.getState().player.lastMove).toEqual({ x: 1, y: 0 });
    expect(session.getState().enemies).toEqual([]);
    expect(session.getState().projectiles).toEqual([]);
    expect(session.getState().pickups).toEqual([]);
    expect(session.getState().spawnAccumulatorMs).toBe(0);
    expect({
      health: session.getState().player.health,
      experience: session.getState().player.experience,
      level: session.getState().player.level,
      overcharge: session.getState().player.upgradeStacks.overcharge,
      attackDamage: session.getState().player.combat.attackDamage,
      attackCooldownMs: session.getState().player.attackCooldownMs,
      dashCooldownMs: session.getState().player.dashCooldownMs,
      dashRemainingMs: session.getState().player.dashRemainingMs,
      invulnerabilityMs: session.getState().player.invulnerabilityMs,
      shieldCooldownMs: session.getState().player.shieldCooldownMs,
      defeatedEnemies: session.getState().defeatedEnemies,
      researchData: session.getState().researchData,
      runElapsedMs: session.getState().runElapsedMs,
      nextEnemyId: session.getState().nextEnemyId,
      nextProjectileId: session.getState().nextProjectileId,
      nextPickupId: session.getState().nextPickupId,
    }).toEqual({
      health: 41,
      experience: 7,
      level: 3,
      overcharge: 2,
      attackDamage: 123,
      attackCooldownMs: 101,
      dashCooldownMs: 102,
      dashRemainingMs: 103,
      invulnerabilityMs: 104,
      shieldCooldownMs: 105,
      defeatedEnemies: 4,
      researchData: 9,
      runElapsedMs: 500,
      nextEnemyId: 11,
      nextProjectileId: 12,
      nextPickupId: 13,
    });

    session.step(FIXED_STEP_MS / 2, NO_ACTIONS);
    expect(session.getState().runElapsedMs).toBe(500);
  });

  it.each(["running", "choosing-upgrade", "paused", "lost"] as const)(
    "%s 상태에서는 다음 스테이지 명령을 무시한다",
    (status) => {
      const session = createSession();
      getMutableState(session).status = status;
      const before = structuredClone(session.getState());

      expect(session.advanceStage()).toEqual([]);
      expect(session.getState()).toEqual(before);
    },
  );

  it("bio-repair 선택은 회복 후 전투를 재개하고 잘못된 선택은 무시한다", () => {
    const saveData = createSaveData();
    saveData.unlockedUpgradeIds = ["bio-repair"];
    const session = new GameSession(saveData, { next: () => 0 });
    const state = getMutableState(session);
    state.player.health = 80;
    state.player.experience = 9;
    state.pickups.push({
      id: "bio-repair-level-up",
      position: { ...state.player.position },
      experienceValue: 1,
      collected: false,
    });

    session.step(FIXED_STEP_MS, NO_ACTIONS);
    const beforeInvalidChoice = structuredClone(session.getState());

    expect(session.selectUpgrade(1)).toEqual([]);
    expect(session.getState()).toEqual(beforeInvalidChoice);
    expect(session.selectUpgrade(0)).toEqual([
      { type: "upgrade-applied", upgradeId: "bio-repair" },
    ]);
    expect(session.getState().player.health).toBe(95);
    expect(session.getState().status).toBe("running");
  });

  it("getState의 중첩 상태는 타입 수준에서 읽기 전용이다", () => {
    const state = createSession().getState();

    if (false) {
      // @ts-expect-error 외부 소비자는 중첩 플레이어 상태를 수정할 수 없다.
      state.player.health = 0;
    }

    expect(state.player.health).toBe(100);
  });

  it("pause, resume, restart는 허용된 상태만 전환하고 새 실행 상태를 만든다", () => {
    const session = createSession();

    session.pause();
    session.step(FIXED_STEP_MS, NO_ACTIONS);
    expect(session.getState().runElapsedMs).toBe(0);
    expect(session.getState().status).toBe("paused");

    session.resume();
    session.step(FIXED_STEP_MS, NO_ACTIONS);
    expect(session.getState().runElapsedMs).toBe(FIXED_STEP_MS);

    session.restart();
    expect(session.getState().status).toBe("running");
    expect(session.getState().runElapsedMs).toBe(0);
    expect(session.getState().stage.number).toBe(1);
    expect(session.getState().enemies).toEqual([]);
  });

  it("최신 저장 데이터로 재시작하면 새로 해금한 강화만 후보에 반영한다", () => {
    const session = createSession();
    const updatedSave = createSaveData();
    updatedSave.unlockedUpgradeIds = ["chain-lightning"];

    session.restart(updatedSave);
    const state = getMutableState(session);
    state.player.experience = 9;
    state.pickups.push({
      id: "unlocked-level-up",
      position: { ...state.player.position },
      experienceValue: 1,
      collected: false,
    });
    session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(session.getState().upgradeChoices).toEqual(["chain-lightning"]);
  });
});
