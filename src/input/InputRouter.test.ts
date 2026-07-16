import { describe, expect, it } from "vitest";
import type { ActionState, InputSnapshot } from "../core/types";
import { InputRouter, type InputSource } from "./InputRouter";
import { KeyboardInput } from "./KeyboardInput";
import { TouchInput } from "./TouchInput";

const idleActions: ActionState = {
  move: { x: 0, y: 0 },
  dashPressed: false,
  pausePressed: false,
  upgradeChoice: null,
};

function createInputSource(snapshot: InputSnapshot): InputSource {
  return {
    read: () => snapshot,
    destroy: () => undefined,
  };
}

function dispatchKey(target: EventTarget, type: "keydown" | "keyup", code: string): void {
  const event = new Event(type) as Event & { code: string; repeat: boolean };
  event.code = code;
  event.repeat = false;
  target.dispatchEvent(event);
}

describe("InputRouter", () => {
  it("uses the source with the most recent input activity", () => {
    const keyboard = createInputSource({
      actions: { ...idleActions, move: { x: -1, y: 0 } },
      lastActiveAt: 10,
    });
    const touch = createInputSource({
      actions: { ...idleActions, move: { x: 0, y: 1 } },
      lastActiveAt: 20,
    });

    const router = new InputRouter(keyboard, touch);

    expect(router.read()).toEqual({ ...idleActions, move: { x: 0, y: 1 } });
  });

  it("maps keyboard movement and consumes keyboard one-shot actions after one read", () => {
    const target = new EventTarget();
    const keyboard = new KeyboardInput(target);
    const touch = new TouchInput();
    const router = new InputRouter(keyboard, touch);

    dispatchKey(target, "keydown", "KeyW");
    dispatchKey(target, "keydown", "ArrowRight");
    dispatchKey(target, "keydown", "Space");
    dispatchKey(target, "keydown", "Escape");
    dispatchKey(target, "keydown", "Digit2");

    expect(router.read()).toEqual({
      move: { x: 1 / Math.SQRT2, y: -1 / Math.SQRT2 },
      dashPressed: true,
      pausePressed: true,
      upgradeChoice: 1,
    });
    expect(router.read()).toEqual({
      move: { x: 1 / Math.SQRT2, y: -1 / Math.SQRT2 },
      dashPressed: false,
      pausePressed: false,
      upgradeChoice: null,
    });

    keyboard.destroy();
    touch.destroy();
  });

  it("forwards touch movement and consumes touch one-shot actions after one read", () => {
    const keyboard = createInputSource({ actions: idleActions, lastActiveAt: 0 });
    const touch = new TouchInput();
    const router = new InputRouter(keyboard, touch);

    touch.setMove({ x: 0.5, y: 0 });
    touch.pressDash();
    touch.pressPause();
    touch.chooseUpgrade(2);

    expect(router.read()).toEqual({
      move: { x: 0.5, y: 0 },
      dashPressed: true,
      pausePressed: true,
      upgradeChoice: 2,
    });
    expect(router.read()).toEqual({
      move: { x: 0.5, y: 0 },
      dashPressed: false,
      pausePressed: false,
      upgradeChoice: null,
    });

    touch.destroy();
  });
});
