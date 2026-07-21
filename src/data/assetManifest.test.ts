import { describe, expect, it } from "vitest";
import { ASSET_MANIFEST } from "./assetManifest";

const REQUIRED_ASSET_KEYS = [
  "player-agent",
  "ship-hull-tier-0",
  "enemy-chaser",
  "enemy-dasher",
  "enemy-shooter",
  "enemy-elite",
  "enemy-ground-boss",
  "enemy-flight-boss",
  "enemy-flight-chaser",
  "enemy-flight-dasher",
  "enemy-flight-shooter",
  "enemy-flight-elite",
  "facility-floor",
  "extraction-gate",
  "stage-lab-floor",
  "stage-neon-sky",
  "stage-rain-alley",
  "stage-asteroid-field",
  "stage-robot-factory",
  "stage-enemy-fleet",
] as const;

const EXPECTED_ASSET_MANIFEST = [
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
] as const;

describe("ASSET_MANIFEST", () => {
  it("필수 에셋 키를 중복 없이 /assets/ 경로로 제공한다", () => {
    const keys = ASSET_MANIFEST.map((asset) => asset.key);

    expect(keys).toHaveLength(REQUIRED_ASSET_KEYS.length);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(expect.arrayContaining([...REQUIRED_ASSET_KEYS]));
    expect(ASSET_MANIFEST.every((asset) => asset.path.startsWith("/assets/"))).toBe(true);
  });

  it("각 키를 정확한 공개 경로에 연결하고 경로를 중복 사용하지 않는다", () => {
    const paths = ASSET_MANIFEST.map((asset) => asset.path);
    const pathsByKey = Object.fromEntries(
      ASSET_MANIFEST.map(({ key, path }) => [key, path]),
    );

    expect(pathsByKey).toEqual(Object.fromEntries(
      EXPECTED_ASSET_MANIFEST.map(({ key, path }) => [key, path]),
    ));
    expect(new Set(paths).size).toBe(paths.length);
  });
});
