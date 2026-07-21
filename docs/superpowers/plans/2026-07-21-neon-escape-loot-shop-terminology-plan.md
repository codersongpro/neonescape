# NEON ESCAPE 아이템·전투 상점·용어 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 적이 경험치 구슬·코인·소모품을 떨어뜨리고, 보스 뒤 전투 상점에서 코인으로 임시 강화를 구매하게 하며 화면 용어를 자연스러운 한국 게임 표현으로 바꾼다.

**Architecture:** `PickupSystem`은 드롭 생성과 수집만, `ShopSystem`은 상품·가격·구매만 소유한다. `GameSession`이 두 시스템의 이벤트를 연결하고 DOM 메뉴가 상점과 레벨업 화면을 표시한다.

**Tech Stack:** TypeScript 7, Phaser 3.90, Vite 8, Vitest 4, DOM/CSS

## Global Constraints

- 이 계획은 무한 스테이지 계획의 `shopping` 상태와 `advanceStage()` 계약을 소비한다.
- 경험치는 현재 도전, 코인은 현재 도전, 부품은 영구 저장 재화다.
- 드롭과 상품 선택은 기존 `RandomSource`만 사용한다.
- 아이템은 가까이 가면 자동으로 사용하며 별도 인벤토리에 쌓지 않는다.
- 상점과 레벨업 동안 전투 시간은 흐르지 않는다.
- 화면에는 확정 용어표의 한국 게임식 표현을 사용한다.

---

### Task 1: 자연스러운 용어와 강화 데이터 개편

**Files:**
- Modify: `src/data/upgrades.ts`
- Create: `src/data/upgrades.test.ts`
- Create: `src/ui/uiCopy.ts`
- Create: `src/ui/uiCopy.test.ts`
- Modify: `src/ui/DomMenuView.ts`
- Modify: `src/ui/MenuController.test.ts`
- Modify: `src/ui/HudController.ts`

**Interfaces:**
- Keeps: 기존 `UpgradeId`와 효과 값
- Changes: 사용자용 `name`, `description`, 메뉴·HUD 문자열만 변경

- [ ] **Step 1: 용어 실패 테스트 작성**

```ts
it("레벨업 스킬 이름을 자연스러운 한국 게임 용어로 제공한다", () => {
  expect(Object.values(UPGRADE_DEFINITIONS).map(({ name }) => name)).toEqual([
    "강화 탄환", "속사", "연쇄 번개", "관통탄",
    "빠른 돌진", "아이템 자석", "보호막", "응급 치료",
  ]);
});
```

`MenuController.test.ts`에는 `게임 시작`, `레벨업!`, `게임 오버`, `로비로 돌아가기`가 ViewModel 또는 DOM에 전달되는 테스트를 추가한다.

메뉴 공통 문구는 다음 읽기 전용 객체로 고정하고 `uiCopy.test.ts`에서 직접 검증한다.

```ts
export const UI_COPY = Object.freeze({
  start: "게임 시작",
  sortie: "네온 시티로 출격",
  levelUp: "레벨업!",
  gameOver: "게임 오버",
  backToLobby: "로비로 돌아가기",
  parts: "부품",
});
```

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/data/upgrades.test.ts src/ui/uiCopy.test.ts src/ui/MenuController.test.ts`

Expected: 기존 과충전·방전·작전 용어 때문에 실패.

- [ ] **Step 3: 이름과 설명 교체**

내부 ID와 수치는 바꾸지 않는다. 설명은 `공격력이 20% 올라갑니다.`, `공격 속도가 12% 빨라집니다.`처럼 짧고 직접적인 문장으로 바꾼다. 메뉴 제목과 접근성 이름도 같은 새 용어를 사용한다.

- [ ] **Step 4: 용어 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/data/upgrades.test.ts src/ui/uiCopy.test.ts src/ui/MenuController.test.ts`

Expected: 확정 용어와 기존 강화 효과 회귀 테스트 통과.

- [ ] **Step 5: 커밋**

```powershell
git add src/data/upgrades.ts src/data/upgrades.test.ts src/ui/uiCopy.ts src/ui/uiCopy.test.ts src/ui/DomMenuView.ts src/ui/MenuController.test.ts src/ui/HudController.ts
git commit -m "feat: localize game terminology"
```

### Task 2: 다섯 종류 드롭과 결정적 확률

**Files:**
- Modify: `src/core/types.ts`
- Modify: `src/core/state.ts`
- Modify: `src/systems/PickupSystem.ts`
- Modify: `src/systems/PickupSystem.test.ts`

**Interfaces:**
- Produces: `PickupKind = "experience" | "coin" | "heal" | "shield" | "magnet"`
- Changes: `PickupState` to `{ id, kind, position, value, collected }`
- Changes: `updatePickups(state, random): SessionEvent[]`
- Produces: `createDropsForDefeatedEnemies(state, random)` 내부 결정적 드롭 판정

- [ ] **Step 1: 확률 경계 실패 테스트 작성**

```ts
it.each([
  [0, "coin"], [0.349999, "coin"],
  [0.35, "heal"], [0.429999, "heal"],
  [0.43, "shield"], [0.469999, "shield"],
  [0.47, "magnet"], [0.499999, "magnet"],
  [0.5, null],
] as const)("난수 %s의 추가 드롭은 %s다", (randomValue, kind) => {
  expect(getBonusDropKind(randomValue)).toBe(kind);
});
```

같은 적은 경험치 구슬을 항상 만들고 추가 아이템은 최대 한 개만 만드는 테스트, 비정상 난수는 0으로 정규화하는 테스트를 추가한다.

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/systems/PickupSystem.test.ts`

Expected: `PickupKind`, 새 상태와 확률 함수가 없어 실패.

- [ ] **Step 3: 픽업 상태와 드롭 생성 구현**

```ts
export function getBonusDropKind(value: number): Exclude<PickupKind, "experience"> | null {
  const roll = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  if (roll < 0.35) return "coin";
  if (roll < 0.43) return "heal";
  if (roll < 0.47) return "shield";
  if (roll < 0.5) return "magnet";
  return null;
}
```

경험치 구슬 값은 일반 적 1, 정예 5, 보스는 적 데이터의 별도 경험치 값으로 만든다. 코인은 1, 회복팩은 20, 보호막은 5000ms, 자석은 1을 값으로 저장한다.

- [ ] **Step 4: 생성 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/systems/PickupSystem.test.ts`

Expected: 모든 확률 경계, 한 번 드롭, ID 단조 증가 테스트 통과.

- [ ] **Step 5: 커밋**

```powershell
git add src/core/types.ts src/core/state.ts src/systems/PickupSystem.ts src/systems/PickupSystem.test.ts
git commit -m "feat: add combat item drops"
```

### Task 3: 아이템 수집 효과와 HUD 코인

**Files:**
- Modify: `src/core/types.ts`
- Modify: `src/core/state.ts`
- Modify: `src/systems/PickupSystem.ts`
- Modify: `src/systems/PickupSystem.test.ts`
- Modify: `src/systems/PlayerSystem.ts`
- Modify: `src/systems/PlayerSystem.test.ts`
- Modify: `src/systems/ProgressionSystem.ts`
- Modify: `src/systems/ProgressionSystem.test.ts`
- Modify: `src/ui/hudModel.ts`
- Modify: `src/ui/hudModel.test.ts`
- Modify: `src/ui/HudController.ts`

**Interfaces:**
- Adds: `PlayerState.itemBarrierMs`
- Adds: `PlayerState.maxHealth`
- Adds: `RunState.coins`
- Produces events: `pickup-collected` with `kind` and `value`

- [ ] **Step 1: 수집 효과 실패 테스트 작성**

```ts
it("회복팩은 최대 체력을 넘지 않고 보호막은 5초로 갱신한다", () => {
  const state = createInitialRunState();
  state.player.health = 90;
  collect(state, pickup("heal", 20));
  collect(state, pickup("shield", 5_000));
  expect(state.player.health).toBe(100);
  expect(state.player.itemBarrierMs).toBe(5_000);
});

it("자석은 현재 화면의 모든 픽업을 ID당 한 번만 처리한다", () => {
  const state = stateWithMagnetAndItems();
  updatePickups(state, fixedRandom(1));
  expect(state.pickups).toEqual([]);
  expect(state.coins).toBe(1);
});
```

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/systems/PickupSystem.test.ts src/systems/PlayerSystem.test.ts src/ui/hudModel.test.ts`

Expected: 아이템 효과와 코인 HUD가 없어 실패.

- [ ] **Step 3: 수집 효과 구현**

초기 `maxHealth`는 100이다. 경험치는 `gainExperience`, 코인은 안전 정수 덧셈, 회복은 `player.maxHealth` 제한, 보호막은 `itemBarrierMs = 5000`, 자석은 남은 픽업을 안정된 배열 순서로 처리한다. `applyPlayerDamage`는 아이템 보호막이 0보다 크면 피해를 무시하되 자동 충전 스킬의 `shieldCharges`를 소비하지 않는다. 고정 틱에서 `itemBarrierMs`를 0까지 감소시킨다. `응급 치료`도 `player.maxHealth`를 상한으로 사용한다.

- [ ] **Step 4: HUD에 코인 표시**

`buildHudViewModel`의 코인은 `코인 0` 형식으로 만들고 HudController가 이를 표시한다. 기존 7개 스테이지 HUD 항목의 안정된 그리드 크기는 유지한다.

- [ ] **Step 5: 관련 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/systems/PickupSystem.test.ts src/systems/PlayerSystem.test.ts src/systems/ProgressionSystem.test.ts src/ui/hudModel.test.ts`

Expected: 효과, 보호막 우선순위, 자석 중복 방지, 코인 표시 테스트 통과.

- [ ] **Step 6: 커밋**

```powershell
git add src/core/types.ts src/core/state.ts src/systems/PickupSystem.ts src/systems/PickupSystem.test.ts src/systems/PlayerSystem.ts src/systems/PlayerSystem.test.ts src/systems/ProgressionSystem.ts src/systems/ProgressionSystem.test.ts src/ui/hudModel.ts src/ui/hudModel.test.ts src/ui/HudController.ts
git commit -m "feat: apply collectible item effects"
```

### Task 4: 전투 상점 규칙

**Files:**
- Create: `src/data/shopItems.ts`
- Create: `src/data/shopItems.test.ts`
- Create: `src/systems/ShopSystem.ts`
- Create: `src/systems/ShopSystem.test.ts`
- Modify: `src/core/types.ts`
- Modify: `src/core/state.ts`

**Interfaces:**
- `ShopItemId = "firepower" | "max-health" | "move-speed" | "fire-rate" | "stage-barrier" | "pickup-range"`
- `buildShopChoices(state, random): ShopItemId[]`
- `getShopPrice(id, purchases): number`
- `purchaseShopItem(state, id): { ok: boolean; event?: SessionEvent }`

- [ ] **Step 1: 가격과 구매 실패 테스트 작성**

```ts
it.each([[0, 40], [1, 60], [2, 80]] as const)(
  "화력 상품 %i회 구매 뒤 가격은 %i다",
  (count, price) => expect(getShopPrice("firepower", count)).toBe(price),
);

it("코인이 부족하면 어떤 상태도 바꾸지 않는다", () => {
  const state = createShoppingState({ coins: 39 });
  const before = structuredClone(state);
  expect(purchaseShopItem(state, "firepower")).toEqual({ ok: false });
  expect(state).toEqual(before);
});
```

중복 없는 상품 3개, 비정상 난수 정규화, 각 상품 효과, 안전 정수 가격을 테스트한다.

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/data/shopItems.test.ts src/systems/ShopSystem.test.ts`

Expected: 새 데이터와 시스템이 없어 실패.

- [ ] **Step 3: 상품 데이터와 가격 구현**

```ts
export const SHOP_ITEMS = {
  firepower: { name: "화력 높이기", basePrice: 40 },
  "max-health": { name: "튼튼해지기", basePrice: 50 },
  "move-speed": { name: "발 빠르게", basePrice: 35 },
  "fire-rate": { name: "더 빠르게 쏘기", basePrice: 45 },
  "stage-barrier": { name: "보호막 켜기", basePrice: 40 },
  "pickup-range": { name: "넓게 줍기", basePrice: 30 },
} as const;
```

가격은 `Math.ceil(basePrice * (1 + count * 0.5))`다. 효과는 설계 문서의 정확한 배율을 적용한다. `max-health`는 `player.maxHealth += 20` 뒤 체력을 20 회복하되 새 최대 체력을 넘지 않는다. `stage-barrier`는 `pendingStageBarrierMs = 10000`으로 저장하고 다음 스테이지 첫 틱에 `itemBarrierMs`로 옮긴다.

- [ ] **Step 4: 상점 시스템 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/data/shopItems.test.ts src/systems/ShopSystem.test.ts`

Expected: 상품 선택, 가격, 구매, 상태 불변, 보호막 대기 테스트 통과.

- [ ] **Step 5: 커밋**

```powershell
git add src/data/shopItems.ts src/data/shopItems.test.ts src/systems/ShopSystem.ts src/systems/ShopSystem.test.ts src/core/types.ts src/core/state.ts
git commit -m "feat: add between-stage shop rules"
```

### Task 5: GameSession과 상점 UI 통합

**Files:**
- Modify: `src/core/GameSession.ts`
- Modify: `src/core/GameSession.test.ts`
- Modify: `src/ui/MenuController.ts`
- Modify: `src/ui/MenuController.test.ts`
- Modify: `src/ui/DomMenuView.ts`
- Modify: `src/app/createGameApp.ts`
- Modify: `src/styles/game-shell.css`
- Modify: `src/styles/responsive.css`

**Interfaces:**
- `MenuCommand`에 `{ type: "buy-shop-item"; shopItemId: ShopItemId }`
- `MenuActions.purchaseShopItem(id): readonly SessionEvent[]`
- `MenuViewPort.showShop(model: ShopViewModel): void`

- [ ] **Step 1: 통합 실패 테스트 작성**

```ts
it("보스 뒤 상품 세 개와 코인을 보여주고 구매 결과를 즉시 갱신한다", () => {
  const { controller, view, actions } = createShoppingHarness();
  controller.handle({ type: "shop-opened", choices: ["firepower", "max-health", "move-speed"] });
  controller.handle({ type: "buy-shop-item", shopItemId: "firepower" });
  expect(actions.purchaseShopItem).toHaveBeenCalledWith("firepower");
  expect(view.shops.at(-1)).toEqual(expect.objectContaining({ coins: 60 }));
});
```

숫자키 1~3 입력이 상점 상태에서만 구매를 전달하고 `Enter`가 다음 스테이지로 진행하는 InputRouter 테스트도 추가한다.

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/core/GameSession.test.ts src/ui/MenuController.test.ts src/input/InputRouter.test.ts`

Expected: 상점 명령과 ViewModel 부재로 실패.

- [ ] **Step 3: GameSession 통합**

보스 처치 시 `buildShopChoices` 결과를 `RunState.shopChoices`에 저장한다. `GameSession.purchaseShopItem(id)`는 `shopping` 상태에서만 구매하고 `shop-purchased` 이벤트를 반환한다. `advanceStage`는 남은 상품을 지우고 대기 보호막을 적용한다.

- [ ] **Step 4: DOM 상점 구현**

상품 버튼은 이름, 한 줄 효과, 가격, 구매 후 단계, 비활성 상태를 표시한다. 한 번에 세 카드만 보여주며 중첩 카드나 페이지 스크롤을 만들지 않는다. 모바일은 전체 화면 한 열, 태블릿·데스크톱은 세 열을 사용한다.

- [ ] **Step 5: 통합 테스트와 타입 검사**

Run: `npm.cmd run test:run -- src/core/GameSession.test.ts src/ui/MenuController.test.ts src/input/InputRouter.test.ts`

Run: `npm.cmd run typecheck`

Expected: 구매, 가격 갱신, 입력, 다음 스테이지, 타입 검사 통과.

- [ ] **Step 6: 커밋**

```powershell
git add src/core src/ui src/input src/app/createGameApp.ts src/styles
git commit -m "feat: connect the combat shop interface"
```

### Task 6: 아이템 렌더링과 전체 검증

**Files:**
- Modify: `src/game/scenes/GameScene.ts`
- Modify: `src/game/scenes/GameScene.test.ts`
- Modify: `README.md`
- Modify: `work/playtest-checklist.md`
- Modify: `work/sdd/progress.md`

- [ ] **Step 1: 픽업 텍스처 선택 실패 테스트 작성**

`GameScene.test.ts`에서 다섯 `PickupKind`가 `pickup-experience`, `pickup-coin`, `pickup-heal`, `pickup-shield`, `pickup-magnet` 텍스처 키를 사용하고 ID 기반 스프라이트를 재사용하는지 검증한다.

- [ ] **Step 2: 절차적 텍스처 구현**

경험치는 연두색 마름모, 코인은 금색 원, 회복은 흰색 십자 표시가 있는 빨강 육각형, 보호막은 청록 테두리 원, 자석은 자홍색 U자 형태로 만든다. 글자는 넣지 않는다. Phaser Graphics로 한 번 생성하고 재사용한다.

- [ ] **Step 3: 관련 및 전체 자동 검증**

Run: `npm.cmd run test:run -- src/game/scenes/GameScene.test.ts src/systems/PickupSystem.test.ts src/systems/ShopSystem.test.ts src/ui/MenuController.test.ts`

Run: `npm.cmd run test:run`

Run: `npm.cmd run build`

Expected: 모든 테스트와 빌드 통과. 기존 Phaser 청크 경고만 허용.

- [ ] **Step 4: 문서와 수동 체크리스트 갱신**

README에 수집 아이템, 코인 초기화, 전투 상점 조작을 기록한다. PC와 터치에서 `아이템 수집 → 상점 구매 → 다음 스테이지` 대표 흐름을 확인하고 실제로 확인한 항목만 체크한다.

- [ ] **Step 5: 커밋**

```powershell
git add src/game/scenes/GameScene.ts src/game/scenes/GameScene.test.ts README.md work/playtest-checklist.md work/sdd/progress.md
git commit -m "feat: finish collectible shop flow"
```
