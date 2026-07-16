import type { ActionState, InputSnapshot, Vec2 } from "../core/types";
import type { InputSource } from "./InputRouter";
import { normalizeInputVector } from "./inputMath";

export class TouchInput implements InputSource {
  private move: Vec2 = { x: 0, y: 0 };
  private dashPressed = false;
  private pausePressed = false;
  private upgradeChoice: 0 | 1 | 2 | null = null;
  private lastActiveAt = 0;

  setMove(vector: Vec2): void {
    this.move = normalizeInputVector(vector);
    this.lastActiveAt = performance.now();
  }

  pressDash(): void {
    this.dashPressed = true;
    this.lastActiveAt = performance.now();
  }

  pressPause(): void {
    this.pausePressed = true;
    this.lastActiveAt = performance.now();
  }

  chooseUpgrade(index: number): void {
    if (!Number.isInteger(index) || index < 0 || index > 2) {
      return;
    }

    this.upgradeChoice = index as 0 | 1 | 2;
    this.lastActiveAt = performance.now();
  }

  read(): InputSnapshot {
    const actions: ActionState = {
      move: { ...this.move },
      dashPressed: this.dashPressed,
      pausePressed: this.pausePressed,
      upgradeChoice: this.upgradeChoice,
    };

    this.dashPressed = false;
    this.pausePressed = false;
    this.upgradeChoice = null;

    return { actions, lastActiveAt: this.lastActiveAt };
  }

  destroy(): void {}
}
