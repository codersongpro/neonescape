import { GAME_CONFIG } from "./config";
import type { RunState, UpgradeId } from "./types";

const UPGRADE_IDS: readonly UpgradeId[] = [
  "overcharge",
  "rapid-fire",
  "chain-lightning",
  "piercing-core",
  "dash-drive",
  "pickup-field",
  "shield-generator",
  "bio-repair",
];

function createUpgradeStacks(): Record<UpgradeId, number> {
  return Object.fromEntries(UPGRADE_IDS.map((id) => [id, 0])) as Record<
    UpgradeId,
    number
  >;
}

export function createInitialRunState(): RunState {
  return {
    runElapsedMs: 0,
    spawnAccumulatorMs: 0,
    nextEnemyId: 0,
    nextProjectileId: 0,
    nextPickupId: 0,
    status: "running",
    stage: {
      number: 1,
      mode: "ground",
      phase: "survive",
      elapsedMs: 0,
      backgroundKey: "lab-floor",
      bossId: null,
    },
    upgradeChoices: [],
    player: {
      position: {
        x: GAME_CONFIG.logicalWidth / 2,
        y: GAME_CONFIG.logicalHeight / 2,
      },
      lastMove: { x: 1, y: 0 },
      health: GAME_CONFIG.maxHealth,
      experience: 0,
      level: 1,
      attackCooldownMs: 0,
      dashCooldownMs: 0,
      dashRemainingMs: 0,
      invulnerabilityMs: 0,
      shieldCooldownMs: 0,
      shieldCharges: 0,
      shieldMaxCharges: 0,
      upgradeStacks: createUpgradeStacks(),
      combat: {
        moveSpeed: GAME_CONFIG.moveSpeed,
        attackIntervalMs: GAME_CONFIG.attackIntervalMs,
        attackDamage: GAME_CONFIG.attackDamage,
        attackRange: GAME_CONFIG.attackRange,
        dashDurationMs: GAME_CONFIG.dashDurationMs,
        dashCooldownDurationMs: GAME_CONFIG.dashCooldownMs,
        pickupRadius: 56,
        chainTargets: 0,
        chainDamageMultiplier: 0,
        projectilePierces: 0,
        shieldRechargeDurationMs: 0,
      },
    },
    enemies: [],
    projectiles: [],
    pickups: [],
    researchData: 0,
    defeatedEnemies: 0,
  };
}
