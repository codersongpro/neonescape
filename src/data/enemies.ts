import type { EnemyType } from "../core/types";

export interface EnemyDefinition {
  health: number;
  speed: number;
  damage: number;
  researchValue: number;
}

export const ENEMY_DEFINITIONS: Record<EnemyType, EnemyDefinition> = {
  chaser: { health: 30, speed: 82, damage: 8, researchValue: 1 },
  dasher: { health: 42, speed: 72, damage: 12, researchValue: 1 },
  shooter: { health: 28, speed: 64, damage: 7, researchValue: 1 },
  elite: { health: 180, speed: 56, damage: 16, researchValue: 5 },
  "ground-boss": { health: 600, speed: 48, damage: 20, researchValue: 20 },
  "flight-boss": { health: 600, speed: 70, damage: 18, researchValue: 20 },
};
