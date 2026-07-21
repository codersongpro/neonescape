import { describe, expect, it } from "vitest";
import { createInitialRunState } from "../core/state";
import type { EnemyState, ProjectileState } from "../core/types";
import { ENEMY_DEFINITIONS } from "../data/enemies";
import { updateEnemies } from "./EnemySystem";
import { updatePlayer } from "./PlayerSystem";

function enemy(type: EnemyState["type"], x: number, y: number): EnemyState {
  return {
    id: type,
    type,
    position: { x, y },
    velocity: { x: 0, y: 0 },
    health: 100,
    maxHealth: 100,
  };
}

function enemyProjectile(overrides: Partial<ProjectileState> = {}): ProjectileState {
  return {
    id: "enemy-test",
    type: "enemy",
    position: { x: 400, y: 360 },
    velocity: { x: 1_000, y: 0 },
    health: 1,
    damage: 10,
    targetId: null,
    remainingPierces: 0,
    chainTargets: 0,
    chainDamageMultiplier: 0,
    hitEnemyIds: [],
    remainingLifetimeMs: 1_000,
    ...overrides,
  };
}

function stepEnemies(state: ReturnType<typeof createInitialRunState>, totalMs: number): void {
  let remainingMs = totalMs;
  while (remainingMs > 0) {
    const stepMs = Math.min(100, remainingMs);
    updateEnemies(state, stepMs);
    remainingMs -= stepMs;
  }
}

describe("ENEMY_DEFINITIONS", () => {
  it("defines health, speed, damage, and research value for every enemy type", () => {
    expect(Object.keys(ENEMY_DEFINITIONS).sort()).toEqual([
      "chaser",
      "dasher",
      "elite",
      "flight-boss",
      "ground-boss",
      "shooter",
    ]);
    for (const definition of Object.values(ENEMY_DEFINITIONS)) {
      expect(definition.health).toBeGreaterThan(0);
      expect(definition.speed).toBeGreaterThan(0);
      expect(definition.damage).toBeGreaterThan(0);
      expect(definition.researchValue).toBeGreaterThan(0);
    }
    expect(ENEMY_DEFINITIONS.elite.researchValue).toBe(5);
    expect(ENEMY_DEFINITIONS["ground-boss"]).toEqual({
      health: 600,
      speed: 48,
      damage: 20,
      researchValue: 20,
    });
    expect(ENEMY_DEFINITIONS["flight-boss"]).toEqual({
      health: 600,
      speed: 70,
      damage: 18,
      researchValue: 20,
    });
  });
});

describe("updateEnemies", () => {
  it("moves chasers while dashers telegraph their first dash", () => {
    const chaserState = createInitialRunState();
    chaserState.enemies = [enemy("chaser", 200, 360)];
    const dasherState = createInitialRunState();
    dasherState.enemies = [enemy("dasher", 200, 360)];

    updateEnemies(chaserState, 100);
    updateEnemies(dasherState, 100);

    expect(chaserState.enemies[0].position.x).toBeGreaterThan(200);
    expect(dasherState.enemies[0].position.x).toBe(200);
    expect(dasherState.enemies[0].dashPhase).toBe("telegraph");
  });

  it("돌진형은 예고 후 고정 방향으로 돌진하고 회복한다", () => {
    const state = createInitialRunState();
    state.enemies = [enemy("dasher", 200, 360)];

    stepEnemies(state, 299);
    expect(state.enemies[0].dashPhase).toBe("telegraph");
    expect(state.enemies[0].position.x).toBe(200);

    updateEnemies(state, 1);
    expect(state.enemies[0].dashPhase).toBe("dashing");
    expect(state.enemies[0].dashDirection).toEqual({ x: 1, y: 0 });

    state.player.position = { x: 0, y: 360 };
    stepEnemies(state, 200);
    expect(state.enemies[0].position.x).toBeCloseTo(243.2);
    expect(state.enemies[0].dashPhase).toBe("recovering");

    stepEnemies(state, 700);
    expect(state.enemies[0].dashPhase).toBe("telegraph");
  });

  it("돌진형은 연속 고정 스텝에서 상태 경계를 나누어 이동한다", () => {
    const state = createInitialRunState();
    state.enemies = [enemy("dasher", 200, 360)];

    stepEnemies(state, 1_000);

    expect(state.enemies[0].position.x).toBeCloseTo(243.2);
    expect(state.enemies[0].dashPhase).toBe("recovering");
    expect(state.enemies[0].dashPhaseRemainingMs).toBeCloseTo(200);
  });

  it("makes shooters fire enemy projectiles and elites damage nearby players", () => {
    const shooterState = createInitialRunState();
    shooterState.enemies = [enemy("shooter", 840, 360)];
    const eliteState = createInitialRunState();
    eliteState.enemies = [enemy("elite", 700, 360)];

    updateEnemies(shooterState, 100);
    updateEnemies(eliteState, 100);

    expect(shooterState.projectiles).toHaveLength(1);
    expect(shooterState.projectiles[0].type).toBe("enemy");
    expect(eliteState.player.health).toBeLessThan(100);
  });

  it.each([
    ["chaser", ENEMY_DEFINITIONS.chaser.damage],
    ["elite", ENEMY_DEFINITIONS.elite.damage],
  ] as const)("스테이지 피해 배율을 %s 직접 피해에 한 번 적용한다", (type, baseDamage) => {
    const state = createInitialRunState();
    state.stage.number = 6;
    state.enemies = [enemy(type, state.player.position.x, state.player.position.y)];

    updateEnemies(state, 100);

    expect(state.player.health).toBeCloseTo(100 - baseDamage * 1.6);
  });

  it("스테이지 피해 배율을 적 투사체 충돌 피해에 한 번 적용한다", () => {
    const state = createInitialRunState();
    state.stage.number = 6;
    state.player.position = { x: 450, y: 360 };
    state.projectiles = [enemyProjectile({ damage: ENEMY_DEFINITIONS.shooter.damage })];

    updateEnemies(state, 100);

    expect(state.player.health).toBeCloseTo(88.8);
  });

  it("지상 보스는 플레이어를 향해 이동하고 1200ms마다 45도 간격 8방향 탄환을 발사한다", () => {
    const state = createInitialRunState();
    state.enemies = [enemy("ground-boss", 640, 96)];

    updateEnemies(state, 100);

    expect(state.enemies[0].position.y).toBeGreaterThan(96);
    expect(state.projectiles).toHaveLength(8);
    expect(state.projectiles.every((projectile) => projectile.damage === 20)).toBe(true);
    for (const [index, projectile] of state.projectiles.entries()) {
      const angle = (Math.atan2(projectile.velocity.y, projectile.velocity.x) * 180) / Math.PI;
      expect(angle < 0 ? angle + 360 : angle).toBeCloseTo(index * 45);
      expect(Math.hypot(projectile.velocity.x, projectile.velocity.y)).toBeCloseTo(420);
    }

    stepEnemies(state, 1_100);
    expect(state.nextProjectileId).toBe(16);
  });

  it("비행 보스는 오른쪽으로 출발해 160~1120을 왕복하고 900ms마다 -24/0/+24도 탄환을 발사한다", () => {
    const state = createInitialRunState();
    state.player.position = { x: 1_000, y: 96 };
    state.enemies = [enemy("flight-boss", 640, 96)];

    updateEnemies(state, 100);

    expect(state.enemies[0].position.x).toBeGreaterThan(640);
    expect(state.projectiles).toHaveLength(3);
    expect(state.projectiles.every((projectile) => projectile.damage === 18)).toBe(true);
    expect(
      state.projectiles.map(
        (projectile) => (Math.atan2(projectile.velocity.y, projectile.velocity.x) * 180) / Math.PI,
      ),
    ).toEqual([expect.closeTo(-24), expect.closeTo(0), expect.closeTo(24)]);

    state.enemies[0].position.x = 1_119;
    updateEnemies(state, 100);
    expect(state.enemies[0].position.x).toBe(1_120);
    updateEnemies(state, 100);
    expect(state.enemies[0].position.x).toBeLessThan(1_120);

    stepEnemies(state, 600);
    expect(state.nextProjectileId).toBe(6);
  });

  it.each([
    ["ground-boss", 20, 400, 450, 2],
    ["flight-boss", 18, 400, 470, 3],
  ] as const)("스테이지 피해 배율을 %s 탄환 피해에 한 번 적용한다", (type, damage, enemyX, playerX, hitStep) => {
    const state = createInitialRunState();
    state.stage.number = 6;
    state.player.position = { x: playerX, y: 360 };
    state.enemies = [enemy(type, enemyX, 360)];

    for (let index = 0; index < hitStep; index += 1) {
      updateEnemies(state, 100);
    }

    expect(state.player.health).toBeCloseTo(100 - damage * 1.6);
  });

  it("원거리형은 교전 거리 밖에서 발사하지 않는다", () => {
    const state = createInitialRunState();
    state.enemies = [enemy("shooter", 1_000, 360)];

    updateEnemies(state, 100);

    expect(state.projectiles).toEqual([]);
  });

  it("원거리형은 연속 고정 스텝에서 발사 주기와 투사체 시간을 진행한다", () => {
    const state = createInitialRunState();
    state.enemies = [enemy("shooter", 840, 360)];

    updateEnemies(state, 100);
    expect(state.projectiles[0].position.x).toBeCloseTo(840);
    expect(state.projectiles[0].remainingLifetimeMs).toBe(3_000);

    updateEnemies(state, 100);
    expect(state.projectiles[0].position.x).toBeCloseTo(798);
    expect(state.projectiles[0].remainingLifetimeMs).toBe(2_900);

    stepEnemies(state, 1_600);

    expect(state.nextProjectileId).toBe(3);
  });

  it("정예형은 플레이어 업데이트와 교대하는 고정 스텝에서 무적시간을 진행한다", () => {
    const state = createInitialRunState();
    state.enemies = [enemy("elite", 700, 360)];

    for (let index = 0; index < 24; index += 1) {
      updatePlayer(
        state,
        { move: { x: 0, y: 0 }, dashPressed: false, pausePressed: false, upgradeChoice: null },
        100,
      );
      updateEnemies(state, 100);
    }

    expect(state.player.health).toBe(52);
    expect(state.player.invulnerabilityMs).toBe(600);
    expect(state.enemies[0].attackCooldownMs).toBe(1_200);
  });

  it("큰 delta에서도 적 투사체 이동 선분으로 플레이어 충돌을 판정한다", () => {
    const state = createInitialRunState();
    state.player.position = { x: 450, y: 360 };
    state.projectiles = [enemyProjectile()];

    updateEnemies(state, 100);

    expect(state.player.health).toBe(90);
    expect(state.projectiles).toEqual([]);
  });

  it("적 투사체의 수명이 끝나면 제거한다", () => {
    const state = createInitialRunState();
    state.projectiles = [
      enemyProjectile({ position: { x: 100, y: 100 }, velocity: { x: 0, y: 0 }, remainingLifetimeMs: 10 }),
    ];

    updateEnemies(state, 10);

    expect(state.projectiles).toEqual([]);
  });

  it("적 투사체는 TTL 이후 이동 경로의 플레이어를 맞히지 않는다", () => {
    const state = createInitialRunState();
    state.player.position = { x: 450, y: 360 };
    state.projectiles = [enemyProjectile({ remainingLifetimeMs: 10 })];

    updateEnemies(state, 100);

    expect(state.player.health).toBe(100);
    expect(state.projectiles).toEqual([]);
  });

  it("does not mutate non-running or non-positive-delta simulations", () => {
    const state = createInitialRunState();
    state.enemies = [enemy("chaser", 200, 360)];
    state.status = "paused";
    const before = structuredClone(state);

    updateEnemies(state, 100);

    expect(state).toEqual(before);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, 101])(
    "유효하지 않은 적 delta %s는 전체 상태를 바꾸지 않는다",
    (deltaMs) => {
      const state = createInitialRunState();
      state.enemies = [enemy("chaser", 200, 360)];
      const before = structuredClone(state);

      updateEnemies(state, deltaMs);

      expect(state).toEqual(before);
    },
  );
});
