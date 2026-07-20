import { describe, expect, it } from "vitest";
import { ASSET_MANIFEST } from "./assetManifest";

const REQUIRED_ASSET_KEYS = [
  "player-agent",
  "enemy-chaser",
  "enemy-dasher",
  "enemy-shooter",
  "enemy-elite",
  "facility-floor",
  "extraction-gate",
] as const;

const EXPECTED_ASSET_MANIFEST = [
  { key: "player-agent", path: "/assets/sprites/player-agent.png" },
  { key: "enemy-chaser", path: "/assets/sprites/enemy-chaser.png" },
  { key: "enemy-dasher", path: "/assets/sprites/enemy-dasher.png" },
  { key: "enemy-shooter", path: "/assets/sprites/enemy-shooter.png" },
  { key: "enemy-elite", path: "/assets/sprites/enemy-elite.png" },
  { key: "facility-floor", path: "/assets/environment/facility-floor.png" },
  { key: "extraction-gate", path: "/assets/environment/extraction-gate.png" },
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
