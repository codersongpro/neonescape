import { GAME_CONFIG } from "../core/config";
import type { EnemyState, EnemyType, RandomSource, RunState } from "../core/types";
import { ENEMY_DEFINITIONS } from "../data/enemies";

const ARENA_PADDING = 24;
const MAX_ENEMIES = 80;
export const MAX_SPAWN_DELTA_MS = 10_000;

export interface SpawnProfile {
  allowedTypes: EnemyType[];
  spawnsPerSecond: number;
  escapePressure: boolean;
}

export function getSpawnProfile(elapsedMs: number): SpawnProfile {
  if (elapsedMs < 40_000) {
    return { allowedTypes: ["chaser"], spawnsPerSecond: 1, escapePressure: false };
  }
  if (elapsedMs < 90_000) {
    return { allowedTypes: ["chaser", "dasher"], spawnsPerSecond: 2, escapePressure: false };
  }
  if (elapsedMs < 150_000) {
    return { allowedTypes: ["chaser", "dasher", "shooter"], spawnsPerSecond: 3, escapePressure: false };
  }
  if (elapsedMs < GAME_CONFIG.extractionOpenMs) {
    return { allowedTypes: ["chaser", "dasher", "shooter", "elite"], spawnsPerSecond: 4, escapePressure: false };
  }
  return { allowedTypes: ["chaser", "dasher", "shooter", "elite"], spawnsPerSecond: 5, escapePressure: true };
}

/**
 * @deprecated 테스트와 즉시 배치에만 사용합니다. 게임 루프는 `updateEnemySpawning`만 호출해야 합니다.
 */
export function spawnEnemies(state: RunState, profile: SpawnProfile, random: RandomSource): void {
  if (state.status !== "running") return;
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
  const count = Math.min(requestedCount, MAX_ENEMIES - state.enemies.length);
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

function createEnemy(state: RunState, type: EnemyType, random: RandomSource): EnemyState {
  const edge = Math.floor(nextUnitRandom(random) * 4);
  const horizontal =
    ARENA_PADDING + nextUnitRandom(random) * (GAME_CONFIG.logicalWidth - ARENA_PADDING * 2);
  const vertical =
    ARENA_PADDING + nextUnitRandom(random) * (GAME_CONFIG.logicalHeight - ARENA_PADDING * 2);
  const definition = ENEMY_DEFINITIONS[type];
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
    health: definition.health,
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
