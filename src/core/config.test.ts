import { describe, expect, it } from "vitest";
import { GAME_CONFIG } from "./config";

describe("GAME_CONFIG", () => {
  it("4분 플레이와 3분 30초 탈출 개방 시간을 고정한다", () => {
    expect(GAME_CONFIG.runDurationMs).toBe(240_000);
    expect(GAME_CONFIG.extractionOpenMs).toBe(210_000);
    expect(GAME_CONFIG.logicalWidth).toBe(1280);
    expect(GAME_CONFIG.logicalHeight).toBe(720);
  });
});
