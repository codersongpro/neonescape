import { describe, expect, it } from "vitest";
import { UPGRADE_DEFINITIONS } from "./upgrades";

describe("UPGRADE_DEFINITIONS", () => {
  it("스킬 이름을 익숙한 한국 게임 용어로 제공한다", () => {
    expect(Object.values(UPGRADE_DEFINITIONS).map(({ name }) => name)).toEqual([
      "공격력 강화",
      "공격 속도",
      "연쇄 공격",
      "관통탄",
      "부스트 충전",
      "아이템 자석",
      "보호막",
      "체력 회복",
    ]);
  });
});
