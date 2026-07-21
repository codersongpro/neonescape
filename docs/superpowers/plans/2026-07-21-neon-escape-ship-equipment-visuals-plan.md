# NEON ESCAPE 비행선·장비·외형 성장 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 보스 장비 수집, 로비 장착, 부품 기반 비행선 영구 성장, 단계별 비행선·무기 외형 변화를 저장 가능한 하나의 성장 시스템으로 만든다.

**Architecture:** `SaveSystem v2`가 영구 상태의 단일 원본이고 `EquipmentSystem`과 `ShipUpgradeSystem`이 검증된 변경만 만든다. 능력치 계산과 외형 단계 계산은 각각 순수 함수로 분리하고, Phaser와 로비 미리보기가 같은 외형 선택 함수를 사용한다.

**Tech Stack:** TypeScript 7, Phaser 3.90, Vite 8, Vitest 4, DOM/CSS, image generation, sprite normalization

## Global Constraints

- 저장 키 `neon-escape.save.v1`은 유지하고 `schemaVersion`만 2로 올린다.
- v1의 연구 데이터, 열린 스킬, 생존 시간, 처치 수, 설정을 잃지 않는다.
- 비행선 업그레이드는 4종, 각 0~5단계다.
- 장비 슬롯은 무기, 갑옷, 보조 장치 각 1개다.
- 장비 효과는 지상·비행 모두, 비행선 업그레이드는 비행에만 적용한다.
- 외형은 능력치 계산이나 충돌 크기를 바꾸지 않는다.
- 모든 영구 재화와 기록은 0 이상의 안전한 정수로 검증한다.

---

### Task 1: SaveSystem v2와 v1 마이그레이션

**Files:**
- Modify: `src/systems/SaveSystem.ts`
- Modify: `src/systems/SaveSystem.test.ts`
- Modify: `src/ui/MenuController.ts`
- Modify: `src/ui/MenuController.test.ts`
- Modify: `src/app/createGameApp.ts`
- Modify: `src/game/AudioSystem.test.ts`

**Interfaces:**
- Produces: `ShipUpgradeId`, `EquipmentId`, `EquipmentSlot`, `EquippedGear`
- Changes: `SaveData` to v2 fields
- Keeps: `loadSave(storage)`, `writeSave(storage, data)` API

- [ ] **Step 1: v1 마이그레이션 실패 테스트 작성**

```ts
it("v1 저장을 v2로 옮기며 기존 진행을 보존한다", () => {
  storage.setItem(SAVE_KEY, JSON.stringify({
    schemaVersion: 1,
    researchData: 125,
    unlockedUpgradeIds: ["overcharge", "chain-lightning"],
    bestSurvivalMs: 220_000,
    bestDefeatedEnemies: 40,
    settings: { volume: 0.6, muted: true, screenShake: false },
  }));
  expect(loadSave(storage)).toEqual(expect.objectContaining({
    schemaVersion: 2,
    parts: 125,
    unlockedUpgradeIds: expect.arrayContaining(["overcharge", "chain-lightning"]),
    shipUpgrades: { firepower: 0, hull: 0, engine: 0, supportGun: 0 },
    ownedEquipmentIds: [],
    equipped: { weapon: null, armor: null, support: null },
    bestRunMs: 220_000,
    bestDefeatedEnemies: 40,
    settings: {
      masterVolume: 0.6,
      musicVolume: 0.65,
      effectsVolume: 0.8,
      muted: true,
      screenShake: false,
    },
  }));
});
```

손상된 개별 필드, 알 수 없는 장비, 슬롯 불일치, 0~5 밖 단계, 소수·무한대·MAX_SAFE_INTEGER 경계를 테스트한다.

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/systems/SaveSystem.test.ts src/ui/MenuController.test.ts src/game/AudioSystem.test.ts`

Expected: v2 필드와 변환이 없어 실패.

- [ ] **Step 3: v2 타입과 기본값 구현**

```ts
export interface SaveData {
  schemaVersion: 2;
  parts: number;
  unlockedUpgradeIds: UpgradeId[];
  shipUpgrades: Record<ShipUpgradeId, number>;
  ownedEquipmentIds: EquipmentId[];
  equipped: Record<EquipmentSlot, EquipmentId | null>;
  bestStage: number;
  bestRunMs: number;
  bestDefeatedEnemies: number;
  settings: {
    masterVolume: number;
    musicVolume: number;
    effectsVolume: number;
    muted: boolean;
    screenShake: boolean;
  };
}
```

`normalizeSave`는 schema 1이면 전용 `migrateV1`, schema 2이면 필드별 `normalizeV2`, 그 외는 새 기본값을 반환한다. 기본 최고 스테이지는 1이다.

- [ ] **Step 4: 모든 소비 코드의 컴파일 오류 최소 수정**

MenuController의 `researchData` 참조를 일시적으로 `parts`로 바꾸고 AudioSystem 생성 시 `masterVolume`을 전달한다. 새 음악·효과음 필드는 오디오 계획 전까지 저장만 한다.

- [ ] **Step 5: 마이그레이션과 타입 검사 통과 확인**

Run: `npm.cmd run test:run -- src/systems/SaveSystem.test.ts src/ui/MenuController.test.ts src/game/AudioSystem.test.ts`

Run: `npm.cmd run typecheck`

Expected: v1 보존, v2 정규화, 기존 소비 코드 타입 검사 통과.

- [ ] **Step 6: 커밋**

```powershell
git add src/systems/SaveSystem.ts src/systems/SaveSystem.test.ts src/ui/MenuController.test.ts src/game/AudioSystem.test.ts src/ui/MenuController.ts src/app/createGameApp.ts
git commit -m "feat: migrate progression saves to v2"
```

### Task 2: 영구 장비 데이터와 보스 상자

**Files:**
- Create: `src/data/equipment.ts`
- Create: `src/data/equipment.test.ts`
- Create: `src/systems/EquipmentSystem.ts`
- Create: `src/systems/EquipmentSystem.test.ts`
- Modify: `src/core/types.ts`
- Modify: `src/core/GameSession.ts`
- Modify: `src/core/GameSession.test.ts`

**Interfaces:**
- `EquipmentRarity = "common" | "advanced" | "rare"`
- `rollBossEquipment(stageNumber, ownedIds, random): EquipmentReward`
- `equipItem(saveData, equipmentId): boolean`
- `EquipmentReward = { kind: "new"; equipmentId } | { kind: "duplicate"; equipmentId; parts }`
- Extends: `RunResult` with `obtainedEquipmentIds: EquipmentId[]` and `earnedParts: number`

- [ ] **Step 1: 장비·등급 경계 실패 테스트 작성**

```ts
it.each([
  [1, 0.699999, "common"], [1, 0.7, "advanced"], [1, 0.95, "rare"],
  [4, 0.499999, "common"], [4, 0.5, "advanced"], [4, 0.85, "rare"],
  [8, 0.349999, "common"], [8, 0.35, "advanced"], [8, 0.75, "rare"],
] as const)("스테이지 %i, 난수 %s는 %s 장비다", (stage, roll, rarity) => {
  expect(rollEquipmentRarity(stage, roll)).toBe(rarity);
});
```

중복 교환 5/12/25 부품, 보유 장비 추가, 슬롯 불일치 장착 거부, 같은 장비 재장착의 멱등성을 테스트한다. `run-ended` 처리에서는 최고 스테이지, 최장 플레이 시간, 최다 처치가 각각 기존 기록과 새 결과 중 큰 값으로 저장되고 낮은 기록으로 덮어쓰이지 않는지 검증한다.

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/data/equipment.test.ts src/systems/EquipmentSystem.test.ts src/core/GameSession.test.ts`

Expected: 장비 데이터와 보상 이벤트가 없어 실패.

- [ ] **Step 3: 9개 장비 정의 구현**

```ts
export interface EquipmentDefinition {
  id: EquipmentId;
  slot: EquipmentSlot;
  rarity: EquipmentRarity;
  name: string;
  attackMultiplier?: number;
  maxHealthBonus?: number;
  moveSpeedMultiplier?: number;
  pickupRadiusMultiplier?: number;
}
```

설계 문서의 `낡은 레이저`, `개량 레이저`, `별빛 포`, 갑옷 3개, 보조 장치 3개를 정확한 수치로 기록한다.

- [ ] **Step 4: 보스 상자와 GameSession 이벤트 연결**

보스 처치 시 장비 판정을 한 번 실행하고 `gear-obtained` 이벤트에 보상 스냅샷을 넣는다. GameSession은 현재 도전에서 새로 얻은 장비 ID와 중복으로 얻은 부품 합계를 RunState에 누적하고 게임 오버 RunResult에 복사한다. 영구 저장 변경은 MenuController가 이벤트를 한 번만 처리하게 한다. 중복이면 부품을 안전하게 더한다.

`run-ended`를 처리할 때 `bestStage = Math.max(bestStage, result.stageNumber)`, `bestRunMs = Math.max(bestRunMs, result.elapsedMs)`, `bestDefeatedEnemies = Math.max(bestDefeatedEnemies, result.defeatedEnemies)`를 적용하고 한 번 저장한다. 결과 화면에는 새 장비 이름과 중복 장비로 얻은 부품 합계도 함께 표시한다.

- [ ] **Step 5: 관련 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/data/equipment.test.ts src/systems/EquipmentSystem.test.ts src/core/GameSession.test.ts src/ui/MenuController.test.ts`

Expected: 등급, 중복, 장착, 보상 단발 처리 테스트 통과.

- [ ] **Step 6: 커밋**

```powershell
git add src/data/equipment.ts src/data/equipment.test.ts src/systems/EquipmentSystem.ts src/systems/EquipmentSystem.test.ts src/core/types.ts src/core/GameSession.ts src/core/GameSession.test.ts src/ui/MenuController.ts src/ui/MenuController.test.ts
git commit -m "feat: add permanent boss equipment"
```

### Task 3: 비행선 영구 업그레이드와 스킬 상점

**Files:**
- Create: `src/data/shipUpgrades.ts`
- Create: `src/data/shipUpgrades.test.ts`
- Create: `src/systems/ShipUpgradeSystem.ts`
- Create: `src/systems/ShipUpgradeSystem.test.ts`
- Modify: `src/ui/MenuController.ts`
- Modify: `src/ui/MenuController.test.ts`

**Interfaces:**
- `getShipUpgradeCost(level): number | null`
- `purchaseShipUpgrade(saveData, id): boolean`
- `purchaseSkill(saveData, upgradeId): boolean`

- [ ] **Step 1: 비용과 검증 실패 테스트 작성**

```ts
it.each([[0, 20], [1, 40], [2, 70], [3, 110], [4, 160], [5, null]] as const)(
  "%i단계의 다음 비용은 %s다",
  (level, cost) => expect(getShipUpgradeCost(level)).toBe(cost),
);

it("부품 부족과 최대 단계 구매는 저장값을 바꾸지 않는다", () => {
  const save = createV2Save({ parts: 19 });
  expect(purchaseShipUpgrade(save, "firepower")).toBe(false);
  expect(save.shipUpgrades.firepower).toBe(0);
});
```

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/data/shipUpgrades.test.ts src/systems/ShipUpgradeSystem.test.ts src/ui/MenuController.test.ts`

Expected: 업그레이드 시스템과 새 메뉴 명령이 없어 실패.

- [ ] **Step 3: 업그레이드와 스킬 구매 구현**

화력, 장갑, 엔진, 보조 포탑의 이름·설명·비용을 데이터로 둔다. 구매는 `parts >= cost`, 안전 정수, 단계 0~4 조건을 모두 만족할 때만 차감과 단계 증가를 함께 수행한다. 스킬 비용은 연쇄 번개 100, 관통탄 150, 보호막 200을 유지한다.

- [ ] **Step 4: MenuController 명령과 저장 연결**

`upgrade-ship`, `learn-skill`, `equip-gear` 명령을 추가한다. 성공한 변경만 `writeSave`하고 ViewModel을 다시 만든다. 실패한 구매는 저장을 호출하지 않는다.

- [ ] **Step 5: 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/data/shipUpgrades.test.ts src/systems/ShipUpgradeSystem.test.ts src/ui/MenuController.test.ts`

Expected: 비용, 최대 단계, 스킬 중복, 저장 단발 호출 테스트 통과.

- [ ] **Step 6: 커밋**

```powershell
git add src/data/shipUpgrades.ts src/data/shipUpgrades.test.ts src/systems/ShipUpgradeSystem.ts src/systems/ShipUpgradeSystem.test.ts src/ui/MenuController.ts src/ui/MenuController.test.ts
git commit -m "feat: add ship and skill purchases"
```

### Task 4: 영구 성장 능력치 적용 순서

**Files:**
- Create: `src/systems/LoadoutSystem.ts`
- Create: `src/systems/LoadoutSystem.test.ts`
- Modify: `src/core/state.ts`
- Modify: `src/systems/PlayerSystem.ts`
- Modify: `src/systems/PlayerSystem.test.ts`
- Modify: `src/systems/ProgressionSystem.ts`
- Modify: `src/systems/ProgressionSystem.test.ts`
- Modify: `src/core/GameSession.ts`
- Modify: `src/core/GameSession.test.ts`

**Interfaces:**
- `createPlayerForMode(saveData, mode): PlayerState`
- `applyPersistentBonuses(base, saveData, mode): PlayerCombatStats`
- Consumes: equipment definitions and ship upgrade levels

- [ ] **Step 1: 적용 순서 실패 테스트 작성**

```ts
it("장비는 두 모드에 적용하고 비행선 업그레이드는 비행에만 적용한다", () => {
  const save = equippedSave({ weapon: "star-cannon", firepower: 2 });
  const ground = createPlayerForMode(save, "ground");
  const flight = createPlayerForMode(save, "flight");
  expect(ground.combat.attackDamage).toBeCloseTo(11.8);
  expect(flight.combat.attackDamage).toBeCloseTo(11.8 * 1.2);
});
```

지상↔비행 전환을 반복해도 영구 배율이 두 번 적용되지 않고 현재 체력 비율을 새 최대 체력 안에서 보존하는 테스트를 추가한다.

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/systems/LoadoutSystem.test.ts src/core/GameSession.test.ts`

Expected: 모드별 기본 능력치 생성이 없어 실패.

- [ ] **Step 3: 순수 능력치 계산 구현**

앞선 전투 상점 계획에서 추가한 `PlayerState.maxHealth`를 재사용한다. 기본값 → 장비 → 비행 모드일 때 비행선 업그레이드 순서로 계산한다. 전투 상점 수치는 RunState의 별도 임시 배율로 유지하고 영구 능력치를 다시 만들 때 마지막에 적용한다. `createPlayerForMode`는 입력 저장값을 변경하지 않는다.

- [ ] **Step 4: 스테이지 전환 연결**

`advanceStage`는 모드가 바뀔 때 플레이어 스프라이트용 모드와 능력치를 다시 계산한다. 위치는 중앙으로, 체력은 `min(newMaxHealth, oldHealth / oldMaxHealth * newMaxHealth)`로 옮긴다. 경험치, 레벨, 코인, 임시 강화는 유지한다.

- [ ] **Step 5: 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/systems/LoadoutSystem.test.ts src/systems/PlayerSystem.test.ts src/systems/ProgressionSystem.test.ts src/core/GameSession.test.ts`

Expected: 적용 순서, 중복 방지, 체력 비율, 모드 전환 테스트 통과.

- [ ] **Step 6: 커밋**

```powershell
git add src/systems/LoadoutSystem.ts src/systems/LoadoutSystem.test.ts src/core/state.ts src/systems/PlayerSystem.ts src/systems/PlayerSystem.test.ts src/systems/ProgressionSystem.ts src/systems/ProgressionSystem.test.ts src/core/GameSession.ts src/core/GameSession.test.ts
git commit -m "feat: apply equipment and ship stats"
```

### Task 5: 외형 단계 순수 규칙

**Files:**
- Create: `src/game/shipVisuals.ts`
- Create: `src/game/shipVisuals.test.ts`

**Interfaces:**
- `getShipHullTier(totalUpgradeLevel): 0 | 1 | 2 | 3 | 4`
- `getShipPartTier(upgradeLevel): 0 | 1 | 2 | 3`
- `getShipGlowStep(upgradeLevel): 0 | 1 | 2`
- `getWeaponVisualTier(equipmentId): 0 | 1 | 2`
- `getCombatEffectTier(upgradeStacks, shopPurchases): 0 | 1 | 2 | 3`

- [ ] **Step 1: 모든 경계 실패 테스트 작성**

```ts
it.each([[0, 0], [4, 0], [5, 1], [10, 2], [15, 3], [20, 4]] as const)(
  "전체 단계 %i는 몸체 %i다",
  (sum, tier) => expect(getShipHullTier(sum)).toBe(tier),
);

it.each([[0, 0], [1, 1], [2, 1], [3, 2], [4, 2], [5, 3]] as const)(
  "부품 단계 %i는 이미지 단계 %i다",
  (level, tier) => expect(getShipPartTier(level)).toBe(tier),
);
```

장비 없음·일반→0, 고급→1, 희귀→2와 임시 화력 합계 경계를 테스트한다.

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/game/shipVisuals.test.ts`

Expected: 외형 함수 파일이 없어 실패.

- [ ] **Step 3: 최소 순수 함수 구현**

모든 입력은 유한한 0 이상 정수로 정규화한다. 2·4단계의 GlowStep은 각각 1·2, 그 외 단계는 현재 중간 밝기 규칙에 맞는 값을 반환한다. 외형 함수는 Phaser와 DOM을 import하지 않는다.

- [ ] **Step 4: 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/game/shipVisuals.test.ts`

Expected: 몸체, 부품, 밝기, 무기, 탄환 효과 경계 테스트 통과.

- [ ] **Step 5: 커밋**

```powershell
git add src/game/shipVisuals.ts src/game/shipVisuals.test.ts
git commit -m "feat: define ship visual progression"
```

### Task 6: 모듈형 비행선과 무기 에셋

**Files:**
- Create: `public/assets/sprites/ship-hull-tier-1.png` through `ship-hull-tier-4.png`
- Create: 12 component PNGs under `public/assets/sprites/ship-parts/`
- Create: 3 ground weapon PNGs under `public/assets/sprites/weapons/ground/`
- Create: 3 ship weapon PNGs under `public/assets/sprites/weapons/ship/`
- Modify: `src/data/assetManifest.ts`
- Modify: `src/data/assetManifest.test.ts`

**Interfaces:**
- Produces stable asset keys `ship-hull-tier-0..4`
- Produces `ship-{firepower|armor|engine|support}-tier-{1|2|3}`
- Produces `ground-weapon-tier-0..2`, `ship-weapon-tier-0..2`

- [ ] **Step 1: 전체 manifest 실패 테스트 작성**

`assetManifest.test.ts`에 23개 외형 에셋의 정확한 key→path 객체를 추가한다. 중복 키·경로 금지 테스트는 유지한다.

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/data/assetManifest.test.ts`

Expected: 새 키가 없어 실패.

- [ ] **Step 3: 승인된 혼합형 에셋 생성과 정규화**

이미지 생성 도구와 `game-studio:sprite-pipeline`을 사용한다. 모든 비행선 레이어는 `256×256`, 투명 배경, 같은 중심점, 위쪽 방향이다. 먼저 tier 0 몸체를 기준 이미지로 사용하고 몸체 4개와 부품 12개가 같은 앵커에 맞도록 생성·정규화한다. 무기는 투명 배경이며 지상과 비행 각각 3단계다.

- [ ] **Step 4: 레이어 합성 사전 검사**

각 몸체에 화력·장갑·엔진·포탑 tier 1/2/3을 겹친 PNG 미리보기를 `work/visual-checks/`에 생성한다. 최종 게임 에셋만 Git에 추가하고 미리보기는 `work/` 규칙에 따라 커밋하지 않는다. 잘림, 앵커 이동, 배경 잔여 픽셀이 있으면 정규화를 다시 한다.

- [ ] **Step 5: manifest와 로더 검증**

Run: `npm.cmd run test:run -- src/data/assetManifest.test.ts src/game/scenes/BootScene.test.ts`

Expected: 모든 키·경로와 재시도 로드 테스트 통과.

- [ ] **Step 6: 커밋**

```powershell
git add public/assets/sprites src/data/assetManifest.ts src/data/assetManifest.test.ts
git commit -m "feat: add modular ship and weapon assets"
```

### Task 7: Phaser 외형 합성과 로비 미리보기

**Files:**
- Modify: `src/game/scenes/GameScene.ts`
- Modify: `src/game/scenes/GameScene.test.ts`
- Create: `src/ui/shipPreviewModel.ts`
- Create: `src/ui/shipPreviewModel.test.ts`
- Create: `src/ui/ShipPreview.ts`
- Modify: `src/ui/DomMenuView.ts`
- Modify: `src/ui/MenuController.ts`
- Modify: `src/ui/MenuController.test.ts`
- Modify: `src/styles/game-shell.css`
- Modify: `src/styles/responsive.css`

**Interfaces:**
- Consumes: Task 5 visual selectors
- `ShipPreview.render(model: ShipVisualModel): void`
- `ShipVisualModel` contains hullTier, four part tiers, glow steps, weapon tier

- [ ] **Step 1: 스프라이트 재사용과 미리보기 실패 테스트 작성**

`GameScene.test.ts`는 단계 변경 뒤 비행선 레이어 수가 고정되고 텍스처·visible·alpha만 바뀌는지 검증한다. `shipPreviewModel.test.ts`는 같은 SaveData가 GameScene용 모델과 동일한 텍스처 키를 만드는지 검증한다.

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/game/scenes/GameScene.test.ts src/ui/shipPreviewModel.test.ts src/ui/MenuController.test.ts`

Expected: 모듈 레이어와 로비 화면이 없어 실패.

- [ ] **Step 3: Phaser 컨테이너 구현**

엔진, 몸체, 장갑, 주포, 보조 포탑, 조명 순서의 스프라이트 6개를 `shipLayer` 안에 한 번 만든다. 미사용 부품은 숨긴다. 2·4단계는 alpha와 엔진 scaleY만 바꾼다. 지상 요원은 몸체와 무기 스프라이트를 각각 한 번 만들고 무기 텍스처만 교체한다.

- [ ] **Step 4: 로비 비행선·장비 화면 구현**

`buildShipPreviewModel(saveData)`가 6개 레이어의 texture key, 표시 여부, alpha, scale 값을 만든다. 로비 미리보기는 이 모델과 CSS로 겹친 PNG 이미지 6개를 사용한다. 비행선 탭에는 4개 업그레이드와 비용, 장비 탭에는 세 슬롯과 보유 장비를 표시한다. 카드 안에 카드를 중첩하지 않고 한 개의 전체 화면 메뉴 안에서 행과 탭으로 구분한다.

- [ ] **Step 5: UI·렌더 테스트와 타입 검사**

Run: `npm.cmd run test:run -- src/game/scenes/GameScene.test.ts src/ui/shipPreviewModel.test.ts src/ui/MenuController.test.ts`

Run: `npm.cmd run typecheck`

Expected: 외형 선택, 레이어 수 고정, 로비와 전투 일치, 타입 검사 통과.

- [ ] **Step 6: 커밋**

```powershell
git add src/game/scenes/GameScene.ts src/game/scenes/GameScene.test.ts src/ui src/styles
git commit -m "feat: show evolving ship and weapons"
```

### Task 8: 영구 성장 전체 검증과 문서

**Files:**
- Modify: `README.md`
- Modify: `work/playtest-checklist.md`
- Modify: `work/sdd/progress.md`

- [ ] **Step 1: 집중 회귀 테스트**

Run: `npm.cmd run test:run -- src/systems/SaveSystem.test.ts src/systems/EquipmentSystem.test.ts src/systems/ShipUpgradeSystem.test.ts src/systems/LoadoutSystem.test.ts src/game/shipVisuals.test.ts src/game/scenes/GameScene.test.ts src/ui/MenuController.test.ts`

Expected: 저장 마이그레이션부터 외형 표시까지 통과.

- [ ] **Step 2: 전체 자동 검증**

Run: `npm.cmd run test:run`

Run: `npm.cmd run build`

Expected: 모든 테스트와 빌드 통과. 기존 Phaser 청크 경고만 허용.

- [ ] **Step 3: 대표 사용자 경로 수동 점검**

`보스 처치 → 새 장비 획득 → 게임 오버 → 로비 장착 → 비행선 업그레이드 → 비행 스테이지 외형 확인`을 일반 브라우저에서 확인한다. 업그레이드 0/5/10/15/20 합계는 테스트 저장값으로 각각 확인한다.

- [ ] **Step 4: 문서 갱신**

README에 부품, 장비 등급, 장착, 비행선 비용과 외형 변화를 설명한다. 실제 확인한 데스크톱·모바일 화면만 체크리스트에 기록한다.

- [ ] **Step 5: 커밋**

```powershell
git add README.md work/playtest-checklist.md work/sdd/progress.md
git commit -m "docs: record progression verification"
```
