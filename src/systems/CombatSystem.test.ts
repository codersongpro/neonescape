import { describe, expect, it } from "vitest";
import { createInitialRunState } from "../core/state";
import type { EnemyState } from "../core/types";
import { updateCombat } from "./CombatSystem";

function enemy(id: string, x: number, y: number, health = 100): EnemyState {
  return { id, type: "chaser", position: { x, y }, velocity: { x: 0, y: 0 }, health };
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
    updateCombat(state, 649);
    expect(state.nextProjectileId).toBe(1);

    updateCombat(state, 1);
    expect(state.nextProjectileId).toBe(2);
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
});
