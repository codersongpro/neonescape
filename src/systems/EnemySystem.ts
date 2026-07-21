import { GAME_CONFIG } from "../core/config";
import type { EnemyState, ProjectileState, RunState, SessionEvent, Vec2 } from "../core/types";
import { ENEMY_DEFINITIONS } from "../data/enemies";
import { applyPlayerDamage } from "./PlayerSystem";
import { getDifficulty } from "./StageSystem";

const CONTACT_RANGE = 30;
const DASHER_TELEGRAPH_MS = 300;
const DASHER_DASH_MS = 200;
const DASHER_RECOVERY_MS = 700;
const DASHER_SPEED_MULTIPLIER = 3;
const SHOOTER_MIN_RANGE = 180;
const SHOOTER_MAX_RANGE = 260;
const SHOOTER_ATTACK_INTERVAL_MS = 900;
const ELITE_SHOCKWAVE_RANGE = 100;
const ELITE_ATTACK_INTERVAL_MS = 1_200;
const GROUND_BOSS_ATTACK_INTERVAL_MS = 1_200;
const FLIGHT_BOSS_ATTACK_INTERVAL_MS = 900;
const FLIGHT_BOSS_MIN_X = 160;
const FLIGHT_BOSS_MAX_X = 1_120;
const FLIGHT_BOSS_FAN_ANGLE_DEGREES = 24;
const ENEMY_PROJECTILE_SPEED = 420;
const ENEMY_PROJECTILE_LIFETIME_MS = 3_000;
const ENEMY_PROJECTILE_HIT_RANGE = 18;
export const MAX_ENEMY_STEP_MS = 100;

export function updateEnemies(state: RunState, deltaMs: number): SessionEvent[] {
  if (
    state.status !== "running" ||
    !Number.isFinite(deltaMs) ||
    deltaMs <= 0 ||
    deltaMs > MAX_ENEMY_STEP_MS
  ) {
    return [];
  }

  const events = moveEnemyProjectiles(state, deltaMs);

  for (const enemy of state.enemies) {
    if (enemy.health <= 0) continue;

    switch (enemy.type) {
      case "chaser":
        updateChaser(state, enemy, deltaMs, events);
        break;
      case "dasher":
        updateDasher(state, enemy, deltaMs, events);
        break;
      case "shooter":
        updateShooter(state, enemy, deltaMs);
        break;
      case "elite":
        updateElite(state, enemy, deltaMs, events);
        break;
      case "ground-boss":
        updateGroundBoss(state, enemy, deltaMs);
        break;
      case "flight-boss":
        updateFlightBoss(state, enemy, deltaMs);
        break;
    }
  }

  return events;
}

function updateChaser(state: RunState, enemy: EnemyState, deltaMs: number, events: SessionEvent[]): void {
  moveToward(enemy, state.player.position, ENEMY_DEFINITIONS.chaser.speed, deltaMs);
  applyContactDamage(state, enemy, events);
}

function updateDasher(state: RunState, enemy: EnemyState, deltaMs: number, events: SessionEvent[]): void {
  initializeDasherState(enemy);
  let remainingDeltaMs = deltaMs;

  while (remainingDeltaMs > 0) {
    const phaseRemainingMs = enemy.dashPhaseRemainingMs ?? 0;
    const phaseDeltaMs = Math.min(remainingDeltaMs, phaseRemainingMs);

    if (enemy.dashPhase === "dashing") {
      moveInDirection(
        enemy,
        enemy.dashDirection ?? { x: 0, y: 0 },
        ENEMY_DEFINITIONS.dasher.speed * DASHER_SPEED_MULTIPLIER,
        phaseDeltaMs,
      );
    } else {
      enemy.velocity = { x: 0, y: 0 };
    }

    remainingDeltaMs -= phaseDeltaMs;
    enemy.dashPhaseRemainingMs = phaseRemainingMs - phaseDeltaMs;

    if (enemy.dashPhaseRemainingMs <= 0) {
      advanceDasherPhase(enemy, state.player.position);
    }
  }

  applyContactDamage(state, enemy, events);
}

function updateShooter(state: RunState, enemy: EnemyState, deltaMs: number): void {
  const distance = Math.sqrt(squaredDistance(enemy.position, state.player.position));
  if (distance > SHOOTER_MAX_RANGE) {
    moveToward(enemy, state.player.position, ENEMY_DEFINITIONS.shooter.speed, deltaMs);
  } else if (distance < SHOOTER_MIN_RANGE) {
    moveToward(enemy, state.player.position, -ENEMY_DEFINITIONS.shooter.speed, deltaMs);
  }

  const updatedDistance = Math.sqrt(squaredDistance(enemy.position, state.player.position));
  if (updatedDistance >= SHOOTER_MIN_RANGE && updatedDistance <= SHOOTER_MAX_RANGE) {
    processPeriodicAttacks(enemy, deltaMs, SHOOTER_ATTACK_INTERVAL_MS, () => {
      state.projectiles.push(
        createEnemyProjectile(
          state,
          enemy.position,
          directionToward(enemy.position, state.player.position),
          ENEMY_DEFINITIONS.shooter.damage,
        ),
      );
    });
  } else {
    enemy.attackCooldownMs = Math.max(0, (enemy.attackCooldownMs ?? 0) - deltaMs);
  }
}

function updateElite(state: RunState, enemy: EnemyState, deltaMs: number, events: SessionEvent[]): void {
  moveToward(enemy, state.player.position, ENEMY_DEFINITIONS.elite.speed, deltaMs);
  if (squaredDistance(enemy.position, state.player.position) <= ELITE_SHOCKWAVE_RANGE * ELITE_SHOCKWAVE_RANGE) {
    processPeriodicAttacks(enemy, deltaMs, ELITE_ATTACK_INTERVAL_MS, () => {
      events.push(...applyPlayerDamage(state, getScaledEnemyDamage(state, ENEMY_DEFINITIONS.elite.damage)));
    });
  } else {
    enemy.attackCooldownMs = Math.max(0, (enemy.attackCooldownMs ?? 0) - deltaMs);
  }
}

function updateGroundBoss(state: RunState, enemy: EnemyState, deltaMs: number): void {
  moveToward(enemy, state.player.position, ENEMY_DEFINITIONS["ground-boss"].speed, deltaMs);
  processPeriodicAttacks(enemy, deltaMs, GROUND_BOSS_ATTACK_INTERVAL_MS, () => {
    for (let index = 0; index < 8; index += 1) {
      const angle = index * (Math.PI / 4);
      state.projectiles.push(
        createEnemyProjectile(
          state,
          enemy.position,
          { x: Math.cos(angle), y: Math.sin(angle) },
          ENEMY_DEFINITIONS["ground-boss"].damage,
        ),
      );
    }
  });
}

function updateFlightBoss(state: RunState, enemy: EnemyState, deltaMs: number): void {
  const flightDirection = enemy.flightDirection ?? 1;
  enemy.flightDirection = flightDirection;
  moveInDirection(
    enemy,
    { x: flightDirection, y: 0 },
    ENEMY_DEFINITIONS["flight-boss"].speed,
    deltaMs,
  );

  if (enemy.position.x >= FLIGHT_BOSS_MAX_X) {
    enemy.position.x = FLIGHT_BOSS_MAX_X;
    enemy.flightDirection = -1;
  } else if (enemy.position.x <= FLIGHT_BOSS_MIN_X) {
    enemy.position.x = FLIGHT_BOSS_MIN_X;
    enemy.flightDirection = 1;
  }

  processPeriodicAttacks(enemy, deltaMs, FLIGHT_BOSS_ATTACK_INTERVAL_MS, () => {
    const playerDirection = directionToward(enemy.position, state.player.position);
    for (const angle of [-FLIGHT_BOSS_FAN_ANGLE_DEGREES, 0, FLIGHT_BOSS_FAN_ANGLE_DEGREES]) {
      state.projectiles.push(
        createEnemyProjectile(
          state,
          enemy.position,
          rotate(playerDirection, angle),
          ENEMY_DEFINITIONS["flight-boss"].damage,
        ),
      );
    }
  });
}

function initializeDasherState(enemy: EnemyState): void {
  if (enemy.dashPhase !== undefined && enemy.dashPhaseRemainingMs !== undefined) return;
  enemy.dashPhase = "telegraph";
  enemy.dashPhaseRemainingMs = DASHER_TELEGRAPH_MS;
  enemy.dashDirection = { x: 0, y: 0 };
}

function advanceDasherPhase(enemy: EnemyState, playerPosition: Vec2): void {
  switch (enemy.dashPhase) {
    case "telegraph":
      enemy.dashPhase = "dashing";
      enemy.dashPhaseRemainingMs = DASHER_DASH_MS;
      enemy.dashDirection = normalize({
        x: playerPosition.x - enemy.position.x,
        y: playerPosition.y - enemy.position.y,
      });
      return;
    case "dashing":
      enemy.dashPhase = "recovering";
      enemy.dashPhaseRemainingMs = DASHER_RECOVERY_MS;
      enemy.velocity = { x: 0, y: 0 };
      return;
    case "recovering":
      enemy.dashPhase = "telegraph";
      enemy.dashPhaseRemainingMs = DASHER_TELEGRAPH_MS;
      enemy.dashDirection = { x: 0, y: 0 };
      return;
  }
}

function processPeriodicAttacks(
  enemy: EnemyState,
  deltaMs: number,
  intervalMs: number,
  attack: () => void,
): void {
  let remainingDeltaMs = deltaMs;
  if ((enemy.attackCooldownMs ?? 0) <= 0) {
    attack();
    enemy.attackCooldownMs = intervalMs;
  }

  while (remainingDeltaMs >= (enemy.attackCooldownMs ?? intervalMs)) {
    remainingDeltaMs -= enemy.attackCooldownMs ?? intervalMs;
    attack();
    enemy.attackCooldownMs = intervalMs;
  }

  enemy.attackCooldownMs = (enemy.attackCooldownMs ?? intervalMs) - remainingDeltaMs;
}

function applyContactDamage(state: RunState, enemy: EnemyState, events: SessionEvent[]): void {
  if (squaredDistance(enemy.position, state.player.position) <= CONTACT_RANGE * CONTACT_RANGE) {
    events.push(
      ...applyPlayerDamage(state, getScaledEnemyDamage(state, ENEMY_DEFINITIONS[enemy.type].damage)),
    );
  }
}

function moveEnemyProjectiles(state: RunState, deltaMs: number): SessionEvent[] {
  const events: SessionEvent[] = [];
  const activeProjectiles: ProjectileState[] = [];

  for (const projectile of state.projectiles) {
    if (projectile.type !== "enemy") {
      activeProjectiles.push(projectile);
      continue;
    }

    const start = { ...projectile.position };
    const activeDeltaMs = Math.min(deltaMs, Math.max(0, projectile.remainingLifetimeMs));
    projectile.position.x += projectile.velocity.x * (activeDeltaMs / 1_000);
    projectile.position.y += projectile.velocity.y * (activeDeltaMs / 1_000);
    projectile.remainingLifetimeMs -= deltaMs;
    if (
      distanceToSegmentSquared(state.player.position, start, projectile.position) <=
      ENEMY_PROJECTILE_HIT_RANGE ** 2
    ) {
      events.push(...applyPlayerDamage(state, getScaledEnemyDamage(state, projectile.damage)));
    } else if (isProjectileActive(projectile)) {
      activeProjectiles.push(projectile);
    }
  }

  state.projectiles = activeProjectiles;
  return events;
}

function createEnemyProjectile(
  state: RunState,
  position: Vec2,
  direction: Vec2,
  damage: number,
): ProjectileState {
  const id = `enemy-${state.nextProjectileId}`;
  state.nextProjectileId += 1;

  return {
    id,
    type: "enemy",
    position: { ...position },
    velocity: { x: direction.x * ENEMY_PROJECTILE_SPEED, y: direction.y * ENEMY_PROJECTILE_SPEED },
    health: 1,
    damage,
    targetId: null,
    remainingPierces: 0,
    chainTargets: 0,
    chainDamageMultiplier: 0,
    hitEnemyIds: [],
    remainingLifetimeMs: ENEMY_PROJECTILE_LIFETIME_MS,
  };
}

function isProjectileActive(projectile: ProjectileState): boolean {
  return (
    projectile.remainingLifetimeMs > 0 &&
    projectile.position.x >= 0 &&
    projectile.position.x <= GAME_CONFIG.logicalWidth &&
    projectile.position.y >= 0 &&
    projectile.position.y <= GAME_CONFIG.logicalHeight
  );
}

function distanceToSegmentSquared(point: Vec2, start: Vec2, end: Vec2): number {
  const segmentX = end.x - start.x;
  const segmentY = end.y - start.y;
  const segmentLengthSquared = segmentX * segmentX + segmentY * segmentY;
  if (segmentLengthSquared === 0) return squaredDistance(point, start);

  const projection = Math.max(
    0,
    Math.min(1, ((point.x - start.x) * segmentX + (point.y - start.y) * segmentY) / segmentLengthSquared),
  );
  return squaredDistance(point, {
    x: start.x + segmentX * projection,
    y: start.y + segmentY * projection,
  });
}

function moveToward(enemy: EnemyState, target: Vec2, speed: number, deltaMs: number): void {
  const direction = directionToward(enemy.position, target);
  moveInDirection(enemy, direction, speed, deltaMs);
}

function directionToward(origin: Vec2, target: Vec2): Vec2 {
  return normalize({ x: target.x - origin.x, y: target.y - origin.y });
}

function rotate(vector: Vec2, degrees: number): Vec2 {
  const radians = (degrees * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  return {
    x: vector.x * cosine - vector.y * sine,
    y: vector.x * sine + vector.y * cosine,
  };
}

function getScaledEnemyDamage(state: RunState, baseDamage: number): number {
  return baseDamage * getDifficulty(state.stage.number).enemyDamageMultiplier;
}

function moveInDirection(enemy: EnemyState, direction: Vec2, speed: number, deltaMs: number): void {
  enemy.velocity = { x: direction.x * speed, y: direction.y * speed };
  enemy.position.x += enemy.velocity.x * (deltaMs / 1_000);
  enemy.position.y += enemy.velocity.y * (deltaMs / 1_000);
}

function squaredDistance(left: Vec2, right: Vec2): number {
  const x = left.x - right.x;
  const y = left.y - right.y;
  return x * x + y * y;
}

function normalize(vector: Vec2): Vec2 {
  const length = Math.hypot(vector.x, vector.y);
  return length > 0 ? { x: vector.x / length, y: vector.y / length } : { x: 0, y: 0 };
}
