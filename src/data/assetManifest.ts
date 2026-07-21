export interface AssetManifestEntry {
  key: string;
  path: string;
}

export const ASSET_MANIFEST: readonly AssetManifestEntry[] = [
  { key: "player-agent", path: "/assets/sprites/player-agent.png" },
  { key: "ship-hull-tier-0", path: "/assets/sprites/ship-hull-tier-0.png" },
  { key: "enemy-chaser", path: "/assets/sprites/enemy-chaser.png" },
  { key: "enemy-dasher", path: "/assets/sprites/enemy-dasher.png" },
  { key: "enemy-shooter", path: "/assets/sprites/enemy-shooter.png" },
  { key: "enemy-elite", path: "/assets/sprites/enemy-elite.png" },
  { key: "enemy-ground-boss", path: "/assets/sprites/enemy-ground-boss.png" },
  { key: "enemy-flight-boss", path: "/assets/sprites/enemy-flight-boss.png" },
  { key: "enemy-flight-chaser", path: "/assets/sprites/enemy-flight-chaser.png" },
  { key: "enemy-flight-dasher", path: "/assets/sprites/enemy-flight-dasher.png" },
  { key: "enemy-flight-shooter", path: "/assets/sprites/enemy-flight-shooter.png" },
  { key: "enemy-flight-elite", path: "/assets/sprites/enemy-flight-elite.png" },
  { key: "facility-floor", path: "/assets/environment/facility-floor.png" },
  { key: "extraction-gate", path: "/assets/environment/extraction-gate.png" },
  { key: "stage-lab-floor", path: "/assets/environment/stage-lab-floor.png" },
  { key: "stage-neon-sky", path: "/assets/environment/stage-neon-sky.png" },
  { key: "stage-rain-alley", path: "/assets/environment/stage-rain-alley.png" },
  { key: "stage-asteroid-field", path: "/assets/environment/stage-asteroid-field.png" },
  { key: "stage-robot-factory", path: "/assets/environment/stage-robot-factory.png" },
  { key: "stage-enemy-fleet", path: "/assets/environment/stage-enemy-fleet.png" },
];
