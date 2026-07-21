import { GAME_CONFIG } from "../core/config";
import type { EnemyState, RandomSource, RegularEnemyType, RunState } from "../core/types";
import { ENEMY_DEFINITIONS } from "../data/enemies";
import { getDifficulty } from "./StageSystem";

const ARENA_PADDING = 24;
const MAX_ENEMIES = 80;
export const MAX_SPAWN_DELTA_MS = 10_000;

export interface SpawnProfile {
  allowedTypes: RegularEnemyType[];
  spawnsPerSecond: number;
  escapePressure: boolean;
}

export function getSpawnProfile(stageElapsedMs: number, stageNumber: number): SpawnProfile {
  const spawnBudgetMultiplier = getDifficulty(stageNumber).spawnBudgetMultiplier;

  if (stageElapsedMs < 30_000) {
    return {
      allowedTypes: ["chaser"],
      spawnsPerSecond: 1 * spawnBudgetMultiplier,
      escapePressure: false,
    };
  }
  if (stageElapsedMs < 60_000) {
    return {
      allowedTypes: ["chaser", "dasher"],
      spawnsPerSecond: 2 * spawnBudgetMultiplier,
      escapePressure: false,
    };
  }
  if (stageElapsedMs < 90_000) {
    return {
      allowedTypes: ["chaser", "dasher", "shooter"],
      spawnsPerSecond: 3 * spawnBudgetMultiplier,
      escapePressure: false,
    };
  }
  return {
    allowedTypes: ["chaser", "dasher", "shooter", "elite"],
    spawnsPerSecond: 4 * spawnBudgetMultiplier,
    escapePressure: false,
  };
}

/**
 * @deprecated 테스트와 즉시 배치에만 사용합니다. 게임 루프는 `updateEnemySpawning`만 호출해야 합니다.
 */
export function spawnEnemies(state: RunState, profile: SpawnProfile, random: RandomSource): void {
  if (state.status !== "running" || state.stage.phase !== "survive") return;
  spawnEnemyCount(state, profile, Math.floor(profile.spawnsPerSecond), random);
}

export function updateEnemySpawning(
  state: RunState,
  profile: SpawnProfile,
  deltaMs: number,
  random: RandomSource,
): void {
  if (
    state.status !== "running" ||
    state.stage.phase !== "survive" ||
    !Number.isFinite(deltaMs) ||
    deltaMs <= 0 ||
    deltaMs > MAX_SPAWN_DELTA_MS ||
    profile.spawnsPerSecond <= 0
  ) {
    return;
  }

  const spawnIntervalMs = 1_000 / profile.spawnsPerSecond;
  state.spawnAccumulatorMs += deltaMs;
  const dueCount = Math.floor((state.spawnAccumulatorMs + 1e-9) / spawnIntervalMs);
  if (dueCount <= 0) return;

  state.spawnAccumulatorMs = Math.max(0, state.spawnAccumulatorMs - dueCount * spawnIntervalMs);
  spawnEnemyCount(state, profile, dueCount, random);
}

function spawnEnemyCount(
  state: RunState,
  profile: SpawnProfile,
  requestedCount: number,
  random: RandomSource,
): void {
  const livingRegularEnemyCount = state.enemies.filter(
    (enemy) => enemy.health > 0 && enemy.type !== "ground-boss" && enemy.type !== "flight-boss",
  ).length;
  const count = Math.min(requestedCount, MAX_ENEMIES - livingRegularEnemyCount);
  for (let index = 0; index < count; index += 1) {
    const type =
      profile.allowedTypes[
        Math.min(
          profile.allowedTypes.length - 1,
          Math.floor(nextUnitRandom(random) * profile.allowedTypes.length),
        )
      ];
    if (type === undefined) return;
    state.enemies.push(createEnemy(state, type, random));
  }
}

function createEnemy(state: RunState, type: RegularEnemyType, random: RandomSource): EnemyState {
  const edge = Math.floor(nextUnitRandom(random) * 4);
  const horizontal =
    ARENA_PADDING + nextUnitRandom(random) * (GAME_CONFIG.logicalWidth - ARENA_PADDING * 2);
  const vertical =
    ARENA_PADDING + nextUnitRandom(random) * (GAME_CONFIG.logicalHeight - ARENA_PADDING * 2);
  const definition = ENEMY_DEFINITIONS[type];
  const maxHealth = definition.health * getDifficulty(state.stage.number).enemyHealthMultiplier;
  const position =
    edge === 0
      ? { x: ARENA_PADDING, y: vertical }
      : edge === 1
        ? { x: GAME_CONFIG.logicalWidth - ARENA_PADDING, y: vertical }
        : edge === 2
          ? { x: horizontal, y: ARENA_PADDING }
          : { x: horizontal, y: GAME_CONFIG.logicalHeight - ARENA_PADDING };
  const id = `enemy-${state.nextEnemyId}`;
  state.nextEnemyId += 1;

  return {
    id,
    type,
    position,
    velocity: { x: 0, y: 0 },
    health: maxHealth,
    maxHealth,
    attackCooldownMs: 0,
    dashCooldownMs: 0,
    ...(type === "dasher"
      ? {
          dashPhase: "telegraph" as const,
          dashPhaseRemainingMs: 300,
          dashDirection: { x: 0, y: 0 },
        }
      : {}),
  };
}

function nextUnitRandom(random: RandomSource): number {
  const value = random.next();
  if (!Number.isFinite(value)) return 0;
  return Math.min(1 - Number.EPSILON, Math.max(0, value));
}
