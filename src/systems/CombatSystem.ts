import { GAME_CONFIG } from "../core/config";
import type { EnemyState, ProjectileState, RunState, SessionEvent, Vec2 } from "../core/types";

const PLAYER_PROJECTILE_SPEED = 720;
const PLAYER_PROJECTILE_LIFETIME_MS = 2_000;
const ENEMY_HIT_RADIUS = 18;
export const CHAIN_RADIUS = 140;
export const MAX_COMBAT_DELTA_MS = 10_000;

export function updateCombat(state: RunState, deltaMs: number): SessionEvent[] {
  if (
    state.status !== "running" ||
    !Number.isFinite(deltaMs) ||
    deltaMs <= 0 ||
    deltaMs > MAX_COMBAT_DELTA_MS
  ) {
    return [];
  }

  movePlayerProjectiles(state, deltaMs);
  const attackIntervalMs = state.player.combat.attackIntervalMs;

  if (attackIntervalMs <= 0) {
    if (state.player.attackCooldownMs <= 0) {
      fireAtNearestEnemy(state);
    } else {
      state.player.attackCooldownMs = Math.max(0, state.player.attackCooldownMs - deltaMs);
    }
    return [];
  }

  let remainingDeltaMs = deltaMs;
  if (state.player.attackCooldownMs <= 0) {
    if (!fireAtNearestEnemy(state)) return [];
    state.player.attackCooldownMs = attackIntervalMs;
  }

  while (remainingDeltaMs >= state.player.attackCooldownMs) {
    remainingDeltaMs -= state.player.attackCooldownMs;
    if (!fireAtNearestEnemy(state)) {
      state.player.attackCooldownMs = 0;
      return [];
    }
    state.player.attackCooldownMs = attackIntervalMs;
  }

  state.player.attackCooldownMs -= remainingDeltaMs;

  return [];
}

function fireAtNearestEnemy(state: RunState): boolean {
  const target = findNearestEnemy(state.enemies, state.player.position, state.player.combat.attackRange);
  if (target === undefined) return false;

  state.projectiles.push(createPlayerProjectile(state, target));
  return true;
}

function createPlayerProjectile(state: RunState, target: EnemyState): ProjectileState {
  const direction = normalize({
    x: target.position.x - state.player.position.x,
    y: target.position.y - state.player.position.y,
  });
  const id = `player-${state.nextProjectileId}`;
  state.nextProjectileId += 1;

  return {
    id,
    type: "player",
    position: { ...state.player.position },
    velocity: {
      x: direction.x * PLAYER_PROJECTILE_SPEED,
      y: direction.y * PLAYER_PROJECTILE_SPEED,
    },
    health: 1,
    damage: state.player.combat.attackDamage,
    targetId: target.id,
    remainingPierces: state.player.combat.projectilePierces,
    chainTargets: state.player.combat.chainTargets,
    chainDamageMultiplier: state.player.combat.chainDamageMultiplier,
    hitEnemyIds: [],
    remainingLifetimeMs: PLAYER_PROJECTILE_LIFETIME_MS,
  };
}

function movePlayerProjectiles(state: RunState, deltaMs: number): void {
  const activeProjectiles: ProjectileState[] = [];

  for (const projectile of state.projectiles) {
    if (projectile.type !== "player") {
      activeProjectiles.push(projectile);
      continue;
    }

    const start = { ...projectile.position };
    const activeDeltaMs = Math.min(deltaMs, Math.max(0, projectile.remainingLifetimeMs));
    projectile.position.x += projectile.velocity.x * (activeDeltaMs / 1_000);
    projectile.position.y += projectile.velocity.y * (activeDeltaMs / 1_000);
    projectile.remainingLifetimeMs -= deltaMs;
    const hitEnemies = findHitEnemies(state.enemies, projectile, start);

    if (hitEnemies.length === 0) {
      if (isProjectileActive(projectile)) activeProjectiles.push(projectile);
      continue;
    }

    let projectileConsumed = false;
    for (const hitEnemy of hitEnemies) {
      if (hitEnemy.health <= 0 || projectile.hitEnemyIds.includes(hitEnemy.id)) continue;

      hitEnemy.health = Math.max(0, hitEnemy.health - projectile.damage);
      projectile.hitEnemyIds.push(hitEnemy.id);
      applyChainDamage(state.enemies, hitEnemy, projectile);

      if (projectile.remainingPierces <= 0) {
        projectileConsumed = true;
        break;
      }

      projectile.remainingPierces -= 1;
    }

    if (!projectileConsumed && isProjectileActive(projectile)) {
      activeProjectiles.push(projectile);
    }
  }

  state.projectiles = activeProjectiles;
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

function findHitEnemies(
  enemies: readonly EnemyState[],
  projectile: ProjectileState,
  start: Vec2,
): EnemyState[] {
  return enemies
    .filter(
      (enemy) =>
        enemy.health > 0 &&
        !projectile.hitEnemyIds.includes(enemy.id) &&
        distanceToSegmentSquared(enemy.position, start, projectile.position) <= ENEMY_HIT_RADIUS * ENEMY_HIT_RADIUS,
    )
    .sort((left, right) => compareDistanceAlongPathThenId(left, right, start));
}

function applyChainDamage(
  enemies: readonly EnemyState[],
  source: EnemyState,
  projectile: ProjectileState,
): void {
  let remainingTargets = projectile.chainTargets;
  const eligible = enemies
    .filter(
      (enemy) =>
        enemy.health > 0 &&
        enemy.id !== source.id &&
        !projectile.hitEnemyIds.includes(enemy.id) &&
        squaredDistance(enemy.position, source.position) <= CHAIN_RADIUS * CHAIN_RADIUS,
    )
    .sort((left, right) => compareDistanceThenId(left, right, source.position));

  for (const enemy of eligible) {
    if (remainingTargets <= 0) break;
    enemy.health = Math.max(0, enemy.health - projectile.damage * projectile.chainDamageMultiplier);
    projectile.hitEnemyIds.push(enemy.id);
    remainingTargets -= 1;
  }
}

function findNearestEnemy(
  enemies: readonly EnemyState[],
  origin: Vec2,
  range: number,
): EnemyState | undefined {
  return enemies
    .filter((enemy) => enemy.health > 0 && squaredDistance(enemy.position, origin) <= range * range)
    .sort((left, right) => compareDistanceThenId(left, right, origin))[0];
}

function compareDistanceThenId(left: EnemyState, right: EnemyState, origin: Vec2): number {
  const distanceDifference = squaredDistance(left.position, origin) - squaredDistance(right.position, origin);
  return distanceDifference !== 0 ? distanceDifference : left.id.localeCompare(right.id);
}

function squaredDistance(left: Vec2, right: Vec2): number {
  const x = left.x - right.x;
  const y = left.y - right.y;
  return x * x + y * y;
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

function compareDistanceAlongPathThenId(left: EnemyState, right: EnemyState, start: Vec2): number {
  const leftDistance = squaredDistance(left.position, start);
  const rightDistance = squaredDistance(right.position, start);
  return leftDistance !== rightDistance ? leftDistance - rightDistance : left.id.localeCompare(right.id);
}

function normalize(vector: Vec2): Vec2 {
  const length = Math.hypot(vector.x, vector.y);
  return length > 0 ? { x: vector.x / length, y: vector.y / length } : { x: 0, y: 0 };
}
