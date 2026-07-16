import type { Vec2 } from "../core/types";

export function normalizeInputVector(vector: Vec2): Vec2 {
  const length = Math.hypot(vector.x, vector.y);

  if (length === 0 || length <= 1) {
    return { ...vector };
  }

  return {
    x: vector.x / length,
    y: vector.y / length,
  };
}
