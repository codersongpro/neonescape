import { describe, expect, it } from "vitest";
import { createInitialRunState } from "../core/state";
import type { EnemyState, ProjectileState } from "../core/types";
import { updateCombat } from "./CombatSystem";

function enemy(id: string, x: number, y: number, health = 100): EnemyState {
  return { id, type: "chaser", position: { x, y }, velocity: { x: 0, y: 0 }, health, maxHealth: health };
}

function playerProjectile(overrides: Partial<ProjectileState> = {}): ProjectileState {
  return {
    id: "player-test",
    type: "player",
    position: { x: 640, y: 360 },
    velocity: { x: 0, y: 0 },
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

describe("updateCombat", () => {
  it("fires at the nearest in-range enemy and breaks equal distances by id", () => {
    const state = createInitialRunState();
    state.enemies = [enemy("zeta", 740, 360), enemy("alpha", 540, 360), enemy("far", 1_100, 360)];

    updateCombat(state, 1);

    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0]).toMatchObject({
      type: "player",
      targetId: "alpha",
      damage: 10,
      remainingPierces: 0,
    });
  });

  it("fires once per base 650ms interval", () => {
    const state = createInitialRunState();
    state.enemies = [enemy("target", 800, 360)];

    updateCombat(state, 1);
    updateCombat(state, 648);
    expect(state.nextProjectileId).toBe(1);

    updateCombat(state, 1);
    expect(state.nextProjectileId).toBe(2);
  });

  it("초기 큰 delta에서도 즉시 발사를 포함한 모든 공격 주기를 처리한다", () => {
    const state = createInitialRunState();
    state.enemies = [enemy("target", 800, 360)];

    updateCombat(state, 1_300);

    expect(state.nextProjectileId).toBe(3);
    expect(state.player.attackCooldownMs).toBe(650);
  });

  it("공격 간격이 0 이하여도 무한 반복 없이 한 번만 발사한다", () => {
    const state = createInitialRunState();
    state.enemies = [enemy("target", 800, 360)];
    state.player.combat.attackIntervalMs = 0;

    updateCombat(state, 1_300);

    expect(state.nextProjectileId).toBe(1);
    expect(state.player.attackCooldownMs).toBe(0);
  });

  it("uses projectile pierce stacks to damage two enemies", () => {
    const state = createInitialRunState();
    state.player.position = { x: 100, y: 100 };
    state.player.combat.projectilePierces = 1;
    state.enemies = [enemy("first", 200, 100, 10), enemy("second", 210, 100, 10)];

    updateCombat(state, 1);
    updateCombat(state, 200);

    expect(state.enemies.map((current) => current.health)).toEqual([0, 0]);
  });

  it("uses chain stats to damage the nearest secondary enemy", () => {
    const state = createInitialRunState();
    state.player.position = { x: 100, y: 100 };
    state.player.combat.chainTargets = 1;
    state.player.combat.chainDamageMultiplier = 0.6;
    state.enemies = [enemy("first", 200, 100, 20), enemy("chain", 225, 100, 20), enemy("other", 300, 100, 20)];

    updateCombat(state, 1);
    updateCombat(state, 200);

    expect(state.enemies[0].health).toBe(10);
    expect(state.enemies[1].health).toBe(14);
    expect(state.enemies[2].health).toBe(20);
  });

  it("연쇄 반경 140px 밖의 적에게는 피해를 주지 않는다", () => {
    const state = createInitialRunState();
    state.player.position = { x: 100, y: 100 };
    state.player.combat.chainTargets = 1;
    state.player.combat.chainDamageMultiplier = 0.6;
    state.enemies = [enemy("source", 200, 100, 20), enemy("outside", 350, 100, 20)];

    updateCombat(state, 1);
    updateCombat(state, 200);

    expect(state.enemies[0].health).toBe(10);
    expect(state.enemies[1].health).toBe(20);
  });

  it("연쇄로 맞은 적은 같은 관통 투사체에 직접 피해를 다시 받지 않는다", () => {
    const state = createInitialRunState();
    state.player.position = { x: 100, y: 100 };
    state.player.combat.projectilePierces = 1;
    state.player.combat.chainTargets = 1;
    state.player.combat.chainDamageMultiplier = 0.6;
    state.enemies = [enemy("source", 200, 100, 30), enemy("chained", 250, 100, 30)];

    updateCombat(state, 1);
    updateCombat(state, 200);

    expect(state.enemies[0].health).toBe(20);
    expect(state.enemies[1].health).toBe(24);
    expect(state.projectiles[0].hitEnemyIds).toEqual(["source", "chained"]);
  });

  it("플레이어 투사체의 수명이 끝나면 제거한다", () => {
    const state = createInitialRunState();
    state.projectiles = [playerProjectile({ remainingLifetimeMs: 10 })];

    updateCombat(state, 10);

    expect(state.projectiles).toEqual([]);
  });

  it("플레이어 투사체는 TTL 이후 이동 경로의 적을 맞히지 않는다", () => {
    const state = createInitialRunState();
    state.player.attackCooldownMs = 1_000;
    state.enemies = [enemy("after-ttl", 150, 100, 20)];
    state.projectiles = [
      playerProjectile({
        position: { x: 100, y: 100 },
        velocity: { x: 1_000, y: 0 },
        remainingLifetimeMs: 10,
      }),
    ];

    updateCombat(state, 100);

    expect(state.enemies[0].health).toBe(20);
    expect(state.projectiles).toEqual([]);
  });

  it("플레이어 투사체가 화면을 벗어나면 제거한다", () => {
    const state = createInitialRunState();
    state.projectiles = [
      playerProjectile({ position: { x: 1_270, y: 360 }, velocity: { x: 200, y: 0 } }),
    ];

    updateCombat(state, 100);

    expect(state.projectiles).toEqual([]);
  });

  it("does not mutate combat state for a non-running or non-positive delta", () => {
    const paused = createInitialRunState();
    paused.status = "paused";
    paused.enemies = [enemy("target", 700, 360)];
    const pausedBefore = structuredClone(paused);
    const zero = createInitialRunState();
    zero.enemies = [enemy("target", 700, 360)];
    const zeroBefore = structuredClone(zero);

    updateCombat(paused, 1);
    updateCombat(zero, 0);

    expect(paused).toEqual(pausedBefore);
    expect(zero).toEqual(zeroBefore);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, 10_001])(
    "유효하지 않은 전투 delta %s는 전체 상태를 바꾸지 않는다",
    (deltaMs) => {
      const state = createInitialRunState();
      state.projectiles = [playerProjectile()];
      const before = structuredClone(state);

      updateCombat(state, deltaMs);

      expect(state).toEqual(before);
    },
  );
});
