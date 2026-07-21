# 작업 4 보고서: 지상·비행 스테이지 렌더링

## RED 증거

명령:

```powershell
npm.cmd run test:run -- src/data/assetManifest.test.ts src/game/scenes/GameScene.test.ts
```

결과: 2개 테스트 파일 실패, 4개 테스트 실패, 2개 테스트 통과.

예상된 실패 이유:

- `ASSET_MANIFEST`가 요구된 20개가 아닌 7개 항목만 제공하여 새 에셋 경로 13개가 없었습니다.
- `GameScene`이 스테이지 매핑 텍스처 `stage-lab-floor` 대신 `facility-floor`를 생성했습니다.
- 비행 배경 스크롤이 없어 100 ms 업데이트 뒤에도 `tilePositionY`가 `-8`이 아닌 `0`이었습니다.

첫 RED 시도에서는 기존 수명주기 테스트 픽스처가 이전 탈출구 런타임 데이터를 제공하지 않는 문제도 드러났습니다. 최종 RED 전에 픽스처를 보정했으며, 이번 작업은 요구사항대로 탈출구 렌더링을 제거합니다.

## GREEN 증거

핵심 명령:

```powershell
npm.cmd run test:run -- src/data/assetManifest.test.ts src/game/scenes/GameScene.test.ts
```

결과: 2개 테스트 파일 통과, 6개 테스트 통과.

요구된 집중 명령:

```powershell
npm.cmd run test:run -- src/data/assetManifest.test.ts src/game/scenes/BootScene.test.ts src/game/scenes/GameScene.test.ts
```

결과: 3개 테스트 파일 통과, 8개 테스트 통과.

## 변경 파일

- `src/data/assetManifest.ts`
- `src/data/assetManifest.test.ts`
- `src/game/scenes/GameScene.ts`
- `src/game/scenes/GameScene.test.ts`
- `public/assets/sprites/ship-hull-tier-0.png`
- `public/assets/sprites/enemy-ground-boss.png`
- `public/assets/sprites/enemy-flight-boss.png`
- `public/assets/sprites/enemy-flight-chaser.png`
- `public/assets/sprites/enemy-flight-dasher.png`
- `public/assets/sprites/enemy-flight-shooter.png`
- `public/assets/sprites/enemy-flight-elite.png`
- `public/assets/environment/stage-lab-floor.png`
- `public/assets/environment/stage-neon-sky.png`
- `public/assets/environment/stage-rain-alley.png`
- `public/assets/environment/stage-asteroid-field.png`
- `public/assets/environment/stage-robot-factory.png`
- `public/assets/environment/stage-enemy-fleet.png`
- `.superpowers/sdd/task-4-report.md`

## 자체 검토

- 새 에셋 키가 정확한 `/assets/` 공개 경로를 가리키며 13개 PNG 파일이 모두 존재함을 확인했습니다.
- 배경 TileSprite를 하나만 생성하고 스테이지 변경 시 `setTexture`로 갱신함을 확인했습니다.
- 지상에서 비행 모드로 전환할 때 플레이어와 추적자 스프라이트가 재사용됨을 확인했습니다.
- 비행 모드가 비행 텍스처와 80 px 플레이어 크기를 사용하고, 배경을 스크롤하며, `Math.min(0.25, cycle * 0.04)` 상한의 cycle tint를 적용함을 확인했습니다.
- 탈출구 레이어와 탈출구 렌더 호출이 제거됐음을 확인했습니다.
- `git diff --check`가 공백 오류 없이 끝났고 범위 밖 소스 파일이 변경되지 않았음을 확인했습니다.

## 우려사항

- 작업 요구사항이 후속 UI/Save 작업의 기존 범위 밖 오류를 명시하므로 전체 `typecheck`는 실행하지 않았습니다. 요구된 집중 테스트는 통과했습니다.
