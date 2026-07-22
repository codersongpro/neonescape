import type { DeepReadonly, RunResult, RunState, SessionEvent, UpgradeId } from "../core/types";
import { UPGRADE_DEFINITIONS } from "../data/upgrades";
import {
  LOCKED_UPGRADE_COSTS,
  type SaveData,
  type SaveWriteResult,
} from "../systems/SaveSystem";

export interface UnlockCardViewModel {
  id: UpgradeId;
  name: string;
  description: string;
  cost: number;
  unlocked: boolean;
  canUnlock: boolean;
}

export interface StartViewModel {
  researchData: number;
  unlockCards: readonly UnlockCardViewModel[];
}

export interface ResultViewModel {
  result: RunResult;
}

export interface MenuViewPort {
  showStart(model: StartViewModel): void;
  showGameplay(): void;
  showUpgrade(choices: readonly UpgradeId[]): void;
  showPause(): void;
  showStageShop(): void;
  showResult(model: ResultViewModel): void;
  showSaveWarning(message: string): void;
}

export interface MenuActions {
  start(saveData: SaveData): void;
  resume(): void;
  restart(saveData: SaveData): void;
  quit(): void;
  selectUpgrade(index: number): readonly SessionEvent[];
  advanceStage(): readonly SessionEvent[];
  getState(): DeepReadonly<RunState>;
}

export type MenuCommand =
  | { type: "start" }
  | { type: "resume" }
  | { type: "restart" }
  | { type: "quit" }
  | { type: "select-upgrade"; index: number }
  | { type: "continue-stage" }
  | { type: "unlock"; upgradeId: UpgradeId };

export interface MenuControllerOptions {
  view: MenuViewPort;
  actions: MenuActions;
  saveData: SaveData;
  persist(saveData: SaveData): SaveWriteResult;
}

type MenuViewKey = "start" | "gameplay" | "upgrade" | "pause" | "stage-shop" | "result";

export class MenuController {
  private readonly view: MenuViewPort;
  private readonly actions: MenuActions;
  private readonly persist: (saveData: SaveData) => SaveWriteResult;
  private saveData: SaveData;
  private runStarted = false;
  private runEndedHandled = false;
  private lastResult?: ResultViewModel;
  private currentView?: MenuViewKey;

  constructor(options: MenuControllerOptions) {
    this.view = options.view;
    this.actions = options.actions;
    this.persist = options.persist;
    this.saveData = cloneSave(options.saveData);
    this.showStart();
  }

  handle(event: MenuCommand | SessionEvent): void {
    switch (event.type) {
      case "start":
        this.beginRun("start");
        return;
      case "resume":
        this.actions.resume();
        this.showGameplay();
        return;
      case "restart":
        this.beginRun("restart");
        return;
      case "quit":
        this.actions.quit();
        this.runStarted = false;
        this.runEndedHandled = false;
        this.lastResult = undefined;
        this.showStart();
        return;
      case "select-upgrade":
        this.actions.selectUpgrade(event.index).forEach((sessionEvent) => this.handle(sessionEvent));
        return;
      case "continue-stage":
        this.actions.advanceStage().forEach((sessionEvent) => this.handle(sessionEvent));
        return;
      case "unlock":
        this.unlockUpgrade(event.upgradeId);
        return;
      case "level-up":
        this.showUpgrade(this.actions.getState().upgradeChoices);
        return;
      case "upgrade-applied":
      case "stage-started":
        this.showGameplay();
        return;
      case "shop-opened":
        this.showStageShop();
        return;
      case "run-ended":
        this.handleRunEnded(event.result);
        return;
      case "save-warning":
        this.view.showSaveWarning(event.message);
        return;
      case "player-hit":
      case "enemy-defeated":
      case "boss-spawned":
      case "boss-defeated":
        return;
    }
  }

  sync(state: DeepReadonly<RunState>): void {
    const nextView = this.getViewKey(state);
    if (nextView === this.currentView) return;

    switch (nextView) {
      case "start":
        this.showStart();
        return;
      case "gameplay":
        this.showGameplay();
        return;
      case "upgrade":
        this.showUpgrade(state.upgradeChoices);
        return;
      case "pause":
        this.showPause();
        return;
      case "stage-shop":
        this.showStageShop();
        return;
      case "result":
        if (this.lastResult !== undefined) this.showResult(this.lastResult);
        return;
    }
  }

  getSaveData(): SaveData {
    return cloneSave(this.saveData);
  }

  private beginRun(command: "start" | "restart"): void {
    this.runStarted = true;
    this.runEndedHandled = false;
    this.lastResult = undefined;
    const saveData = cloneSave(this.saveData);
    if (command === "start") this.actions.start(saveData);
    else this.actions.restart(saveData);
    this.showGameplay();
  }

  private handleRunEnded(result: RunResult): void {
    if (this.runEndedHandled) return;
    this.runEndedHandled = true;

    this.saveData.bestSurvivalMs = Math.max(this.saveData.bestSurvivalMs, result.elapsedMs);
    this.saveData.bestDefeatedEnemies = Math.max(
      this.saveData.bestDefeatedEnemies,
      result.defeatedEnemies,
    );
    this.lastResult = { result };
    this.showResult(this.lastResult);
    this.handleSaveResult(this.persist(cloneSave(this.saveData)));
  }

  private unlockUpgrade(upgradeId: UpgradeId): void {
    const cost = LOCKED_UPGRADE_COSTS[upgradeId];
    if (
      cost === undefined ||
      this.saveData.unlockedUpgradeIds.includes(upgradeId) ||
      this.saveData.parts < cost
    ) {
      return;
    }

    this.saveData.parts -= cost;
    this.saveData.unlockedUpgradeIds.push(upgradeId);
    const saveResult = this.persist(cloneSave(this.saveData));
    this.showStart();
    this.handleSaveResult(saveResult);
  }

  private handleSaveResult(result: SaveWriteResult): void {
    if (!result.ok) this.handle(result.event);
  }

  private getViewKey(state: DeepReadonly<RunState>): MenuViewKey {
    if (!this.runStarted) return "start";
    if (state.status === "running") return "gameplay";
    if (state.status === "choosing-upgrade") return "upgrade";
    if (state.status === "shopping") return "stage-shop";
    if (state.status === "paused") return "pause";
    return "result";
  }

  private showStart(): void {
    this.currentView = "start";
    this.view.showStart(this.buildStartViewModel());
  }

  private showGameplay(): void {
    this.currentView = "gameplay";
    this.view.showGameplay();
  }

  private showUpgrade(choices: readonly UpgradeId[]): void {
    this.currentView = "upgrade";
    this.view.showUpgrade(choices);
  }

  private showPause(): void {
    this.currentView = "pause";
    this.view.showPause();
  }

  private showStageShop(): void {
    this.currentView = "stage-shop";
    this.view.showStageShop();
  }

  private showResult(model: ResultViewModel): void {
    this.currentView = "result";
    this.view.showResult(model);
  }

  private buildStartViewModel(): StartViewModel {
    const unlockCards = (Object.entries(LOCKED_UPGRADE_COSTS) as [UpgradeId, number][]).map(
      ([id, cost]) => ({
        id,
        name: UPGRADE_DEFINITIONS[id].name,
        description: UPGRADE_DEFINITIONS[id].description,
        cost,
        unlocked: this.saveData.unlockedUpgradeIds.includes(id),
        canUnlock:
          !this.saveData.unlockedUpgradeIds.includes(id) && this.saveData.parts >= cost,
      }),
    );

    return {
      researchData: this.saveData.parts,
      unlockCards,
    };
  }
}

function cloneSave(saveData: SaveData): SaveData {
  return {
    schemaVersion: saveData.schemaVersion,
    parts: saveData.parts,
    unlockedUpgradeIds: [...saveData.unlockedUpgradeIds],
    ownedStarterWeaponIds: [...saveData.ownedStarterWeaponIds],
    equippedStarterWeaponId: saveData.equippedStarterWeaponId,
    bestSurvivalMs: saveData.bestSurvivalMs,
    bestDefeatedEnemies: saveData.bestDefeatedEnemies,
    settings: { ...saveData.settings },
  };
}
