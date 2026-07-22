import { describe, expect, it } from "vitest";
import { createInitialRunState } from "../core/state";
import { endRun } from "./RunResultSystem";

describe("endRun", () => {
  it("현재 스테이지와 전체 시간과 처치 수를 복사한 패배 이벤트를 한 번만 만든다", () => {
    const state = createInitialRunState();
    state.stage.number = 4;
    state.runElapsedMs = 12_345;
    state.defeatedEnemies = 17;
    state.researchData = 99;

    const firstEvents = endRun(state);

    expect(firstEvents).toEqual([
      {
        type: "run-ended",
        result: {
          status: "lost",
          stageNumber: 4,
          elapsedMs: 12_345,
          defeatedEnemies: 17,
          earnedParts: 99,
        },
      },
    ]);
    expect(state.status).toBe("lost");

    state.stage.number = 5;
    state.runElapsedMs = 99_999;
    state.defeatedEnemies = 100;

    expect(firstEvents[0]).toEqual({
      type: "run-ended",
      result: {
        status: "lost",
        stageNumber: 4,
        elapsedMs: 12_345,
        defeatedEnemies: 17,
        earnedParts: 99,
      },
    });
    expect(endRun(state)).toEqual([]);
  });
  it("floors fixed-tick elapsed time to a non-negative safe integer", () => {
    const state = createInitialRunState();
    state.runElapsedMs = 12_345.67;

    const [event] = endRun(state);

    expect(event).toEqual({
      type: "run-ended",
      result: expect.objectContaining({ elapsedMs: 12_345 }),
    });
  });

  it.each([
    [37.9, 37],
    [-1, 0],
    [Number.POSITIVE_INFINITY, 0],
    [Number.MAX_VALUE, Number.MAX_SAFE_INTEGER],
  ])("normalizes earned parts %s to a non-negative safe integer", (researchData, earnedParts) => {
    const state = createInitialRunState();
    state.researchData = researchData;

    const [event] = endRun(state);

    expect(event).toEqual({
      type: "run-ended",
      result: expect.objectContaining({ earnedParts }),
    });
  });
});
