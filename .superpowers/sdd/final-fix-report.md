# Neon Escape 최종 수정 보고서

## 수정 내용

- `unlockUpgrade`는 잠긴 스킬 비용 객체의 자체 속성인 ID만 처리합니다.
- 비용은 유한한 0 이상 숫자인 경우에만 차감합니다.
- 런타임에서 위조된 `unknown-upgrade`, `__proto__`, `constructor` 명령은 저장하거나 화면과 저장 상태를 바꾸지 않습니다.

## RED

- 명령: `npm.cmd test -- src/ui/MenuController.test.ts`
- 결과: 20개 중 2개 실패
- 재현: `__proto__`, `constructor` 명령이 저장을 호출하고 `parts`를 `NaN`으로 바꾸며 잘못된 ID를 `unlockedUpgradeIds`에 추가했습니다.

## GREEN

- 명령: `npm.cmd test -- src/ui/MenuController.test.ts`
- 결과: 20개 테스트 통과
- 정상 스킬 `chain-lightning` 구매와 중복 구매 방지 테스트도 통과했습니다.

## 변경 파일

- `src/ui/MenuController.ts`
- `src/ui/MenuController.test.ts`
- `.superpowers/sdd/final-fix-report.md`

`src/data/upgrades.ts`와 `src/systems/SaveSystem.ts`는 수정하지 않았습니다.

## 검증

- `npm.cmd test -- src/ui/MenuController.test.ts`: 20개 통과
- `npm.cmd run typecheck`: 통과
- `npm.cmd run build`: 통과
- `git diff --check`: 통과

## 우려사항

- 프로덕션 빌드는 기존과 같이 500 kB를 넘는 JavaScript 청크 경고를 출력합니다. 이번 수정과는 무관하며, 이번 범위에서는 변경하지 않았습니다.
