# Task 9 구현 보고서

## 상태

DONE

## 변경 파일

- `src/app/createGameApp.ts`
- `src/game/createPhaserGame.ts`
- `src/game/scenes/GameScene.ts`
- `src/game/scenes/GameScene.test.ts`
- `src/input/InputRouter.test.ts`
- `src/input/KeyboardInput.ts`
- `src/main.ts`
- `src/styles/base.css`
- `src/styles/game-shell.css`
- `src/styles/responsive.css`
- `src/ui/HudController.ts`
- `src/ui/MenuController.ts`
- `src/ui/OrientationGuard.ts`
- `src/ui/TouchControls.ts`
- `src/ui/uiRules.ts`
- `src/ui/uiRules.test.ts`
- `work/sdd/task-9-report.md`

## 핵심 설계

- `createGameApp(root)`가 `GameSession`, 키보드·터치 입력, Phaser 렌더러와 DOM UI의 생명주기를 한곳에서 구성하고 `destroy()`에서 모두 정리합니다.
- Phaser `GameScene`은 선택적으로 전달된 `InputRouter`의 동작 상태를 매 프레임 `GameSession.step()`에 전달합니다. 입력 라우터가 없는 기존 테스트와 호출 경로는 중립 입력으로 유지됩니다.
- HUD는 체력, 경험치, 레벨, 경과 시간, 처치 수, 탈출구 상태와 일시정지 명령을 제공합니다.
- 메뉴는 시작, 연구, 강화 선택, 일시정지, 결과, 에셋 오류, 화면 회전 안내를 각각 독립된 최상위 영역으로 구성하고 `hidden` 상태로 노출을 제어합니다.
- 터치 조이스틱은 Pointer Events와 pointer capture를 사용하며 `pointerup`, `pointercancel`, 창 비활성화, UI 숨김과 파괴 시 이동 벡터를 초기화합니다.
- 터치 가능 장치가 세로 화면으로 전환되면 실행 중이던 세션만 자동 일시정지합니다. 다시 가로 화면이 되면 세로 전환 직전에 실행 중이었던 세션만 재개합니다.
- 세로 화면 안내는 게임과 터치 조작을 덮는 전체 화면 레이어이며 네 방향 안전 영역을 반영합니다.
- 16:9 게임 셸, 48px 이상의 입력 영역, 120px 조이스틱, 72px 돌진 버튼, 키보드 포커스 표시와 동작 감소 환경을 CSS에 반영했습니다.

## TDD RED/GREEN 증거

### RED

`uiRules.test.ts`와 `GameScene.test.ts`에 화면 방향·터치 기능 감지, 입력 라우터 전달 테스트를 먼저 추가했습니다. 구현 전에는 모듈 또는 입력 연결이 없어 실패했습니다.

### GREEN

```powershell
npm.cmd run test:run -- src/ui/uiRules.test.ts src/game/scenes/GameScene.test.ts
```

```text
Test Files  2 passed (2)
Tests       4 passed (4)
```

### 키보드 포커스 해제 회귀 테스트

독립 리뷰에서 키를 누른 채 창이 비활성화되면 `keyup`을 놓쳐 입력이 남을 수 있다는 문제가 발견됐습니다. `blur` 뒤의 입력 상태를 검증하는 테스트를 먼저 추가했습니다.

RED 결과:

```text
Test Files  1 failed (1)
Tests       1 failed | 6 passed (7)
Expected move.y 0, received -1
Expected dashPressed false, received true
```

`KeyboardInput`에 `blur` 초기화와 리스너 정리를 구현한 뒤 GREEN 결과:

```text
Test Files  1 passed (1)
Tests       7 passed (7)
```

## 최종 검증 결과

```powershell
npm.cmd run typecheck
```

```text
tsc --noEmit
Exit code: 0
```

```powershell
npm.cmd run test:run
```

```text
Test Files  16 passed (16)
Tests       175 passed (175)
```

```powershell
npm.cmd run build
```

```text
vite v8.1.3
35 modules transformed
Build completed
```

```powershell
git diff --check
```

```text
Exit code: 0
```

## 남은 검증과 우려사항

- Codex 앱의 내장 브라우저 자동 캡처를 실행할 때 앱 세션과 개발 서버가 함께 반복 종료되는 현상이 있어 브라우저 시각 검증을 중단했습니다. Windows 응용 프로그램 이벤트 로그에는 Codex, WebView2, Node 관련 오류가 남지 않았습니다.
- 위 현상은 게임 테스트나 빌드 실패와 연결되지 않았습니다. 자동 캡처를 다시 시도하지 않고 코드, 단위 테스트, 타입 검사와 프로덕션 빌드로 이번 단계를 검증했습니다.
- Vite는 Phaser가 포함된 JavaScript 청크가 500kB를 넘는다는 성능 경고를 출력합니다. MVP 실행에는 영향이 없으며 배포 최적화 단계에서 동적 분리 여부를 검토합니다.

## 독립 리뷰 결과

- 최초 리뷰: Critical 0건, Important 2건, Minor 2건
- 수정: 하이브리드 터치 기기의 전체 화면 회전 안내, 키보드 `blur` 초기화, 주요 알림 영역 `aria-live`
- 재검토: Critical 0건, Important 0건, 승인
- 직접 DOM 생명주기 테스트와 브라우저 시각 검증은 남은 테스트 공백으로 기록합니다.
