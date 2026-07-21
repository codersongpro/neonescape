import type { RunState, SessionEvent, Vec2 } from "../core/types";
import { ENEMY_DEFINITIONS } from "../data/enemies";
import { gainExperience } from "./ProgressionSystem";

export function updatePickups(state: RunState): SessionEvent[] {
  if (state.status !== "running") return [];

  const events = collectNearbyPickups(state);
  events.push(...createDropsForDefeatedEnemies(state));
  return events;
}

function collectNearbyPickups(state: RunState): SessionEvent[] {
  const events: SessionEvent[] = [];
  const collectedIds = new Set<string>();
  const remainingPickups = [];
  const pickupRadiusSquared = state.player.combat.pickupRadius ** 2;

  for (const pickup of state.pickups) {
    if (pickup.collected || collectedIds.has(pickup.id)) continue;

    if (
      state.status === "running" &&
      squaredDistance(pickup.position, state.player.position) <= pickupRadiusSquared
    ) {
      collectedIds.add(pickup.id);
      pickup.collected = true;
      events.push(...gainExperience(state, pickup.experienceValue));
      continue;
    }

    remainingPickups.push(pickup);
  }

  state.pickups = remainingPickups;
  return events;
}

function createDropsForDefeatedEnemies(state: RunState): SessionEvent[] {
  const events: SessionEvent[] = [];
  const survivors = [];

  for (const enemy of state.enemies) {
    if (enemy.health > 0) {
      survivors.push(enemy);
      continue;
    }

    const experienceValue = enemy.type === "elite" ? 5 : 1;
    state.pickups.push({
      id: `pickup-${state.nextPickupId}`,
      position: { ...enemy.position },
      experienceValue,
      collected: false,
    });
    state.nextPickupId += 1;
    state.researchData += ENEMY_DEFINITIONS[enemy.type].researchValue;
    state.defeatedEnemies += 1;
    events.push({ type: "enemy-defeated", enemyId: enemy.id });
  }

  state.enemies = survivors;
  return events;
}

function squaredDistance(left: Vec2, right: Vec2): number {
  const x = left.x - right.x;
  const y = left.y - right.y;
  return x * x + y * y;
}
