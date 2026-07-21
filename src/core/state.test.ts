import { describe, expect, it } from "vitest";
import { createInitialRunState } from "./state";

describe("createInitialRunState", () => {
  it("플레이어와 첫 생존 스테이지를 초기화한다", () => {
    const state = createInitialRunState();

    expect(state.runElapsedMs).toBe(0);
    expect(state.status).toBe("running");
    expect(state.stage).toEqual({
      number: 1,
      mode: "ground",
      phase: "survive",
      elapsedMs: 0,
      backgroundKey: "lab-floor",
      bossId: null,
    });
    expect(state.player.health).toBe(100);
    expect(state.player.position).toEqual({ x: 640, y: 360 });
    expect(state.enemies).toEqual([]);
    expect(state.projectiles).toEqual([]);
    expect(state).not.toHaveProperty("elapsedMs");
    expect(state).not.toHaveProperty("extraction");
  });

  it("호출마다 독립적인 상태 객체와 배열을 만든다", () => {
    const first = createInitialRunState();
    const second = createInitialRunState();

    expect(first).not.toBe(second);
    expect(first.player).not.toBe(second.player);
    expect(first.player.position).not.toBe(second.player.position);
    expect(first.stage).not.toBe(second.stage);
    expect(first.enemies).not.toBe(second.enemies);
    expect(first.projectiles).not.toBe(second.projectiles);
    expect(first.pickups).not.toBe(second.pickups);
  });
});
