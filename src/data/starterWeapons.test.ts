import { describe, expect, it } from "vitest";
import {
  STARTER_WEAPON_DEFINITIONS,
  STARTER_WEAPON_IDS,
  isStarterWeaponId,
} from "./starterWeapons";

describe("starterWeapons", () => {
  it("기본 무기 세 개를 중복 없이 100 부품에 제공한다", () => {
    expect(STARTER_WEAPON_IDS).toEqual(["basic-laser", "rapid-gun", "wave-cannon"]);
    expect(new Set(STARTER_WEAPON_IDS).size).toBe(3);
    expect(STARTER_WEAPON_IDS.map((id) => STARTER_WEAPON_DEFINITIONS[id].cost)).toEqual([
      100,
      100,
      100,
    ]);
  });

  it("무기별 공격 감각을 고정한다", () => {
    expect(STARTER_WEAPON_DEFINITIONS["basic-laser"]).toMatchObject({
      name: "기본 레이저",
      attackDamageMultiplier: 1,
      attackIntervalMultiplier: 1,
    });
    expect(STARTER_WEAPON_DEFINITIONS["rapid-gun"]).toMatchObject({
      name: "연사총",
      attackDamageMultiplier: 0.75,
      attackIntervalMultiplier: 0.65,
    });
    expect(STARTER_WEAPON_DEFINITIONS["wave-cannon"]).toMatchObject({
      name: "파동포",
      attackDamageMultiplier: 1.6,
      attackIntervalMultiplier: 1.5,
    });
  });

  it("알려진 무기 ID만 허용한다", () => {
    expect(isStarterWeaponId("rapid-gun")).toBe(true);
    expect(isStarterWeaponId("unknown")).toBe(false);
  });
});
