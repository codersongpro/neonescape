import { GAME_CONFIG } from "../core/config";
import type {
  StageDefinition,
  StageDifficulty,
  RunState,
} from "../core/types";

const STAGE_ROTATION = [
  { mode: "ground", backgroundKey: "lab-floor" },
  { mode: "flight", backgroundKey: "neon-sky" },
  { mode: "ground", backgroundKey: "rain-alley" },
  { mode: "flight", backgroundKey: "asteroid-field" },
  { mode: "ground", backgroundKey: "robot-factory" },
  { mode: "flight", backgroundKey: "enemy-fleet" },
] as const;

export function getStageDefinition(stageNumber: number): StageDefinition {
  const safeStage = toStageNumber(stageNumber);
  const definition = STAGE_ROTATION[(safeStage - 1) % STAGE_ROTATION.length];

  return {
    stageNumber: safeStage,
    mode: definition.mode,
    backgroundKey: definition.backgroundKey,
    cycle: Math.floor((safeStage - 1) / STAGE_ROTATION.length),
  };
}

export function getDifficulty(stageNumber: number): StageDifficulty {
  const safeStage = toStageNumber(stageNumber);
  const offset = safeStage - 1;

  return {
    enemyHealthMultiplier: 1 + 0.18 * offset,
    enemyDamageMultiplier: 1 + 0.12 * offset,
    spawnBudgetMultiplier: Math.min(4, 1 + 0.1 * offset),
    bossHealth: 600 * (1 + 0.35 * offset),
  };
}

export function updateStageClock(state: RunState, deltaMs: number): boolean {
  if (
    state.status !== "running" ||
    state.stage.phase !== "survive" ||
    !Number.isFinite(deltaMs) ||
    deltaMs <= 0
  ) {
    return false;
  }

  state.stage.elapsedMs = Math.min(
    GAME_CONFIG.stageDurationMs,
    state.stage.elapsedMs + deltaMs,
  );

  if (state.stage.elapsedMs < GAME_CONFIG.stageDurationMs) {
    return false;
  }

  state.stage.phase = "boss";
  return true;
}

function toStageNumber(stageNumber: number): number {
  return Number.isSafeInteger(stageNumber) && stageNumber >= 1
    ? stageNumber
    : 1;
}
