# Task 11 검증 보고서

## 상태

AUTOMATION_DONE_MANUAL_PENDING

## 변경 파일

- `README.md`
- `src/app/createGameApp.ts`
- `src/data/assetManifest.test.ts`
- `src/game/assetRecovery.ts`
- `src/game/assetRecovery.test.ts`
- `src/game/scenes/BootScene.test.ts`
- `work/playtest-checklist.md`
- `work/sdd/task-11-report.md`

## 자동 검증 보강

- 필수 에셋 7개의 키와 공개 경로를 정확히 대응시키고 경로 중복이 없는지 검증합니다.
- 매니페스트가 가리키는 필수 PNG 파일 7개가 `public/assets`에 존재하는지 파일 시스템에서 확인했습니다.
- `BootScene`의 에셋 실패 키 전달, 게임 장면 차단, 재시도 초기화, 전체 에셋 재요청과 정상 장면 시작을 Node 환경에서 검증합니다.
- 실제 다시 시도 버튼이 사용하는 `retryAssetLoading()` 경계를 분리해 Phaser 장면 관리자에 `boot` 재시작을 요청하는지 검증합니다.
- 기존 `SaveSystem` 테스트가 손상 JSON, 잘못된 스키마, 읽기 예외, 쓰기 실패와 기본값 복구를 검증하는지 확인했습니다.

## 최종 자동 검증 결과

```powershell
npm.cmd run test:run
```

```text
Test Files  20 passed (20)
Tests       191 passed (191)
```

```powershell
npm.cmd run build
```

```text
tsc --noEmit
vite v8.1.3
38 modules transformed
Build completed
```

```powershell
git diff --cached --check
```

```text
Exit code: 0
```

모든 추적·미추적 변경을 먼저 스테이징한 뒤 검사한 결과입니다.

## 서버와 브라우저 상태

```powershell
Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 http://127.0.0.1:5173
```

```text
OFFLINE
```

Codex 내장 브라우저 자동 캡처를 실행할 때 Codex 앱 세션과 개발 서버가 반복 종료됐습니다. 같은 실패 경로를 다시 실행하지 않는 규칙에 따라 개발 서버와 브라우저 자동화를 시작하지 않았습니다.

## 수동 검증 대기 항목

- PC 1440×900과 노트북 1366×768의 키보드 흐름·60 FPS
- 태블릿 1024×768과 스마트폰 844×390의 터치 흐름·30 FPS 이상
- 스마트폰 세로 390×844 회전 안내와 가로 복귀
- 시작·강화·탈출·결과·재도전 전체 사용자 흐름
- HUD·연구 카드·터치 버튼의 잘림과 겹침
- 실제 에셋 오류·저장 경고 DOM 표시와 다시 시도
- Web Audio 배경 드론과 6개 효과음의 실제 출력·음량 균형

위 항목이 확인되기 전에는 Task 11 전체 플레이테스트를 완료로 판정하지 않습니다.

## 최초 리뷰 수정

- 실패한 첫 BootScene의 `create()` 호출과 `assets-failed` 전달을 거친 뒤, 실제 앱이 사용하는 재시도 경계가 `boot`를 시작하고 두 번째 BootScene이 정상 로딩되는 순서를 테스트에 반영했습니다.
- 에셋 매핑 테스트는 키-경로 대응만 비교하도록 변경해 배열 순서 변경에 불필요하게 실패하지 않습니다.
- 미추적 파일이 `git diff --check`에서 제외되는 문제를 반영해, 전체 변경 스테이징 후 `git diff --cached --check`를 최종 증거로 사용합니다.

## 독립 리뷰 결과

- 최초 리뷰: Critical 0건, Important 2건, Minor 1건, 승인 보류
- 수정 후 재검토: Critical 0건, Important 0건, 승인
- 최종 Minor 1건은 변경 파일 목록 누락으로 즉시 보완했습니다.
