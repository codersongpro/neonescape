import { describe, expect, it } from "vitest";
import { normalizeInputVector } from "./inputMath";

describe("normalizeInputVector", () => {
  it("limits a diagonal input vector to length one", () => {
    const value = normalizeInputVector({ x: 1, y: 1 });

    expect(Math.hypot(value.x, value.y)).toBeCloseTo(1, 5);
  });

  it("keeps a short touch input vector unchanged", () => {
    expect(normalizeInputVector({ x: 0.25, y: 0 })).toEqual({ x: 0.25, y: 0 });
  });
});
