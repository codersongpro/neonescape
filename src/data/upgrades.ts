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
    name: "과충전 탄환",
    description: "공격력이 20% 증가합니다.",
    maxStacks: 5,
    effect: { kind: "attack-damage", multiplier: 1.2 },
  },
  "rapid-fire": {
    id: "rapid-fire",
    name: "고속 방전",
    description: "공격 주기가 12% 감소합니다.",
    maxStacks: 5,
    effect: { kind: "attack-interval", multiplier: 0.88 },
  },
  "chain-lightning": {
    id: "chain-lightning",
    name: "연쇄 방전",
    description: "공격이 주변 적 1명에게 60% 피해로 전이됩니다.",
    maxStacks: 3,
    effect: { kind: "chain-lightning", targets: 1, damageMultiplier: 0.6 },
  },
  "piercing-core": {
    id: "piercing-core",
    name: "관통 코어",
    description: "탄환이 적 1명을 추가 관통합니다.",
    maxStacks: 3,
    effect: { kind: "projectile-pierce", count: 1 },
  },
  "dash-drive": {
    id: "dash-drive",
    name: "긴급 추진기",
    description: "부스트 재사용 대기시간이 15% 감소합니다.",
    maxStacks: 4,
    effect: { kind: "dash-cooldown", multiplier: 0.85 },
  },
  "pickup-field": {
    id: "pickup-field",
    name: "자기장 회수기",
    description: "에너지 회수 반경이 30% 증가합니다.",
    maxStacks: 3,
    effect: { kind: "pickup-radius", multiplier: 1.3 },
  },
  "shield-generator": {
    id: "shield-generator",
    name: "보호막 발생기",
    description: "20초마다 피해 1회를 방어합니다.",
    maxStacks: 3,
    effect: { kind: "shield-recharge", durationMs: 20_000 },
  },
  "bio-repair": {
    id: "bio-repair",
    name: "생체 복구",
    description: "선택 시 체력을 15 회복합니다.",
    maxStacks: null,
    effect: { kind: "heal", amount: 15 },
  },
};
