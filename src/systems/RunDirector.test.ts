import { describe, expect, it } from "vitest";
import { createInitialRunState } from "../core/state";
import { getSpawnProfile, spawnEnemies } from "./RunDirector";

describe("getSpawnProfile", () => {
  it.each([
    [0, ["chaser"], 1, false],
    [39_999, ["chaser"], 1, false],
    [40_000, ["chaser", "dasher"], 2, false],
    [90_000, ["chaser", "dasher", "shooter"], 3, false],
    [150_000, ["chaser", "dasher", "shooter", "elite"], 4, false],
    [210_000, ["chaser", "dasher", "shooter", "elite"], 5, true],
    [240_000, ["chaser", "dasher", "shooter", "elite"], 5, true],
  ])("returns the expected profile at %i ms", (elapsedMs, allowedTypes, spawnBudget, escapePressure) => {
    expect(getSpawnProfile(elapsedMs)).toEqual({ allowedTypes, spawnBudget, escapePressure });
  });
});

describe("spawnEnemies", () => {
  it("uses injected randomness, spawns at an arena edge, and never exceeds 80 enemies", () => {
    const state = createInitialRunState();
    const profile = getSpawnProfile(210_000);
    const random = { next: () => 0 };

    spawnEnemies(state, profile, random);

    expect(state.enemies).toHaveLength(profile.spawnBudget);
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
});
