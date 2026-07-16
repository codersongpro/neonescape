import type { EnemyState, ProjectileState, RunState, SessionEvent, Vec2 } from "../core/types";
import { ENEMY_DEFINITIONS } from "../data/enemies";
import { applyPlayerDamage } from "./PlayerSystem";

const CONTACT_RANGE = 30;
const SHOOTER_MIN_RANGE = 180;
const SHOOTER_MAX_RANGE = 260;
const ELITE_SHOCKWAVE_RANGE = 100;
const ENEMY_PROJECTILE_SPEED = 420;
const ENEMY_PROJECTILE_HIT_RANGE = 18;

export function updateEnemies(state: RunState, deltaMs: number): SessionEvent[] {
  if (state.status !== "running" || deltaMs <= 0) return [];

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
    }
  }

  return events;
}

function updateChaser(state: RunState, enemy: EnemyState, deltaMs: number, events: SessionEvent[]): void {
  moveToward(enemy, state.player.position, ENEMY_DEFINITIONS.chaser.speed, deltaMs);
  applyContactDamage(state, enemy, events);
}

function updateDasher(state: RunState, enemy: EnemyState, deltaMs: number, events: SessionEvent[]): void {
  const isDashing = (enemy.dashCooldownMs ?? 0) <= 0;
  if (isDashing) {
    enemy.dashCooldownMs = 1_200;
  }
  moveToward(enemy, state.player.position, ENEMY_DEFINITIONS.dasher.speed * (isDashing ? 3 : 1), deltaMs);
  enemy.dashCooldownMs = Math.max(0, (enemy.dashCooldownMs ?? 0) - deltaMs);
  applyContactDamage(state, enemy, events);
}

function updateShooter(state: RunState, enemy: EnemyState, deltaMs: number): void {
  const distance = Math.sqrt(squaredDistance(enemy.position, state.player.position));
  if (distance > SHOOTER_MAX_RANGE) {
    moveToward(enemy, state.player.position, ENEMY_DEFINITIONS.shooter.speed, deltaMs);
  } else if (distance < SHOOTER_MIN_RANGE) {
    moveToward(enemy, state.player.position, -ENEMY_DEFINITIONS.shooter.speed, deltaMs);
  }

  if ((enemy.attackCooldownMs ?? 0) <= 0) {
    state.projectiles.push(createEnemyProjectile(state, enemy));
    enemy.attackCooldownMs = 900;
  }
  enemy.attackCooldownMs = Math.max(0, (enemy.attackCooldownMs ?? 0) - deltaMs);
}

function updateElite(state: RunState, enemy: EnemyState, deltaMs: number, events: SessionEvent[]): void {
  moveToward(enemy, state.player.position, ENEMY_DEFINITIONS.elite.speed, deltaMs);
  if (
    squaredDistance(enemy.position, state.player.position) <= ELITE_SHOCKWAVE_RANGE * ELITE_SHOCKWAVE_RANGE &&
    (enemy.attackCooldownMs ?? 0) <= 0
  ) {
    events.push(...applyPlayerDamage(state, ENEMY_DEFINITIONS.elite.damage));
    enemy.attackCooldownMs = 1_200;
  }
  enemy.attackCooldownMs = Math.max(0, (enemy.attackCooldownMs ?? 0) - deltaMs);
}

function applyContactDamage(state: RunState, enemy: EnemyState, events: SessionEvent[]): void {
  if (squaredDistance(enemy.position, state.player.position) <= CONTACT_RANGE * CONTACT_RANGE) {
    events.push(...applyPlayerDamage(state, ENEMY_DEFINITIONS[enemy.type].damage));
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

    projectile.position.x += projectile.velocity.x * (deltaMs / 1_000);
    projectile.position.y += projectile.velocity.y * (deltaMs / 1_000);
    if (squaredDistance(projectile.position, state.player.position) <= ENEMY_PROJECTILE_HIT_RANGE ** 2) {
      events.push(...applyPlayerDamage(state, projectile.damage));
    } else {
      activeProjectiles.push(projectile);
    }
  }

  state.projectiles = activeProjectiles;
  return events;
}

function createEnemyProjectile(state: RunState, enemy: EnemyState): ProjectileState {
  const direction = normalize({
    x: state.player.position.x - enemy.position.x,
    y: state.player.position.y - enemy.position.y,
  });
  const id = `enemy-${state.nextProjectileId}`;
  state.nextProjectileId += 1;

  return {
    id,
    type: "enemy",
    position: { ...enemy.position },
    velocity: { x: direction.x * ENEMY_PROJECTILE_SPEED, y: direction.y * ENEMY_PROJECTILE_SPEED },
    health: 1,
    damage: ENEMY_DEFINITIONS.shooter.damage,
    targetId: null,
    remainingPierces: 0,
    chainTargets: 0,
    chainDamageMultiplier: 0,
    hitEnemyIds: [],
  };
}

function moveToward(enemy: EnemyState, target: Vec2, speed: number, deltaMs: number): void {
  const direction = normalize({ x: target.x - enemy.position.x, y: target.y - enemy.position.y });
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
