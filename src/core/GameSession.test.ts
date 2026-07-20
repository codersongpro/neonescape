import { describe, expect, it } from "vitest";
import { GameSession, FIXED_STEP_MS } from "./GameSession";
import type { ActionState, RunState } from "./types";
import type { SaveData } from "../systems/SaveSystem";

const NO_ACTIONS: ActionState = {
  move: { x: 0, y: 0 },
  dashPressed: false,
  pausePressed: false,
  upgradeChoice: null,
};

function createSaveData(): SaveData {
  return {
    schemaVersion: 1,
    researchData: 0,
    unlockedUpgradeIds: ["overcharge", "rapid-fire", "dash-drive", "pickup-field", "bio-repair"],
    bestSurvivalMs: 0,
    bestDefeatedEnemies: 0,
    settings: { volume: 0.7, muted: false, screenShake: true },
  };
}

function getMutableState(session: GameSession): RunState {
  return session.getState() as RunState;
}

function stepTicks(session: GameSession, count: number): readonly ReturnType<GameSession["step"]>[] {
  return Array.from({ length: count }, () => session.step(FIXED_STEP_MS, NO_ACTIONS));
}

describe("GameSession", () => {
  it("고정 틱 하나를 처리하면 전투 시간이 정확히 1000/60ms 진행된다", () => {
    const session = new GameSession(createSaveData(), { next: () => 0 });

    session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(session.getState().elapsedMs).toBe(FIXED_STEP_MS);
  });

  it("1초 실시간 입력에서는 최대 다섯 틱만 처리하고 초과 누적 시간을 버린다", () => {
    const session = new GameSession(createSaveData(), { next: () => 0 });

    session.step(1_000, NO_ACTIONS);
    session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(session.getState().elapsedMs).toBeCloseTo(FIXED_STEP_MS * 6);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1])(
    "비정상 실시간 입력 %s는 누적 시간과 상태를 바꾸지 않는다",
    (realDeltaMs) => {
      const session = new GameSession(createSaveData(), { next: () => 0 });
      const before = structuredClone(session.getState());

      expect(session.step(realDeltaMs, NO_ACTIONS)).toEqual([]);
      expect(session.getState()).toEqual(before);
    },
  );

  it("일시정지 입력은 틱 시작 전에 처리되어 그 호출의 전투 시간을 진행시키지 않는다", () => {
    const session = new GameSession(createSaveData(), { next: () => 0 });

    session.step(FIXED_STEP_MS, { ...NO_ACTIONS, pausePressed: true });

    expect(session.getState().status).toBe("paused");
    expect(session.getState().elapsedMs).toBe(0);
  });

  it("60Hz 스폰은 누적 프로필을 사용해 1초에 적 한 마리만 생성한다", () => {
    const session = new GameSession(createSaveData(), { next: () => 0 });

    stepTicks(session, 60);

    expect(session.getState().enemies).toHaveLength(1);
    expect(session.getState().enemies[0]?.id).toBe("enemy-0");
  });

  it("경험치 레벨업은 해금 후보 세 장을 만들고 선택 후 전투를 재개한다", () => {
    const session = new GameSession(createSaveData(), { next: () => 0 });
    const state = getMutableState(session);
    state.player.experience = 9;
    state.pickups.push({
      id: "level-up",
      position: { ...state.player.position },
      experienceValue: 1,
      collected: false,
    });

    const levelUpEvents = session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(levelUpEvents).toEqual([{ type: "level-up", level: 2 }]);
    expect(session.getState().status).toBe("choosing-upgrade");
    expect(session.getState().upgradeChoices).toEqual(["overcharge", "rapid-fire", "dash-drive"]);
    expect(session.selectUpgrade(2)).toEqual([{ type: "upgrade-applied", upgradeId: "dash-drive" }]);
    expect(session.getState().status).toBe("running");
    expect(session.getState().upgradeChoices).toEqual([]);
  });

  it("강화 선택 입력은 고정 틱 진행 전에 처리한다", () => {
    const session = new GameSession(createSaveData(), { next: () => 0 });
    const state = getMutableState(session);
    state.status = "choosing-upgrade";
    state.elapsedMs = 15;
    state.upgradeChoices = ["dash-drive"];

    const events = session.step(FIXED_STEP_MS, { ...NO_ACTIONS, upgradeChoice: 0 });

    expect(events).toEqual([{ type: "upgrade-applied", upgradeId: "dash-drive" }]);
    expect(session.getState().status).toBe("running");
    expect(session.getState().elapsedMs).toBe(15);
  });

  it.each([null, 1] as const)("잘못된 강화 선택 입력 %s은 상태를 유지한다", (upgradeChoice) => {
    const session = new GameSession(createSaveData(), { next: () => 0 });
    const state = getMutableState(session);
    state.status = "choosing-upgrade";
    state.elapsedMs = 15;
    state.upgradeChoices = ["dash-drive"];
    const before = structuredClone(session.getState());

    expect(session.step(FIXED_STEP_MS, { ...NO_ACTIONS, upgradeChoice })).toEqual([]);
    expect(session.getState()).toEqual(before);
  });

  it("210초 개방 후 1초 체류하면 승리 이벤트를 한 번만 반환한다", () => {
    const session = new GameSession(createSaveData(), { next: () => 0 });
    const state = getMutableState(session);
    state.elapsedMs = 210_000;
    state.player.position = { ...state.extraction.position };

    const events = stepTicks(session, 60).flat();

    expect(session.getState().status).toBe("won");
    expect(events.filter((event) => event.type === "extraction-opened")).toHaveLength(1);
    expect(events.filter((event) => event.type === "run-ended")).toEqual([
      expect.objectContaining({ type: "run-ended", result: expect.objectContaining({ status: "won" }) }),
    ]);
    expect(session.step(FIXED_STEP_MS, NO_ACTIONS)).toEqual([]);
  });

  it("체력이 0이면 현재 틱 종료 시각으로 패배 이벤트를 한 번만 반환한다", () => {
    const session = new GameSession(createSaveData(), { next: () => 0 });
    getMutableState(session).player.health = 0;

    const firstEvents = session.step(FIXED_STEP_MS, NO_ACTIONS);
    const secondEvents = session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(firstEvents).toContainEqual({
      type: "run-ended",
      result: { status: "lost", elapsedMs: FIXED_STEP_MS, defeatedEnemies: 0, researchData: 0 },
    });
    expect(secondEvents).toEqual([]);
    expect(session.getState().status).toBe("lost");
  });

  it("240초 마감과 강화 선택 상태에서는 시간이 진행되지 않는다", () => {
    const session = new GameSession(createSaveData(), { next: () => 0 });
    const state = getMutableState(session);
    state.elapsedMs = 240_000 - FIXED_STEP_MS;
    state.extraction.isOpen = true;

    expect(session.step(FIXED_STEP_MS, NO_ACTIONS)).toContainEqual(
      expect.objectContaining({ type: "run-ended", result: expect.objectContaining({ status: "lost", elapsedMs: 240_000 }) }),
    );

    const choosingSession = new GameSession(createSaveData(), { next: () => 0 });
    const choosingState = getMutableState(choosingSession);
    choosingState.status = "choosing-upgrade";
    choosingState.elapsedMs = 15;

    choosingSession.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(choosingSession.getState().elapsedMs).toBe(15);
  });

  it("마감 직전 레벨업은 강화 선택으로 240초 패배를 회피하지 못한다", () => {
    const session = new GameSession(createSaveData(), { next: () => 0 });
    const state = getMutableState(session);
    state.elapsedMs = 240_000 - FIXED_STEP_MS;
    state.player.experience = 9;
    state.pickups.push({
      id: "deadline-level-up",
      position: { ...state.player.position },
      experienceValue: 1,
      collected: false,
    });

    const events = session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(events.map((event) => event.type)).toEqual(["level-up", "run-ended"]);
    expect(session.getState().status).toBe("lost");
    expect(session.getState().elapsedMs).toBe(240_000);
  });

  it("bio-repair 선택은 회복 후 전투를 재개하고 잘못된 선택은 무시한다", () => {
    const saveData = createSaveData();
    saveData.unlockedUpgradeIds = ["bio-repair"];
    const session = new GameSession(saveData, { next: () => 0 });
    const state = getMutableState(session);
    state.player.health = 80;
    state.player.experience = 9;
    state.pickups.push({
      id: "bio-repair-level-up",
      position: { ...state.player.position },
      experienceValue: 1,
      collected: false,
    });

    session.step(FIXED_STEP_MS, NO_ACTIONS);
    const beforeInvalidChoice = structuredClone(session.getState());

    expect(session.selectUpgrade(1)).toEqual([]);
    expect(session.getState()).toEqual(beforeInvalidChoice);
    expect(session.selectUpgrade(0)).toEqual([{ type: "upgrade-applied", upgradeId: "bio-repair" }]);
    expect(session.getState().player.health).toBe(95);
    expect(session.getState().status).toBe("running");
  });

  it("getState의 중첩 상태는 타입 수준에서 읽기 전용이다", () => {
    const state = new GameSession(createSaveData(), { next: () => 0 }).getState();

    if (false) {
      // @ts-expect-error 외부 소비자는 중첩 플레이어 상태를 수정할 수 없다.
      state.player.health = 0;
    }

    expect(state.player.health).toBe(100);
  });

  it("pause, resume, restart는 허용된 상태만 전환하고 새 실행 상태를 만든다", () => {
    const session = new GameSession(createSaveData(), { next: () => 0 });

    session.pause();
    session.step(FIXED_STEP_MS, NO_ACTIONS);
    expect(session.getState().elapsedMs).toBe(0);
    expect(session.getState().status).toBe("paused");

    session.resume();
    session.step(FIXED_STEP_MS, NO_ACTIONS);
    expect(session.getState().elapsedMs).toBe(FIXED_STEP_MS);

    session.restart();
    expect(session.getState().status).toBe("running");
    expect(session.getState().elapsedMs).toBe(0);
    expect(session.getState().enemies).toEqual([]);
  });

  it("최신 저장 데이터로 재시작하면 새로 해금한 강화만 후보에 반영한다", () => {
    const session = new GameSession(createSaveData(), { next: () => 0 });
    const updatedSave = createSaveData();
    updatedSave.unlockedUpgradeIds = ["chain-lightning"];

    session.restart(updatedSave);
    const state = getMutableState(session);
    state.player.experience = 9;
    state.pickups.push({
      id: "unlocked-level-up",
      position: { ...state.player.position },
      experienceValue: 1,
      collected: false,
    });
    session.step(FIXED_STEP_MS, NO_ACTIONS);

    expect(session.getState().upgradeChoices).toEqual(["chain-lightning"]);
  });
});
