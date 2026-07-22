# NEON ESCAPE 첫 장비 상점·게임 용어 개편 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 첫 화면에서 기본 무기를 구매·장착해야 게임을 시작할 수 있게 하고, 전투 부품을 영구 저장하며, 사용자 화면의 딱딱한 용어를 익숙한 한국 게임 표현으로 바꾼다.

**Architecture:** `SaveSystem` 버전 2가 부품과 보유·장착 무기의 단일 원본이 된다. 무기 목록은 정적 데이터로, 구매·장착·능력치 적용은 DOM과 분리한 순수 시스템으로 구현한다. `MenuController`가 구매와 출격 조건을 검증하고 `DomMenuView`는 전달받은 화면 모델만 렌더링한다.

**Tech Stack:** TypeScript 7, Phaser 3.90, Vite 8, Vitest 4, DOM/CSS

## Global Constraints

- 새 저장은 부품 100개, 무기 미보유, 미장착 상태로 시작한다.
- 버전 1 저장은 기존 재화·열린 스킬·기록·설정을 보존하고 첫 구매에 필요한 부품만 보충한다.
- 버전 2 저장을 다시 읽을 때 첫 구매 부품을 반복 지급하지 않는다.
- 기본 무기는 모두 100 부품이며 구매 즉시 장착한다.
- 장착 무기가 없으면 게임 시작과 스킬 구매를 모두 거부한다.
- 사용자 화면에서는 승인된 새 용어만 사용하고 내부 영문 ID는 저장 호환성을 위해 유지한다.
- 새 패키지를 설치하지 않는다.
- PC, 노트북, 태블릿, 스마트폰 가로 화면을 지원한다.
- 보스 뒤 전투 상점의 코인·상품 구매는 이 계획 범위에 포함하지 않는다.

---

## File Structure

### 새 파일

- `src/data/starterWeapons.ts`: 기본 무기 ID, 이름, 설명, 가격과 능력치 배율
- `src/data/starterWeapons.test.ts`: 무기 목록·가격·배율 계약
- `src/data/upgrades.test.ts`: 화면에 표시하는 스킬 이름 계약
- `src/systems/StarterWeaponSystem.ts`: 구매, 장착, 새 게임 능력치 적용
- `src/systems/StarterWeaponSystem.test.ts`: 구매·장착·중복 적용 방지 검증

### 수정 파일

- `src/core/types.ts`: `StarterWeaponId`, `RunResult.earnedParts`
- `src/systems/SaveSystem.ts`: 저장 버전 2와 버전 1 이전
- `src/systems/SaveSystem.test.ts`: 기본 저장·이전·손상 복구 테스트
- `src/systems/RunResultSystem.ts`: 한 게임에서 얻은 부품을 결과에 포함
- `src/systems/RunResultSystem.test.ts`: 부품 결과 경계 테스트
- `src/core/GameSession.ts`: 장착 무기 능력치를 새 게임에 한 번 적용
- `src/core/GameSession.test.ts`: 무기별 능력치와 재시작 중복 방지
- `src/ui/MenuController.ts`: 구매·장착 명령, 출격·스킬 구매 차단, 부품 저장
- `src/ui/MenuController.test.ts`: 첫 구매부터 게임 시작까지 상태 흐름
- `src/ui/DomMenuView.ts`: 하나의 로비 안에 무기 상점·스킬 상점·시작 버튼 렌더링
- `src/data/upgrades.ts`: 화면용 스킬 이름과 설명 개편
- `src/styles/game-shell.css`: 데스크톱 로비와 상점 항목 배치
- `src/styles/responsive.css`: 태블릿·스마트폰 한 열 배치와 스크롤
- `README.md`: 첫 구매 흐름, 부품 저장, 새 용어 설명
- `work/playtest-checklist.md`: 실제 확인한 구매·출격 경로 기록

---

### Task 1: 기본 무기 목록과 타입

**Files:**
- Modify: `src/core/types.ts`
- Create: `src/data/starterWeapons.ts`
- Create: `src/data/starterWeapons.test.ts`

**Interfaces:**
- Consumes: 기존 `src/core/types.ts` 타입 구조
- Produces: `StarterWeaponId`, `StarterWeaponDefinition`, `STARTER_WEAPON_IDS`, `STARTER_WEAPON_DEFINITIONS`, `isStarterWeaponId`

- [ ] **Step 1: 기본 무기 계약의 실패 테스트 작성**

```ts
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
```

- [ ] **Step 2: 테스트가 올바른 이유로 실패하는지 확인**

Run: `npm.cmd run test:run -- src/data/starterWeapons.test.ts`

Expected: FAIL with module `./starterWeapons` not found or missing exports.

- [ ] **Step 3: 타입과 무기 목록 구현**

`src/core/types.ts`에 추가한다.

```ts
export type StarterWeaponId = "basic-laser" | "rapid-gun" | "wave-cannon";
```

`src/data/starterWeapons.ts`를 다음 계약으로 만든다.

```ts
import type { StarterWeaponId } from "../core/types";

export interface StarterWeaponDefinition {
  id: StarterWeaponId;
  name: string;
  summary: string;
  cost: number;
  attackDamageMultiplier: number;
  attackIntervalMultiplier: number;
}

export const STARTER_WEAPON_IDS: readonly StarterWeaponId[] = [
  "basic-laser",
  "rapid-gun",
  "wave-cannon",
];

export const STARTER_WEAPON_DEFINITIONS: Readonly<
  Record<StarterWeaponId, StarterWeaponDefinition>
> = {
  "basic-laser": {
    id: "basic-laser",
    name: "기본 레이저",
    summary: "공격력과 연사 속도가 고른 무기",
    cost: 100,
    attackDamageMultiplier: 1,
    attackIntervalMultiplier: 1,
  },
  "rapid-gun": {
    id: "rapid-gun",
    name: "연사총",
    summary: "공격력은 낮지만 빠르게 쏘는 무기",
    cost: 100,
    attackDamageMultiplier: 0.75,
    attackIntervalMultiplier: 0.65,
  },
  "wave-cannon": {
    id: "wave-cannon",
    name: "파동포",
    summary: "느리지만 한 발이 강한 무기",
    cost: 100,
    attackDamageMultiplier: 1.6,
    attackIntervalMultiplier: 1.5,
  },
};

export function isStarterWeaponId(value: unknown): value is StarterWeaponId {
  return typeof value === "string" && (STARTER_WEAPON_IDS as readonly string[]).includes(value);
}
```

- [ ] **Step 4: 무기 데이터 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/data/starterWeapons.test.ts`

Expected: PASS, 3 tests.

- [ ] **Step 5: 첫 작업 커밋**

```powershell
git add src/core/types.ts src/data/starterWeapons.ts src/data/starterWeapons.test.ts
git commit -m "feat: add starter weapon catalog"
```

---

### Task 2: 저장 버전 2와 기존 저장 이전

**Files:**
- Modify: `src/systems/SaveSystem.ts`
- Modify: `src/systems/SaveSystem.test.ts`
- Modify: `src/core/GameSession.test.ts`
- Modify: `src/ui/MenuController.test.ts`

**Interfaces:**
- Consumes: `StarterWeaponId`, `STARTER_WEAPON_IDS`, `isStarterWeaponId`
- Produces: `SaveData.parts`, `SaveData.ownedStarterWeaponIds`, `SaveData.equippedStarterWeaponId`, schema version 2 migration

- [ ] **Step 1: 기본 저장과 버전 1 이전 실패 테스트 작성**

`src/systems/SaveSystem.test.ts`의 기존 `researchData` 기대값을 `parts`로 바꾸고 다음 사례를 추가한다.

```ts
it("새 저장은 첫 무기 구매용 부품 100개와 빈 무기 상태를 만든다", () => {
  const save = loadSave(new MemoryStorage());

  expect(save).toEqual(expect.objectContaining({
    schemaVersion: 2,
    parts: 100,
    ownedStarterWeaponIds: [],
    equippedStarterWeaponId: null,
  }));
});

it("버전 1 저장은 기록을 보존하고 첫 구매 가능 금액만 보충한다", () => {
  const storage = new MemoryStorage();
  storage.setItem(SAVE_KEY, JSON.stringify({
    schemaVersion: 1,
    researchData: 40,
    unlockedUpgradeIds: ["shield-generator"],
    bestSurvivalMs: 123_456,
    bestDefeatedEnemies: 42,
    settings: { volume: 0.4, muted: true, screenShake: false },
  }));

  expect(loadSave(storage)).toEqual(expect.objectContaining({
    schemaVersion: 2,
    parts: 100,
    ownedStarterWeaponIds: [],
    equippedStarterWeaponId: null,
    bestSurvivalMs: 123_456,
    bestDefeatedEnemies: 42,
  }));
});

it("버전 2의 부품 0은 다시 100으로 채우지 않는다", () => {
  const storage = new MemoryStorage();
  storage.setItem(SAVE_KEY, JSON.stringify({
    ...DEFAULT_SAVE,
    parts: 0,
  }));

  expect(loadSave(storage).parts).toBe(0);
});

it("보유하지 않은 장착 무기와 알 수 없는 무기 ID를 개별 복구한다", () => {
  const storage = new MemoryStorage();
  storage.setItem(SAVE_KEY, JSON.stringify({
    ...DEFAULT_SAVE,
    ownedStarterWeaponIds: ["rapid-gun", "unknown"],
    equippedStarterWeaponId: "wave-cannon",
  }));

  expect(loadSave(storage)).toEqual(expect.objectContaining({
    ownedStarterWeaponIds: ["rapid-gun"],
    equippedStarterWeaponId: null,
  }));
});
```

- [ ] **Step 2: 저장 테스트 실패 확인**

Run: `npm.cmd run test:run -- src/systems/SaveSystem.test.ts`

Expected: FAIL because schema 2 and starter weapon fields do not exist.

- [ ] **Step 3: 저장 타입과 정규화 구현**

`SaveSystem.ts`의 공개 저장 계약을 다음과 같이 바꾼다.

```ts
export const SAVE_SCHEMA_VERSION = 2;

export interface SaveData {
  schemaVersion: number;
  parts: number;
  unlockedUpgradeIds: UpgradeId[];
  ownedStarterWeaponIds: StarterWeaponId[];
  equippedStarterWeaponId: StarterWeaponId | null;
  bestSurvivalMs: number;
  bestDefeatedEnemies: number;
  settings: SaveSettings;
}
```

기본값은 다음 값으로 만든다.

```ts
const DEFAULT_SAVE_TEMPLATE: SaveData = {
  schemaVersion: SAVE_SCHEMA_VERSION,
  parts: 100,
  unlockedUpgradeIds: [...INITIAL_UNLOCKED_UPGRADE_IDS],
  ownedStarterWeaponIds: [],
  equippedStarterWeaponId: null,
  bestSurvivalMs: 0,
  bestDefeatedEnemies: 0,
  settings: { volume: 0.7, muted: false, screenShake: true },
};
```

파싱 분기는 버전별로 명시한다.

```ts
function parseSave(value: unknown): SaveData {
  if (!isRecord(value)) return createDefaultSave();
  if (value.schemaVersion === 1) return migrateVersion1(value);
  if (value.schemaVersion === SAVE_SCHEMA_VERSION) return normalizeVersion2(value);
  return createDefaultSave();
}

function migrateVersion1(value: Record<string, unknown>): SaveData {
  const migratedParts = getNonNegativeSafeInteger(value.researchData, 0);
  return normalizeVersion2({
    ...value,
    schemaVersion: SAVE_SCHEMA_VERSION,
    parts: Math.max(100, migratedParts),
    ownedStarterWeaponIds: [],
    equippedStarterWeaponId: null,
  });
}
```

버전 2 정규화에서 무기 보유 목록을 중복 제거하고 장착 무기가 보유 목록에 없으면 `null`로 만든다. `createDefaultSave`와 `DEFAULT_SAVE`는 무기 배열과 설정 객체를 각각 복제·동결한다.

- [ ] **Step 4: 모든 테스트 헬퍼를 새 SaveData 계약으로 기계적으로 갱신**

각 테스트의 저장 객체에 다음 필드를 사용한다.

```ts
schemaVersion: 2,
parts: 100,
ownedStarterWeaponIds: ["basic-laser"],
equippedStarterWeaponId: "basic-laser",
```

기존 `researchData` 필드는 버전 1 이전 테스트에만 남긴다. 기존의 `지원하지 않는 스키마` 테스트 입력은 새 버전과 겹치지 않도록 `schemaVersion: 3`으로 바꾼다.

- [ ] **Step 5: 저장 테스트와 타입 검사 통과 확인**

Run: `npm.cmd run test:run -- src/systems/SaveSystem.test.ts`

Expected: PASS.

Run: `npm.cmd run typecheck`

Expected: PASS with no stale `SaveData.researchData` reference.

- [ ] **Step 6: 저장 이전 커밋**

```powershell
git add src/systems/SaveSystem.ts src/systems/SaveSystem.test.ts src/core/GameSession.test.ts src/ui/MenuController.test.ts
git commit -m "feat: migrate saves for starter weapons"
```

---

### Task 3: 무기 구매·장착·능력치 시스템

**Files:**
- Create: `src/systems/StarterWeaponSystem.ts`
- Create: `src/systems/StarterWeaponSystem.test.ts`

**Interfaces:**
- Consumes: `SaveData`, `RunState`, `StarterWeaponId`, `STARTER_WEAPON_DEFINITIONS`
- Produces: `purchaseStarterWeapon`, `equipStarterWeapon`, `applyStarterWeaponStats`

- [ ] **Step 1: 구매·장착 실패 테스트 작성**

```ts
it("무기를 구매하면 100 부품을 차감하고 보유·장착한다", () => {
  const save = createSave({ parts: 100, ownedStarterWeaponIds: [], equippedStarterWeaponId: null });

  expect(purchaseStarterWeapon(save, "rapid-gun")).toBe(true);
  expect(save.parts).toBe(0);
  expect(save.ownedStarterWeaponIds).toEqual(["rapid-gun"]);
  expect(save.equippedStarterWeaponId).toBe("rapid-gun");
});

it("중복 구매와 부품 부족 구매는 저장값을 바꾸지 않는다", () => {
  const owned = createSave({
    parts: 100,
    ownedStarterWeaponIds: ["basic-laser"],
    equippedStarterWeaponId: "basic-laser",
  });
  const poor = createSave({ parts: 99, ownedStarterWeaponIds: [], equippedStarterWeaponId: null });

  expect(purchaseStarterWeapon(owned, "basic-laser")).toBe(false);
  expect(purchaseStarterWeapon(poor, "wave-cannon")).toBe(false);
  expect(owned.parts).toBe(100);
  expect(poor.parts).toBe(99);
});

it("보유한 무기만 비용 없이 장착한다", () => {
  const save = createSave({
    parts: 0,
    ownedStarterWeaponIds: ["basic-laser", "wave-cannon"],
    equippedStarterWeaponId: "basic-laser",
  });

  expect(equipStarterWeapon(save, "wave-cannon")).toBe(true);
  expect(equipStarterWeapon(save, "rapid-gun")).toBe(false);
  expect(save.equippedStarterWeaponId).toBe("wave-cannon");
});
```

- [ ] **Step 2: 능력치 적용 실패 테스트 작성**

```ts
it("장착 무기 배율을 기본 전투 능력치에 한 번 적용한다", () => {
  const state = createInitialRunState();

  applyStarterWeaponStats(state, "rapid-gun");

  expect(state.player.combat.attackDamage).toBe(GAME_CONFIG.attackDamage * 0.75);
  expect(state.player.combat.attackIntervalMs).toBe(GAME_CONFIG.attackIntervalMs * 0.65);
});
```

- [ ] **Step 3: 테스트 실패 확인**

Run: `npm.cmd run test:run -- src/systems/StarterWeaponSystem.test.ts`

Expected: FAIL with missing module or missing functions.

- [ ] **Step 4: 최소 순수 시스템 구현**

```ts
export function purchaseStarterWeapon(saveData: SaveData, id: unknown): boolean {
  if (!isStarterWeaponId(id)) return false;
  const definition = STARTER_WEAPON_DEFINITIONS[id];
  if (saveData.ownedStarterWeaponIds.includes(id) || saveData.parts < definition.cost) return false;

  saveData.parts -= definition.cost;
  saveData.ownedStarterWeaponIds.push(id);
  saveData.equippedStarterWeaponId = id;
  return true;
}

export function equipStarterWeapon(saveData: SaveData, id: unknown): boolean {
  if (!isStarterWeaponId(id)) return false;
  if (!saveData.ownedStarterWeaponIds.includes(id)) return false;
  saveData.equippedStarterWeaponId = id;
  return true;
}

export function applyStarterWeaponStats(state: RunState, id: StarterWeaponId): void {
  const definition = STARTER_WEAPON_DEFINITIONS[id];
  state.player.combat.attackDamage *= definition.attackDamageMultiplier;
  state.player.combat.attackIntervalMs *= definition.attackIntervalMultiplier;
}
```

구매와 장착 함수는 런타임 입력을 직접 좁힌다. 테스트에서는 알 수 없는 문자열을 전달해 상태가 바뀌지 않고 `false`를 반환하는지 확인한다. 능력치 적용 함수는 저장 정규화를 거친 `StarterWeaponId`만 받는다.

- [ ] **Step 5: 시스템 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/systems/StarterWeaponSystem.test.ts`

Expected: PASS.

- [ ] **Step 6: 무기 시스템 커밋**

```powershell
git add src/systems/StarterWeaponSystem.ts src/systems/StarterWeaponSystem.test.ts
git commit -m "feat: add starter weapon purchases"
```

---

### Task 4: 새 게임 무기 적용과 획득 부품 저장 경계

**Files:**
- Modify: `src/core/types.ts`
- Modify: `src/systems/RunResultSystem.ts`
- Modify: `src/systems/RunResultSystem.test.ts`
- Modify: `src/core/GameSession.ts`
- Modify: `src/core/GameSession.test.ts`

**Interfaces:**
- Consumes: `applyStarterWeaponStats`, `SaveData.equippedStarterWeaponId`, `RunState.researchData`
- Produces: `RunResult.earnedParts`, 무기 효과가 적용된 `GameSession.restart`

- [ ] **Step 1: 부품 결과 실패 테스트 작성**

```ts
it("게임 종료 결과에 이번 게임에서 얻은 부품을 안전한 정수로 담는다", () => {
  const state = createInitialRunState();
  state.researchData = 37;

  expect(endRun(state)).toContainEqual({
    type: "run-ended",
    result: expect.objectContaining({ earnedParts: 37 }),
  });
});
```

`RunResult`를 직접 만드는 모든 테스트 객체에도 `earnedParts: 0`을 명시한다.

- [ ] **Step 2: 무기 적용과 재시작 중복 방지 실패 테스트 작성**

```ts
it("장착 무기를 새 게임과 재시작에 각각 한 번만 적용한다", () => {
  const save = createSaveData({ equippedStarterWeaponId: "wave-cannon" });
  const session = new GameSession(save, { next: () => 0 });

  expect(session.getState().player.combat.attackDamage).toBe(GAME_CONFIG.attackDamage * 1.6);
  expect(session.getState().player.combat.attackIntervalMs).toBe(
    GAME_CONFIG.attackIntervalMs * 1.5,
  );

  session.restart(save);
  expect(session.getState().player.combat.attackDamage).toBe(GAME_CONFIG.attackDamage * 1.6);
  expect(session.getState().player.combat.attackIntervalMs).toBe(
    GAME_CONFIG.attackIntervalMs * 1.5,
  );
});
```

- [ ] **Step 3: 실패 확인**

Run: `npm.cmd run test:run -- src/systems/RunResultSystem.test.ts src/core/GameSession.test.ts`

Expected: FAIL because `earnedParts` and starter weapon application are absent.

- [ ] **Step 4: 결과와 세션 초기화 구현**

`RunResult`에 다음 필드를 추가한다.

```ts
earnedParts: number;
```

`endRun` 결과에는 다음 값을 사용한다.

```ts
earnedParts: normalizeReward(state.researchData),
```

`GameSession`은 상태를 새로 만든 직후 장착 무기 효과를 적용한다.

```ts
private resetRun(saveData: Pick<SaveData, "unlockedUpgradeIds" | "equippedStarterWeaponId">): void {
  this.unlockedUpgradeIds = [...saveData.unlockedUpgradeIds];
  this.state = createInitialRunState();
  if (saveData.equippedStarterWeaponId !== null) {
    applyStarterWeaponStats(this.state, saveData.equippedStarterWeaponId);
  }
  this.accumulatedMs = 0;
  this.pendingBossDefeatId = null;
}
```

생성자와 `restart`가 모두 이 함수를 사용해 기본 상태를 매번 새로 만들도록 한다.

- [ ] **Step 5: 관련 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/systems/RunResultSystem.test.ts src/core/GameSession.test.ts`

Expected: PASS.

- [ ] **Step 6: 실행 경계 커밋**

```powershell
git add src/core/types.ts src/systems/RunResultSystem.ts src/systems/RunResultSystem.test.ts src/core/GameSession.ts src/core/GameSession.test.ts
git commit -m "feat: apply weapons and return earned parts"
```

---

### Task 5: 메뉴 구매 명령과 출격 차단

**Files:**
- Modify: `src/ui/MenuController.ts`
- Modify: `src/ui/MenuController.test.ts`

**Interfaces:**
- Consumes: `STARTER_WEAPON_DEFINITIONS`, `purchaseStarterWeapon`, `equipStarterWeapon`, `SaveData`
- Produces: `WeaponCardViewModel`, 확장된 `StartViewModel`, `buy-starter-weapon`, `equip-starter-weapon`

- [ ] **Step 1: 첫 구매와 출격 차단 실패 테스트 작성**

```ts
it("장착 무기가 없으면 시작과 스킬 구매를 거부한다", () => {
  const { actions, controller, persist } = createHarness({
    save: createSave({
      parts: 100,
      ownedStarterWeaponIds: [],
      equippedStarterWeaponId: null,
    }),
  });

  controller.handle({ type: "start" });
  controller.handle({ type: "unlock", upgradeId: "chain-lightning" });

  expect(actions.start).not.toHaveBeenCalled();
  expect(persist).not.toHaveBeenCalled();
  expect(controller.getSaveData().parts).toBe(100);
});

it("무기 구매 뒤 자동 장착하고 게임을 시작한다", () => {
  const { actions, controller, persist, view } = createHarness({
    save: createSave({
      parts: 100,
      ownedStarterWeaponIds: [],
      equippedStarterWeaponId: null,
    }),
  });

  controller.handle({ type: "buy-starter-weapon", weaponId: "basic-laser" });
  controller.handle({ type: "start" });

  expect(persist).toHaveBeenCalledOnce();
  expect(controller.getSaveData()).toEqual(expect.objectContaining({
    parts: 0,
    ownedStarterWeaponIds: ["basic-laser"],
    equippedStarterWeaponId: "basic-laser",
  }));
  expect(actions.start).toHaveBeenCalledOnce();
  expect(view.gameplayCount).toBe(1);
});
```

- [ ] **Step 2: 부품 보상 중복 방지 실패 테스트 작성**

```ts
it("게임 결과의 획득 부품을 한 번만 더해 저장한다", () => {
  const { controller, persist } = createHarness({ save: createSave({ parts: 20 }) });
  const event = {
    type: "run-ended",
    result: {
      status: "lost",
      stageNumber: 2,
      elapsedMs: 30_000,
      defeatedEnemies: 4,
      earnedParts: 17,
    },
  } as const;

  controller.handle(event);
  controller.handle(event);

  expect(persist).toHaveBeenCalledOnce();
  expect(controller.getSaveData().parts).toBe(37);
});
```

- [ ] **Step 3: 메뉴 테스트 실패 확인**

Run: `npm.cmd run test:run -- src/ui/MenuController.test.ts`

Expected: FAIL because weapon commands, parts, and start gating are absent.

- [ ] **Step 4: 화면 모델과 명령 구현**

```ts
export interface WeaponCardViewModel {
  id: StarterWeaponId;
  name: string;
  summary: string;
  cost: number;
  owned: boolean;
  equipped: boolean;
  canBuy: boolean;
}

export interface StartViewModel {
  parts: number;
  weaponCards: readonly WeaponCardViewModel[];
  unlockCards: readonly UnlockCardViewModel[];
  canStart: boolean;
}
```

명령 유니온에 다음 두 항목을 추가한다.

```ts
| { type: "buy-starter-weapon"; weaponId: StarterWeaponId }
| { type: "equip-starter-weapon"; weaponId: StarterWeaponId }
```

`beginRun` 첫 줄에서 장착 무기를 확인한다.

```ts
if (this.saveData.equippedStarterWeaponId === null) {
  this.showStart();
  return;
}
```

`unlockUpgrade`도 같은 조건에서 반환한다. 구매·장착에 성공하면 저장하고 `showStart()`로 화면 모델을 새로 만든다. `handleRunEnded`는 다음 안전 덧셈을 사용한다.

```ts
this.saveData.parts = Math.min(
  Number.MAX_SAFE_INTEGER,
  this.saveData.parts + result.earnedParts,
);
```

`cloneSave`는 `parts`, `ownedStarterWeaponIds`, `equippedStarterWeaponId`를 빠짐없이 복제한다. `buildStartViewModel`의 스킬 `canUnlock`은 장착 무기가 있을 때만 `true`가 될 수 있게 계산한다.

- [ ] **Step 5: 메뉴 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/ui/MenuController.test.ts`

Expected: PASS.

- [ ] **Step 6: 메뉴 흐름 커밋**

```powershell
git add src/ui/MenuController.ts src/ui/MenuController.test.ts
git commit -m "feat: gate runs behind starter purchases"
```

---

### Task 6: 로비 상점 UI와 한국 게임 용어

**Files:**
- Modify: `src/ui/DomMenuView.ts`
- Modify: `src/data/upgrades.ts`
- Create: `src/data/upgrades.test.ts`
- Modify: `src/styles/game-shell.css`
- Modify: `src/styles/responsive.css`

**Interfaces:**
- Consumes: `StartViewModel.weaponCards`, `StartViewModel.unlockCards`, `MenuCommand`
- Produces: 데스크톱·모바일 로비, 구매·장착 버튼, 승인된 사용자 문구

- [ ] **Step 1: 스킬 데이터 용어 계약을 테스트에 고정**

`src/data/upgrades.test.ts`를 다음 계약으로 만든다.

```ts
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
```

- [ ] **Step 2: 용어 테스트 실패 확인**

Run: `npm.cmd run test:run -- src/data/upgrades.test.ts`

Expected: FAIL with old skill names.

- [ ] **Step 3: 스킬 이름과 설명 교체**

`UPGRADE_DEFINITIONS`의 화면 문자열을 다음 기준으로 바꾼다.

```ts
overcharge: { name: "공격력 강화", description: "공격력이 20% 올라갑니다." }
"rapid-fire": { name: "공격 속도", description: "공격 속도가 12% 빨라집니다." }
"chain-lightning": { name: "연쇄 공격", description: "공격이 주변 적 1명에게 이어집니다." }
"piercing-core": { name: "관통탄", description: "탄환이 적 1명을 더 뚫고 지나갑니다." }
"dash-drive": { name: "부스트 충전", description: "부스트를 15% 더 자주 쓸 수 있습니다." }
"pickup-field": { name: "아이템 자석", description: "아이템을 줍는 범위가 30% 넓어집니다." }
"shield-generator": { name: "보호막", description: "20초마다 피해를 한 번 막아 줍니다." }
"bio-repair": { name: "체력 회복", description: "고르면 체력을 15 회복합니다." }
```

- [ ] **Step 4: DomMenuView를 하나의 로비로 구성**

`game-start` 안에 제목, `보유 부품`, 무기 상점, 스킬 상점, 시작 버튼을 순서대로 만든다. 기존 별도 `researchElement`와 `UPGRADE_LABELS` 중복 표는 제거하고 `UPGRADE_DEFINITIONS[id].name`을 사용한다.

시작 버튼은 다음 규칙으로 갱신한다.

```ts
this.startButton.disabled = !model.canStart;
this.startButton.textContent = model.canStart ? "게임 시작" : "무기를 먼저 구매하세요";
```

무기 버튼 명령은 다음 분기로 만든다.

```ts
if (card.equipped) {
  button.textContent = "장착 중";
  button.disabled = true;
} else if (card.owned) {
  button.textContent = "장착하기";
  button.addEventListener("click", () =>
    this.onCommand({ type: "equip-starter-weapon", weaponId: card.id }),
  );
} else if (card.canBuy) {
  button.textContent = `${card.cost} 부품으로 구매`;
  button.addEventListener("click", () =>
    this.onCommand({ type: "buy-starter-weapon", weaponId: card.id }),
  );
} else {
  button.textContent = "부품 부족";
  button.disabled = true;
}
```

나머지 메뉴 문구는 설계 표에 맞춰 `게임 나가기`, `게임 결과`, `로비로 돌아가기`, `게임 파일 오류`, `레벨업 보상`, `스킬 상점`, `보유 중`으로 바꾼다.

- [ ] **Step 5: 데스크톱과 모바일 CSS 구현**

로비 자체는 전체 화면 오버레이이며 반복 상품만 8px 이하 카드로 표시한다.

```css
.game-start {
  inset: 0;
  width: auto;
  max-height: none;
  transform: none;
  overflow-y: auto;
  border: 0;
  border-radius: 0;
  padding: max(20px, env(safe-area-inset-top))
    max(20px, env(safe-area-inset-right))
    max(20px, env(safe-area-inset-bottom))
    max(20px, env(safe-area-inset-left));
}

.lobby-content {
  display: grid;
  width: min(960px, 100%);
  margin: auto;
  gap: 16px;
}

.weapon-options {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
```

`responsive.css`에서 720px 이하 또는 높이 480px 이하일 때 상품을 한 열로 바꾼다.

```css
@media (max-width: 720px), (max-height: 480px) {
  .weapon-options,
  .skill-options {
    grid-template-columns: 1fr;
  }

  .game-start {
    text-align: left;
  }
}
```

- [ ] **Step 6: 용어와 관련 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/data/upgrades.test.ts src/ui/MenuController.test.ts`

Expected: PASS.

Run: `rg -n "격리구역|연구 해금|연구 데이터|과충전|고속 방전|연쇄 방전|관통 코어|긴급 추진기|자기장 회수기|생체 복구|작전 종료|작전 결과|기지로 복귀|에셋 오류" src/ui src/data src/app README.md`

Expected: no user-facing matches. Internal test descriptions and historical design documents are outside this scan.

- [ ] **Step 7: 로비 UI 커밋**

```powershell
git add src/ui/DomMenuView.ts src/data/upgrades.ts src/data/upgrades.test.ts src/styles/game-shell.css src/styles/responsive.css
git commit -m "feat: build starter shop lobby"
```

---

### Task 7: 전체 검증·브라우저 점검·문서

**Files:**
- Modify: `README.md`
- Modify: `work/playtest-checklist.md`

**Interfaces:**
- Consumes: 완성된 저장·구매·게임·UI 흐름
- Produces: 재현 가능한 검증 기록과 배포 준비 상태

- [ ] **Step 1: README에 실제 플레이 흐름 기록**

다음 내용을 짧게 추가한다.

```markdown
## 첫 게임 시작

1. 처음 받은 부품 100개로 기본 무기 하나를 구매합니다.
2. 구매한 무기는 바로 장착됩니다.
3. `게임 시작`을 눌러 네온 시티로 들어갑니다.
4. 게임에서 모은 부품은 게임이 끝나면 장비 상점에 저장됩니다.
```

- [ ] **Step 2: 관련 테스트부터 실행**

Run: `npm.cmd run test:run -- src/data/starterWeapons.test.ts src/data/upgrades.test.ts src/systems/StarterWeaponSystem.test.ts src/systems/SaveSystem.test.ts src/systems/RunResultSystem.test.ts src/core/GameSession.test.ts src/ui/MenuController.test.ts`

Expected: all targeted files pass.

- [ ] **Step 3: 전체 자동 검증 실행**

Run: `npm.cmd run test:run`

Expected: all test files pass.

Run: `npm.cmd run typecheck`

Expected: exit code 0.

Run: `npm.cmd run build`

Expected: exit code 0. Phaser bundle size warning may remain, but no build error is allowed.

Run: `git diff --check`

Expected: no whitespace errors.

- [ ] **Step 4: 기존 개발 서버 확인 후 하나만 시작**

먼저 아래 요청으로 기존 서버를 확인한다.

```powershell
Invoke-WebRequest -Uri "http://127.0.0.1:5173" -TimeoutSec 2 -UseBasicParsing
```

응답이 있으면 그 서버를 재사용한다. 응답이 없을 때만 아래 명령을 한 번 실행한다.

```powershell
Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev" -WorkingDirectory $PWD -WindowStyle Hidden -RedirectStandardOutput "work/dev-server.log" -RedirectStandardError "work/dev-server-error.log" -PassThru
```

`work/dev-server-error.log`의 마지막 40줄에 시작 오류가 있으면 그 원인을 수정한다. 다른 포트나 실행 방식을 반복해서 시도하지 않는다.

- [ ] **Step 5: 데스크톱 구매 경로 브라우저 검증**

1440×900 뷰포트에서 새 저장 상태로 다음을 확인한다.

1. 부품 100개와 무기 세 개가 보인다.
2. 시작 버튼이 `무기를 먼저 구매하세요` 상태로 비활성화돼 있다.
3. `연사총`을 구매하면 부품이 0이 되고 `장착 중`으로 바뀐다.
4. 시작 버튼이 `게임 시작`으로 활성화된다.
5. 게임 시작 후 HUD와 플레이 화면이 정상 표시된다.
6. 화면 중앙과 시작 버튼, 상품명이 서로 겹치지 않는다.

- [ ] **Step 6: 스마트폰 가로 구매 경로 브라우저 검증**

844×390 뷰포트에서 다음을 확인한다.

1. 로비가 전체 화면 안에서 세로로 스크롤된다.
2. 상품이 한 열로 표시되고 모든 버튼이 48px 이상이다.
3. 구매 → 장착 → 게임 시작이 터치로 가능하다.
4. 시작 후 조이스틱과 `부스트` 버튼이 플레이 화면을 과도하게 가리지 않는다.

- [ ] **Step 7: 새로고침 저장 검증**

구매 직후 페이지를 새로고침해 보유 무기, 장착 무기와 남은 부품이 유지되는지 확인한다. 버전 1 저장 샘플도 브라우저 저장소에 넣어 기록 보존과 부품 100개 보충이 한 번만 일어나는지 확인한다.

- [ ] **Step 8: 플레이테스트 기록과 최종 커밋**

실제로 확인한 항목만 `work/playtest-checklist.md`에 체크하고 테스트 개수를 실제 출력과 맞춘다.

```powershell
git add README.md work/playtest-checklist.md
git commit -m "docs: record starter shop verification"
```

- [ ] **Step 9: 최종 변경 범위 확인**

Run: `git status --short --branch`

Expected: clean working tree on `codex/starter-shop-terminology`.

Run: `git log --oneline --decorate --max-count=10`

Expected: 설계 커밋 뒤에 각 구현 단계의 작은 커밋이 순서대로 표시된다.
