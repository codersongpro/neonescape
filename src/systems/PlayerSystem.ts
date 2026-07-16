import { GAME_CONFIG } from "../core/config";
import type { ActionState, RunState, SessionEvent, Vec2 } from "../core/types";

const ARENA_PADDING = 24;
const DASH_SPEED = 880;
const DEFAULT_SHIELD_RECHARGE_MS = 20_000;
export const MAX_PLAYER_DELTA_MS = 60_000;

export function updatePlayer(
  state: RunState,
  actions: ActionState,
  deltaMs: number,
): SessionEvent[] {
  if (
    state.status !== "running" ||
    !Number.isFinite(deltaMs) ||
    deltaMs <= 0 ||
    deltaMs > MAX_PLAYER_DELTA_MS
  ) {
    return [];
  }

  const player = state.player;
  const move = normalize(actions.move);

  if (move.x !== 0 || move.y !== 0) {
    player.lastMove = move;
  }

  if (actions.dashPressed && player.dashCooldownMs <= 0 && player.dashRemainingMs <= 0) {
    const direction = move.x !== 0 || move.y !== 0 ? move : normalize(player.lastMove);
    if (direction.x !== 0 || direction.y !== 0) {
      player.lastMove = direction;
      player.dashRemainingMs = player.combat.dashDurationMs;
      player.dashCooldownMs = player.combat.dashCooldownDurationMs;
      player.invulnerabilityMs = Math.max(player.invulnerabilityMs, player.combat.dashDurationMs);
    }
  }

  const dashMoveMs = Math.min(deltaMs, player.dashRemainingMs);
  if (dashMoveMs > 0) {
    movePlayer(state, normalize(player.lastMove), DASH_SPEED, dashMoveMs);
    player.dashRemainingMs -= dashMoveMs;
  }

  const regularMoveMs = deltaMs - dashMoveMs;
  if (regularMoveMs > 0) {
    movePlayer(state, move, player.combat.moveSpeed, regularMoveMs);
  }

  player.dashCooldownMs = Math.max(0, player.dashCooldownMs - deltaMs);
  player.invulnerabilityMs = Math.max(0, player.invulnerabilityMs - deltaMs);
  rechargeShield(player, deltaMs);

  return [];
}

export function applyPlayerDamage(state: RunState, damage: number): SessionEvent[] {
  if (state.status !== "running" || damage <= 0) return [];

  const player = state.player;
  if (player.shieldCharges > 0) {
    player.shieldCharges -= 1;
    if (player.shieldCharges < player.shieldMaxCharges) {
      player.shieldCooldownMs = getShieldRechargeDuration(player.combat.shieldRechargeDurationMs);
    }
    return [];
  }

  if (player.dashRemainingMs > 0 || player.invulnerabilityMs > 0) return [];

  player.health = Math.max(0, player.health - damage);
  player.invulnerabilityMs = GAME_CONFIG.hitInvulnerabilityMs;
  return [{ type: "player-hit", damage, health: player.health }];
}

function movePlayer(state: RunState, direction: Vec2, speed: number, deltaMs: number): void {
  const distance = speed * (deltaMs / 1_000);
  state.player.position.x = clamp(
    state.player.position.x + direction.x * distance,
    ARENA_PADDING,
    GAME_CONFIG.logicalWidth - ARENA_PADDING,
  );
  state.player.position.y = clamp(
    state.player.position.y + direction.y * distance,
    ARENA_PADDING,
    GAME_CONFIG.logicalHeight - ARENA_PADDING,
  );
}

function rechargeShield(player: RunState["player"], deltaMs: number): void {
  if (player.shieldCharges >= player.shieldMaxCharges || player.shieldMaxCharges <= 0) {
    player.shieldCooldownMs = 0;
    return;
  }

  const rechargeDurationMs = getShieldRechargeDuration(player.combat.shieldRechargeDurationMs);
  let remainingDeltaMs = deltaMs;

  if (player.shieldCooldownMs <= 0) {
    player.shieldCooldownMs = rechargeDurationMs;
  }

  while (remainingDeltaMs >= player.shieldCooldownMs && player.shieldCharges < player.shieldMaxCharges) {
    remainingDeltaMs -= player.shieldCooldownMs;
    player.shieldCharges += 1;
    player.shieldCooldownMs = player.shieldCharges < player.shieldMaxCharges ? rechargeDurationMs : 0;
  }

  if (player.shieldCooldownMs > 0) {
    player.shieldCooldownMs = Math.max(0, player.shieldCooldownMs - remainingDeltaMs);
  }
}

function getShieldRechargeDuration(configuredDurationMs: number): number {
  return configuredDurationMs > 0 ? configuredDurationMs : DEFAULT_SHIELD_RECHARGE_MS;
}

function normalize(vector: Vec2): Vec2 {
  const length = Math.hypot(vector.x, vector.y);
  return length > 0 ? { x: vector.x / length, y: vector.y / length } : { x: 0, y: 0 };
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}
