# Task 5 Report: Starter Weapon Purchase Gate

## RED

- `src/ui/MenuController.test.ts`에 장착 무기 없는 출격 및 스킬 해제 거부, 첫 무기 구매, 보유 무기 장착, 실패 명령 불변성, 획득 부품 중복 방지와 안전 상한 검증을 추가했습니다.
- `npm.cmd run test:run -- src/ui/MenuController.test.ts` 실행 시 4개 테스트가 실패했습니다.
- 실패 원인은 기대한 기능 부재였습니다. 출격 차단이 없었고, 무기 구매/장착 명령을 처리하지 않았으며, 게임 종료 보상 부품을 저장값에 더하지 않았습니다.

## GREEN

- `MenuController`에 무기 구매 및 장착 명령을 추가했습니다.
- 장착 무기가 없으면 출격과 스킬 해제 명령을 거부합니다.
- 첫 무기 구매는 부품 차감, 보유 추가, 자동 장착, 저장 1회, 시작 화면 갱신 순서로 처리합니다.
- 보유 무기 장착은 비용 없이 저장하고 시작 화면을 갱신합니다.
- 시작 화면 모델에 `parts`, `weaponCards`, `canStart`를 추가하고, 스킬 `canUnlock`은 장착 무기가 있을 때만 활성화될 수 있게 했습니다.
- 게임 종료 보상 부품은 `Number.MAX_SAFE_INTEGER`를 상한으로 한 번만 더합니다.
- `cloneSave`는 이미 부품, 보유 무기, 장착 무기를 모두 복제하고 있었으며 기존 시작 데이터 복제 테스트로 계속 검증됩니다.

## Changed Files

- `src/ui/MenuController.ts`
- `src/ui/MenuController.test.ts`
- `.superpowers/sdd/task-5-report.md`

## Verification

- PASS: `npm.cmd run test:run -- src/ui/MenuController.test.ts` - 14 tests passed.
- PASS: `npm.cmd run typecheck`.
- PASS: `git diff --check`.

## Concerns

- 논리적으로 거부된 구매/장착 명령은 저장이나 상태 변경을 하지 않습니다.
- 저장 매체 자체가 실패할 때에는 기존 메뉴 정책을 유지합니다. 변경된 메모리 상태는 유지되고 저장 경고만 표시됩니다.
- DOM UI는 이번 작업 범위 밖이므로 수정하지 않았습니다.
