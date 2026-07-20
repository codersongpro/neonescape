import { describe, expect, it, vi } from "vitest";
import { retryAssetLoading } from "./assetRecovery";

describe("retryAssetLoading", () => {
  it("Phaser 장면 관리자에 boot 재시작을 요청한다", () => {
    const sceneStarter = { start: vi.fn() };

    retryAssetLoading(sceneStarter);

    expect(sceneStarter.start).toHaveBeenCalledWith("boot");
  });
});
