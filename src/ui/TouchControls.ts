import type { TouchInput } from "../input/TouchInput";

export class TouchControls {
  public readonly element: HTMLElement;

  private readonly joystick: HTMLButtonElement;
  private readonly dashButton: HTMLButtonElement;
  private activePointerId: number | null = null;

  constructor(private readonly touchInput: TouchInput) {
    this.element = document.createElement("div");
    this.element.className = "touch-controls";
    this.element.setAttribute("aria-label", "터치 조작");

    this.joystick = document.createElement("button");
    this.joystick.type = "button";
    this.joystick.className = "touch-joystick";
    this.joystick.setAttribute("aria-label", "이동 조이스틱");
    this.joystick.title = "이동 조이스틱";

    this.dashButton = document.createElement("button");
    this.dashButton.type = "button";
    this.dashButton.className = "touch-dash";
    this.dashButton.textContent = "부스트";

    this.joystick.addEventListener("pointerdown", this.handleJoystickDown);
    this.joystick.addEventListener("pointermove", this.handleJoystickMove);
    this.joystick.addEventListener("pointerup", this.handleJoystickEnd);
    this.joystick.addEventListener("pointercancel", this.handleJoystickEnd);
    this.dashButton.addEventListener("pointerdown", this.handleDashDown);
    window.addEventListener("blur", this.resetMove);

    this.element.append(this.joystick, this.dashButton);
  }

  setVisible(visible: boolean): void {
    this.element.hidden = !visible;
    if (!visible) this.resetMove();
  }

  destroy(): void {
    this.joystick.removeEventListener("pointerdown", this.handleJoystickDown);
    this.joystick.removeEventListener("pointermove", this.handleJoystickMove);
    this.joystick.removeEventListener("pointerup", this.handleJoystickEnd);
    this.joystick.removeEventListener("pointercancel", this.handleJoystickEnd);
    this.dashButton.removeEventListener("pointerdown", this.handleDashDown);
    window.removeEventListener("blur", this.resetMove);
    this.resetMove();
    this.element.remove();
  }

  private readonly handleJoystickDown = (event: PointerEvent): void => {
    event.preventDefault();
    this.activePointerId = event.pointerId;
    this.joystick.setPointerCapture(event.pointerId);
    this.updateMove(event);
  };

  private readonly handleJoystickMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.activePointerId) return;
    event.preventDefault();
    this.updateMove(event);
  };

  private readonly handleJoystickEnd = (event: PointerEvent): void => {
    if (event.pointerId !== this.activePointerId) return;
    this.resetMove();
  };

  private readonly handleDashDown = (event: PointerEvent): void => {
    event.preventDefault();
    this.dashButton.setPointerCapture(event.pointerId);
    this.touchInput.pressDash();
  };

  private readonly resetMove = (): void => {
    this.activePointerId = null;
    this.touchInput.setMove({ x: 0, y: 0 });
  };

  private updateMove(event: PointerEvent): void {
    const bounds = this.joystick.getBoundingClientRect();
    const radius = bounds.width / 2;
    const x = clamp((event.clientX - (bounds.left + radius)) / radius);
    const y = clamp((event.clientY - (bounds.top + radius)) / radius);
    this.touchInput.setMove({ x, y });
  }
}

function clamp(value: number): number {
  return Math.max(-1, Math.min(1, value));
}
