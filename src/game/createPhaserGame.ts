import Phaser from "phaser";
import { GAME_CONFIG } from "../core/config";
import type { GameSession } from "../core/GameSession";
import type { SessionEvent } from "../core/types";
import type { InputRouter } from "../input/InputRouter";
import { BootScene } from "./scenes/BootScene";
import { GameScene } from "./scenes/GameScene";

export function createPhaserGame(
  parent: string | HTMLElement,
  session: GameSession,
  inputRouter?: InputRouter,
  onSessionEvents?: (events: readonly SessionEvent[]) => void,
): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: GAME_CONFIG.logicalWidth,
    height: GAME_CONFIG.logicalHeight,
    backgroundColor: "#05050a",
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [new BootScene(), new GameScene(session, inputRouter, onSessionEvents)],
  });
}
