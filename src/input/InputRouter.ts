import type { ActionState, InputSnapshot } from "../core/types";

export interface InputSource {
  read(): InputSnapshot;
  destroy(): void;
}

export class InputRouter {
  constructor(
    private readonly keyboard: InputSource,
    private readonly touch: InputSource,
  ) {}

  read(): ActionState {
    const keyboardSnapshot = this.keyboard.read();
    const touchSnapshot = this.touch.read();
    const keyboardIsNewer = keyboardSnapshot.lastActiveAt >= touchSnapshot.lastActiveAt;
    const keyboardIsMoving = this.isMoving(keyboardSnapshot.actions.move);
    const touchIsMoving = this.isMoving(touchSnapshot.actions.move);

    const move = keyboardIsMoving === touchIsMoving
      ? (keyboardIsNewer ? keyboardSnapshot.actions.move : touchSnapshot.actions.move)
      : (keyboardIsMoving ? keyboardSnapshot.actions.move : touchSnapshot.actions.move);

    return {
      move,
      dashPressed: keyboardSnapshot.actions.dashPressed || touchSnapshot.actions.dashPressed,
      pausePressed: keyboardSnapshot.actions.pausePressed || touchSnapshot.actions.pausePressed,
      upgradeChoice: this.selectUpgradeChoice(
        keyboardSnapshot,
        touchSnapshot,
        keyboardIsNewer,
      ),
    };
  }

  destroy(): void {
    this.keyboard.destroy();
    this.touch.destroy();
  }

  private isMoving(move: ActionState["move"]): boolean {
    return move.x !== 0 || move.y !== 0;
  }

  private selectUpgradeChoice(
    keyboardSnapshot: InputSnapshot,
    touchSnapshot: InputSnapshot,
    keyboardIsNewer: boolean,
  ): ActionState["upgradeChoice"] {
    const keyboardChoice = keyboardSnapshot.actions.upgradeChoice;
    const touchChoice = touchSnapshot.actions.upgradeChoice;

    if (keyboardChoice === null) return touchChoice;
    if (touchChoice === null) return keyboardChoice;

    return keyboardIsNewer ? keyboardChoice : touchChoice;
  }
}
