# NEON ESCAPE 무한 스테이지 기반 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기존 4분 탈출 한 판을 지상전과 비행전이 2분 생존, 보스전, 상점 대기 순서로 무한 교대하는 구조로 바꾼다.

**Architecture:** `StageSystem`이 스테이지 규칙과 난이도·보스 전환을 소유하고 `GameSession`이 고정 틱 순서를 조율한다. Phaser Scene은 모드와 배경 키를 읽어 재사용 가능한 스프라이트만 바꾸며, DOM UI는 스테이지 정보와 보스 체력·다음 스테이지 명령을 표시한다.

**Tech Stack:** TypeScript 7, Phaser 3.90, Vite 8, Vitest 4, DOM/CSS

## Global Constraints

- 논리 해상도는 `1280×720`, 스테이지 생존 시간은 정확히 `120000ms`다.
- 홀수 스테이지는 `ground`, 짝수 스테이지는 `flight`다.
- 보스가 살아 있는 동안 상점을 열거나 다음 스테이지로 갈 수 없다.
- 살아 있는 일반 적은 80개, 생성 예산 배율은 4배를 넘지 않는다.
- 키보드와 터치 입력 계약은 유지한다.
- 새 배경과 캐릭터 이미지는 투명 PNG 또는 반복 가능한 PNG를 사용하고 기존 네온 시각 언어를 유지한다.
- 각 동작 변경은 실패 테스트를 먼저 확인한 뒤 최소 구현한다.

---

### Task 1: 스테이지 도메인과 난이도 규칙

**Files:**
- Modify: `src/core/config.ts`
- Modify: `src/core/types.ts`
- Modify: `src/core/state.ts`
- Create: `src/systems/StageSystem.ts`
- Create: `src/systems/StageSystem.test.ts`
- Modify: `src/core/config.test.ts`
- Modify: `src/core/state.test.ts`

**Interfaces:**
- Produces: `CombatMode`, `StagePhase`, `StageBackgroundKey`, `StageState`, `StageDefinition`
- Produces: `getStageDefinition(stageNumber)`, `getDifficulty(stageNumber)`, `updateStageClock(state, deltaMs): boolean`
- Consumes: `RunState`, `SessionEvent`, `GAME_CONFIG`

- [ ] **Step 1: 설정과 순환 규칙 실패 테스트 작성**

```ts
it("2분 생존 시간과 무한 스테이지 설정을 고정한다", () => {
  expect(GAME_CONFIG.stageDurationMs).toBe(120_000);
});

it.each([
  [1, "ground", "lab-floor"],
  [2, "flight", "neon-sky"],
  [6, "flight", "enemy-fleet"],
  [7, "ground", "lab-floor"],
] as const)("스테이지 %i 정의를 순환한다", (stageNumber, mode, backgroundKey) => {
  expect(getStageDefinition(stageNumber)).toEqual(expect.objectContaining({
    stageNumber,
    mode,
    backgroundKey,
  }));
});
```

- [ ] **Step 2: 관련 테스트가 의도대로 실패하는지 확인**

Run: `npm.cmd run test:run -- src/core/config.test.ts src/core/state.test.ts src/systems/StageSystem.test.ts`

Expected: `stageDurationMs`, `StageSystem`과 새 상태 필드가 없어 실패.

- [ ] **Step 3: 스테이지 타입과 초기 상태 구현**

```ts
export type CombatMode = "ground" | "flight";
export type StagePhase = "survive" | "boss";
export type StageBackgroundKey =
  | "lab-floor" | "neon-sky" | "rain-alley"
  | "asteroid-field" | "robot-factory" | "enemy-fleet";

export interface StageState {
  number: number;
  mode: CombatMode;
  phase: StagePhase;
  elapsedMs: number;
  backgroundKey: StageBackgroundKey;
  bossId: string | null;
}

export interface StageDifficulty {
  enemyHealthMultiplier: number;
  enemyDamageMultiplier: number;
  spawnBudgetMultiplier: number;
  bossHealth: number;
}
```

`StageDefinition`에는 `cycle = Math.floor((stageNumber - 1) / 6)`을 포함한다. `RunState.elapsedMs`는 `runElapsedMs`로 이름을 바꾸고 `stage`를 추가한다. `status`는 `"running" | "choosing-upgrade" | "shopping" | "paused" | "lost"`로 바꾼다. 초기 스테이지는 1, `ground`, `survive`, 0ms, `lab-floor`다. `ExtractionState`, `won` 상태와 탈출구 초기값은 제거한다.

- [ ] **Step 4: 순수 스테이지 규칙 구현**

```ts
export function getDifficulty(stageNumber: number): StageDifficulty {
  const safeStage = toStageNumber(stageNumber);
  const offset = safeStage - 1;
  return {
    enemyHealthMultiplier: 1 + 0.18 * offset,
    enemyDamageMultiplier: 1 + 0.12 * offset,
    spawnBudgetMultiplier: Math.min(4, 1 + 0.1 * offset),
    bossHealth: 600 * (1 + 0.35 * offset),
  };
}
```

`getStageDefinition`은 6개 고정 배경 배열을 순환한다. 1 미만, 소수, 안전하지 않은 값은 1로 정규화한다. `updateStageClock`은 `running + survive`에서만 시간을 올리고 120000ms에서 멈춘 뒤 `phase = "boss"`로 바꾸며 경계를 넘긴 호출에서만 `true`를 반환한다. 실제 `boss-spawned` 이벤트는 Task 2에서 보스 객체가 생성된 뒤 반환한다.

- [ ] **Step 5: 경계 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/core/config.test.ts src/core/state.test.ts src/systems/StageSystem.test.ts`

Expected: 스테이지 순환, 난이도, 119999→120000ms, 단발 보스 이벤트 테스트 통과.

- [ ] **Step 6: 커밋**

```powershell
git add src/core/config.ts src/core/config.test.ts src/core/types.ts src/core/state.ts src/core/state.test.ts src/systems/StageSystem.ts src/systems/StageSystem.test.ts
git commit -m "feat: add infinite stage domain"
```

### Task 2: 지상·비행 보스와 스테이지 난이도 적용

**Files:**
- Modify: `src/core/types.ts`
- Modify: `src/data/enemies.ts`
- Modify: `src/systems/RunDirector.ts`
- Modify: `src/systems/RunDirector.test.ts`
- Modify: `src/systems/EnemySystem.ts`
- Modify: `src/systems/EnemySystem.test.ts`
- Modify: `src/systems/StageSystem.ts`
- Modify: `src/systems/StageSystem.test.ts`

**Interfaces:**
- Produces: `RegularEnemyType = "chaser" | "dasher" | "shooter" | "elite"`
- Produces: `EnemyType`에 `ground-boss`, `flight-boss`
- Produces: `spawnStageBoss(state)`, `completeDefeatedBoss(state)`
- Changes: `getSpawnProfile(stageElapsedMs, stageNumber): SpawnProfile`
- Consumes: `StageDifficulty`, `RunState.stage`

- [ ] **Step 1: 보스 생성과 배율 실패 테스트 작성**

```ts
it("지상 보스는 스테이지 난이도 체력으로 한 번만 생성된다", () => {
  const state = createInitialRunState();
  state.stage.phase = "boss";
  const first = spawnStageBoss(state);
  const second = spawnStageBoss(state);
  expect(first).toEqual([{ type: "boss-spawned", enemyId: "boss-0", mode: "ground" }]);
  expect(second).toEqual([]);
  expect(state.enemies[0]).toEqual(expect.objectContaining({ type: "ground-boss", health: 600 }));
});
```

`RunDirector.test.ts`에는 0~30초 추적형, 30~60초 돌진형 추가, 60~90초 원거리형 추가, 90~120초 정예형 추가를 고정한다. 스테이지 1과 20의 생성 예산 배율, 80개 상한, 보스 단계에서 일반 적 미생성도 추가한다. `EnemySystem.test.ts`에는 지상 보스 원형 충격파와 비행 보스 부채꼴 탄환이 정해진 간격으로 발생하는 테스트를 추가한다.

- [ ] **Step 2: 실패 원인 확인**

Run: `npm.cmd run test:run -- src/systems/StageSystem.test.ts src/systems/RunDirector.test.ts src/systems/EnemySystem.test.ts`

Expected: 새 EnemyType과 보스 API가 없어 실패.

- [ ] **Step 3: 보스 데이터와 생성 구현**

```ts
"ground-boss": { health: 600, speed: 48, damage: 20, researchValue: 20 },
"flight-boss": { health: 600, speed: 70, damage: 18, researchValue: 20 },
```

`EnemyState`에 `maxHealth`를 추가한다. 보스 생성 위치는 `{ x: 640, y: 96 }`, ID는 `boss-${state.nextEnemyId}`를 사용한다. 보스의 `health`와 `maxHealth`는 정의값 대신 `getDifficulty(stage.number).bossHealth`를 적용한다. `getSpawnProfile`은 30초 간격의 허용 적과 `1, 2, 3, 4 × spawnBudgetMultiplier` 생성 속도를 반환한다. 일반 적 생성 시에도 health와 maxHealth에 체력 배율을 적용하고, 피해 배율은 실제 피해 계산 시 적용한다.

- [ ] **Step 4: 보스 행동 구현**

지상 보스는 플레이어를 향해 이동하고 1200ms마다 8방향 투사체를 만든다. 비행 보스는 x축 160~1120 범위를 왕복하고 900ms마다 플레이어 방향 기준 `-24°, 0°, +24°` 세 발을 만든다. 보스 투사체는 기존 적 투사체 구조와 이동·충돌 코드를 재사용한다.

- [ ] **Step 5: 보스와 난이도 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/systems/StageSystem.test.ts src/systems/RunDirector.test.ts src/systems/EnemySystem.test.ts`

Expected: 보스 단발 생성, 패턴, 체력·피해·생성 배율과 상한 테스트 통과.

- [ ] **Step 6: 커밋**

```powershell
git add src/core/types.ts src/data/enemies.ts src/systems/RunDirector.ts src/systems/RunDirector.test.ts src/systems/EnemySystem.ts src/systems/EnemySystem.test.ts src/systems/StageSystem.ts src/systems/StageSystem.test.ts
git commit -m "feat: add stage bosses and scaling"
```

### Task 3: GameSession의 무한 진행 통합

**Files:**
- Modify: `src/core/GameSession.ts`
- Modify: `src/core/GameSession.test.ts`
- Modify: `src/systems/PickupSystem.ts`
- Modify: `src/systems/PickupSystem.test.ts`
- Create: `src/systems/RunResultSystem.ts`
- Create: `src/systems/RunResultSystem.test.ts`
- Retire after explicit deletion approval: `src/systems/ExtractionSystem.ts`
- Retire after explicit deletion approval: `src/systems/ExtractionSystem.test.ts`

**Interfaces:**
- Produces: `GameSession.advanceStage(): readonly SessionEvent[]`
- Produces events: `enemy-defeated`, `stage-started`, `boss-spawned`, `boss-defeated`, `shop-opened`, `run-ended`
- Consumes: `updateStageClock`, `spawnStageBoss`, `completeDefeatedBoss`
- Changes: `RunResult` to `{ status: "lost"; stageNumber; elapsedMs; defeatedEnemies }`

- [ ] **Step 1: 전체 전환 실패 테스트 작성**

```ts
it("2분 생존 후 보스를 쓰러뜨리면 상점을 열고 다음 비행 스테이지로 간다", () => {
  const session = createSession();
  stepFor(session, 120_000);
  expect(session.getState().stage.phase).toBe("boss");
  defeatCurrentBoss(session);
  session.step(FIXED_STEP_MS, IDLE_ACTIONS);
  expect(session.getState().status).toBe("shopping");
  expect(session.advanceStage()).toEqual([
    expect.objectContaining({ type: "stage-started", stageNumber: 2, mode: "flight" }),
  ]);
});
```

체력 0은 `lost`와 `run-ended`를 한 번만 반환하고, `choosing-upgrade`, `shopping`, `paused`에서는 `runElapsedMs`와 `stage.elapsedMs`가 증가하지 않는 테스트도 작성한다.

- [ ] **Step 2: 기존 탈출 흐름 때문에 실패하는지 확인**

Run: `npm.cmd run test:run -- src/core/GameSession.test.ts src/systems/PickupSystem.test.ts`

Expected: 240초 탈출 상태 또는 새 메서드 부재로 실패.

- [ ] **Step 3: 고정 틱 순서 교체**

고정 틱을 `플레이어 → 일반 적 생성 → 적 행동 → 전투 → 픽업/사망 적 정리 → 보스 완료 판정 → 스테이지 시계 → 보스 생성 → 전체 시간` 순서로 바꾼다. `PickupSystem`은 사망 적을 제거하면서 `enemy-defeated` 이벤트에 해당 ID를 넣는다. GameSession은 그 ID가 `stage.bossId`와 같을 때 보스 완료를 판정하므로, 드롭 생성과 보스 제거를 모두 잃지 않는다. `updateExtraction` 호출과 240초 종료 분기를 제거한다. 보스 처치 시 남은 적·적 투사체를 정리하고 `boss-defeated` 다음 `shop-opened` 순서로 반환한다. `updateStageClock`이 `true`를 반환하면 같은 틱에서 `spawnStageBoss`를 호출한다. 체력이 0이 되면 `RunResultSystem.endRun(state)`이 현재 스테이지, 전체 전투 시간, 처치 수를 불변 결과 스냅샷으로 만든다.

기존 탈출 파일 두 개는 동작 전환 뒤 참조되지 않는다. 구현 세션에서 파일 삭제 직전 사용자에게 명시적으로 승인을 요청하고, 승인되면 두 파일을 제거한다. 승인 전에는 삭제하지 않는다. 삭제 승인이 없으면 기존 테스트가 새 RunState와 함께 컴파일되도록 별도 레거시 타입을 유지해야 하므로, 이 작업은 삭제 승인 후 완료 판정한다.

- [ ] **Step 4: 다음 스테이지 명령 구현**

```ts
public advanceStage(): readonly SessionEvent[] {
  if (this.state.status !== "shopping") return [];
  const number = this.state.stage.number + 1;
  this.state.stage = createStageState(number);
  this.state.status = "running";
  this.state.spawnAccumulatorMs = 0;
  return [{ type: "stage-started", stageNumber: number, mode: this.state.stage.mode }];
}
```

다음 스테이지에서 플레이어 위치, 적, 투사체, 픽업은 초기화하되 체력, 경험치, 레벨, 선택한 강화는 유지한다.

- [ ] **Step 5: 통합 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/core/GameSession.test.ts src/systems/PickupSystem.test.ts src/systems/RunResultSystem.test.ts`

Expected: 지상→상점→비행, 시간 정지, 게임 오버 단발 이벤트 테스트 통과.

- [ ] **Step 6: 커밋**

```powershell
git add src/core/GameSession.ts src/core/GameSession.test.ts src/systems/PickupSystem.ts src/systems/PickupSystem.test.ts src/systems/RunResultSystem.ts src/systems/RunResultSystem.test.ts src/systems/ExtractionSystem.ts src/systems/ExtractionSystem.test.ts
git commit -m "feat: integrate infinite stage loop"
```

### Task 4: 기본 비행선·보스·배경 에셋과 Phaser 렌더링

**Files:**
- Create: `public/assets/sprites/ship-hull-tier-0.png`
- Create: `public/assets/sprites/enemy-ground-boss.png`
- Create: `public/assets/sprites/enemy-flight-boss.png`
- Create: `public/assets/sprites/enemy-flight-chaser.png`
- Create: `public/assets/sprites/enemy-flight-dasher.png`
- Create: `public/assets/sprites/enemy-flight-shooter.png`
- Create: `public/assets/sprites/enemy-flight-elite.png`
- Create: `public/assets/environment/stage-lab-floor.png`
- Create: `public/assets/environment/stage-neon-sky.png`
- Create: `public/assets/environment/stage-rain-alley.png`
- Create: `public/assets/environment/stage-asteroid-field.png`
- Create: `public/assets/environment/stage-robot-factory.png`
- Create: `public/assets/environment/stage-enemy-fleet.png`
- Modify: `src/data/assetManifest.ts`
- Modify: `src/data/assetManifest.test.ts`
- Modify: `src/game/scenes/GameScene.ts`
- Modify: `src/game/scenes/GameScene.test.ts`

**Interfaces:**
- Consumes: `RunState.stage.mode`, `RunState.stage.backgroundKey`
- Produces asset keys: `ship-hull-tier-0`, 보스 2개, 비행 일반 적 4개, 6 stage backgrounds

- [ ] **Step 1: 에셋 경로와 모드 전환 실패 테스트 작성**

`assetManifest.test.ts`의 기대 객체에 13개 경로를 정확히 추가한다. `GameScene.test.ts`에는 지상에서 `player-agent`, 비행에서 `ship-hull-tier-0`을 사용하고 스테이지 전환 후 기존 플레이어 스프라이트를 재사용하는 테스트를 추가한다. 같은 `chaser` 상태도 지상에서는 `enemy-chaser`, 비행에서는 `enemy-flight-chaser` 텍스처를 사용하는지 검증한다.

- [ ] **Step 2: 테스트 실패 확인**

Run: `npm.cmd run test:run -- src/data/assetManifest.test.ts src/game/scenes/GameScene.test.ts`

Expected: 새 에셋 키와 렌더 분기가 없어 실패.

- [ ] **Step 3: 승인된 시각 방향으로 래스터 에셋 생성**

이미지 생성 도구와 `game-studio:sprite-pipeline`을 사용한다. 공통 프롬프트는 다음을 사용한다.

```text
NEON ESCAPE용 탑다운 2D 게임 에셋. 선명한 실루엣, 굵은 외곽선,
네온 청록과 경고 빨강, 중성 회색 금속, 글자와 로고 없음,
작은 화면에서 구분 가능, 기존 플레이어와 적 스프라이트의 화풍 유지.
```

비행선, 보스, 비행 일반 적 4종은 투명 배경 정사각형 PNG로 정규화한다. 배경은 `512×512` 반복 타일로 만들고 중앙 대비를 낮춘다. 생성 후 각 파일을 로컬 이미지 뷰어로 검사한다.

- [ ] **Step 4: manifest와 Scene 구현**

`BACKGROUND_TEXTURE_KEYS: Record<StageBackgroundKey, string>`으로 도메인 배경 키를 `stage-*` 에셋 키에 매핑한다. `ENEMY_TEXTURE_KEYS_BY_MODE`는 같은 RegularEnemyType을 지상 생물형과 비행 함선형 텍스처에 매핑한다. 배경 TileSprite는 하나만 만들고 `setTexture`로 교체한다. 반복 cycle마다 경고 색 tint 강도를 `Math.min(0.25, cycle * 0.04)`로 높인다. 비행 배경일 때만 `tilePositionY -= delta * 0.08`을 적용하며 동작 감소 환경에서는 `0.03`을 사용한다. 플레이어 Sprite도 하나만 유지하고 모드에 따라 텍스처와 64px/80px 크기를 바꾼다. 탈출구 레이어와 렌더 호출은 제거한다.

- [ ] **Step 5: 렌더 테스트와 에셋 파일 확인**

Run: `npm.cmd run test:run -- src/data/assetManifest.test.ts src/game/scenes/BootScene.test.ts src/game/scenes/GameScene.test.ts`

Expected: manifest, 로드 실패 복구, 스프라이트 재사용, 배경 전환 테스트 통과.

- [ ] **Step 6: 커밋**

```powershell
git add public/assets src/data/assetManifest.ts src/data/assetManifest.test.ts src/game/scenes/GameScene.ts src/game/scenes/GameScene.test.ts
git commit -m "feat: render ground and flight stages"
```

### Task 5: 스테이지 HUD·보스 체력·상점 대기 UI

**Files:**
- Create: `src/ui/hudModel.ts`
- Create: `src/ui/hudModel.test.ts`
- Modify: `src/ui/HudController.ts`
- Modify: `src/ui/MenuController.ts`
- Modify: `src/ui/MenuController.test.ts`
- Modify: `src/ui/DomMenuView.ts`
- Modify: `src/app/createGameApp.ts`
- Modify: `src/styles/game-shell.css`
- Modify: `src/styles/responsive.css`

**Interfaces:**
- `MenuViewPort.showStageShop(): void`
- `MenuActions.advanceStage(): readonly SessionEvent[]`
- `MenuCommand`에 `{ type: "continue-stage" }`

- [ ] **Step 1: HUD와 명령 실패 테스트 작성**

```ts
it("생존 구간에는 스테이지와 남은 시간을 만든다", () => {
  const state = createInitialRunState();
  expect(buildHudViewModel(state)).toEqual(expect.objectContaining({
    stage: "스테이지 1",
    objective: "2:00",
  }));
});

it("상점 대기에서 다음 스테이지 명령을 전달한다", () => {
  controller.handle({ type: "continue-stage" });
  expect(actions.advanceStage).toHaveBeenCalledOnce();
});
```

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/ui/hudModel.test.ts src/ui/MenuController.test.ts`

Expected: 새 HUD 필드와 상점 View 계약이 없어 실패.

- [ ] **Step 3: DOM UI 구현**

`buildHudViewModel`은 체력, 경험치, 레벨, 스테이지, 남은 시간, 처치 문자열과 보스의 `health / maxHealth` 비율을 만든다. HudController는 이 모델을 DOM에 반영한다. 보스 단계에서는 남은 시간 자리에 보스 이름과 `현재 체력 / 최대 체력` 막대를 표시한다. `DomMenuView`에는 임시 상점 영역과 `다음 스테이지` 버튼만 먼저 추가한다. 실제 상품은 후속 계획에서 채운다. 결과 화면은 `스테이지`, `플레이 시간`, `처치`만 표시하고 기존 `calculateResearchReward` 정산은 제거한다. v1 연구 데이터 잔액은 변경하지 않은 채 다음 계획의 v2 마이그레이션까지 보존한다.

- [ ] **Step 4: 반응형 CSS 구현**

데스크톱 HUD는 최대 7개 값을 두 줄 그리드로 배치하고, 720px 이하에서는 4열로 줄인다. 보스 체력은 화면 위쪽 중앙의 높이 16px 막대로 표시한다. 상점은 모바일에서 안전 영역을 반영한 전체 화면 메뉴가 된다.

- [ ] **Step 5: UI 테스트와 타입 검사**

Run: `npm.cmd run test:run -- src/ui/hudModel.test.ts src/ui/MenuController.test.ts src/ui/uiRules.test.ts`

Run: `npm.cmd run typecheck`

Expected: 관련 테스트와 타입 검사 통과.

- [ ] **Step 6: 커밋**

```powershell
git add src/ui/hudModel.ts src/ui/hudModel.test.ts src/ui/HudController.ts src/ui/MenuController.ts src/ui/MenuController.test.ts src/ui/DomMenuView.ts src/app/createGameApp.ts src/styles
git commit -m "feat: add infinite stage interface"
```

### Task 6: 무한 스테이지 회귀 검증과 문서 갱신

**Files:**
- Modify: `README.md`
- Modify: `work/playtest-checklist.md`
- Modify: `work/sdd/progress.md`

- [ ] **Step 1: 기존 탈출 표현과 실행 경로 검색**

Run: `rg -n "탈출구|extraction-opened|runDurationMs|extractionOpenMs" src README.md`

Expected: 실행 코드에는 제거 대상 참조가 없고, 과거 전용 시스템과 테스트에만 남는 항목은 후속 정리 대상으로 문서화.

- [ ] **Step 2: 전체 자동 검증**

Run: `npm.cmd run test:run`

Expected: 모든 테스트 통과.

Run: `npm.cmd run build`

Expected: TypeScript와 Vite 빌드 통과. 기존 Phaser 청크 크기 경고만 허용.

- [ ] **Step 3: 대표 사용자 경로 수동 점검**

일반 브라우저에서 `게임 시작 → 2분 생존 → 보스 → 빈 상점 → 다음 비행 스테이지`를 확인한다. Codex 인앱 브라우저는 사용하지 않는다. 실제 확인하지 못한 기기는 체크하지 않고 체크리스트에 남긴다.

- [ ] **Step 4: 문서 갱신**

README의 4분 탈출 설명을 무한 스테이지 설명으로 교체하고, 체크리스트에 지상·비행 배경, 보스, 상점 전환, 모바일 HUD 항목을 추가한다.

- [ ] **Step 5: 커밋**

```powershell
git add README.md work/playtest-checklist.md work/sdd/progress.md
git commit -m "docs: record infinite stage verification"
```
