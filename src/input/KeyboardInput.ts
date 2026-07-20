import type { ActionState, InputSnapshot, Vec2 } from "../core/types";
import type { InputSource } from "./InputRouter";
import { normalizeInputVector } from "./inputMath";

type KeyBinding =
  | { action: "move"; direction: Vec2 }
  | { action: "dash" }
  | { action: "pause" }
  | { action: "upgrade"; choice: 0 | 1 | 2 };

const KEY_BINDINGS = {
  KeyW: { action: "move", direction: { x: 0, y: -1 } },
  ArrowUp: { action: "move", direction: { x: 0, y: -1 } },
  KeyA: { action: "move", direction: { x: -1, y: 0 } },
  ArrowLeft: { action: "move", direction: { x: -1, y: 0 } },
  KeyS: { action: "move", direction: { x: 0, y: 1 } },
  ArrowDown: { action: "move", direction: { x: 0, y: 1 } },
  KeyD: { action: "move", direction: { x: 1, y: 0 } },
  ArrowRight: { action: "move", direction: { x: 1, y: 0 } },
  Space: { action: "dash" },
  Escape: { action: "pause" },
  Digit1: { action: "upgrade", choice: 0 },
  Digit2: { action: "upgrade", choice: 1 },
  Digit3: { action: "upgrade", choice: 2 },
} as const satisfies Record<string, KeyBinding>;

function getKeyBinding(code: string): KeyBinding | undefined {
  return (KEY_BINDINGS as Record<string, KeyBinding>)[code];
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
    target.addEventListener("blur", this.handleBlur);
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
    this.target.removeEventListener("blur", this.handleBlur);
    this.reset();
  }

  private readonly handleKeyDown = (event: Event): void => {
    const keyboardEvent = event as KeyboardEvent;
    const binding = getKeyBinding(keyboardEvent.code);

    if (binding === undefined) {
      return;
    }

    this.lastActiveAt = performance.now();

    if (binding.action === "move") {
      this.pressedKeys.add(keyboardEvent.code);
      return;
    }

    if (keyboardEvent.repeat) {
      return;
    }

    if (binding.action === "dash") this.dashPressed = true;
    if (binding.action === "pause") this.pausePressed = true;
    if (binding.action === "upgrade") this.upgradeChoice = binding.choice;
  };

  private readonly handleKeyUp = (event: Event): void => {
    const keyboardEvent = event as KeyboardEvent;
    const binding = getKeyBinding(keyboardEvent.code);

    if (binding === undefined) {
      return;
    }

    this.lastActiveAt = performance.now();
    if (binding.action === "move") this.pressedKeys.delete(keyboardEvent.code);
  };

  private readonly handleBlur = (): void => {
    this.reset();
  };

  private reset(): void {
    this.pressedKeys.clear();
    this.dashPressed = false;
    this.pausePressed = false;
    this.upgradeChoice = null;
  }

  private getMoveVector(): Vec2 {
    let leftPressed = false;
    let rightPressed = false;
    let upPressed = false;
    let downPressed = false;

    for (const code of this.pressedKeys) {
      const binding = getKeyBinding(code);
      if (binding?.action !== "move") continue;

      if (binding.direction.x < 0) leftPressed = true;
      if (binding.direction.x > 0) rightPressed = true;
      if (binding.direction.y < 0) upPressed = true;
      if (binding.direction.y > 0) downPressed = true;
    }

    const x = Number(rightPressed) - Number(leftPressed);
    const y = Number(downPressed) - Number(upPressed);

    return normalizeInputVector({ x, y });
  }
}
