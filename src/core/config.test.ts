import { describe, expect, it } from "vitest";
import { GAME_CONFIG } from "./config";

describe("GAME_CONFIG", () => {
  it("2분 생존 시간과 무한 스테이지 설정을 고정한다", () => {
    expect(GAME_CONFIG.stageDurationMs).toBe(120_000);
    expect(GAME_CONFIG.logicalWidth).toBe(1280);
    expect(GAME_CONFIG.logicalHeight).toBe(720);
  });
});
