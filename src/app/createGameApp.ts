import type Phaser from "phaser";
import { GameSession } from "../core/GameSession";
import type { DeepReadonly, RunState, SessionEvent } from "../core/types";
import { AudioSystem, WebAudioBackend } from "../game/AudioSystem";
import { retryAssetLoading } from "../game/assetRecovery";
import { createPhaserGame } from "../game/createPhaserGame";
import { InputRouter } from "../input/InputRouter";
import { KeyboardInput } from "../input/KeyboardInput";
import { TouchInput } from "../input/TouchInput";
import {
  loadSave,
  writeSave,
  type SaveData,
  type StorageLike,
} from "../systems/SaveSystem";
import { DomMenuView } from "../ui/DomMenuView";
import { HudController } from "../ui/HudController";
import { MenuController, type MenuActions, type MenuCommand } from "../ui/MenuController";
import { OrientationGuard } from "../ui/OrientationGuard";
import { TouchControls } from "../ui/TouchControls";
import { shouldUseTouchControls } from "../ui/uiRules";

export interface GameApp {
  destroy(): void;
}

export function createGameApp(root: HTMLElement): GameApp {
  const storage = getBrowserStorage();
  const saveData = loadSave(storage);
  const session = new GameSession(saveData, { next: () => Math.random() });
  session.pause();

  const audio = new AudioSystem(new WebAudioBackend(), saveData.settings);
  const capabilities = {
    coarsePointer: window.matchMedia("(pointer: coarse)").matches,
    maxTouchPoints: navigator.maxTouchPoints,
  };
  const useTouchControls = shouldUseTouchControls(capabilities);
  const keyboardInput = new KeyboardInput(window);
  const touchInput = new TouchInput();
  const inputRouter = new InputRouter(keyboardInput, touchInput);

  const shell = document.createElement("main");
  shell.className = "game-shell";
  const gameHost = document.createElement("div");
  gameHost.className = "game-canvas";
  shell.append(gameHost);

  let game: Phaser.Game | undefined;
  let menu: MenuController;
  const menuView = new DomMenuView(
    (command: MenuCommand) => {
      audio.activate();
      menu.handle(command);
    },
    () => {
      if (game !== undefined) retryAssetLoading(game.scene);
    },
  );
  const menuActions: MenuActions = {
    start: (currentSave: SaveData) => session.restart(currentSave),
    resume: () => session.resume(),
    restart: (currentSave: SaveData) => session.restart(currentSave),
    quit: () => session.pause(),
    selectUpgrade: (index: number) => {
      const events = session.selectUpgrade(index);
      events.forEach((event) => playEventAudio(audio, event));
      return events;
    },
    advanceStage: () => {
      const events = session.advanceStage();
      events.forEach((event) => playEventAudio(audio, event));
      return events;
    },
    getState: () => session.getState(),
  };
  menu = new MenuController({
    view: menuView,
    actions: menuActions,
    saveData,
    persist: (currentSave) => writeSave(storage, currentSave),
  });

  const hud = new HudController(() => session.pause());
  const touchControls = new TouchControls(touchInput);
  shell.append(hud.element, touchControls.element);
  menuView.appendTo(shell);
  root.replaceChildren(shell);

  const onSessionEvents = (events: readonly SessionEvent[]): void => {
    events.forEach((event) => {
      menu.handle(event);
      playEventAudio(audio, event);
    });
  };
  game = createPhaserGame(gameHost, session, inputRouter, onSessionEvents);
  const orientationGuard = new OrientationGuard(
    session,
    (portrait) => menuView.setPortrait(portrait),
    useTouchControls,
  );
  const onAssetsFailed = (failedKeys: readonly string[]) => {
    audio.play("warning");
    menuView.showAssetError(failedKeys);
  };
  const onAssetsReady = () => menuView.clearAssetError();
  game.events.on("assets-failed", onAssetsFailed);
  game.events.on("assets-ready", onAssetsReady);

  let animationFrame = 0;
  let previousElapsedMs = 0;
  let previousDashRemainingMs = 0;
  let playerProjectileIds = new Set<string>();
  const renderUi = (): void => {
    const state = session.getState();
    if (state.runElapsedMs < previousElapsedMs) {
      playerProjectileIds = new Set<string>();
      previousDashRemainingMs = 0;
    }
    playActionAudio(audio, state, playerProjectileIds, previousDashRemainingMs);
    playerProjectileIds = new Set(
      state.projectiles.filter((projectile) => projectile.type === "player").map(({ id }) => id),
    );
    previousDashRemainingMs = state.player.dashRemainingMs;
    previousElapsedMs = state.runElapsedMs;

    menu.sync(state);
    hud.update(state, state.status === "running");
    touchControls.setVisible(useTouchControls && state.status === "running");
    animationFrame = window.requestAnimationFrame(renderUi);
  };
  renderUi();

  return {
    destroy(): void {
      window.cancelAnimationFrame(animationFrame);
      game?.events.off("assets-failed", onAssetsFailed);
      game?.events.off("assets-ready", onAssetsReady);
      orientationGuard.destroy();
      touchControls.destroy();
      hud.destroy();
      menuView.destroy();
      inputRouter.destroy();
      audio.destroy();
      if (game !== undefined) destroyPhaserGame(game);
      shell.remove();
    },
  };
}

function playEventAudio(audio: AudioSystem, event: SessionEvent): void {
  if (event.type === "player-hit") audio.play("hit");
  if (event.type === "upgrade-applied") audio.play("upgrade");
  if (event.type === "shop-opened" || event.type === "save-warning") audio.play("warning");
  if (event.type === "run-ended") {
    audio.play("warning");
  }
}

function playActionAudio(
  audio: AudioSystem,
  state: DeepReadonly<RunState>,
  previousProjectileIds: ReadonlySet<string>,
  previousDashRemainingMs: number,
): void {
  const hasNewPlayerProjectile = state.projectiles.some(
    (projectile) => projectile.type === "player" && !previousProjectileIds.has(projectile.id),
  );
  if (hasNewPlayerProjectile) audio.play("attack");
  if (previousDashRemainingMs <= 0 && state.player.dashRemainingMs > 0) audio.play("dash");
}

function getBrowserStorage(): StorageLike {
  try {
    return window.localStorage;
  } catch {
    return {
      getItem: () => null,
      setItem: () => {
        throw new Error("브라우저 저장소를 사용할 수 없습니다.");
      },
    };
  }
}

function destroyPhaserGame(game: Phaser.Game): void {
  game.destroy(true);
}
