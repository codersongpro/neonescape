import Phaser from "phaser";
import { GAME_CONFIG } from "./core/config";
import "./styles/base.css";

new Phaser.Game({
  type: Phaser.AUTO,
  parent: "app",
  width: GAME_CONFIG.logicalWidth,
  height: GAME_CONFIG.logicalHeight,
  backgroundColor: "#05050a",
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
});
