import { GAME_CONFIG } from "../core/config";
import type { RandomSource, RunState, SessionEvent, UpgradeId } from "../core/types";
import { UPGRADE_DEFINITIONS } from "../data/upgrades";

export const EXPERIENCE_REQUIREMENTS = [10, 18, 28, 40, 55, 72] as const;

export function gainExperience(state: RunState, amount: number): SessionEvent[] {
  if (amount <= 0 || state.status !== "running") return [];

  state.player.experience += amount;
  const requiredExperience = getRequiredExperience(state.player.level);

  if (state.player.experience < requiredExperience) return [];

  state.player.experience -= requiredExperience;
  state.player.level += 1;
  state.status = "choosing-upgrade";

  return [{ type: "level-up", level: state.player.level }];
}

export function buildUpgradeChoices(
  state: RunState,
  unlockedIds: readonly UpgradeId[],
  random: RandomSource,
): UpgradeId[] {
  const candidates = Array.from(new Set(unlockedIds)).filter((id) => {
    const maxStacks = UPGRADE_DEFINITIONS[id].maxStacks;
    return maxStacks === null || state.player.upgradeStacks[id] < maxStacks;
  });
  const choices: UpgradeId[] = [];

  while (candidates.length > 0 && choices.length < 3) {
    const index = Math.min(
      candidates.length - 1,
      Math.floor(random.next() * candidates.length),
    );
    const [choice] = candidates.splice(Math.max(0, index), 1);
    if (choice !== undefined) choices.push(choice);
  }

  return choices;
}

export function applyUpgrade(state: RunState, id: UpgradeId): boolean {
  if (state.status !== "choosing-upgrade") return false;

  const definition = UPGRADE_DEFINITIONS[id];

  if (
    definition.maxStacks !== null &&
    state.player.upgradeStacks[id] >= definition.maxStacks
  ) {
    return false;
  }

  state.status = "running";

  switch (definition.effect.kind) {
    case "attack-damage":
      state.player.combat.attackDamage *= definition.effect.multiplier;
      break;
    case "attack-interval":
      state.player.combat.attackIntervalMs *= definition.effect.multiplier;
      break;
    case "chain-lightning":
      state.player.combat.chainTargets += definition.effect.targets;
      state.player.combat.chainDamageMultiplier = definition.effect.damageMultiplier;
      break;
    case "projectile-pierce":
      state.player.combat.projectilePierces += definition.effect.count;
      break;
    case "dash-cooldown":
      state.player.combat.dashCooldownDurationMs *= definition.effect.multiplier;
      break;
    case "pickup-radius":
      state.player.combat.pickupRadius *= definition.effect.multiplier;
      break;
    case "shield-recharge":
      state.player.combat.shieldRechargeDurationMs = definition.effect.durationMs;
      state.player.shieldCooldownMs = definition.effect.durationMs;
      state.player.shieldMaxCharges = Math.min(
        definition.maxStacks ?? state.player.shieldMaxCharges,
        state.player.shieldMaxCharges + 1,
      );
      state.player.shieldCharges = Math.min(
        state.player.shieldMaxCharges,
        state.player.shieldCharges + 1,
      );
      break;
    case "heal":
      state.player.health = Math.min(
        GAME_CONFIG.maxHealth,
        state.player.health + definition.effect.amount,
      );
      return true;
  }

  state.player.upgradeStacks[id] += 1;
  return true;
}

function getRequiredExperience(level: number): number {
  const clampedLevel = Math.max(1, level);
  return EXPERIENCE_REQUIREMENTS[
    Math.min(clampedLevel - 1, EXPERIENCE_REQUIREMENTS.length - 1)
  ];
}
