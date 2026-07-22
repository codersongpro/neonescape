import type { StarterWeaponId } from "../core/types";

export interface StarterWeaponDefinition {
  id: StarterWeaponId;
  name: string;
  summary: string;
  cost: number;
  attackDamageMultiplier: number;
  attackIntervalMultiplier: number;
}

export const STARTER_WEAPON_IDS: readonly StarterWeaponId[] = [
  "basic-laser",
  "rapid-gun",
  "wave-cannon",
];

export const STARTER_WEAPON_DEFINITIONS: Readonly<
  Record<StarterWeaponId, StarterWeaponDefinition>
> = {
  "basic-laser": {
    id: "basic-laser",
    name: "기본 레이저",
    summary: "공격력과 연사 속도가 고른 무기",
    cost: 100,
    attackDamageMultiplier: 1,
    attackIntervalMultiplier: 1,
  },
  "rapid-gun": {
    id: "rapid-gun",
    name: "연사총",
    summary: "공격력은 낮지만 빠르게 쏘는 무기",
    cost: 100,
    attackDamageMultiplier: 0.75,
    attackIntervalMultiplier: 0.65,
  },
  "wave-cannon": {
    id: "wave-cannon",
    name: "파동포",
    summary: "느리지만 한 발이 강한 무기",
    cost: 100,
    attackDamageMultiplier: 1.6,
    attackIntervalMultiplier: 1.5,
  },
};

export function isStarterWeaponId(value: unknown): value is StarterWeaponId {
  return typeof value === "string" && (STARTER_WEAPON_IDS as readonly string[]).includes(value);
}
