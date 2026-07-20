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

describe("ASSET_MANIFEST", () => {
  it("필수 에셋 키를 중복 없이 /assets/ 경로로 제공한다", () => {
    const keys = ASSET_MANIFEST.map((asset) => asset.key);

    expect(keys).toHaveLength(REQUIRED_ASSET_KEYS.length);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(expect.arrayContaining([...REQUIRED_ASSET_KEYS]));
    expect(ASSET_MANIFEST.every((asset) => asset.path.startsWith("/assets/"))).toBe(true);
  });
});
