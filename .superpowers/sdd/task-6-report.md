# Task 6 로비 상점 UI와 한국 게임 용어 구현 보고서

## 구현 요약

- 시작 화면을 제목, 보유 부품, 무기 상점, 스킬 상점, 게임 시작 버튼 순서의 전체 화면 로비로 통합했습니다.
- 무기 3종을 비교 카드로 표시하고 구매, 장착, 장착 중, 부품 부족 상태를 각각 연결했습니다.
- 스킬 상점은 무기 장착 전 구매를 막고 구매 가능, 보유 중, 부품 부족 상태를 구분했습니다.
- 중복 `UPGRADE_LABELS`를 제거하고 레벨업 보상에도 `UPGRADE_DEFINITIONS`의 이름을 사용했습니다.
- 승인된 한국 게임 용어와 설명으로 사용자 화면 문구를 교체했습니다.
- 로비 섹션은 평면 구조로 유지하고 무기·스킬 상품만 반경 8px 카드로 표현했습니다.
- 독립 리뷰에 따라 데스크톱 스킬 상품을 3열로 맞추고 상품명을 `h3`로 제공했습니다.
- 패키지 추가 없이 최소 DOM 테스트 더블로 실제 `DomMenuView.showStart` 동작을 검증했습니다.

## RED / GREEN

### RED

- 실행: `npm.cmd run test:run -- src/data/upgrades.test.ts`
- 결과: 실패 1건
- 확인 내용: 기존 스킬 이름인 `과충전 탄환`, `고속 방전`, `연쇄 방전` 등이 승인된 이름 배열과 달라 예상한 이유로 실패했습니다.

### GREEN

- 실행: `npm.cmd run test:run -- src/data/upgrades.test.ts`
- 결과: 테스트 파일 1개, 테스트 1개 통과
- 최초 집중 검증: `npm.cmd run test:run -- src/data/upgrades.test.ts src/ui/MenuController.test.ts`
- 결과: 테스트 파일 2개, 테스트 18개 통과

### 독립 리뷰 재작업 RED / GREEN

- RED 실행: `npm.cmd run test:run -- src/ui/DomMenuView.test.ts`
- RED 결과: 상품명 요소가 `H3`가 아닌 기존 `P`로 렌더링되어 5개 중 1개 테스트가 예상한 이유로 실패했습니다.
- GREEN 실행: `npm.cmd run test:run -- src/ui/DomMenuView.test.ts`
- GREEN 결과: DOM 순서, 무기 명령·상태, 시작 상태, 스킬 우선순위·명령, 상품명 제목을 검증하는 테스트 5개가 통과했습니다.
- 최종 집중 검증: `npm.cmd run test:run -- src/data/upgrades.test.ts src/ui/MenuController.test.ts src/ui/DomMenuView.test.ts`
- 최종 결과: 테스트 파일 3개, 테스트 23개 통과

## 변경 파일

- `src/ui/DomMenuView.ts`
- `src/ui/DomMenuView.test.ts`
- `src/data/upgrades.ts`
- `src/data/upgrades.test.ts`
- `src/styles/game-shell.css`
- `src/styles/responsive.css`
- `.superpowers/sdd/task-6-report.md`

## 검증 결과

| 검증 | 결과 |
|---|---|
| 집중 테스트 | 3개 파일, 23개 테스트 통과 |
| `npm.cmd run typecheck` | 통과 |
| `npm.cmd run build` | 통과 |
| `git diff --check` | 공백 오류 없음 |
| 금지 용어 검색 | 사용자 화면 소스에서 결과 없음 |

## 용어 검색 결과

- 검색 범위: `src/ui`, `src/data`, `src/app`
- 제외 범위: `README.md`, `*.test.ts`
- 검색어: `격리구역`, `연구 해금`, `연구 데이터`, `과충전`, `고속 방전`, `연쇄 방전`, `관통 코어`, `긴급 추진기`, `자기장 회수기`, `생체 복구`, `작전 종료`, `작전 결과`, `기지로 복귀`, `에셋 오류`
- 결과: Task 6 사용자 화면 소스 0건, README는 Task 7에서 정리 예정

## 우려사항

- 요청에 따라 브라우저와 개발 서버는 실행하지 않았습니다. 실제 화면 크기별 시각 검증과 구매부터 게임 시작까지의 브라우저 흐름은 Task 7에서 확인해야 합니다.
- 프로덕션 빌드는 성공했지만 Phaser가 포함된 JavaScript 청크가 500kB를 넘는다는 Vite 경고가 남아 있습니다. 이번 UI 변경과 직접 관련된 빌드 실패는 아닙니다.
- 새 패키지와 외부 이미지는 추가하지 않았습니다.
