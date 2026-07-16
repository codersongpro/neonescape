import type { EnemyState, ProjectileState, RunState, SessionEvent, Vec2 } from "../core/types";

const PLAYER_PROJECTILE_SPEED = 720;
const ENEMY_HIT_RADIUS = 18;

export function updateCombat(state: RunState, deltaMs: number): SessionEvent[] {
  if (state.status !== "running" || deltaMs <= 0) return [];

  movePlayerProjectiles(state, deltaMs);

  if (state.player.attackCooldownMs <= 0) {
    fireAtNearestEnemy(state);
    return [];
  }

  state.player.attackCooldownMs -= deltaMs;

  while (state.player.attackCooldownMs <= 0) {
    if (!fireAtNearestEnemy(state)) break;
  }

  return [];
}

function fireAtNearestEnemy(state: RunState): boolean {
  const target = findNearestEnemy(state.enemies, state.player.position, state.player.combat.attackRange);
  if (target === undefined) {
    state.player.attackCooldownMs = 0;
    return false;
  }

  state.projectiles.push(createPlayerProjectile(state, target));
  state.player.attackCooldownMs += state.player.combat.attackIntervalMs;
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
    projectile.position.x += projectile.velocity.x * (deltaMs / 1_000);
    projectile.position.y += projectile.velocity.y * (deltaMs / 1_000);
    const hitEnemies = findHitEnemies(state.enemies, projectile, start);

    if (hitEnemies.length === 0) {
      activeProjectiles.push(projectile);
      continue;
    }

    let projectileConsumed = false;
    for (const hitEnemy of hitEnemies) {
      if (hitEnemy.health <= 0) continue;

      hitEnemy.health = Math.max(0, hitEnemy.health - projectile.damage);
      projectile.hitEnemyIds.push(hitEnemy.id);
      applyChainDamage(state.enemies, hitEnemy, projectile);

      if (projectile.remainingPierces <= 0) {
        projectileConsumed = true;
        break;
      }

      projectile.remainingPierces -= 1;
    }

    if (!projectileConsumed) {
      activeProjectiles.push(projectile);
    }
  }

  state.projectiles = activeProjectiles;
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
    .filter((enemy) => enemy.health > 0 && enemy.id !== source.id && !projectile.hitEnemyIds.includes(enemy.id))
    .sort((left, right) => compareDistanceThenId(left, right, source.position));

  for (const enemy of eligible) {
    if (remainingTargets <= 0) break;
    enemy.health = Math.max(0, enemy.health - projectile.damage * projectile.chainDamageMultiplier);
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
