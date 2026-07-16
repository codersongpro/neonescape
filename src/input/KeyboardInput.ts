import type { ActionState, InputSnapshot, Vec2 } from "../core/types";
import type { InputSource } from "./InputRouter";
import { normalizeInputVector } from "./inputMath";

const movementCodes = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "ArrowUp",
  "ArrowLeft",
  "ArrowDown",
  "ArrowRight",
]);

function getUpgradeChoice(code: string): 0 | 1 | 2 | null {
  if (code === "Digit1") return 0;
  if (code === "Digit2") return 1;
  if (code === "Digit3") return 2;
  return null;
}

export class KeyboardInput implements InputSource {
  private readonly pressedKeys = new Set<string>();
  private dashPressed = false;
  private pausePressed = false;
  private upgradeChoice: 0 | 1 | 2 | null = null;
  private lastActiveAt = 0;

  constructor(private readonly target: EventTarget = window) {
    target.addEventListener("keydown", this.handleKeyDown);
    target.addEventListener("keyup", this.handleKeyUp);
  }

  read(): InputSnapshot {
    const actions: ActionState = {
      move: this.getMoveVector(),
      dashPressed: this.dashPressed,
      pausePressed: this.pausePressed,
      upgradeChoice: this.upgradeChoice,
    };

    this.dashPressed = false;
    this.pausePressed = false;
    this.upgradeChoice = null;

    return { actions, lastActiveAt: this.lastActiveAt };
  }

  destroy(): void {
    this.target.removeEventListener("keydown", this.handleKeyDown);
    this.target.removeEventListener("keyup", this.handleKeyUp);
  }

  private readonly handleKeyDown = (event: Event): void => {
    const keyboardEvent = event as KeyboardEvent;

    if (!this.isHandledCode(keyboardEvent.code)) {
      return;
    }

    this.lastActiveAt = performance.now();
    this.pressedKeys.add(keyboardEvent.code);

    if (keyboardEvent.repeat) {
      return;
    }

    if (keyboardEvent.code === "Space") this.dashPressed = true;
    if (keyboardEvent.code === "Escape") this.pausePressed = true;

    const upgradeChoice = getUpgradeChoice(keyboardEvent.code);
    if (upgradeChoice !== null) this.upgradeChoice = upgradeChoice;
  };

  private readonly handleKeyUp = (event: Event): void => {
    const keyboardEvent = event as KeyboardEvent;

    if (!this.isHandledCode(keyboardEvent.code)) {
      return;
    }

    this.lastActiveAt = performance.now();
    this.pressedKeys.delete(keyboardEvent.code);
  };

  private getMoveVector(): Vec2 {
    const x = Number(this.pressedKeys.has("KeyD") || this.pressedKeys.has("ArrowRight"))
      - Number(this.pressedKeys.has("KeyA") || this.pressedKeys.has("ArrowLeft"));
    const y = Number(this.pressedKeys.has("KeyS") || this.pressedKeys.has("ArrowDown"))
      - Number(this.pressedKeys.has("KeyW") || this.pressedKeys.has("ArrowUp"));

    return normalizeInputVector({ x, y });
  }

  private isHandledCode(code: string): boolean {
    return movementCodes.has(code)
      || code === "Space"
      || code === "Escape"
      || getUpgradeChoice(code) !== null;
  }
}
