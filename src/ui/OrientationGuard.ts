import type { GameSession } from "../core/GameSession";
import { isPortrait } from "./uiRules";

export class OrientationGuard {
  private resumeAfterLandscape = false;

  constructor(
    private readonly session: GameSession,
    private readonly onPortraitChange: (portrait: boolean) => void,
    private readonly enabled: boolean,
  ) {
    window.addEventListener("resize", this.handleResize);
    this.handleResize();
  }

  destroy(): void {
    window.removeEventListener("resize", this.handleResize);
  }

  private readonly handleResize = (): void => {
    if (!this.enabled) {
      this.onPortraitChange(false);
      return;
    }

    const portrait = isPortrait(window.innerWidth, window.innerHeight);
    if (portrait) {
      const wasRunning = this.session.getState().status === "running";
      this.resumeAfterLandscape = this.resumeAfterLandscape || wasRunning;
      if (wasRunning) this.session.pause();
    } else if (this.resumeAfterLandscape) {
      this.resumeAfterLandscape = false;
      this.session.resume();
    }

    this.onPortraitChange(portrait);
  };
}
