import { describe, expect, it, vi } from "vitest";
import { createInitialRunState } from "../core/state";
import type { DeepReadonly, RunResult, RunState, SessionEvent, UpgradeId } from "../core/types";
import { endRun } from "../systems/RunResultSystem";
import {
  DEFAULT_SAVE,
  LOCKED_UPGRADE_COSTS,
  SAVE_KEY,
  loadSave,
  type SaveData,
  type SaveWriteResult,
  type StorageLike,
  writeSave,
} from "../systems/SaveSystem";
import {
  MenuController,
  type MenuActions,
  type MenuViewPort,
  type ResultViewModel,
  type StartViewModel,
} from "./MenuController";

class FakeMenuView implements MenuViewPort {
  public gameplayCount = 0;
  public pauseCount = 0;
  public stageShopCount = 0;
  public readonly starts: StartViewModel[] = [];
  public readonly upgrades: UpgradeId[][] = [];
  public readonly results: ResultViewModel[] = [];
  public readonly warnings: string[] = [];

  showStart(model: StartViewModel): void {
    this.starts.push(model);
  }

  showGameplay(): void {
    this.gameplayCount += 1;
  }

  showUpgrade(choices: readonly UpgradeId[]): void {
    this.upgrades.push([...choices]);
  }

  showPause(): void {
    this.pauseCount += 1;
  }

  showStageShop(): void {
    this.stageShopCount += 1;
  }

  showResult(model: ResultViewModel): void {
    this.results.push(model);
  }

  showSaveWarning(message: string): void {
    this.warnings.push(message);
  }
}

function createSave(overrides: Partial<SaveData> = {}): SaveData {
  return {
    schemaVersion: DEFAULT_SAVE.schemaVersion,
    parts: DEFAULT_SAVE.parts,
    unlockedUpgradeIds: [...DEFAULT_SAVE.unlockedUpgradeIds],
    ownedStarterWeaponIds: [...DEFAULT_SAVE.ownedStarterWeaponIds],
    equippedStarterWeaponId: DEFAULT_SAVE.equippedStarterWeaponId,
    bestSurvivalMs: DEFAULT_SAVE.bestSurvivalMs,
    bestDefeatedEnemies: DEFAULT_SAVE.bestDefeatedEnemies,
    settings: { ...DEFAULT_SAVE.settings },
    ...overrides,
  };
}

class MemoryStorage implements StorageLike {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

function createHarness(options: {
  save?: SaveData;
  persist?: (save: SaveData) => SaveWriteResult;
  state?: RunState;
  selectEvents?: readonly SessionEvent[];
  advanceEvents?: readonly SessionEvent[];
} = {}) {
  const view = new FakeMenuView();
  const state = options.state ?? createInitialRunState();
  const advanceStage = vi.fn(() => options.advanceEvents ?? []);
  const actions: MenuActions = {
    start: vi.fn(),
    resume: vi.fn(),
    restart: vi.fn(),
    quit: vi.fn(),
    selectUpgrade: vi.fn(() => options.selectEvents ?? []),
    advanceStage,
    getState: vi.fn((): DeepReadonly<RunState> => state),
  };
  const persist = vi.fn(options.persist ?? (() => ({ ok: true } as const)));
  const controller = new MenuController({
    view,
    actions,
    saveData: options.save ?? createSave(),
    persist,
  });

  return { actions, advanceStage, controller, persist, state, view };
}

describe("MenuController", () => {
  it("시작할 때 부품과 기본 무기 저장 상태를 복제한다", () => {
    const { actions, controller } = createHarness({
      save: createSave({
        parts: 75,
        ownedStarterWeaponIds: ["rapid-gun"],
        equippedStarterWeaponId: "rapid-gun",
      }),
    });

    controller.handle({ type: "start" });

    expect(actions.start).toHaveBeenCalledWith(expect.objectContaining({
      parts: 75,
      ownedStarterWeaponIds: ["rapid-gun"],
      equippedStarterWeaponId: "rapid-gun",
    }));
  });

  it("시작 명령은 새 실행을 시작하고 플레이 화면을 표시한다", () => {
    const { actions, controller, view } = createHarness({
      save: createSave({
        ownedStarterWeaponIds: ["basic-laser"],
        equippedStarterWeaponId: "basic-laser",
      }),
    });

    controller.handle({ type: "start" });

    expect(actions.start).toHaveBeenCalledOnce();
    expect(view.gameplayCount).toBe(1);
  });

  it("레벨 상승은 강화 카드 3장을 표시하고 선택 후 전투 화면으로 돌아간다", () => {
    const state = createInitialRunState();
    state.status = "choosing-upgrade";
    state.upgradeChoices = ["overcharge", "rapid-fire", "dash-drive"];
    const { actions, controller, view } = createHarness({
      state,
      selectEvents: [{ type: "upgrade-applied", upgradeId: "rapid-fire" }],
    });

    controller.handle({ type: "level-up", level: 2 });
    controller.handle({ type: "select-upgrade", index: 1 });

    expect(view.upgrades).toEqual([["overcharge", "rapid-fire", "dash-drive"]]);
    expect(actions.selectUpgrade).toHaveBeenCalledWith(1);
    expect(view.gameplayCount).toBe(1);
  });

  it("일시정지 화면에서 계속하거나 기지로 복귀할 수 있다", () => {
    const state = createInitialRunState();
    state.status = "paused";
    const { actions, controller, view } = createHarness({
      state,
      save: createSave({
        ownedStarterWeaponIds: ["basic-laser"],
        equippedStarterWeaponId: "basic-laser",
      }),
    });

    controller.handle({ type: "start" });
    controller.sync(state);
    controller.handle({ type: "resume" });
    controller.handle({ type: "quit" });

    expect(view.pauseCount).toBe(1);
    expect(actions.resume).toHaveBeenCalledOnce();
    expect(actions.quit).toHaveBeenCalledOnce();
    expect(view.starts).toHaveLength(2);
  });

  it("shows the stage shop for shopping state and shop-opened events", () => {
    const state = createInitialRunState();
    state.status = "shopping";
    const { controller, view } = createHarness({
      state,
      save: createSave({
        ownedStarterWeaponIds: ["basic-laser"],
        equippedStarterWeaponId: "basic-laser",
      }),
    });

    controller.handle({ type: "start" });
    controller.sync(state);
    controller.handle({ type: "shop-opened" });

    expect(view.stageShopCount).toBe(2);
  });

  it("continues a stage exactly once and handles its returned event", () => {
    const { advanceStage, controller, view } = createHarness({
      advanceEvents: [{ type: "stage-started", stageNumber: 2, mode: "flight" }],
    });

    controller.handle({ type: "continue-stage" });

    expect(advanceStage).toHaveBeenCalledOnce();
    expect(view.gameplayCount).toBe(1);
  });

  it("preserves research data and records only result summary statistics", () => {
    const result: RunResult = {
      status: "lost",
      stageNumber: 3,
      elapsedMs: 220_000,
      defeatedEnemies: 27,
      earnedParts: 10,
    };
    const { actions, controller, persist, view } = createHarness({
      save: createSave({
        parts: Number.MAX_SAFE_INTEGER - 5,
        ownedStarterWeaponIds: ["basic-laser"],
        equippedStarterWeaponId: "basic-laser",
      }),
    });
    const event = { type: "run-ended", result } as const;

    controller.handle(event);
    controller.handle(event);
    controller.handle({ type: "restart" });

    expect(persist).toHaveBeenCalledOnce();
    expect(persist.mock.calls[0]?.[0]).toEqual(expect.objectContaining({
      parts: Number.MAX_SAFE_INTEGER,
      bestSurvivalMs: 220_000,
      bestDefeatedEnemies: 27,
    }));
    expect(view.results).toEqual([{ result }]);
    expect(actions.restart).toHaveBeenCalledOnce();
  });

  it("부품이 충분할 때만 카드를 해금하고 같은 카드를 다시 구매하지 않는다", () => {
    const { controller, persist, view } = createHarness({
      save: createSave({
        parts: 100,
        ownedStarterWeaponIds: ["basic-laser"],
        equippedStarterWeaponId: "basic-laser",
      }),
    });

    controller.handle({ type: "unlock", upgradeId: "chain-lightning" });
    controller.handle({ type: "unlock", upgradeId: "chain-lightning" });
    controller.handle({ type: "unlock", upgradeId: "piercing-core" });

    expect(persist).toHaveBeenCalledOnce();
    expect(persist.mock.calls[0]?.[0]).toEqual(expect.objectContaining({
      parts: 0,
      unlockedUpgradeIds: expect.arrayContaining(["chain-lightning"]),
    }));
    expect(view.starts.at(-1)).toEqual(expect.objectContaining({ parts: 0 }));
  });

  it.each(["unknown-upgrade", "__proto__", "constructor"])(
    "런타임으로 위조된 %s 해금 명령은 저장하거나 화면 상태를 바꾸지 않는다",
    (upgradeId) => {
      const { controller, persist, view } = createHarness({
        save: createSave({
          parts: 1_000,
          ownedStarterWeaponIds: ["basic-laser"],
          equippedStarterWeaponId: "basic-laser",
        }),
      });
      const beforeSave = controller.getSaveData();
      const beforeStart = view.starts.at(-1);
      const forgedCommand = JSON.parse(JSON.stringify({ type: "unlock", upgradeId }));

      controller.handle(forgedCommand);

      expect(persist).not.toHaveBeenCalled();
      expect(controller.getSaveData()).toEqual(beforeSave);
      expect(view.starts).toHaveLength(1);
      expect(view.starts.at(-1)).toEqual(beforeStart);
    },
  );

  it("저장 실패 경고가 표시돼도 재도전을 막지 않는다", () => {
    const { actions, controller, view } = createHarness({
      save: createSave({
        ownedStarterWeaponIds: ["basic-laser"],
        equippedStarterWeaponId: "basic-laser",
      }),
      persist: () => ({
        ok: false,
        event: { type: "save-warning", message: "저장 실패" },
      }),
    });

    controller.handle({
      type: "run-ended",
      result: {
        status: "lost",
        stageNumber: 1,
        elapsedMs: 30_000,
        defeatedEnemies: 3,
        earnedParts: 0,
      },
    });
    controller.handle({ type: "restart" });

    expect(view.warnings).toEqual(["저장 실패"]);
    expect(actions.restart).toHaveBeenCalledOnce();
  });

  it("persists a fixed-tick run result through writeSave and loadSave", () => {
    const storage = new MemoryStorage();
    const state = createInitialRunState();
    state.runElapsedMs = 12_345.67;
    const [event] = endRun(state);
    const { controller } = createHarness({
      persist: (save) => writeSave(storage, save),
    });

    controller.handle(event!);

    expect(JSON.parse(storage.getItem(SAVE_KEY)!)).toEqual(expect.objectContaining({
      bestSurvivalMs: 12_345,
    }));
    expect(loadSave(storage).bestSurvivalMs).toBe(12_345);
  });

  it("rejects start and skill unlock commands when no weapon is equipped", () => {
    const { actions, controller, persist, view } = createHarness({
      save: createSave({
        parts: 100,
        ownedStarterWeaponIds: [],
        equippedStarterWeaponId: null,
      }),
    });

    controller.handle({ type: "start" });
    controller.handle({ type: "unlock", upgradeId: "chain-lightning" });

    expect(actions.start).not.toHaveBeenCalled();
    expect(persist).not.toHaveBeenCalled();
    expect(controller.getSaveData()).toEqual(createSave({
      parts: 100,
      ownedStarterWeaponIds: [],
      equippedStarterWeaponId: null,
    }));
    expect(view.starts.at(-1)).toEqual(expect.objectContaining({
      parts: 100,
      canStart: false,
      weaponCards: expect.arrayContaining([
        expect.objectContaining({
          id: "basic-laser",
          owned: false,
          equipped: false,
          canBuy: true,
        }),
      ]),
      unlockCards: expect.arrayContaining([
        expect.objectContaining({ id: "chain-lightning", canUnlock: false }),
      ]),
    }));
  });

  it("purchases the first weapon, equips it, saves once, refreshes the start model, and starts", () => {
    const { actions, controller, persist, view } = createHarness({
      save: createSave({
        parts: 100,
        ownedStarterWeaponIds: [],
        equippedStarterWeaponId: null,
      }),
    });

    controller.handle({ type: "buy-starter-weapon", weaponId: "basic-laser" });

    expect(persist).toHaveBeenCalledOnce();
    expect(persist).toHaveBeenCalledWith(expect.objectContaining({
      parts: 0,
      ownedStarterWeaponIds: ["basic-laser"],
      equippedStarterWeaponId: "basic-laser",
    }));
    expect(controller.getSaveData()).toEqual(createSave({
      parts: 0,
      ownedStarterWeaponIds: ["basic-laser"],
      equippedStarterWeaponId: "basic-laser",
    }));
    expect(view.starts.at(-1)).toEqual(expect.objectContaining({
      parts: 0,
      canStart: true,
      weaponCards: expect.arrayContaining([
        expect.objectContaining({
          id: "basic-laser",
          name: expect.any(String),
          summary: expect.any(String),
          cost: 100,
          owned: true,
          equipped: true,
          canBuy: false,
        }),
      ]),
    }));

    controller.handle({ type: "start" });

    expect(actions.start).toHaveBeenCalledOnce();
    expect(view.gameplayCount).toBe(1);
  });

  it("equips an owned weapon without spending parts, saves once, and refreshes the start model", () => {
    const { controller, persist, view } = createHarness({
      save: createSave({
        parts: 80,
        ownedStarterWeaponIds: ["rapid-gun"],
        equippedStarterWeaponId: null,
      }),
    });

    controller.handle({ type: "equip-starter-weapon", weaponId: "rapid-gun" });

    expect(persist).toHaveBeenCalledOnce();
    expect(controller.getSaveData()).toEqual(createSave({
      parts: 80,
      ownedStarterWeaponIds: ["rapid-gun"],
      equippedStarterWeaponId: "rapid-gun",
    }));
    expect(view.starts.at(-1)).toEqual(expect.objectContaining({
      parts: 80,
      canStart: true,
      weaponCards: expect.arrayContaining([
        expect.objectContaining({ id: "rapid-gun", owned: true, equipped: true, canBuy: false }),
      ]),
    }));
  });

  it("does not save or change state after rejected weapon purchase and equip commands", () => {
    const { controller, persist, view } = createHarness({
      save: createSave({
        parts: 100,
        ownedStarterWeaponIds: ["basic-laser"],
        equippedStarterWeaponId: "basic-laser",
      }),
    });
    const before = controller.getSaveData();

    controller.handle({ type: "buy-starter-weapon", weaponId: "basic-laser" });
    controller.handle({ type: "equip-starter-weapon", weaponId: "rapid-gun" });

    expect(persist).not.toHaveBeenCalled();
    expect(controller.getSaveData()).toEqual(before);
    expect(view.starts).toHaveLength(1);
  });

  it("adds normal earned parts once and ignores a duplicate run-ended event", () => {
    const { controller, persist } = createHarness({ save: createSave({ parts: 20 }) });
    const event = {
      type: "run-ended",
      result: {
        status: "lost",
        stageNumber: 2,
        elapsedMs: 30_000,
        defeatedEnemies: 4,
        earnedParts: 17,
      },
    } as const;

    controller.handle(event);
    controller.handle(event);

    expect(persist).toHaveBeenCalledOnce();
    expect(persist).toHaveBeenCalledWith(expect.objectContaining({ parts: 37 }));
    expect(controller.getSaveData().parts).toBe(37);
  });

  it("builds start controls from parts, equipped weapons, and unlock state", () => {
    const chainLightningCost = LOCKED_UPGRADE_COSTS["chain-lightning"]!;
    const piercingCoreCost = LOCKED_UPGRADE_COSTS["piercing-core"]!;
    const { view: lowPartsView } = createHarness({
      save: createSave({
        parts: 99,
        ownedStarterWeaponIds: ["basic-laser"],
        equippedStarterWeaponId: "basic-laser",
      }),
    });
    const { view: equippedView } = createHarness({
      save: createSave({
        parts: chainLightningCost,
        ownedStarterWeaponIds: ["basic-laser"],
        equippedStarterWeaponId: "basic-laser",
      }),
    });
    const { view: unlockedView } = createHarness({
      save: createSave({
        parts: piercingCoreCost,
        ownedStarterWeaponIds: ["basic-laser"],
        equippedStarterWeaponId: "basic-laser",
        unlockedUpgradeIds: [...DEFAULT_SAVE.unlockedUpgradeIds, "chain-lightning"],
      }),
    });

    const lowPartsModel = lowPartsView.starts.at(-1)!;
    const equippedModel = equippedView.starts.at(-1)!;
    const unlockedModel = unlockedView.starts.at(-1)!;

    expect(lowPartsModel.weaponCards.find((card) => card.id === "rapid-gun")?.canBuy).toBe(false);
    expect(equippedModel.unlockCards.find((card) => card.id === "chain-lightning")?.canUnlock).toBe(true);
    expect(equippedModel.unlockCards.find((card) => card.id === "piercing-core")?.canUnlock).toBe(false);
    expect(unlockedModel.unlockCards.find((card) => card.id === "chain-lightning")?.canUnlock).toBe(false);
  });

  it("returns independent owned weapon and unlocked skill arrays", () => {
    const expected = createSave({
      ownedStarterWeaponIds: ["basic-laser"],
      equippedStarterWeaponId: "basic-laser",
      unlockedUpgradeIds: [...DEFAULT_SAVE.unlockedUpgradeIds, "chain-lightning"],
    });
    const { controller } = createHarness({ save: expected });
    const exposedSave = controller.getSaveData();

    exposedSave.ownedStarterWeaponIds.push("rapid-gun");
    exposedSave.unlockedUpgradeIds.push("piercing-core");

    expect(controller.getSaveData()).toEqual(expected);
  });
});
