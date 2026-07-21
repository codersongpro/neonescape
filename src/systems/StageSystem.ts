import { GAME_CONFIG } from "../core/config";
import type {
  EnemyState,
  SessionEvent,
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

export function updateStageClock(
  state: RunState,
  deltaMs: number,
  tickStartedRunning = state.status === "running",
): boolean {
  if (
    !tickStartedRunning ||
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

export function spawnStageBoss(
  state: RunState,
  tickStartedRunning = state.status === "running",
): SessionEvent[] {
  if (
    !tickStartedRunning ||
    state.stage.phase !== "boss" ||
    state.stage.bossId !== null
  ) {
    return [];
  }

  const id = `boss-${state.nextEnemyId}`;
  const type = state.stage.mode === "ground" ? "ground-boss" : "flight-boss";
  const maxHealth = getDifficulty(state.stage.number).bossHealth;
  const boss: EnemyState = {
    id,
    type,
    position: { x: 640, y: 96 },
    velocity: { x: 0, y: 0 },
    health: maxHealth,
    maxHealth,
    attackCooldownMs: 0,
    ...(type === "flight-boss" ? { flightDirection: 1 as const } : {}),
  };

  state.nextEnemyId += 1;
  state.stage.bossId = id;
  state.enemies.push(boss);
  return [{ type: "boss-spawned", enemyId: id, mode: state.stage.mode }];
}

export function completeDefeatedBoss(state: RunState): SessionEvent[] {
  const defeatedBossId = state.stage.bossId;
  if (
    state.status !== "running" ||
    state.stage.phase !== "boss" ||
    defeatedBossId === null
  ) {
    return [];
  }

  const remainingBoss = state.enemies.find((enemy) => enemy.id === defeatedBossId);
  if (remainingBoss !== undefined && !(remainingBoss.health <= 0)) return [];

  state.enemies = [];
  state.projectiles = state.projectiles.filter((projectile) => projectile.type !== "enemy");
  state.stage.bossId = null;
  state.status = "shopping";

  return [
    { type: "boss-defeated", enemyId: defeatedBossId, mode: state.stage.mode },
    { type: "shop-opened" },
  ];
}

function toStageNumber(stageNumber: number): number {
  return Number.isSafeInteger(stageNumber) && stageNumber >= 1
    ? stageNumber
    : 1;
}
