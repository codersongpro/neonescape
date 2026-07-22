import type { RunState, StarterWeaponId } from "../core/types";
import { STARTER_WEAPON_DEFINITIONS, isStarterWeaponId } from "../data/starterWeapons";
import type { SaveData } from "./SaveSystem";

export function purchaseStarterWeapon(saveData: SaveData, id: unknown): boolean {
  if (!isStarterWeaponId(id)) return false;

  const definition = STARTER_WEAPON_DEFINITIONS[id];
  if (saveData.ownedStarterWeaponIds.includes(id) || saveData.parts < definition.cost) {
    return false;
  }

  saveData.parts -= definition.cost;
  saveData.ownedStarterWeaponIds.push(id);
  saveData.equippedStarterWeaponId = id;
  return true;
}

export function equipStarterWeapon(saveData: SaveData, id: unknown): boolean {
  if (!isStarterWeaponId(id)) return false;
  if (!saveData.ownedStarterWeaponIds.includes(id)) return false;

  saveData.equippedStarterWeaponId = id;
  return true;
}

export function applyStarterWeaponStats(state: RunState, id: StarterWeaponId): void {
  const definition = STARTER_WEAPON_DEFINITIONS[id];
  state.player.combat.attackDamage *= definition.attackDamageMultiplier;
  state.player.combat.attackIntervalMs *= definition.attackIntervalMultiplier;
}
