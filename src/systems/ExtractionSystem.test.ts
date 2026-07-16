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

  it("탈출구 중심에서 정확히 반경 56인 위치도 내부로 포함한다", () => {
    const state = createInitialRunState();
    state.elapsedMs = 215_000;
    state.extraction.isOpen = true;
    state.extraction.dwellMs = 999;
    state.player.position = {
      x: state.extraction.position.x + 56,
      y: state.extraction.position.y,
    };

    const events = updateExtraction(state, 1);

    expect(state.status).toBe("won");
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe("run-ended");
  });

  it("탈출구가 열린 호출에서 승리하면 개방 이벤트를 종료 이벤트보다 먼저 반환한다", () => {
    const state = createInitialRunState();
    state.elapsedMs = 210_000;
    state.player.position = { ...state.extraction.position };

    const events = updateExtraction(state, 1_000);

    expect(events.map((event) => event.type)).toEqual(["extraction-opened", "run-ended"]);
    expect(state.status).toBe("won");
  });

  it("승리 시간이 마감 전이면 큰 delta가 마감을 지나도 승리를 유지한다", () => {
    const state = createInitialRunState();
    state.elapsedMs = 239_000;
    state.extraction.isOpen = true;
    state.extraction.dwellMs = 999;
    state.player.position = { ...state.extraction.position };

    const events = updateExtraction(state, 2_000);

    expect(state.status).toBe("won");
    expect(state.elapsedMs).toBe(239_001);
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

  it("240000ms에 체류가 완성되면 승리가 아니라 패배한다", () => {
    const state = createInitialRunState();
    state.elapsedMs = 239_999;
    state.extraction.isOpen = true;
    state.extraction.dwellMs = 999;
    state.player.position = { ...state.extraction.position };

    const events = updateExtraction(state, 1);

    expect(state.status).toBe("lost");
    expect(state.elapsedMs).toBe(240_000);
    expect(events).toEqual([
      {
        type: "run-ended",
        result: {
          status: "lost",
          elapsedMs: 240_000,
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
    expect(state.elapsedMs).toBe(240_000);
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

  it("이미 패배한 판은 이벤트와 상태를 다시 변경하지 않는다", () => {
    const state = createInitialRunState();
    state.status = "lost";
    state.elapsedMs = 240_000;
    const before = structuredClone(state);

    expect(updateExtraction(state, 16.67)).toEqual([]);
    expect(state).toEqual(before);
  });
});

describe("calculateResearchReward", () => {
  const wonResult: RunResult = {
    status: "won",
    elapsedMs: 215_000,
    defeatedEnemies: 0,
    researchData: 19,
  };

  it("패배는 종료 결과 연구 데이터의 절반을 버림 처리한다", () => {
    expect(calculateResearchReward({ ...wonResult, status: "lost" })).toBe(9);
  });

  it("승리는 종료 결과 연구 데이터에 탈출 보너스를 더한 뒤 버림 처리한다", () => {
    expect(calculateResearchReward(wonResult)).toBe(20);
  });

  it("run-ended 이벤트 스냅샷만으로 상태 변경과 무관하게 보상을 계산한다", () => {
    const state = createInitialRunState();
    state.researchData = 19;
    state.elapsedMs = 215_000;
    state.extraction.isOpen = true;
    state.extraction.dwellMs = 999;
    state.player.position = { ...state.extraction.position };

    const event = updateExtraction(state, 1).find((current) => current.type === "run-ended");
    expect(event?.type).toBe("run-ended");
    if (!event || event.type !== "run-ended") throw new Error("판 종료 이벤트가 필요합니다.");

    state.researchData = 999;

    expect(calculateResearchReward(event.result)).toBe(20);
  });

  it.each([
    19.5,
    -1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
    Number.MAX_VALUE,
  ])(
    "종료 결과 연구 데이터 %s는 안전하지 않으면 0으로 처리한다",
    (researchData) => {
      expect(calculateResearchReward({ ...wonResult, researchData })).toBe(0);
    },
  );

  it("MAX_SAFE_INTEGER 연구 데이터는 패배 보상 계산에서 허용한다", () => {
    expect(
      calculateResearchReward({
        ...wonResult,
        status: "lost",
        researchData: Number.MAX_SAFE_INTEGER,
      }),
    ).toBe(Math.floor(Number.MAX_SAFE_INTEGER * 0.5));
  });

  it("보너스 적용 결과가 안전 정수를 넘으면 0으로 처리한다", () => {
    expect(
      calculateResearchReward({
        ...wonResult,
        elapsedMs: 235_000,
        researchData: Number.MAX_SAFE_INTEGER,
      }),
    ).toBe(0);
  });
});
