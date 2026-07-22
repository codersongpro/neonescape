# Task 4 보고서: 새 게임 무기 적용과 획득 부품 반환

## RED

- 실행 명령: `npm.cmd run test:run -- src/systems/RunResultSystem.test.ts src/core/GameSession.test.ts`
- 결과: 실패, 테스트 44개 중 6개 실패
- 확인 내용:
  - `RunResult`에 `earnedParts`가 없어 종료 결과 기대값과 안전 정수 정규화 테스트가 실패했습니다.
  - 새 `GameSession`에 `wave-cannon`을 장착해도 공격력이 기본값 10으로 남아 무기 적용 테스트가 실패했습니다.

## GREEN

- `RunResult.earnedParts`를 추가하고, `state.researchData`를 음수가 아닌 안전한 정수로 정규화해 종료 결과에 넣었습니다.
- `GameSession` 생성자와 `restart`가 공통 `resetRun` 경로를 사용하도록 정리했습니다.
- 공통 초기화는 매번 새 기본 상태를 만든 뒤 장착 무기 효과를 한 번만 적용합니다.
- 장착 무기가 없을 때는 기본 공격력과 공격 간격을 유지합니다.
- GREEN 실행 결과: 집중 테스트 44개 통과

## 변경 파일

- `src/core/types.ts`
- `src/systems/RunResultSystem.ts`
- `src/systems/RunResultSystem.test.ts`
- `src/core/GameSession.ts`
- `src/core/GameSession.test.ts`
- `src/ui/MenuController.test.ts`
- `.superpowers/sdd/task-4-report.md`

## 검증 결과

| 검증 | 결과 |
| --- | --- |
| `npm.cmd run test:run -- src/systems/RunResultSystem.test.ts src/core/GameSession.test.ts` | 테스트 44개 통과 |
| `npm.cmd run test:run -- src/ui/MenuController.test.ts` | 테스트 10개 통과 |
| `npm.cmd run typecheck` | 통과 |
| `git diff --check` | 통과 |

## 우려사항

- 이번 작업은 결과 경계와 실행 초기화만 다룹니다. 획득 부품을 저장 데이터에 반영하거나 메뉴에서 표시하는 기능은 소유 범위 밖이므로 변경하지 않았습니다.
