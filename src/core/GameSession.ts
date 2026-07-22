import { GAME_CONFIG } from "./config";
import { createInitialRunState } from "./state";
import type {
  ActionState,
  DeepReadonly,
  RandomSource,
  RunState,
  SessionEvent,
  UpgradeId,
} from "./types";
import { updateCombat } from "../systems/CombatSystem";
import { updateEnemies } from "../systems/EnemySystem";
import { updatePickups } from "../systems/PickupSystem";
import { applyUpgrade, buildUpgradeChoices } from "../systems/ProgressionSystem";
import { updatePlayer } from "../systems/PlayerSystem";
import { endRun } from "../systems/RunResultSystem";
import { getSpawnProfile, updateEnemySpawning } from "../systems/RunDirector";
import type { SaveData } from "../systems/SaveSystem";
import { applyStarterWeaponStats } from "../systems/StarterWeaponSystem";
import {
  completeDefeatedBoss,
  getStageDefinition,
  spawnStageBoss,
  updateStageClock,
} from "../systems/StageSystem";

export const FIXED_STEP_MS = 1_000 / 60;

export class GameSession {
  private accumulatedMs = 0;
  private pendingBossDefeatId: string | null = null;
  private readonly random: RandomSource;
  private unlockedUpgradeIds: UpgradeId[] = [];
  private equippedStarterWeaponId: SaveData["equippedStarterWeaponId"] = null;
  private state!: RunState;

  public constructor(saveData: SaveData, random: RandomSource) {
    this.random = random;
    this.resetRun(saveData);
  }

  public step(realDeltaMs: number, actions: ActionState): readonly SessionEvent[] {
    if (!Number.isFinite(realDeltaMs) || realDeltaMs <= 0) return [];
    if (actions.pausePressed) this.pause();
    if (this.state.status === "choosing-upgrade") {
      return actions.upgradeChoice === null ? [] : this.selectUpgrade(actions.upgradeChoice);
    }
    if (this.state.status !== "running") return [];

    this.accumulatedMs += realDeltaMs;
    let processedTicks = 0;

    const events: SessionEvent[] = [];
    while (this.accumulatedMs + Number.EPSILON >= FIXED_STEP_MS && processedTicks < 5) {
      this.accumulatedMs -= FIXED_STEP_MS;
      events.push(...this.runFixedTick(actions));
      processedTicks += 1;

      if (this.state.status !== "running") {
        this.accumulatedMs = 0;
        break;
      }
    }

    if (processedTicks === 5) {
      this.accumulatedMs = 0;
    }

    return events;
  }

  public getState(): DeepReadonly<RunState> {
    return this.state;
  }

  public pause(): void {
    if (this.state.status !== "running") return;

    this.state.status = "paused";
    this.accumulatedMs = 0;
  }

  public resume(): void {
    if (this.state.status !== "paused") return;

    this.state.status = "running";
  }

  public restart(
    saveData?: Pick<SaveData, "unlockedUpgradeIds" | "equippedStarterWeaponId">,
  ): void {
    this.resetRun(saveData ?? {
      unlockedUpgradeIds: this.unlockedUpgradeIds,
      equippedStarterWeaponId: this.equippedStarterWeaponId,
    });
  }

  private resetRun(
    saveData: Pick<SaveData, "unlockedUpgradeIds" | "equippedStarterWeaponId">,
  ): void {
    this.unlockedUpgradeIds = [...saveData.unlockedUpgradeIds];
    this.equippedStarterWeaponId = saveData.equippedStarterWeaponId;
    this.state = createInitialRunState();
    if (this.equippedStarterWeaponId !== null) {
      applyStarterWeaponStats(this.state, this.equippedStarterWeaponId);
    }
    this.accumulatedMs = 0;
    this.pendingBossDefeatId = null;
  }

  public selectUpgrade(index: number): readonly SessionEvent[] {
    if (!Number.isInteger(index) || this.state.status !== "choosing-upgrade") return [];

    const upgradeId = this.state.upgradeChoices[index];
    if (upgradeId === undefined) return [];

    if (!applyUpgrade(this.state, upgradeId)) return [];

    this.state.upgradeChoices = [];
    const events: SessionEvent[] = [{ type: "upgrade-applied", upgradeId }];
    events.push(...this.completePendingBossDefeat());
    return events;
  }

  public advanceStage(): readonly SessionEvent[] {
    if (this.state.status !== "shopping") return [];

    const definition = getStageDefinition(this.state.stage.number + 1);
    this.state.stage = {
      number: definition.stageNumber,
      mode: definition.mode,
      phase: "survive",
      elapsedMs: 0,
      backgroundKey: definition.backgroundKey,
      bossId: null,
    };
    this.state.status = "running";
    this.state.spawnAccumulatorMs = 0;
    this.state.player.position = {
      x: GAME_CONFIG.logicalWidth / 2,
      y: GAME_CONFIG.logicalHeight / 2,
    };
    this.state.player.lastMove = { x: 1, y: 0 };
    this.state.enemies = [];
    this.state.projectiles = [];
    this.state.pickups = [];
    this.accumulatedMs = 0;
    this.pendingBossDefeatId = null;

    return [{
      type: "stage-started",
      stageNumber: definition.stageNumber,
      mode: definition.mode,
    }];
  }

  private runFixedTick(actions: ActionState): SessionEvent[] {
    const events: SessionEvent[] = [];
    const bossIdAtTickStart = this.state.stage.bossId;

    events.push(...updatePlayer(this.state, actions, FIXED_STEP_MS));
    updateEnemySpawning(
      this.state,
      getSpawnProfile(this.state.stage.elapsedMs, this.state.stage.number),
      FIXED_STEP_MS,
      this.random,
    );
    events.push(...updateEnemies(this.state, FIXED_STEP_MS));
    events.push(...updateCombat(this.state, FIXED_STEP_MS));

    const pickupEvents = updatePickups(this.state);
    events.push(...pickupEvents);
    if (pickupEvents.some((event) => event.type === "level-up")) {
      this.state.upgradeChoices = buildUpgradeChoices(
        this.state,
        this.unlockedUpgradeIds,
        this.random,
      );
    }

    const bossDefeatEvent = pickupEvents.find(
      (event) =>
        event.type === "enemy-defeated" && event.enemyId === bossIdAtTickStart,
    );
    if (bossDefeatEvent?.type === "enemy-defeated") {
      this.pendingBossDefeatId = bossDefeatEvent.enemyId;
      events.push(...this.completePendingBossDefeat());
    }

    if (updateStageClock(this.state, FIXED_STEP_MS, true)) {
      events.push(...spawnStageBoss(this.state, true));
    }

    this.state.runElapsedMs += FIXED_STEP_MS;
    if (this.state.player.health <= 0) {
      events.push(...endRun(this.state));
    }

    return events;
  }

  private completePendingBossDefeat(): SessionEvent[] {
    const pendingBossDefeatId = this.pendingBossDefeatId;
    if (pendingBossDefeatId === null) return [];

    if (this.state.stage.bossId !== pendingBossDefeatId) {
      this.pendingBossDefeatId = null;
      return [];
    }

    const events = completeDefeatedBoss(this.state);
    if (events.some((event) => event.type === "boss-defeated")) {
      this.pendingBossDefeatId = null;
    }
    return events;
  }
}
