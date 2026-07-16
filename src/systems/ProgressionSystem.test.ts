import { describe, expect, it } from "vitest";
import { createInitialRunState } from "../core/state";
import {
  applyUpgrade,
  buildUpgradeChoices,
  gainExperience,
} from "./ProgressionSystem";

describe("ProgressionSystem", () => {
  it("필요 경험치를 넘기면 초과분을 보존하고 강화 선택 상태로 전환한다", () => {
    const state = createInitialRunState();

    const events = gainExperience(state, 12);

    expect(state.player.level).toBe(2);
    expect(state.player.experience).toBe(2);
    expect(state.status).toBe("choosing-upgrade");
    expect(events).toEqual([{ type: "level-up", level: 2 }]);
  });

  it("해금된 강화에서 최대 세 개의 중복 없는 후보를 만든다", () => {
    const state = createInitialRunState();
    const random = { next: () => 0 };

    const choices = buildUpgradeChoices(
      state,
      ["overcharge", "rapid-fire", "dash-drive", "pickup-field", "bio-repair"],
      random,
    );

    expect(choices).toHaveLength(3);
    expect(new Set(choices).size).toBe(3);
  });

  it("최대 중첩 강화는 후보에서 제외하고 생체 복구는 다시 제시한다", () => {
    const state = createInitialRunState();
    state.player.upgradeStacks.overcharge = 5;
    const random = { next: () => 0 };

    const choices = buildUpgradeChoices(
      state,
      ["overcharge", "bio-repair", "bio-repair"],
      random,
    );

    expect(choices).toEqual(["bio-repair"]);
  });

  it("생체 복구를 선택할 때마다 체력을 15 회복하지만 중첩하지 않는다", () => {
    const state = createInitialRunState();
    state.player.health = 92;

    applyUpgrade(state, "bio-repair");

    expect(state.player.health).toBe(100);
    expect(state.player.upgradeStacks["bio-repair"]).toBe(0);
  });

  it("여덟 강화의 전투 능력치를 설계 수치로 반영한다", () => {
    const state = createInitialRunState();

    applyUpgrade(state, "overcharge");
    applyUpgrade(state, "rapid-fire");
    applyUpgrade(state, "chain-lightning");
    applyUpgrade(state, "piercing-core");
    applyUpgrade(state, "dash-drive");
    applyUpgrade(state, "pickup-field");
    applyUpgrade(state, "shield-generator");

    expect(state.player.combat.attackDamage).toBe(12);
    expect(state.player.combat.attackIntervalMs).toBe(572);
    expect(state.player.combat.chainTargets).toBe(1);
    expect(state.player.combat.chainDamageMultiplier).toBe(0.6);
    expect(state.player.combat.projectilePierces).toBe(1);
    expect(state.player.combat.dashCooldownDurationMs).toBe(2550);
    expect(state.player.combat.pickupRadius).toBeCloseTo(72.8);
    expect(state.player.combat.shieldRechargeDurationMs).toBe(20_000);
    expect(state.player.shieldCooldownMs).toBe(20_000);
  });
});
