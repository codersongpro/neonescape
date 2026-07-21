import { describe, expect, it } from "vitest";
import { createInitialRunState } from "../core/state";
import { buildHudViewModel } from "./hudModel";

describe("buildHudViewModel", () => {
  it("builds the first survive-stage label and remaining time", () => {
    const state = createInitialRunState();

    expect(buildHudViewModel(state)).toEqual(expect.objectContaining({
      stage: "스테이지 1",
      objective: "2:00",
    }));
  });

  it("builds the boss name, health text, and clamped health ratio", () => {
    const state = createInitialRunState();
    state.stage.phase = "boss";
    state.stage.bossId = "boss-1";
    state.enemies = [{
      id: "boss-1",
      type: "ground-boss",
      position: { x: 0, y: 0 },
      velocity: { x: 0, y: 0 },
      health: 150,
      maxHealth: 200,
    }];

    expect(buildHudViewModel(state).boss).toEqual({
      name: "지상 보스",
      health: "150 / 200",
      ratio: 0.75,
    });
  });

  it("does not throw while a boss object is temporarily unavailable", () => {
    const state = createInitialRunState();
    state.stage.phase = "boss";
    state.stage.bossId = "boss-loading";

    expect(() => buildHudViewModel(state)).not.toThrow();
  });
});
