# NEON ESCAPE 구현 계획

> **에이전트 작업자 필수 지침:** 이 계획을 구현할 때 `superpowers:subagent-driven-development`를 권장하며, 같은 세션에서 직접 구현할 경우 `superpowers:executing-plans`를 사용한다. 모든 단계는 체크박스(`- [ ]`)로 진행 상태를 기록한다.

**목표:** PC, 노트북, 태블릿, 스마트폰 브라우저에서 4분 코어 루프를 완주할 수 있는 2D 탑다운 로그라이크 액션 게임 MVP를 만든다.

**아키텍처:** 게임 규칙과 저장 가능한 상태는 Phaser 객체 밖의 TypeScript 모듈이 소유한다. Phaser는 상태를 화면에 렌더링하고, HTML/CSS 오버레이는 HUD·메뉴·강화 선택·터치 조작을 담당한다. 키보드와 터치 입력은 하나의 `ActionState`로 통합해 게임 규칙이 입력 장치를 알 필요가 없게 한다.

**기술 스택:** Phaser 3.90.0, TypeScript 7.0.2, Vite 8.1.3, Vitest 4.1.10, HTML5 Canvas, HTML/CSS, Web Audio API, `localStorage`

## 전체 제약

- Node.js는 Vite 8 요구사항을 만족하는 `22.12.0` 이상을 사용한다.
- 패키지 관리자는 `npm`이며 Windows에서는 `npm.cmd`를 사용한다.
- 의존성은 Task 1에서 `package.json`을 만든 뒤 한 번만 설치한다.
- 논리 해상도는 `1280×720`, 플레이 시간은 `240000ms`, 탈출구 개방은 `210000ms`다.
- PC·노트북은 키보드, 태블릿·스마트폰은 Pointer Events 기반 터치 조작을 기본으로 한다.
- 스마트폰과 태블릿은 가로 모드 플레이를 지원하고 세로 모드에서는 회전 안내를 표시한다.
- 데스크톱 목표는 60 FPS, 중급 모바일 최소 목표는 30 FPS다.
- 게임 규칙은 Phaser 객체와 DOM 요소를 저장하지 않는다.
- 서버, 로그인, 개인정보 수집, 결제, 광고, 온라인 순위표는 만들지 않는다.
- 원격 저장소는 `https://github.com/codersongpro/neonescape.git`이며 구현은 별도 기능 브랜치에서 진행한다.

---

## 파일 구조

```text
index.html
package.json
package-lock.json
tsconfig.json
vite.config.ts
public/
  assets/
    sprites/
      player-agent.png
      enemy-chaser.png
      enemy-dasher.png
      enemy-shooter.png
      enemy-elite.png
    environment/
      facility-floor.png
      extraction-gate.png
src/
  main.ts
  styles/
    base.css
    game-shell.css
    responsive.css
  app/
    createGameApp.ts
  core/
    config.ts
    types.ts
    state.ts
    GameSession.ts
  data/
    enemies.ts
    upgrades.ts
    assetManifest.ts
  input/
    InputRouter.ts
    KeyboardInput.ts
    TouchInput.ts
    inputMath.ts
  systems/
    PlayerSystem.ts
    PickupSystem.ts
    CombatSystem.ts
    EnemySystem.ts
    ProgressionSystem.ts
    RunDirector.ts
    ExtractionSystem.ts
    SaveSystem.ts
  game/
    createPhaserGame.ts
    scenes/
      BootScene.ts
      GameScene.ts
  ui/
    HudController.ts
    MenuController.ts
    TouchControls.ts
    OrientationGuard.ts
    uiRules.ts
```

테스트는 대상 파일 옆에 `*.test.ts`로 둔다. 각 파일은 한 가지 책임만 가지며 `GameSession`만 시스템 실행 순서를 조정한다.

---

### Task 1: 실행 가능한 프로젝트 기반 구성

**파일:**

- 생성: `package.json`
- 생성: `package-lock.json` (`npm.cmd install`이 생성)
- 생성: `tsconfig.json`
- 생성: `vite.config.ts`
- 생성: `index.html`
- 생성: `src/main.ts`
- 생성: `src/styles/base.css`
- 생성: `src/core/config.ts`
- 테스트: `src/core/config.test.ts`

**인터페이스:**

- 제공: `GAME_CONFIG` 읽기 전용 상수
- 제공: `GameConfig` 타입
- 소비: 없음

- [ ] **Step 1: Node.js 버전 확인**

실행: `node --version`

기대 결과: `v22.12.0` 이상. 낮다면 패키지를 설치하지 않고 사용자에게 Node.js 업데이트 승인을 요청한다.

- [ ] **Step 2: 패키지와 TypeScript 설정 작성**

`package.json`에는 아래 스크립트와 정확한 버전을 사용한다.

```json
{
  "name": "neon-escape",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "engines": {
    "node": ">=22.12.0"
  },
  "scripts": {
    "dev": "vite --host 127.0.0.1",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview --host 127.0.0.1",
    "test": "vitest",
    "test:run": "vitest run",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "phaser": "3.90.0"
  },
  "devDependencies": {
    "typescript": "7.0.2",
    "vite": "8.1.3",
    "vitest": "4.1.10"
  }
}
```

`tsconfig.json`은 `strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `moduleResolution: "Bundler"`, `lib: ["ES2022", "DOM", "DOM.Iterable"]`, `noEmit: true`를 활성화한다.

`index.html`은 `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`, `<div id="app"></div>`, `<script type="module" src="/src/main.ts"></script>`를 포함한다. 확대를 강제로 막는 `maximum-scale`과 `user-scalable=no`는 사용하지 않는다.

- [ ] **Step 3: 필요한 의존성 한 번만 설치**

실행: `npm.cmd install`

기대 결과: `package-lock.json`과 `node_modules`가 생성되고 취약점 요약이 출력된다. 설치가 네트워크 권한으로 실패하면 동일 명령에 대해 최소 권한 승인을 한 번만 요청한다.

- [ ] **Step 4: 실패하는 설정 테스트 작성**

```ts
import { describe, expect, it } from "vitest";
import { GAME_CONFIG } from "./config";

describe("GAME_CONFIG", () => {
  it("4분 플레이와 3분 30초 탈출 개방 시간을 고정한다", () => {
    expect(GAME_CONFIG.runDurationMs).toBe(240_000);
    expect(GAME_CONFIG.extractionOpenMs).toBe(210_000);
    expect(GAME_CONFIG.logicalWidth).toBe(1280);
    expect(GAME_CONFIG.logicalHeight).toBe(720);
  });
});
```

- [ ] **Step 5: 실패 확인 후 최소 설정 구현**

실행: `npm.cmd run test:run -- src/core/config.test.ts`

기대 결과: `Cannot find module './config'`로 실패한다.

`src/core/config.ts`에 `GameConfig`와 `GAME_CONFIG`를 만들고 테스트에 명시된 네 값을 포함해 플레이어 기본값 `maxHealth: 100`, `moveSpeed: 220`, `attackIntervalMs: 650`, `attackDamage: 10`, `attackRange: 360`, `dashDurationMs: 140`, `dashCooldownMs: 3000`, `hitInvulnerabilityMs: 600`을 정의한다.

- [ ] **Step 6: 기반 검증**

실행: `npm.cmd run test:run -- src/core/config.test.ts`

기대 결과: 테스트 1개 통과.

실행: `npm.cmd run typecheck`

기대 결과: TypeScript 오류 0개.

---

### Task 2: 게임 상태와 도메인 타입

**파일:**

- 생성: `src/core/types.ts`
- 생성: `src/core/state.ts`
- 테스트: `src/core/state.test.ts`

**인터페이스:**

- 제공: `Vec2`, `ActionState`, `InputSnapshot`, `PlayerState`, `EnemyState`, `ProjectileState`, `PickupState`, `UpgradeId`, `RunState`, `RunResult`, `SaveWarningEvent`, `SessionEvent`, `RandomSource`
- 제공: `createInitialRunState(): RunState`
- 소비: `GAME_CONFIG`

- [ ] **Step 1: 초기 상태 테스트 작성**

```ts
import { describe, expect, it } from "vitest";
import { createInitialRunState } from "./state";

describe("createInitialRunState", () => {
  it("플레이어와 4분 타이머를 초기화한다", () => {
    const state = createInitialRunState();
    expect(state.elapsedMs).toBe(0);
    expect(state.status).toBe("running");
    expect(state.player.health).toBe(100);
    expect(state.player.position).toEqual({ x: 640, y: 360 });
    expect(state.enemies).toEqual([]);
    expect(state.projectiles).toEqual([]);
  });
});
```

- [ ] **Step 2: 실패 확인**

실행: `npm.cmd run test:run -- src/core/state.test.ts`

기대 결과: `createInitialRunState` 미정의로 실패.

- [ ] **Step 3: 타입과 초기 상태 구현**

`RunState.status`는 `"running" | "choosing-upgrade" | "paused" | "won" | "lost"`로 제한한다. `PlayerState`는 위치·체력·경험치·레벨·공격 대기시간·돌진 대기시간·무적시간·강화별 중첩·전투 능력치를 가진다. 적과 투사체는 문자열 `id`, 위치, 속도, 체력, 종류를 가진 일반 객체로 정의한다. `PickupState`는 `id`, `position`, `experienceValue`, `collected`를 가지며 `RunState.pickups` 배열에 저장한다.

`ActionState`는 아래 형태를 정확히 사용한다.

```ts
export interface ActionState {
  move: Vec2;
  dashPressed: boolean;
  pausePressed: boolean;
  upgradeChoice: 0 | 1 | 2 | null;
}
```

`InputSnapshot`은 `{ actions: ActionState; lastActiveAt: number }`, `RandomSource`는 `{ next(): number }`로 정의한다. `SessionEvent`는 `player-hit`, `level-up`, `upgrade-applied`, `extraction-opened`, `run-ended`, `save-warning`을 판별 가능한 유니언으로 정의하고 각 이벤트에 필요한 데이터만 넣는다.

`createInitialRunState()`는 매 호출마다 새로운 배열과 객체를 반환해 상태가 공유되지 않게 한다.

- [ ] **Step 4: 상태 검증**

실행: `npm.cmd run test:run -- src/core/state.test.ts`

기대 결과: 모든 초기 상태 테스트 통과.

실행: `npm.cmd run typecheck`

기대 결과: TypeScript 오류 0개.

---

### Task 3: 키보드와 터치 입력 통합

**파일:**

- 생성: `src/input/inputMath.ts`
- 생성: `src/input/KeyboardInput.ts`
- 생성: `src/input/TouchInput.ts`
- 생성: `src/input/InputRouter.ts`
- 테스트: `src/input/inputMath.test.ts`
- 테스트: `src/input/InputRouter.test.ts`

**인터페이스:**

- 제공: `normalizeInputVector(vector: Vec2): Vec2`
- 제공: `InputSource { read(): InputSnapshot; destroy(): void }`
- 제공: `TouchInput.setMove(vector)`, `pressDash()`, `pressPause()`, `chooseUpgrade(index)`
- 제공: `InputRouter.read(): ActionState`
- 소비: `ActionState`, `InputSnapshot`, `Vec2`

- [ ] **Step 1: 입력 수학 테스트 작성**

```ts
import { describe, expect, it } from "vitest";
import { normalizeInputVector } from "./inputMath";

describe("normalizeInputVector", () => {
  it("대각선 입력의 길이를 1로 제한한다", () => {
    const value = normalizeInputVector({ x: 1, y: 1 });
    expect(Math.hypot(value.x, value.y)).toBeCloseTo(1, 5);
  });

  it("작은 터치 입력은 그대로 유지한다", () => {
    expect(normalizeInputVector({ x: 0.25, y: 0 })).toEqual({ x: 0.25, y: 0 });
  });
});
```

- [ ] **Step 2: 실패 확인 후 입력 소스 구현**

실행: `npm.cmd run test:run -- src/input/inputMath.test.ts`

기대 결과: 모듈 미정의로 실패.

`KeyboardInput`은 `keydown`과 `keyup`을 등록하고 `WASD`, 방향키, `Space`, `Esc`, 숫자 `1~3`을 `ActionState`로 변환한다. `TouchInput`은 UI에서 받은 이동 벡터와 단발성 버튼 상태를 저장한다. 두 입력 소스는 실제 입력 이벤트마다 `performance.now()` 값을 `lastActiveAt`에 기록한다. 단발성 `dashPressed`, `pausePressed`, `upgradeChoice`는 `read()` 한 번 후 초기화한다.

- [ ] **Step 3: 입력 병합 테스트 작성**

키보드 이동이 없고 터치 이동이 있으면 터치를 사용하고, 둘 다 있으면 마지막으로 활성 입력된 소스를 사용한다. 돌진·일시정지·강화 선택은 어느 소스에서 발생해도 한 번만 전달되는 테스트를 작성한다.

- [ ] **Step 4: 입력 검증**

실행: `npm.cmd run test:run -- src/input`

기대 결과: 벡터 정규화, 단발성 버튼, 입력 소스 전환 테스트 통과.

---

### Task 4: 경험치와 강화 시스템

**파일:**

- 생성: `src/data/upgrades.ts`
- 생성: `src/systems/ProgressionSystem.ts`
- 테스트: `src/systems/ProgressionSystem.test.ts`

**인터페이스:**

- 제공: `UPGRADE_DEFINITIONS: Record<UpgradeId, UpgradeDefinition>`
- 제공: `gainExperience(state, amount): SessionEvent[]`
- 제공: `buildUpgradeChoices(state, unlockedIds, random): UpgradeId[]`
- 제공: `applyUpgrade(state, id): void`
- 소비: `RunState`, `UpgradeId`, `RandomSource { next(): number }`

- [ ] **Step 1: 강화 후보 테스트 작성**

```ts
import { describe, expect, it } from "vitest";
import { buildUpgradeChoices } from "./ProgressionSystem";
import { createInitialRunState } from "../core/state";

describe("buildUpgradeChoices", () => {
  it("해금된 강화에서 중복 없는 카드 3개를 만든다", () => {
    const state = createInitialRunState();
    const random = { next: () => 0 };
    const choices = buildUpgradeChoices(
      state,
      ["overcharge", "rapid-fire", "dash-drive", "pickup-field", "bio-repair"],
      random,
    );
    expect(choices).toHaveLength(3);
    expect(new Set(choices).size).toBe(3);
  });
});
```

- [ ] **Step 2: 강화 데이터 구현**

8개 식별자는 `overcharge`, `rapid-fire`, `chain-lightning`, `piercing-core`, `dash-drive`, `pickup-field`, `shield-generator`, `bio-repair`로 고정한다. 설계 명세서의 효과와 최대 중첩을 데이터 객체에 기록하고, UI용 한글 이름과 설명도 같은 객체에서 제공한다.

- [ ] **Step 3: 성장 규칙 구현**

레벨별 필요 경험치는 `[10, 18, 28, 40, 55, 72]`로 고정한다. 기준치를 넘으면 초과 경험치를 보존하고 상태를 `choosing-upgrade`로 바꾼다. 최대 중첩 강화는 후보에서 제외한다. `bio-repair`는 후보에 다시 나올 수 있지만 중첩 수를 올리지 않고 선택할 때마다 체력 15를 회복한다.

- [ ] **Step 4: 성장 검증**

실행: `npm.cmd run test:run -- src/systems/ProgressionSystem.test.ts`

기대 결과: 경험치 초과분, 카드 중복 방지, 최대 중첩 제외, 체력 최대치 제한 테스트 통과.

---

### Task 5: 플레이어 이동·전투·적·난이도 진행

**파일:**

- 생성: `src/data/enemies.ts`
- 생성: `src/systems/PlayerSystem.ts`
- 생성: `src/systems/CombatSystem.ts`
- 생성: `src/systems/EnemySystem.ts`
- 생성: `src/systems/PickupSystem.ts`
- 생성: `src/systems/RunDirector.ts`
- 테스트: `src/systems/PlayerSystem.test.ts`
- 테스트: `src/systems/CombatSystem.test.ts`
- 테스트: `src/systems/PickupSystem.test.ts`
- 테스트: `src/systems/RunDirector.test.ts`

**인터페이스:**

- 제공: `updatePlayer(state, actions, deltaMs): SessionEvent[]`
- 제공: `updateCombat(state, deltaMs): SessionEvent[]`
- 제공: `updateEnemies(state, deltaMs): SessionEvent[]`
- 제공: `updatePickups(state): SessionEvent[]`
- 제공: `getSpawnProfile(elapsedMs): SpawnProfile`
- 제공: `spawnEnemies(state, profile, random): void`
- 소비: `RunState`, `ActionState`, `ENEMY_DEFINITIONS`, `GAME_CONFIG`

- [ ] **Step 1: 이동과 돌진 테스트 작성**

키보드와 터치가 만든 동일한 `ActionState`가 1초 뒤 동일한 위치를 만드는지 검증한다. 대각선 이동 속도는 직선 이동보다 빨라지지 않아야 한다. 돌진 중 피해가 무효이고 3000ms 전에는 다시 돌진할 수 없어야 한다.

- [ ] **Step 2: 플레이어 시스템 구현 후 검증**

이동은 `position += normalizedMove × moveSpeed × deltaSeconds`로 계산한다. 위치는 `x: 24~1256`, `y: 24~696` 안으로 제한한다. 돌진 방향은 현재 이동 벡터를 사용하고, 정지 상태에서 누르면 마지막 이동 방향을 사용한다.

실행: `npm.cmd run test:run -- src/systems/PlayerSystem.test.ts`

기대 결과: 이동, 경계 제한, 돌진 재사용, 무적시간 테스트 통과.

- [ ] **Step 3: 자동 공격 테스트와 구현**

공격 범위 360픽셀 안의 가장 가까운 적을 선택하고, 650ms마다 피해 10의 투사체를 만든다. 같은 거리이면 적 `id` 문자열 오름차순으로 선택해 테스트 결과를 결정적으로 유지한다. 관통과 연쇄 피해는 강화 능력치를 읽어 적용한다.

실행: `npm.cmd run test:run -- src/systems/CombatSystem.test.ts`

기대 결과: 가장 가까운 적 선택, 사거리 밖 미공격, 공격 주기, 관통, 연쇄 피해 테스트 통과.

- [ ] **Step 4: 적과 시간대별 생성 규칙 구현**

`ENEMY_DEFINITIONS`에 추적형, 돌진형, 원거리형, 정예형의 체력·속도·피해·연구 데이터 가치를 기록한다. `RunDirector`는 `0~40초`, `40~90초`, `90~150초`, `150~210초`, `210~240초` 구간별 허용 적과 초당 생성 예산을 반환한다. 살아 있는 적은 80개를 넘지 않는다.

- [ ] **Step 5: 에너지 조각 생성과 회수 구현**

적 체력이 0이 되는 순간 해당 위치에 에너지 조각 하나를 만든다. 일반 적은 경험치 1, 정예 적은 5를 제공한다. 플레이어와 조각의 거리가 현재 `pickupRadius` 이하면 조각을 수집하고 `gainExperience()`를 한 번 호출한다. 수집된 조각은 같은 프레임에 다시 계산하지 않는다. 자기장 회수기 중첩에 따라 회수 반경이 30%씩 증가하는 테스트를 작성한다.

- [ ] **Step 6: 난이도와 회수 검증**

실행: `npm.cmd run test:run -- src/systems/RunDirector.test.ts src/systems/PickupSystem.test.ts`

기대 결과: 각 경계 시각의 적 구성이 명세와 일치하고 80개 상한을 지킨다.

---

### Task 6: 탈출·보상·저장 데이터

**파일:**

- 생성: `src/systems/ExtractionSystem.ts`
- 생성: `src/systems/SaveSystem.ts`
- 테스트: `src/systems/ExtractionSystem.test.ts`
- 테스트: `src/systems/SaveSystem.test.ts`

**인터페이스:**

- 제공: `updateExtraction(state, deltaMs): SessionEvent[]`
- 제공: `calculateResearchReward(state, result): number`
- 제공: `SaveData`, `SaveWriteResult`, `StorageLike`, `DEFAULT_SAVE`, `loadSave(storage: StorageLike): SaveData`, `writeSave(storage: StorageLike, data: SaveData): SaveWriteResult`
- 소비: `RunState`, `RunResult`

- [ ] **Step 1: 탈출 경계 테스트 작성**

```ts
import { describe, expect, it } from "vitest";
import { getExtractionBonus } from "./ExtractionSystem";

describe("getExtractionBonus", () => {
  it.each([
    [210_000, 0],
    [215_000, 0.1],
    [235_000, 0.5],
    [239_999, 0.5],
  ])("%i ms의 보너스는 %f다", (elapsedMs, expected) => {
    expect(getExtractionBonus(elapsedMs)).toBe(expected);
  });
});
```

- [ ] **Step 2: 탈출과 보상 구현**

탈출구는 210000ms에 열린다. 플레이어가 원형 탈출구 반경 56픽셀 안에 연속 1000ms 머물면 승리한다. 범위를 벗어나면 체류 시간을 0으로 되돌린다. 240000ms 전에 완료하지 못하면 패배한다. 일반 적 연구 데이터 1, 정예 적 5를 합산하고 실패는 50% 버림, 성공은 100%에 탈출 보너스를 더한 뒤 버림 처리한다.

- [ ] **Step 3: 저장 검증 테스트 작성**

정상 JSON, 문법 오류 JSON, 음수 연구 데이터, 알 수 없는 강화 ID, 지원하지 않는 스키마 버전을 각각 입력한다. 잘못된 필드만 기본값으로 교체하고 게임이 중단되지 않아야 한다.

- [ ] **Step 4: 저장 시스템 구현**

키는 `neon-escape.save.v1`로 고정한다. 초기 해금은 `overcharge`, `rapid-fire`, `dash-drive`, `pickup-field`, `bio-repair`다. 나머지 해금 비용은 100, 150, 200이다. `SaveWriteResult`는 `{ ok: true } | { ok: false; event: SaveWarningEvent }`로 정의한다. 저장 실패는 `save-warning` 이벤트를 반환하지만 현재 판은 계속 진행한다.

- [ ] **Step 5: 탈출과 저장 검증**

실행: `npm.cmd run test:run -- src/systems/ExtractionSystem.test.ts src/systems/SaveSystem.test.ts`

기대 결과: 보너스 경계, 성공·실패, 자원 계산, 손상 데이터 복구 테스트 통과.

---

### Task 7: 고정 시간 간격 게임 세션 통합

**파일:**

- 생성: `src/core/GameSession.ts`
- 테스트: `src/core/GameSession.test.ts`

**인터페이스:**

- 제공: `new GameSession(saveData: SaveData, random: RandomSource)`
- 제공: `step(realDeltaMs, actions): readonly SessionEvent[]`
- 제공: `getState(): Readonly<RunState>`
- 제공: `selectUpgrade(index): readonly SessionEvent[]`
- 제공: `pause()`, `resume()`, `restart()`
- 소비: Task 2~6의 상태, 입력, 시스템 함수

- [ ] **Step 1: 시스템 실행 순서 테스트 작성**

한 프레임은 입력 → 플레이어 → 난이도 진행과 적 생성 → 적 행동 → 전투 → 에너지 조각 회수 → 경험치와 강화 → 탈출 → 타이머 순으로 처리한다. `choosing-upgrade`, `paused`, `won`, `lost` 상태에서는 전투 시간이 증가하지 않는지 검증한다.

- [ ] **Step 2: 고정 스텝 구현**

실제 프레임 간격을 누적하고 `1000/60ms` 단위로 시뮬레이션한다. 한 프레임에서 최대 5회만 따라잡고 나머지 누적 시간은 버려 탭 복귀 시 폭주를 막는다. UI와 렌더러는 `getState()`의 읽기 전용 상태만 사용한다.

- [ ] **Step 3: 대표 코어 루프 통합 테스트**

가짜 난수와 직접 설정한 상태를 사용해 전투 → 경험치 → 강화 선택 → 210초 탈출구 개방 → 1초 체류 → 승리 이벤트를 검증한다. 체력 0과 240초 시간 초과는 각각 패배 이벤트를 한 번만 발생시켜야 한다.

- [ ] **Step 4: 세션 검증**

실행: `npm.cmd run test:run -- src/core/GameSession.test.ts`

기대 결과: 상태별 시간 정지, 고정 스텝, 승리·패배 단발 이벤트 테스트 통과.

---

### Task 8: Phaser 렌더러와 시각 에셋

**파일:**

- 생성: `src/data/assetManifest.ts`
- 생성: `src/game/createPhaserGame.ts`
- 생성: `src/game/scenes/BootScene.ts`
- 생성: `src/game/scenes/GameScene.ts`
- 생성: `public/assets/sprites/player-agent.png`
- 생성: `public/assets/sprites/enemy-chaser.png`
- 생성: `public/assets/sprites/enemy-dasher.png`
- 생성: `public/assets/sprites/enemy-shooter.png`
- 생성: `public/assets/sprites/enemy-elite.png`
- 생성: `public/assets/environment/facility-floor.png`
- 생성: `public/assets/environment/extraction-gate.png`
- 테스트: `src/data/assetManifest.test.ts`

**인터페이스:**

- 제공: `ASSET_MANIFEST`
- 제공: `createPhaserGame(parent, session): Phaser.Game`
- 제공: `BootScene` 이벤트 `assets-ready`와 `assets-failed`
- 소비: `GameSession`, `RunState`

- [ ] **Step 1: 에셋 매니페스트 테스트 작성**

필수 키 `player-agent`, `enemy-chaser`, `enemy-dasher`, `enemy-shooter`, `enemy-elite`, `facility-floor`, `extraction-gate`가 중복 없이 존재하고 모두 `/assets/` 경로를 사용하는지 검증한다.

- [ ] **Step 2: 원본 비트맵 에셋 제작**

플레이어와 적은 투명 배경의 정사각형 PNG로 제작한다. 공통 시각 지침은 `정면이 오른쪽을 향하는 탑다운 2D 게임 스프라이트, 굵고 선명한 외곽선, 작은 화면에서도 구분되는 실루엣, 네온 청록·경고 빨강·중성 회색 조합, 글자와 로고 없음`이다. 플레이어 256×256, 일반 적 192×192, 정예 적 256×256, 바닥 512×512 반복 타일, 탈출구 256×256으로 저장한다.

- [ ] **Step 3: BootScene 구현**

매니페스트를 순회해 에셋을 로드한다. 필수 이미지 하나라도 실패하면 `assets-failed`와 실패 키 목록을 DOM에 전달하고 게임 장면을 시작하지 않는다. 다시 시도 버튼은 같은 BootScene을 재시작한다.

- [ ] **Step 4: GameScene 구현**

`GameSession.step()`을 호출하고 상태의 ID를 기준으로 Phaser Sprite를 생성·재사용·숨김 처리한다. 카메라는 1280×720 고정 전장을 표시한다. 플레이어, 적, 투사체, 에너지 조각, 탈출구를 별도 컨테이너에 두고 깊이 순서를 고정한다. 게임 규칙과 충돌 판정은 Scene에 작성하지 않는다.

- [ ] **Step 5: 렌더러 검증**

실행: `npm.cmd run test:run -- src/data/assetManifest.test.ts`

기대 결과: 에셋 키와 경로 테스트 통과.

실행: `npm.cmd run typecheck`

기대 결과: Phaser 타입 오류 0개.

---

### Task 9: 반응형 HUD·메뉴·터치 조작·화면 방향

**파일:**

- 생성: `src/app/createGameApp.ts`
- 생성: `src/ui/HudController.ts`
- 생성: `src/ui/MenuController.ts`
- 생성: `src/ui/TouchControls.ts`
- 생성: `src/ui/OrientationGuard.ts`
- 생성: `src/ui/uiRules.ts`
- 생성: `src/styles/game-shell.css`
- 생성: `src/styles/responsive.css`
- 수정: `src/main.ts`
- 수정: `src/styles/base.css`
- 테스트: `src/ui/uiRules.test.ts`

**인터페이스:**

- 제공: `createGameApp(root): { destroy(): void }`
- 제공: `shouldUseTouchControls(capabilities): boolean`
- 제공: `isPortrait(width, height): boolean`
- 제공: `TouchControls`가 `TouchInput`을 갱신
- 소비: `GameSession`, `InputRouter`, `createPhaserGame`

- [ ] **Step 1: 반응형 규칙 테스트 작성**

```ts
import { describe, expect, it } from "vitest";
import { isPortrait, shouldUseTouchControls } from "./uiRules";

describe("uiRules", () => {
  it("세로 화면을 감지한다", () => {
    expect(isPortrait(390, 844)).toBe(true);
    expect(isPortrait(844, 390)).toBe(false);
  });

  it("터치 가능 장치에서 터치 조작을 표시한다", () => {
    expect(shouldUseTouchControls({ coarsePointer: true, maxTouchPoints: 5 })).toBe(true);
    expect(shouldUseTouchControls({ coarsePointer: false, maxTouchPoints: 0 })).toBe(false);
  });
});
```

- [ ] **Step 2: DOM 화면 구조 구현**

시작, 연구 해금, 플레이 HUD, 강화 선택, 일시정지, 결과, 에셋 오류, 화면 회전 안내를 각각 한 개의 최상위 영역으로 만든다. 한 번에 필요한 영역만 `hidden` 속성을 해제한다. 아이콘 버튼에는 `aria-label`과 툴팁을 제공한다.

터치 장치가 세로 모드로 바뀌면 `OrientationGuard`가 현재 세션을 자동 일시정지하고 회전 안내를 표시한다. 가로 모드로 돌아왔을 때 세로 전환 전에 실행 중이었던 세션만 자동 재개하며, 사용자가 직접 일시정지한 세션은 그대로 둔다.

- [ ] **Step 3: 터치 조작 구현**

가상 조이스틱은 Pointer Events와 pointer capture를 사용한다. 중심에서 포인터까지의 벡터를 반지름으로 나눠 `-1~1`로 만들고 `TouchInput.setMove()`에 전달한다. `pointerup`, `pointercancel`, 창 비활성화 시 이동을 `{x: 0, y: 0}`으로 초기화한다. 돌진 버튼은 `pointerdown`에서 한 번만 `pressDash()`를 호출한다.

- [ ] **Step 4: 반응형 CSS 구현**

캔버스 래퍼는 `aspect-ratio: 16 / 9`, `max-width: 100vw`, `max-height: 100dvh`를 사용한다. 조이스틱은 120×120 CSS 픽셀, 돌진 버튼은 72×72, 모든 입력 영역은 48×48 이상으로 유지한다. `env(safe-area-inset-*)`를 네 방향에 반영하고 게임 영역에만 `touch-action: none`을 적용한다. 세로 터치 화면에서는 회전 안내가 게임과 조작 버튼을 가린다.

- [ ] **Step 5: UI 규칙 검증**

실행: `npm.cmd run test:run -- src/ui/uiRules.test.ts`

기대 결과: 화면 방향과 입력 기능 감지 테스트 통과.

---

### Task 10: 메뉴 흐름·저장 연동·음향

**파일:**

- 수정: `src/ui/MenuController.ts`
- 수정: `src/app/createGameApp.ts`
- 생성: `src/game/AudioSystem.ts`
- 테스트: `src/game/AudioSystem.test.ts`
- 테스트: `src/ui/MenuController.test.ts`

**인터페이스:**

- 제공: `AudioBackend`, `AudioSystem.play(effect)`, `setMuted(value)`, `setVolume(value)`, `destroy()`
- 제공: `MenuViewPort`와 `MenuController.handle(event)`
- 제공: 메뉴 명령 `start`, `resume`, `restart`, `quit`, `select-upgrade`
- 소비: `GameSession`, `SaveSystem`, `SessionEvent`

- [ ] **Step 1: 사용자 흐름 상태 테스트 작성**

`MenuViewPort`의 `showStart`, `showUpgrade`, `showPause`, `showResult`, `showSaveWarning`을 기록하는 가짜 객체를 사용한다. 시작 버튼은 새 세션을 만들고, 강화 이벤트는 전투를 멈춘 채 카드 3장을 표시하며, 카드 선택은 강화를 적용하고 전투를 재개해야 한다. 결과 화면의 재도전은 두 번 이하의 입력으로 새 판을 시작해야 한다.

- [ ] **Step 2: 메뉴와 저장 연동 구현**

판 종료 이벤트를 한 번만 처리해 연구 데이터, 최고 생존 시간, 최고 처치 수를 저장한다. 시작 화면의 연구 해금 영역에는 잠긴 카드 3개와 비용을 표시하고, 보유 데이터가 충분할 때만 해금 버튼을 활성화한다. 구매 시 연구 데이터를 차감하고 해금 ID를 저장하며 같은 카드를 다시 구매할 수 없게 한다. 저장 실패 시 결과 화면에 짧은 경고를 표시하지만 재도전을 막지 않는다. 새로고침 후 해금과 설정을 복구한다.

- [ ] **Step 3: Web Audio 음향 구현**

공격, 피격, 돌진, 강화, 경고, 탈출의 6개 효과음을 짧은 Oscillator와 Gain 노드 조합으로 만든다. 배경음은 낮은 음량의 반복 드론 한 종류로 제한한다. 첫 사용자 입력 전에는 AudioContext를 시작하지 않으며, 음소거 시 모든 Gain을 0으로 만든다. 테스트에서는 `AudioBackend` 가짜 구현을 주입해 생성된 음의 주파수·지속시간·게인 값만 검증하고 실제 브라우저 AudioContext를 요구하지 않는다.

- [ ] **Step 4: 메뉴와 음향 검증**

실행: `npm.cmd run test:run -- src/ui/MenuController.test.ts src/game/AudioSystem.test.ts`

기대 결과: 화면 전환, 저장 단발 처리, 음소거와 볼륨 범위 테스트 통과.

---

### Task 11: 통합 검증·성능·완료 문서

**파일:**

- 생성: `README.md`
- 생성: `work/playtest-checklist.md`
- 필요 시 수정: 현재 Task에서 발견한 요청 범위 내 파일만 수정

**인터페이스:**

- 소비: 완성된 전체 애플리케이션
- 제공: 실행 방법, 조작법, 검증 기록

- [ ] **Step 1: 가장 작은 자동 검증부터 실행**

실행: `npm.cmd run test:run`

기대 결과: 모든 Vitest 테스트 통과.

실행: `npm.cmd run typecheck`

기대 결과: TypeScript 오류 0개.

실행: `npm.cmd run build`

기대 결과: `dist/` 생성과 Vite 빌드 성공.

- [ ] **Step 2: 기존 서버 확인 후 개발 서버 시작**

먼저 실행: `Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 http://127.0.0.1:5173`

응답이 있으면 기존 서버를 재사용한다. 연결 실패일 때만 `npm.cmd run dev -- --port 5173`을 한 번 시작한다.

- [ ] **Step 3: 대표 사용자 흐름 검증**

PC `1440×900`, 노트북 `1366×768`, 태블릿 가로 `1024×768`, 스마트폰 가로 `844×390`에서 시작 → 이동 → 돌진 → 강화 선택 → 탈출 → 결과 → 재도전을 확인한다. 스마트폰 세로 `390×844`에서는 회전 안내만 보이고, 가로 전환 후 진행 상태가 유지되어야 한다.

- [ ] **Step 4: 시각·입력·성능 검증**

각 대표 화면의 스크린샷을 남겨 HUD 겹침, 텍스트 잘림, 터치 버튼 안전 영역을 확인한다. 적 80개 디버그 상태에서 PC·노트북은 60 FPS, 태블릿·스마트폰은 30 FPS 이상을 확인한다. 낮은 성능에서는 파티클만 줄어들고 적 수와 전투 결과는 같아야 한다.

- [ ] **Step 5: 오류 경로 검증**

에셋 경로 하나를 테스트 환경에서 잘못 지정해 오류 안내와 다시 시도 버튼을 확인한다. 손상된 `localStorage` JSON을 넣고 기본값 복구를 확인한다. 검증 후 테스트용 변경은 되돌리고 다시 빌드한다.

- [ ] **Step 6: 완료 문서 작성**

`README.md`에 요구 Node.js 버전, `npm.cmd install`, `npm.cmd run dev`, `npm.cmd run test:run`, `npm.cmd run build`, 키보드·터치 조작, 스마트폰 가로 모드 요구사항을 기록한다. `work/playtest-checklist.md`에는 기기별 결과와 발견한 문제, 재검증 결과를 체크박스로 기록한다.

---

## 완료 판정표

| 요구사항 | 검증 Task |
|---|---:|
| 4분 코어 루프 | 7, 11 |
| 적 4종과 강화 8종 | 4, 5 |
| 탈출·체력 소진·시간 초과 | 6, 7 |
| 연구 데이터와 영구 해금 | 6, 10 |
| 손상 저장 데이터 복구 | 6, 11 |
| 키보드와 터치 통합 입력 | 3, 9 |
| PC·노트북·태블릿·스마트폰 대응 | 9, 11 |
| 세로 모드 회전 안내 | 9, 11 |
| 에셋 로딩 실패 복구 | 8, 11 |
| 데스크톱 60 FPS·모바일 30 FPS | 11 |
| 접근성 있는 버튼과 상태 표현 | 9, 11 |
