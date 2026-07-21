# NEON ESCAPE

`NEON ESCAPE`는 폐쇄된 미래 연구시설에서 끝없이 이어지는 스테이지를 돌파하는 2D 탑다운 로그라이트 브라우저 게임입니다. 각 스테이지에서 2분간 생존한 뒤 보스를 처치하고, 상점에서 다음 스테이지로 진입합니다.

현재 버전은 키보드와 터치 조작을 지원하는 **솔로 플레이 MVP**입니다. 실시간 협동 모드는 [솔로·멀티플레이 설계 보완안](outputs/2026-07-20-neon-escape-solo-multiplayer-addendum.md)에 따라 후속 단계에서 서버 권위형 구조로 추가합니다.

## 실행 환경

- Node.js `22.12.0` 이상
- npm
- WebGL과 Web Audio API를 지원하는 최신 브라우저
- 스마트폰과 태블릿은 가로 화면 권장

## 설치와 실행

Windows PowerShell 기준입니다.

```powershell
npm.cmd install
npm.cmd run dev
```

터미널에 표시되는 `http://127.0.0.1:5173` 주소를 브라우저에서 엽니다.

이미 `node_modules`가 준비되어 있다면 `npm.cmd install`은 다시 실행하지 않아도 됩니다.

## Vercel 배포

[![Vercel로 배포](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fcodersongpro%2Fneonescape&project-name=neon-escape&repository-name=neonescape)

1. 위 버튼을 누르고 GitHub 및 Vercel 계정으로 로그인합니다.
2. 프로젝트 이름을 확인한 뒤 `Deploy`를 선택합니다.
3. 이후 `main` 브랜치에 변경 사항을 올리면 Vercel이 자동으로 다시 배포합니다.

Vercel은 `npm run build`를 실행하고 `dist/` 폴더를 정적 사이트로 배포합니다. 현재 게임은 서버 비밀정보나 별도 환경 변수가 필요하지 않습니다.

## 조작법

| 기능 | PC·노트북 | 태블릿·스마트폰 |
|---|---|---|
| 이동 | `WASD` 또는 방향키 | 화면 왼쪽 조이스틱 |
| 부스트 | `Space` | 화면 오른쪽 부스트 버튼 |
| 일시정지 | `Esc` 또는 화면 버튼 | 화면 오른쪽 위 일시정지 버튼 |
| 강화 선택 | 숫자 `1`·`2`·`3` 또는 클릭 | 강화 카드 터치 |

공격은 가장 가까운 적을 향해 자동으로 실행됩니다. 세로 화면에서는 게임이 일시정지되고 가로 화면 전환 안내가 표시됩니다.

## 게임 흐름

1. `솔로 작전 시작`을 선택합니다.
2. 적을 피하면서 자동 공격으로 처치합니다.
3. 에너지 조각을 모아 레벨을 올리고 강화 3개 중 하나를 선택합니다.
4. 각 스테이지에서 2분간 생존하면 지상 또는 비행 보스가 등장합니다.
5. 보스를 처치하면 상점에서 다음 스테이지를 선택해 무한히 이어지는 전투를 계속합니다.
6. 체력이 0이 되면 작전에 실패하며, 현재 보유한 연구 데이터와 해금 상태는 유지된 채 재도전할 수 있습니다.

## 저장과 개인정보

- 연구 데이터, 강화 해금, 최고 기록과 음향 설정만 브라우저 `localStorage`에 저장합니다.
- 계정, 이름, 이메일, 위치 등 개인정보는 수집하거나 전송하지 않습니다.
- 저장 데이터가 손상되면 안전한 기본값으로 복구합니다.
- 브라우저가 저장을 차단해도 게임은 계속 실행되고 저장 경고만 표시합니다.

## 검증 명령

```powershell
npm.cmd run test:run
npm.cmd run typecheck
npm.cmd run build
```

- `test:run`: 게임 규칙, 입력, 저장, 메뉴, 음향과 에셋 오류 경로 테스트
- `typecheck`: TypeScript 타입 검사
- `build`: 배포용 `dist/` 생성

## 프로젝트 구조

```text
src/core/       게임 세션과 상태
src/systems/    전투, 적, 성장, 스테이지와 저장 규칙
src/input/      키보드·터치 입력 통합
src/game/       Phaser 장면과 Web Audio
src/ui/         DOM 메뉴, HUD와 터치 조작
public/assets/  게임 이미지 에셋
```

게임 규칙은 Phaser와 DOM 밖의 TypeScript 모듈이 소유합니다. Phaser는 렌더링, DOM은 메뉴와 HUD, 입력 모듈은 장치별 조작 변환만 담당합니다.

## 현재 제한 사항

- 온라인 협동, 계정, 순위표는 아직 제공하지 않습니다.
- Phaser가 단일 JavaScript 청크에 포함되어 빌드 시 500kB 초과 경고가 발생합니다.
- 실제 기기별 레이아웃, Web Audio 출력과 FPS는 [플레이테스트 체크리스트](work/playtest-checklist.md)에서 별도로 확인해야 합니다.
