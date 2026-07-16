import { describe, expect, it } from "vitest";
import { createInitialRunState } from "../core/state";
import type { RunResult } from "../core/types";
import {
  calculateResearchReward,
  getExtractionBonus,
  MAX_EXTRACTION_DELTA_MS,
  updateExtraction,
} from "./ExtractionSystem";

describe("getExtractionBonus", () => {
  it.each([
    [210_000, 0],
    [215_000, 0.1],
    [235_000, 0.5],
    [239_999, 0.5],
  ])("%i ms의 보너스는 %f다", (elapsedMs, expected) => {
    expect(getExtractionBonus(elapsedMs)).toBe(expected);
  });
});

describe("updateExtraction", () => {
  it("210000ms 경계에서 탈출구 개방 이벤트를 정확히 한 번만 발생시킨다", () => {
    const state = createInitialRunState();
    state.elapsedMs = 209_999;

    const firstEvents = updateExtraction(state, 1);
    const secondEvents = updateExtraction(state, 1);

    expect(state.extraction.isOpen).toBe(true);
    expect(firstEvents).toEqual([{ type: "extraction-opened" }]);
    expect(secondEvents).toEqual([]);
  });

  it("탈출구 반경 56 안에 연속 1000ms 머물면 4분 전에 승리한다", () => {
    const state = createInitialRunState();
    state.elapsedMs = 210_000;
    state.player.position = { ...state.extraction.position };
    state.researchData = 17;
    state.defeatedEnemies = 9;

    const openingEvents = updateExtraction(state, 500);
    state.elapsedMs += 500;
    const winningEvents = updateExtraction(state, 500);

    expect(openingEvents).toEqual([{ type: "extraction-opened" }]);
    expect(state.status).toBe("won");
    expect(winningEvents).toEqual([
      {
        type: "run-ended",
        result: {
          status: "won",
          elapsedMs: 211_000,
          defeatedEnemies: 9,
          researchData: 17,
        },
      },
    ]);
  });

  it("탈출구 밖으로 나가면 누적 체류 시간을 0으로 되돌린다", () => {
    const state = createInitialRunState();
    state.elapsedMs = 211_000;
    state.extraction.isOpen = true;
    state.extraction.dwellMs = 750;
    state.player.position = { x: state.extraction.position.x + 57, y: state.extraction.position.y };

    const events = updateExtraction(state, 100);

    expect(events).toEqual([]);
    expect(state.extraction.dwellMs).toBe(0);
    expect(state.status).toBe("running");
  });

  it("승리 시간이 마감 전이면 큰 delta가 마감을 지나도 승리를 유지한다", () => {
    const state = createInitialRunState();
    state.elapsedMs = 239_000;
    state.extraction.isOpen = true;
    state.extraction.dwellMs = 999;
    state.player.position = { ...state.extraction.position };

    const events = updateExtraction(state, 2_000);

    expect(state.status).toBe("won");
    expect(events).toEqual([
      {
        type: "run-ended",
        result: {
          status: "won",
          elapsedMs: 239_001,
          defeatedEnemies: 0,
          researchData: 0,
        },
      },
    ]);
  });

  it("240000ms까지 승리하지 못하면 패배 이벤트를 한 번만 발생시킨다", () => {
    const state = createInitialRunState();
    state.elapsedMs = 239_999;
    state.extraction.isOpen = true;
    state.researchData = 13;
    state.defeatedEnemies = 4;

    const firstEvents = updateExtraction(state, 1);
    const secondEvents = updateExtraction(state, 1);

    expect(state.status).toBe("lost");
    expect(firstEvents).toEqual([
      {
        type: "run-ended",
        result: {
          status: "lost",
          elapsedMs: 240_000,
          defeatedEnemies: 4,
          researchData: 13,
        },
      },
    ]);
    expect(secondEvents).toEqual([]);
  });

  it("이미 종료된 판과 유효하지 않은 delta에서는 상태를 바꾸지 않는다", () => {
    const won = createInitialRunState();
    won.status = "won";
    const wonBefore = structuredClone(won);
    const invalid = createInitialRunState();
    const invalidBefore = structuredClone(invalid);

    expect(updateExtraction(won, 16.67)).toEqual([]);
    expect(updateExtraction(invalid, Number.NaN)).toEqual([]);
    expect(updateExtraction(invalid, MAX_EXTRACTION_DELTA_MS + 1)).toEqual([]);
    expect(won).toEqual(wonBefore);
    expect(invalid).toEqual(invalidBefore);
  });
});

describe("calculateResearchReward", () => {
  const wonResult: RunResult = {
    status: "won",
    elapsedMs: 215_000,
    defeatedEnemies: 0,
    researchData: 0,
  };

  it("패배는 원시 연구 데이터의 절반을 버림 처리한다", () => {
    const state = createInitialRunState();
    state.researchData = 19;

    expect(calculateResearchReward(state, { ...wonResult, status: "lost" })).toBe(9);
  });

  it("승리는 원시 연구 데이터에 탈출 보너스를 더한 뒤 버림 처리한다", () => {
    const state = createInitialRunState();
    state.researchData = 19;

    expect(calculateResearchReward(state, wonResult)).toBe(20);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -1])(
    "원시 연구 데이터 %s는 안전하게 0으로 처리한다",
    (researchData) => {
      const state = createInitialRunState();
      state.researchData = researchData;

      expect(calculateResearchReward(state, wonResult)).toBe(0);
    },
  );
});
