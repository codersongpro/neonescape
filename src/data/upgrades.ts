import type { UpgradeId } from "../core/types";

export type UpgradeEffect =
  | { kind: "attack-damage"; multiplier: number }
  | { kind: "attack-interval"; multiplier: number }
  | { kind: "chain-lightning"; targets: number; damageMultiplier: number }
  | { kind: "projectile-pierce"; count: number }
  | { kind: "dash-cooldown"; multiplier: number }
  | { kind: "pickup-radius"; multiplier: number }
  | { kind: "shield-recharge"; durationMs: number }
  | { kind: "heal"; amount: number };

export interface UpgradeDefinition {
  id: UpgradeId;
  name: string;
  description: string;
  maxStacks: number | null;
  effect: UpgradeEffect;
}

export const UPGRADE_DEFINITIONS: Record<UpgradeId, UpgradeDefinition> = {
  overcharge: {
    id: "overcharge",
    name: "공격력 강화",
    description: "공격력이 20% 올라갑니다.",
    maxStacks: 5,
    effect: { kind: "attack-damage", multiplier: 1.2 },
  },
  "rapid-fire": {
    id: "rapid-fire",
    name: "공격 속도",
    description: "공격 속도가 12% 빨라집니다.",
    maxStacks: 5,
    effect: { kind: "attack-interval", multiplier: 0.88 },
  },
  "chain-lightning": {
    id: "chain-lightning",
    name: "연쇄 공격",
    description: "공격이 주변 적 1명에게 이어집니다.",
    maxStacks: 3,
    effect: { kind: "chain-lightning", targets: 1, damageMultiplier: 0.6 },
  },
  "piercing-core": {
    id: "piercing-core",
    name: "관통탄",
    description: "탄환이 적 1명을 더 뚫고 지나갑니다.",
    maxStacks: 3,
    effect: { kind: "projectile-pierce", count: 1 },
  },
  "dash-drive": {
    id: "dash-drive",
    name: "부스트 충전",
    description: "부스트를 15% 더 자주 쓸 수 있습니다.",
    maxStacks: 4,
    effect: { kind: "dash-cooldown", multiplier: 0.85 },
  },
  "pickup-field": {
    id: "pickup-field",
    name: "아이템 자석",
    description: "아이템을 줍는 범위가 30% 넓어집니다.",
    maxStacks: 3,
    effect: { kind: "pickup-radius", multiplier: 1.3 },
  },
  "shield-generator": {
    id: "shield-generator",
    name: "보호막",
    description: "20초마다 피해를 한 번 막아 줍니다.",
    maxStacks: 3,
    effect: { kind: "shield-recharge", durationMs: 20_000 },
  },
  "bio-repair": {
    id: "bio-repair",
    name: "체력 회복",
    description: "고르면 체력을 15 회복합니다.",
    maxStacks: null,
    effect: { kind: "heal", amount: 15 },
  },
};
