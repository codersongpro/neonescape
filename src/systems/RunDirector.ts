import { GAME_CONFIG } from "../core/config";
import type { EnemyState, EnemyType, RandomSource, RunState } from "../core/types";
import { ENEMY_DEFINITIONS } from "../data/enemies";

const ARENA_PADDING = 24;
const MAX_ENEMIES = 80;

export interface SpawnProfile {
  allowedTypes: EnemyType[];
  spawnBudget: number;
  escapePressure: boolean;
}

export function getSpawnProfile(elapsedMs: number): SpawnProfile {
  if (elapsedMs < 40_000) {
    return { allowedTypes: ["chaser"], spawnBudget: 1, escapePressure: false };
  }
  if (elapsedMs < 90_000) {
    return { allowedTypes: ["chaser", "dasher"], spawnBudget: 2, escapePressure: false };
  }
  if (elapsedMs < 150_000) {
    return { allowedTypes: ["chaser", "dasher", "shooter"], spawnBudget: 3, escapePressure: false };
  }
  if (elapsedMs < GAME_CONFIG.extractionOpenMs) {
    return { allowedTypes: ["chaser", "dasher", "shooter", "elite"], spawnBudget: 4, escapePressure: false };
  }
  return { allowedTypes: ["chaser", "dasher", "shooter", "elite"], spawnBudget: 5, escapePressure: true };
}

export function spawnEnemies(state: RunState, profile: SpawnProfile, random: RandomSource): void {
  if (state.status !== "running") return;
  const count = Math.min(profile.spawnBudget, MAX_ENEMIES - state.enemies.length);
  for (let index = 0; index < count; index += 1) {
    const type = profile.allowedTypes[Math.min(profile.allowedTypes.length - 1, Math.floor(random.next() * profile.allowedTypes.length))];
    if (type === undefined) return;
    state.enemies.push(createEnemy(state, type, random));
  }
}

function createEnemy(state: RunState, type: EnemyType, random: RandomSource): EnemyState {
  const edge = Math.min(3, Math.floor(random.next() * 4));
  const horizontal = ARENA_PADDING + random.next() * (GAME_CONFIG.logicalWidth - ARENA_PADDING * 2);
  const vertical = ARENA_PADDING + random.next() * (GAME_CONFIG.logicalHeight - ARENA_PADDING * 2);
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
  };
}
