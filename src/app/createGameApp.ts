import type Phaser from "phaser";
import { GameSession } from "../core/GameSession";
import { DEFAULT_SAVE } from "../systems/SaveSystem";
import { createPhaserGame } from "../game/createPhaserGame";
import { InputRouter } from "../input/InputRouter";
import { KeyboardInput } from "../input/KeyboardInput";
import { TouchInput } from "../input/TouchInput";
import { HudController } from "../ui/HudController";
import { MenuController } from "../ui/MenuController";
import { OrientationGuard } from "../ui/OrientationGuard";
import { TouchControls } from "../ui/TouchControls";
import { shouldUseTouchControls } from "../ui/uiRules";

export interface GameApp {
  destroy(): void;
}

export function createGameApp(root: HTMLElement): GameApp {
  const session = new GameSession(
    {
      schemaVersion: DEFAULT_SAVE.schemaVersion,
      researchData: DEFAULT_SAVE.researchData,
      unlockedUpgradeIds: [...DEFAULT_SAVE.unlockedUpgradeIds],
      bestSurvivalMs: DEFAULT_SAVE.bestSurvivalMs,
      bestDefeatedEnemies: DEFAULT_SAVE.bestDefeatedEnemies,
      settings: { ...DEFAULT_SAVE.settings },
    },
    { next: () => Math.random() },
  );
  session.pause();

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

  const hud = new HudController(() => session.pause());
  const menu = new MenuController(session, touchInput, () => game.scene.start("boot"));
  const touchControls = new TouchControls(touchInput);
  shell.append(hud.element, touchControls.element);
  menu.appendTo(shell);
  root.replaceChildren(shell);

  const game = createPhaserGame(gameHost, session, inputRouter);
  const orientationGuard = new OrientationGuard(session, (portrait) => menu.setPortrait(portrait), useTouchControls);
  const onAssetsFailed = (failedKeys: readonly string[]) => menu.showAssetError(failedKeys);
  const onAssetsReady = () => menu.clearAssetError();
  game.events.on("assets-failed", onAssetsFailed);
  game.events.on("assets-ready", onAssetsReady);

  let animationFrame = 0;
  const renderUi = (): void => {
    const state = session.getState();
    menu.update(state);
    hud.update(state, state.status === "running");
    touchControls.setVisible(useTouchControls && state.status === "running");
    animationFrame = window.requestAnimationFrame(renderUi);
  };
  renderUi();

  return {
    destroy(): void {
      window.cancelAnimationFrame(animationFrame);
      game.events.off("assets-failed", onAssetsFailed);
      game.events.off("assets-ready", onAssetsReady);
      orientationGuard.destroy();
      touchControls.destroy();
      hud.destroy();
      menu.destroy();
      inputRouter.destroy();
      destroyPhaserGame(game);
      shell.remove();
    },
  };
}

function destroyPhaserGame(game: Phaser.Game): void {
  game.destroy(true);
}
