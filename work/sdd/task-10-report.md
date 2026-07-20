# Task 10 구현 보고서

## 상태

DONE

## 변경 파일

- `outputs/2026-07-20-neon-escape-solo-multiplayer-addendum.md`
- `src/app/createGameApp.ts`
- `src/core/GameSession.ts`
- `src/core/GameSession.test.ts`
- `src/game/AudioSystem.ts`
- `src/game/AudioSystem.test.ts`
- `src/game/createPhaserGame.ts`
- `src/game/scenes/GameScene.ts`
- `src/game/scenes/GameScene.test.ts`
- `src/styles/game-shell.css`
- `src/styles/responsive.css`
- `src/ui/DomMenuView.ts`
- `src/ui/MenuController.ts`
- `src/ui/MenuController.test.ts`
- `work/sdd/task-10-report.md`

## 핵심 설계

- `MenuController`는 DOM을 참조하지 않고 메뉴 명령, 세션 이벤트, 저장 데이터와 화면 포트만 조정합니다.
- `DomMenuView`는 시작·연구·강화·일시정지·결과·저장 경고·에셋 오류·회전 안내의 DOM과 사용자 명령 전달만 담당합니다.
- 판 종료 이벤트는 실행마다 한 번만 정산합니다. 연구 보상, 최고 생존 시간과 최고 처치 수를 갱신한 뒤 저장하며 저장 실패는 재도전을 막지 않습니다.
- 연구 화면은 잠긴 강화 3개의 비용과 보유 데이터를 표시합니다. 비용이 충분한 카드만 활성화하고 이미 해금한 카드는 다시 구매할 수 없습니다.
- `GameSession.restart(saveData?)`는 기존 인자 없는 호출을 유지하면서 최신 해금 목록으로 새 실행을 시작할 수 있습니다.
- `GameScene`은 `GameSession.step()`의 이벤트를 해석하지 않고 선택적 콜백으로 전달합니다. 앱 조립부가 이를 메뉴·저장·음향에 분배합니다.
- `AudioSystem`은 사용자 명령에서 `activate()`되기 전까지 백엔드를 시작하거나 소리를 재생하지 않습니다. 공격, 피격, 돌진, 강화, 경고, 탈출 효과음과 낮은 배경 드론을 제공합니다.
- `WebAudioBackend`는 `activate()`에서만 `AudioContext`를 생성하고 파괴 시 드론과 컨텍스트를 정리합니다.
- `localStorage` 접근 또는 쓰기가 실패하면 기본 저장으로 실행하며 저장 경고를 표시합니다. 저장 대상은 설정, 해금과 기록뿐이며 개인정보를 수집하지 않습니다.
- 실시간 협동은 현재 솔로 MVP에 섞지 않고 세션 포트·권위 서버 기반 후속 단계로 분리했습니다.

## TDD 증거

### 메뉴·음향 RED

```powershell
npm.cmd run test:run -- src/ui/MenuController.test.ts src/game/AudioSystem.test.ts
```

```text
Test Files  2 failed (2)
AudioSystem: Cannot find module './AudioSystem'
MenuController: document is not defined
```

### 최신 해금 반영 RED

```powershell
npm.cmd run test:run -- src/core/GameSession.test.ts
```

```text
Test Files  1 failed (1)
Expected ["chain-lightning"]
Received ["overcharge", "rapid-fire", "dash-drive"]
```

### 세션 이벤트 전달 RED

```powershell
npm.cmd run test:run -- src/game/scenes/GameScene.test.ts
```

```text
Test Files  1 failed (1)
onSessionEvents 호출 횟수 0
```

### GREEN

```powershell
npm.cmd run test:run -- src/ui/MenuController.test.ts src/game/AudioSystem.test.ts src/core/GameSession.test.ts src/game/scenes/GameScene.test.ts
```

```text
Test Files  4 passed (4)
Tests       33 passed (33)
```

## 전체 검증

```powershell
npm.cmd run test:run
```

```text
Test Files  18 passed (18)
Tests       187 passed (187)
```

```powershell
npm.cmd run typecheck
```

```text
tsc --noEmit
Exit code: 0
```

```powershell
npm.cmd run build
```

```text
vite v8.1.3
37 modules transformed
Build completed
```

```powershell
git diff --check
```

```text
Exit code: 0
```

## 남은 검증과 우려사항

- Codex 내장 브라우저 자동화가 앱 종료를 유발한 전력이 있어 이번 단계에서도 브라우저 시각 검증을 실행하지 않았습니다.
- Vite는 Phaser가 포함된 JavaScript 청크가 500kB를 넘는다는 기존 성능 경고를 출력합니다.
- 실제 Web Audio 출력과 모바일 음향 정책은 Task 11의 수동 기기 검증 대상으로 남깁니다.

## 독립 리뷰 결과

- Critical: 0건
- Important: 0건
- Minor: 1건
- 판정: 승인
- Minor 내용: 가짜 `MenuViewPort` 테스트는 메뉴 흐름을 검증하지만 실제 DOM의 저장 경고 노출과 동적 연구 버튼 리스너 해제를 직접 검증하지 않습니다. 새 브라우저 테스트 의존성을 추가하지 않고 Task 11 수동 검증 항목으로 이관합니다.
