# NEON ESCAPE 산업 전투 사운드 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 저작권과 외부 파일 의존성이 없는 Web Audio 산업 전투 배경음·효과음을 만들고 게임 상태, 무기 성장, 음량 설정과 연결한다.

**Architecture:** `AudioSystem`은 사용자 설정과 재생 정책, `MusicDirector`는 하나의 음악 상태, `WebAudioBackend`는 합성 노드 생성과 정리를 담당한다. 게임 규칙은 의미 이벤트만 내보내고 앱 어댑터가 이를 오디오 큐로 변환한다.

**Tech Stack:** TypeScript 7, Web Audio API, Vitest 4, DOM/CSS

## Global Constraints

- AudioContext는 첫 사용자 버튼 입력 전 생성하지 않는다.
- 외부 URL, 음원 파일, 라이선스가 있는 샘플을 사용하지 않는다.
- 전체 효과음은 최대 24개, 총격과 코인은 최소 재생 간격을 지킨다.
- 음악 상태는 `silent | lobby | ground | flight | boss | shop` 중 하나다.
- v2 설정의 전체·음악·효과음 음량은 각각 0~1로 제한한다.
- 음소거와 오디오 실패는 게임 규칙에 영향을 주지 않는다.
- 모든 오디오·DOM 변경은 실패 테스트를 먼저 확인한다.

---

### Task 1: 오디오 계약과 음악 상태 머신

**Files:**
- Modify: `src/game/AudioSystem.ts`
- Modify: `src/game/AudioSystem.test.ts`
- Create: `src/game/MusicDirector.ts`
- Create: `src/game/MusicDirector.test.ts`

**Interfaces:**
- `MusicState = "silent" | "lobby" | "ground" | "flight" | "boss" | "shop"`
- `AudioCue` discriminated union with effect name, priority, weaponTier, powerTier
- `AudioBackend.activate()`, `setGains()`, `setMusicState()`, `playCue(): VoiceHandle | null`, `stopVoice(id)`, `suspend()`, `resume()`, `destroy()`

- [ ] **Step 1: 활성화·음량·음악 멱등성 실패 테스트 작성**

```ts
it("첫 입력 전에는 백엔드와 음악을 시작하지 않는다", () => {
  const audio = createAudio();
  audio.setMusicState("lobby");
  audio.play({ type: "ui-purchase", priority: "high" });
  expect(backend.activateCalls).toBe(0);
  expect(backend.cues).toEqual([]);
});

it("같은 음악 상태를 반복 요청해도 전환은 한 번이다", () => {
  const director = new MusicDirector(backend);
  director.setState("ground");
  director.setState("ground");
  expect(backend.musicStates).toEqual(["ground"]);
});
```

전체·음악·효과음 clamp, 음소거 복구, destroy 이후 무동작 테스트를 새 계약으로 다시 작성한다.

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/game/AudioSystem.test.ts src/game/MusicDirector.test.ts`

Expected: 새 계약과 MusicDirector가 없어 실패.

- [ ] **Step 3: 오디오 타입과 정책 구현**

```ts
export interface AudioSettings {
  masterVolume: number;
  musicVolume: number;
  effectsVolume: number;
  muted: boolean;
}

export type AudioPriority = "normal" | "high";

export type AudioCue =
  | { type: "ground-shot" | "ship-shot"; priority: "normal"; weaponTier: 0 | 1 | 2; powerTier: 0 | 1 | 2 | 3 }
  | { type: "player-hit" | "boss-warning" | "boss-defeated" | "game-over"; priority: "high" }
  | { type: "dash" | "boost" | "enemy-defeated" | "coin" | "heal" | "shield" | "magnet" | "level-up" | "ui-purchase" | "gear-obtained" | "gear-equipped" | "ship-upgraded"; priority: AudioPriority };
```

AudioSystem은 활성화 전 설정과 음악 상태를 기억하되 재생하지 않는다. 활성화 시 gain을 적용하고 마지막 요청 음악만 시작한다. 같은 상태 요청은 무시한다.

- [ ] **Step 4: 단위 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/game/AudioSystem.test.ts src/game/MusicDirector.test.ts`

Expected: 지연 활성화, 세 gain, 음소거, 음악 멱등성, destroy 테스트 통과.

- [ ] **Step 5: 커밋**

```powershell
git add src/game/AudioSystem.ts src/game/AudioSystem.test.ts src/game/MusicDirector.ts src/game/MusicDirector.test.ts
git commit -m "feat: define layered audio contracts"
```

### Task 2: 산업 효과음 합성과 재생 제한

**Files:**
- Create: `src/game/audio/cueSpecs.ts`
- Create: `src/game/audio/cueSpecs.test.ts`
- Modify: `src/game/AudioSystem.ts`
- Modify: `src/game/AudioSystem.test.ts`

**Interfaces:**
- `buildCueLayers(cue): readonly SynthLayer[]`
- `SynthLayer` supports oscillator, noise, filter, start delay, duration, gain, frequency ramp
- Backend exposes active voice count for internal policy only

- [ ] **Step 1: 무기 단계와 우선순위 실패 테스트 작성**

```ts
it("희귀 3단계 비행선 주포는 기본층과 성장층을 모두 만든다", () => {
  const layers = buildCueLayers({
    type: "ship-shot", priority: "normal", weaponTier: 2, powerTier: 3,
  });
  expect(layers.map(({ role }) => role)).toEqual([
    "cannon", "electric", "metal-tail", "low-impact", "metal-burst", "sub-tail", "second-impact",
  ]);
});

it("24개가 재생 중이면 일반 총격은 버리고 보스 경고는 재생한다", () => {
  fillVoices(audio, 24);
  audio.play(normalShot());
  audio.play({ type: "boss-warning", priority: "high" });
  expect(backend.cues.at(-1)?.type).toBe("boss-warning");
});
```

지상 총격 50ms, 비행선 주포 80ms, 코인 40ms 최소 간격을 가짜 시계로 검증한다.

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/game/audio/cueSpecs.test.ts src/game/AudioSystem.test.ts`

Expected: 합성층과 동시 재생 정책이 없어 실패.

- [ ] **Step 3: 효과음 사양 구현**

기본 지상 총격은 band-pass noise 40ms와 square 140→80Hz 70ms, 비행선 주포는 sawtooth 90→45Hz 140ms와 noise 90ms를 사용한다. 피격·금속·픽업·UI·보스 효과는 설계 문서의 18개 의미를 각각 고정 사양으로 작성한다. 노이즈 버퍼는 활성화 시 한 번 만들고 재사용한다.

- [ ] **Step 4: 재생 제한 구현**

AudioSystem은 주입된 `nowMs()`로 마지막 재생 시각을 관리한다. 일반 큐는 24 voice에서 생략하고 high 큐는 가장 오래된 normal voice 하나를 중지한 뒤 재생한다. 종료 콜백은 voice ID를 활성 집합에서 제거한다.

- [ ] **Step 5: 효과음 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/game/audio/cueSpecs.test.ts src/game/AudioSystem.test.ts`

Expected: 층 선택, 최소 간격, 24 voice, high 우선순위, 종료 정리 테스트 통과.

- [ ] **Step 6: 커밋**

```powershell
git add src/game/audio src/game/AudioSystem.ts src/game/AudioSystem.test.ts
git commit -m "feat: synthesize industrial combat cues"
```

### Task 3: 절차적 배경음과 가시성 정리

**Files:**
- Create: `src/game/audio/musicPatterns.ts`
- Create: `src/game/audio/musicPatterns.test.ts`
- Modify: `src/game/AudioSystem.ts`
- Modify: `src/game/AudioSystem.test.ts`
- Modify: `src/game/MusicDirector.ts`
- Modify: `src/game/MusicDirector.test.ts`

**Interfaces:**
- `MusicPattern` contains bpm, steps, bass frequencies, metal hits, engine layer
- `buildMusicPattern(state): MusicPattern | null`
- `MusicDirector.setPageVisible(visible)`

- [ ] **Step 1: 음악 상태 사양 실패 테스트 작성**

```ts
it.each([
  ["lobby", 70], ["ground", 110], ["flight", 128], ["boss", 140], ["shop", 90],
] as const)("%s 음악은 %i BPM이다", (state, bpm) => {
  expect(buildMusicPattern(state)?.bpm).toBe(bpm);
});

it("페이지가 숨겨지면 루프를 멈추고 다시 보이면 현재 상태만 재개한다", () => {
  director.setState("flight");
  director.setPageVisible(false);
  director.setPageVisible(true);
  expect(backend.musicStates).toEqual(["flight", "silent", "flight"]);
});
```

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/game/audio/musicPatterns.test.ts src/game/MusicDirector.test.ts`

Expected: 패턴 데이터와 가시성 상태가 없어 실패.

- [ ] **Step 3: 다섯 음악 패턴 구현**

16-step 패턴을 사용한다. 로비는 bass 55Hz와 8-step 금속 마찰, 지상은 55/55/65/49Hz 베이스 펄스, 비행은 48Hz 엔진 드론과 4분음표 기계 타격, 보스는 41Hz 저주파 타격과 두 음 경고, 상점은 62Hz 저음과 느린 금속 클릭을 사용한다. 멜로디 샘플은 사용하지 않는다.

- [ ] **Step 4: 300ms 전환과 타이머 정리 구현**

MusicDirector는 이전 음악 gain을 300ms에 0으로, 새 음악을 300ms에 목표값으로 바꾼다. 상태 전환마다 이전 스케줄 타이머를 취소한다. 페이지 숨김은 현재 상태를 기억한 채 silent로 전환한다. destroy는 visibility 리스너와 모든 타이머를 제거한다.

- [ ] **Step 5: 음악 테스트 통과 확인**

Run: `npm.cmd run test:run -- src/game/audio/musicPatterns.test.ts src/game/MusicDirector.test.ts src/game/AudioSystem.test.ts`

Expected: BPM, 상태 전환, 가시성, 중복 루프, destroy 정리 테스트 통과.

- [ ] **Step 6: 커밋**

```powershell
git add src/game/audio/musicPatterns.ts src/game/audio/musicPatterns.test.ts src/game/AudioSystem.ts src/game/AudioSystem.test.ts src/game/MusicDirector.ts src/game/MusicDirector.test.ts
git commit -m "feat: add procedural industrial music"
```

### Task 4: 게임 이벤트와 무기 성장 사운드 연결

**Files:**
- Create: `src/game/audio/audioEventRouter.ts`
- Create: `src/game/audio/audioEventRouter.test.ts`
- Create: `src/app/audioBindings.ts`
- Create: `src/app/audioBindings.test.ts`
- Modify: `src/core/types.ts`
- Modify: `src/app/createGameApp.ts`

**Interfaces:**
- `routeSessionEvent(event, state): readonly AudioCue[]`
- `getMusicState(state): MusicState`
- `syncAudioBindings(audio, events, state, previousFrame): AudioFrameSnapshot`
- Consumes: `getWeaponVisualTier`, `getCombatEffectTier`

- [ ] **Step 1: 이벤트 라우팅 실패 테스트 작성**

```ts
it.each([
  [stageState("ground"), "ground"],
  [stageState("flight"), "flight"],
  [bossState(), "boss"],
  [shoppingState(), "shop"],
  [lostState(), "lobby"],
] as const)("게임 상태는 %s 음악을 선택한다", (state, music) => {
  expect(getMusicState(state)).toBe(music);
});

it("희귀 무기와 화력 합계 5는 2/3단계 발사 큐를 만든다", () => {
  expect(routeProjectileSpawn(stateWithRareWeaponAndPower5(), "flight")).toEqual([
    { type: "ship-shot", priority: "normal", weaponTier: 2, powerTier: 3 },
  ]);
});
```

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/game/audio/audioEventRouter.test.ts src/app/audioBindings.test.ts`

Expected: 라우터와 새 이벤트가 없어 실패.

- [ ] **Step 3: 의미 이벤트 확장**

SessionEvent에 `pickup-collected`, `shop-opened`, `shop-purchased`, `gear-obtained`, `gear-equipped`, `ship-upgraded`, `boss-spawned`, `boss-defeated`, `stage-started`를 설계된 payload로 고정한다. 규칙 시스템은 오디오 이름을 알지 않는다.

- [ ] **Step 4: 앱 어댑터 연결**

순수 어댑터 `syncAudioBindings`가 기존 `playEventAudio`와 `playActionAudio`를 대체한다. 이전 투사체 ID 집합은 유지하되 모드·무기·화력 단계를 함께 읽고 다음 프레임 스냅샷을 반환한다. createGameApp은 어댑터 결과만 저장한다. 매 렌더에서 `getMusicState`가 바뀐 경우에만 AudioSystem에 전달한다.

- [ ] **Step 5: 라우팅 테스트와 타입 검사**

Run: `npm.cmd run test:run -- src/game/audio/audioEventRouter.test.ts src/app/audioBindings.test.ts`

Run: `npm.cmd run typecheck`

Expected: 이벤트→큐, 상태→음악, 중복 발사 방지, 타입 검사 통과.

- [ ] **Step 6: 커밋**

```powershell
git add src/game/audio/audioEventRouter.ts src/game/audio/audioEventRouter.test.ts src/app/audioBindings.ts src/app/audioBindings.test.ts src/core/types.ts src/app/createGameApp.ts
git commit -m "feat: route gameplay into dynamic audio"
```

### Task 5: 음향 설정 UI와 저장

**Files:**
- Modify: `src/ui/DomMenuView.ts`
- Modify: `src/ui/MenuController.ts`
- Modify: `src/ui/MenuController.test.ts`
- Modify: `src/app/createGameApp.ts`
- Modify: `src/styles/game-shell.css`
- Modify: `src/styles/responsive.css`

**Interfaces:**
- `MenuCommand` adds volume and mute changes
- `SettingsViewModel` contains masterVolume, musicVolume, effectsVolume, muted, screenShake
- `AudioSystem` exposes three setters and `setMuted`

- [ ] **Step 1: 설정 보존 실패 테스트 작성**

```ts
it("음악 음량 변경은 전체·효과음·음소거 값을 유지한다", () => {
  const { controller, persist } = createSettingsHarness();
  controller.handle({ type: "set-music-volume", value: 0.25 });
  expect(persist.mock.calls[0]?.[0].settings).toEqual({
    masterVolume: 0.7,
    musicVolume: 0.25,
    effectsVolume: 0.8,
    muted: false,
    screenShake: true,
  });
});
```

0~1 clamp, NaN 복구, 음소거 토글, 저장 실패 경고 테스트를 추가한다.

- [ ] **Step 2: 실패 확인**

Run: `npm.cmd run test:run -- src/ui/MenuController.test.ts src/systems/SaveSystem.test.ts src/game/AudioSystem.test.ts`

Expected: 세 음량 명령과 UI가 없어 실패.

- [ ] **Step 3: 설정 UI 구현**

전체, 음악, 효과음은 `input type="range" min="0" max="1" step="0.05"` 슬라이더를 사용한다. 음소거와 화면 흔들림은 체크박스를 사용한다. 각 슬라이더는 현재 퍼센트를 텍스트로 표시하고 48px 높이의 입력 영역을 확보한다.

- [ ] **Step 4: 저장과 실시간 적용 연결**

MenuController는 설정 사본을 수정해 즉시 저장하고, createGameApp은 변경 콜백으로 AudioSystem을 갱신한다. 저장 실패는 오디오 적용을 되돌리지 않고 경고만 표시한다.

- [ ] **Step 5: UI 테스트와 타입 검사**

Run: `npm.cmd run test:run -- src/ui/MenuController.test.ts src/systems/SaveSystem.test.ts src/game/AudioSystem.test.ts`

Run: `npm.cmd run typecheck`

Expected: 설정 독립성, 저장, 경고, 실시간 gain 적용 테스트 통과.

- [ ] **Step 6: 커밋**

```powershell
git add src/ui src/app/createGameApp.ts src/styles src/systems/SaveSystem.test.ts src/game/AudioSystem.ts src/game/AudioSystem.test.ts
git commit -m "feat: add layered audio settings"
```

### Task 6: 사운드 전체 검증과 실제 기기 체크리스트

**Files:**
- Modify: `README.md`
- Modify: `work/playtest-checklist.md`
- Modify: `work/sdd/progress.md`

- [ ] **Step 1: 집중 자동 검증**

Run: `npm.cmd run test:run -- src/game/AudioSystem.test.ts src/game/MusicDirector.test.ts src/game/audio/cueSpecs.test.ts src/game/audio/musicPatterns.test.ts src/game/audio/audioEventRouter.test.ts src/ui/MenuController.test.ts src/systems/SaveSystem.test.ts`

Expected: 오디오 정책, 합성 사양, 이벤트, 설정 테스트 통과.

- [ ] **Step 2: 전체 검증**

Run: `npm.cmd run test:run`

Run: `npm.cmd run build`

Expected: 모든 테스트와 빌드 통과. 기존 Phaser 청크 경고만 허용.

- [ ] **Step 3: 실제 브라우저·기기 점검**

일반 브라우저에서 사용자 클릭 전 무음, 클릭 후 로비 음악, 지상→보스→상점→비행 음악 전환, 무기 3등급 발사음, 음량 슬라이더, 음소거, 탭 숨김·복귀를 확인한다. 이어폰과 기기 스피커를 각각 사용한다. Codex 인앱 브라우저는 사용하지 않는다.

- [ ] **Step 4: 체크리스트와 README 갱신**

전체·음악·효과음 설정, 산업 사운드 상태, Web Audio 자동 재생 제한을 README에 기록한다. 실제 기기별 소리 끊김, 과도한 음량, 경고 시각 표시 여부를 체크리스트에 남긴다.

- [ ] **Step 5: 커밋**

```powershell
git add README.md work/playtest-checklist.md work/sdd/progress.md
git commit -m "docs: record industrial audio verification"
```
