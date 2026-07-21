# 작업 5 보고서: 무한 스테이지 인터페이스

## RED 확인

- 명령: `npm.cmd run test:run -- src/ui/hudModel.test.ts src/ui/MenuController.test.ts`
- 결과: 의도대로 실패했습니다.
- 이유: `src/ui/hudModel.ts`가 아직 없었고, `MenuController.ts`가 삭제된 `ExtractionSystem` 모듈을 계속 import하고 있었습니다. 새 HUD와 스테이지 상점 계약이 아직 없음을 확인했습니다.

## GREEN 확인

- 명령: `npm.cmd run test:run -- src/ui/hudModel.test.ts src/ui/MenuController.test.ts`
- 결과: 2개 파일, 11개 테스트 통과.
- UI 집중 명령: `npm.cmd run test:run -- src/ui/hudModel.test.ts src/ui/MenuController.test.ts src/ui/uiRules.test.ts`
- 결과: 3개 파일, 13개 테스트 통과.

## 타입 검사

- 명령: `npm.cmd run typecheck`
- 결과: 이번 작업의 소유 범위 밖에 있던 기존 오류 5건으로 실패했습니다.
- `src/systems/ProgressionSystem.test.ts:110`은 제거된 `"won"` 상태를 아직 포함합니다.
- `src/systems/SaveSystem.ts:125`, `src/systems/SaveSystem.test.ts:180,187,246`은 제거된 `GAME_CONFIG.runDurationMs` 필드를 아직 참조합니다.
- 작업 5 소유 파일은 더 이상 타입 검사 오류 목록에 없습니다.

## 변경 파일

- `src/ui/hudModel.ts`, `src/ui/hudModel.test.ts`를 생성했습니다.
- DOM HUD, 보스 바, 스테이지 상점 메뉴, 결과 요약, 컨트롤러 계약, 세션 액션 연결, 반응형 스타일, MenuController 테스트를 수정했습니다.
- 삭제된 `ExtractionSystem` import와 실행 결과 연구 데이터 정산을 제거했습니다.

## 자체 검토

- 생존 HUD는 `스테이지 1`과 `2:00`을 표시합니다.
- 보스 HUD는 이름, 현재/최대 체력, 0에서 1 사이로 제한한 비율을 표시하며, 보스 객체가 잠시 없어도 안전합니다.
- `shopping` 상태와 `shop-opened` 이벤트 모두 스테이지 상점 화면을 표시합니다.
- `continue-stage`는 `advanceStage()`를 한 번 호출하고 반환된 세션 이벤트를 처리합니다.
- 결과 문구는 스테이지, 플레이 시간, 처치 수만 표시하며, 실행 종료 저장은 연구 데이터를 그대로 보존합니다.
- 데스크톱 HUD는 4열 그리드로 최대 7개 값을 두 줄에 배치하고, 720px 이하 규칙도 4열입니다.
- 보스 바 높이는 16px이며, 모바일 스테이지 상점은 안전 영역을 반영한 전체 화면을 사용합니다.
- `git diff --check`는 공백 오류 없이 완료되었습니다.

## 우려사항

- 저장소 전체 타입 검사는 위의 소유 범위 밖 오류 5건 때문에 계속 막혀 있습니다. 해당 소유 작업에서 제거된 실행 시간·승리 상태 계약을 정리해야 합니다.
