# Task 3 구현 보고서

## RED 검증

- 실행: `npm.cmd run test:run -- src/systems/StarterWeaponSystem.test.ts`
- 결과: 실패
- 원인: `src/systems/StarterWeaponSystem.ts`가 아직 없어 `./StarterWeaponSystem` 모듈을 찾지 못함

## GREEN 검증

- 실행: `npm.cmd run test:run -- src/systems/StarterWeaponSystem.test.ts`
- 결과: 테스트 파일 1개, 테스트 6개 모두 통과
- 확인 범위:
  - 유효한 무기 구매 시 부품 차감, 보유 추가, 자동 장착
  - 알 수 없는 무기 ID, 중복 구매, 부품 부족 시 상태 불변
  - 보유 무기만 무료 장착
  - 알 수 없는 무기 ID와 미보유 무기 장착 시 상태 불변
  - 장착 무기 배율의 공격력·공격 간격 적용

## 추가 검증

- `npm.cmd run typecheck`: 통과
- `git diff --check`: 통과

## 변경 파일

- `src/systems/StarterWeaponSystem.ts`
- `src/systems/StarterWeaponSystem.test.ts`
- `.superpowers/sdd/task-3-report.md`

## 우려사항

- 특별한 우려사항은 없습니다.
- `applyStarterWeaponStats`는 설계 문서와 기존 호출 계약에 맞춰 정규화된 `StarterWeaponId`를 입력으로 받고, 호출 시점의 기본 전투 능력치에 배율을 적용합니다.
