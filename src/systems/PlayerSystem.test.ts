import { describe, expect, it } from "vitest";
import { createInitialRunState } from "../core/state";
import { applyPlayerDamage, updatePlayer } from "./PlayerSystem";

function actions(moveX = 0, moveY = 0, dashPressed = false) {
  return {
    move: { x: moveX, y: moveY },
    dashPressed,
    pausePressed: false,
    upgradeChoice: null,
  };
}

describe("updatePlayer", () => {
  it("diagonal movement is normalized to the same one-second distance", () => {
    const straight = createInitialRunState();
    const diagonal = createInitialRunState();

    updatePlayer(straight, actions(1, 0), 1_000);
    updatePlayer(diagonal, actions(1, 1), 1_000);

    expect(straight.player.position.x - 640).toBe(220);
    expect(Math.hypot(diagonal.player.position.x - 640, diagonal.player.position.y - 360)).toBeCloseTo(220);
  });

  it("keeps the player inside the configured arena bounds", () => {
    const state = createInitialRunState();
    state.player.position = { x: 25, y: 695 };

    updatePlayer(state, actions(-1, 1), 1_000);

    expect(state.player.position).toEqual({ x: 24, y: 696 });
  });

  it("dashes using current movement and grants invulnerability", () => {
    const state = createInitialRunState();

    updatePlayer(state, actions(1, 0, true), 100);

    expect(state.player.dashRemainingMs).toBe(40);
    expect(state.player.dashCooldownMs).toBe(2_900);
    expect(state.player.invulnerabilityMs).toBeGreaterThan(0);
    expect(state.player.position.x).toBeGreaterThan(640 + 220 * 0.1);
  });

  it("uses last movement direction when dashing while stationary", () => {
    const state = createInitialRunState();
    state.player.lastMove = { x: 0, y: -1 };

    updatePlayer(state, actions(0, 0, true), 100);

    expect(state.player.position.y).toBeLessThan(360);
  });

  it("does not restart the dash before its 3000ms cooldown ends", () => {
    const state = createInitialRunState();

    updatePlayer(state, actions(1, 0, true), 140);
    updatePlayer(state, actions(1, 0, true), 2_859);

    expect(state.player.dashRemainingMs).toBe(0);
    expect(state.player.dashCooldownMs).toBe(1);
  });

  it("큰 delta를 돌진 구간과 일반 이동 구간으로 나누어 처리한다", () => {
    const state = createInitialRunState();

    updatePlayer(state, actions(1, 0, true), 1_000);

    const expectedDistance = 880 * 0.14 + 220 * 0.86;
    expect(state.player.position.x).toBeCloseTo(640 + expectedDistance);
    expect(state.player.dashRemainingMs).toBe(0);
    expect(state.player.invulnerabilityMs).toBe(0);
    expect(state.player.dashCooldownMs).toBe(2_000);
  });

  it("does not change a non-running or non-positive-delta simulation", () => {
    const paused = createInitialRunState();
    paused.status = "paused";
    const pausedBefore = structuredClone(paused);
    const zero = createInitialRunState();
    const zeroBefore = structuredClone(zero);

    updatePlayer(paused, actions(1, 0, true), 100);
    updatePlayer(zero, actions(1, 0, true), 0);

    expect(paused).toEqual(pausedBefore);
    expect(zero).toEqual(zeroBefore);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, 60_001])(
    "유효하지 않은 플레이어 delta %s는 전체 상태를 바꾸지 않는다",
    (deltaMs) => {
      const state = createInitialRunState();
      const before = structuredClone(state);

      updatePlayer(state, actions(1, 0, true), deltaMs);

      expect(state).toEqual(before);
    },
  );
});

describe("applyPlayerDamage", () => {
  it("consumes a shield before dash or hit invulnerability", () => {
    const state = createInitialRunState();
    state.player.health = 70;
    state.player.shieldMaxCharges = 2;
    state.player.shieldCharges = 1;
    state.player.shieldCooldownMs = 0;
    state.player.dashRemainingMs = 10;
    state.player.invulnerabilityMs = 20;

    expect(applyPlayerDamage(state, 15)).toEqual([]);
    expect(state.player.shieldCharges).toBe(0);
    expect(state.player.shieldCooldownMs).toBe(20_000);
    expect(state.player.health).toBe(70);
  });

  it("recharges one shield every 20 seconds while charges are missing", () => {
    const state = createInitialRunState();
    state.player.shieldMaxCharges = 2;
    state.player.shieldCharges = 0;
    state.player.shieldCooldownMs = 20_000;
    state.player.combat.shieldRechargeDurationMs = 20_000;

    updatePlayer(state, actions(), 20_000);
    expect(state.player.shieldCharges).toBe(1);
    expect(state.player.shieldCooldownMs).toBe(20_000);

    updatePlayer(state, actions(), 20_000);
    expect(state.player.shieldCharges).toBe(2);
    expect(state.player.shieldCooldownMs).toBe(0);
  });

  it("한 번의 45초 delta에서 실드를 두 번 충전하고 남은 시간을 보존한다", () => {
    const state = createInitialRunState();
    state.player.shieldMaxCharges = 3;
    state.player.shieldCharges = 0;
    state.player.shieldCooldownMs = 20_000;
    state.player.combat.shieldRechargeDurationMs = 20_000;

    updatePlayer(state, actions(), 45_000);

    expect(state.player.shieldCharges).toBe(2);
    expect(state.player.shieldCooldownMs).toBe(15_000);
  });

  it("applies health damage only after shields and invulnerability are unavailable", () => {
    const state = createInitialRunState();
    state.player.health = 20;

    expect(applyPlayerDamage(state, 7)).toEqual([
      { type: "player-hit", damage: 7, health: 13 },
    ]);
    expect(state.player.invulnerabilityMs).toBe(600);
    expect(applyPlayerDamage(state, 7)).toEqual([]);
    expect(state.player.health).toBe(13);
  });
});
