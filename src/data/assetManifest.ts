export interface AssetManifestEntry {
  key: string;
  path: string;
}

export const ASSET_MANIFEST: readonly AssetManifestEntry[] = [
  { key: "player-agent", path: "/assets/sprites/player-agent.png" },
  { key: "enemy-chaser", path: "/assets/sprites/enemy-chaser.png" },
  { key: "enemy-dasher", path: "/assets/sprites/enemy-dasher.png" },
  { key: "enemy-shooter", path: "/assets/sprites/enemy-shooter.png" },
  { key: "enemy-elite", path: "/assets/sprites/enemy-elite.png" },
  { key: "facility-floor", path: "/assets/environment/facility-floor.png" },
  { key: "extraction-gate", path: "/assets/environment/extraction-gate.png" },
];
