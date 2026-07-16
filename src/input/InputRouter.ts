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

    return keyboardSnapshot.lastActiveAt >= touchSnapshot.lastActiveAt
      ? keyboardSnapshot.actions
      : touchSnapshot.actions;
  }

  destroy(): void {
    this.keyboard.destroy();
    this.touch.destroy();
  }
}
