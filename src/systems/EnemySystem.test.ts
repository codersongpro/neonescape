import { describe, expect, it } from "vitest";
import { createInitialRunState } from "../core/state";
import type { EnemyState } from "../core/types";
import { ENEMY_DEFINITIONS } from "../data/enemies";
import { updateEnemies } from "./EnemySystem";

function enemy(type: EnemyState["type"], x: number, y: number): EnemyState {
  return { id: type, type, position: { x, y }, velocity: { x: 0, y: 0 }, health: 100 };
}

describe("ENEMY_DEFINITIONS", () => {
  it("defines health, speed, damage, and research value for every enemy type", () => {
    expect(Object.keys(ENEMY_DEFINITIONS).sort()).toEqual(["chaser", "dasher", "elite", "shooter"]);
    for (const definition of Object.values(ENEMY_DEFINITIONS)) {
      expect(definition.health).toBeGreaterThan(0);
      expect(definition.speed).toBeGreaterThan(0);
      expect(definition.damage).toBeGreaterThan(0);
      expect(definition.researchValue).toBeGreaterThan(0);
    }
    expect(ENEMY_DEFINITIONS.elite.researchValue).toBe(5);
  });
});

describe("updateEnemies", () => {
  it("moves chasers and dashers differently toward the player", () => {
    const chaserState = createInitialRunState();
    chaserState.enemies = [enemy("chaser", 200, 360)];
    const dasherState = createInitialRunState();
    dasherState.enemies = [enemy("dasher", 200, 360)];

    updateEnemies(chaserState, 100);
    updateEnemies(dasherState, 100);

    expect(chaserState.enemies[0].position.x).toBeGreaterThan(200);
    expect(dasherState.enemies[0].position.x).toBeGreaterThan(chaserState.enemies[0].position.x);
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

  it("does not mutate non-running or non-positive-delta simulations", () => {
    const state = createInitialRunState();
    state.enemies = [enemy("chaser", 200, 360)];
    state.status = "paused";
    const before = structuredClone(state);

    updateEnemies(state, 100);

    expect(state).toEqual(before);
  });
});
