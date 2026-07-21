import { describe, expect, it } from "vitest";
import { createInitialRunState } from "../core/state";
import type { UpgradeId } from "../core/types";
import {
  applyUpgrade,
  buildUpgradeChoices,
  gainExperience,
} from "./ProgressionSystem";

describe("ProgressionSystem", () => {
  const upgradeIds: readonly UpgradeId[] = [
    "overcharge",
    "rapid-fire",
    "chain-lightning",
    "piercing-core",
    "dash-drive",
    "pickup-field",
    "shield-generator",
    "bio-repair",
  ];
  const nonChoosingStatuses = ["paused", "shopping", "lost", "running"] as const;

  it("필요 경험치를 넘기면 초과분을 보존하고 강화 선택 상태로 전환한다", () => {
    const state = createInitialRunState();

    const events = gainExperience(state, 12);

    expect(state.player.level).toBe(2);
    expect(state.player.experience).toBe(2);
    expect(state.status).toBe("choosing-upgrade");
    expect(events).toEqual([{ type: "level-up", level: 2 }]);
  });

  it("레벨이 1보다 작으면 레벨 1의 필요 경험치를 사용한다", () => {
    const state = createInitialRunState();
    state.player.level = 0;

    const events = gainExperience(state, 10);

    expect(state.player.experience).toBe(0);
    expect(state.player.level).toBe(1);
    expect(events).toEqual([{ type: "level-up", level: 1 }]);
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
    state.status = "choosing-upgrade";

    applyUpgrade(state, "bio-repair");

    expect(state.player.health).toBe(100);
    expect(state.player.upgradeStacks["bio-repair"]).toBe(0);
  });

  it.each(upgradeIds)("%s 선택 후 전투 상태로 복귀한다", (id) => {
    const state = createInitialRunState();
    state.status = "choosing-upgrade";

    const applied = applyUpgrade(state, id);

    expect(applied).toBe(true);
    expect(state.status).toBe("running");
  });

  it("최대 중첩 강화의 잘못된 직접 호출은 상태와 중첩을 유지한다", () => {
    const state = createInitialRunState();
    state.status = "choosing-upgrade";
    state.player.upgradeStacks.overcharge = 5;

    const applied = applyUpgrade(state, "overcharge");

    expect(applied).toBe(false);
    expect(state.status).toBe("choosing-upgrade");
    expect(state.player.upgradeStacks.overcharge).toBe(5);
  });

  it.each(nonChoosingStatuses)(
    "%s 상태에서는 강화 적용과 상태 전환을 무시한다",
    (status) => {
      const state = createInitialRunState();
      state.status = status;
      const before = structuredClone(state);

      applyUpgrade(state, "overcharge");

      expect(state).toEqual(before);
    },
  );

  it("실드 충전 수와 최대 충전 수를 0으로 초기화한다", () => {
    const state = createInitialRunState();

    expect(state.player.shieldCharges).toBe(0);
    expect(state.player.shieldMaxCharges).toBe(0);
  });

  it("보호막 발생기 선택마다 현재 충전과 최대 충전을 하나씩 늘린다", () => {
    const state = createInitialRunState();

    for (let stack = 1; stack <= 3; stack += 1) {
      state.status = "choosing-upgrade";
      applyUpgrade(state, "shield-generator");

      expect(state.player.upgradeStacks["shield-generator"]).toBe(stack);
      expect(state.player.shieldCharges).toBe(stack);
      expect(state.player.shieldMaxCharges).toBe(stack);
      expect(state.player.combat.shieldRechargeDurationMs).toBe(20_000);
      expect(state.status).toBe("running");
    }

    state.status = "choosing-upgrade";
    applyUpgrade(state, "shield-generator");

    expect(state.player.upgradeStacks["shield-generator"]).toBe(3);
    expect(state.player.shieldCharges).toBe(3);
    expect(state.player.shieldMaxCharges).toBe(3);
    expect(state.status).toBe("choosing-upgrade");
  });

  it("여덟 강화의 전투 능력치를 설계 수치로 반영한다", () => {
    const state = createInitialRunState();

    for (const id of upgradeIds.filter((id) => id !== "bio-repair")) {
      state.status = "choosing-upgrade";
      applyUpgrade(state, id);
    }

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
