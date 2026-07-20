import { describe, expect, it } from "vitest";
import { isPortrait, shouldUseTouchControls } from "./uiRules";

describe("uiRules", () => {
  it("세로 화면을 감지한다", () => {
    expect(isPortrait(390, 844)).toBe(true);
    expect(isPortrait(844, 390)).toBe(false);
  });

  it("터치 가능한 환경에서 터치 조작을 표시한다", () => {
    expect(shouldUseTouchControls({ coarsePointer: true, maxTouchPoints: 5 })).toBe(true);
    expect(shouldUseTouchControls({ coarsePointer: false, maxTouchPoints: 0 })).toBe(false);
  });
});
