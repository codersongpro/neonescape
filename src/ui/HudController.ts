import { GAME_CONFIG } from "../core/config";
import type { DeepReadonly, RunState } from "../core/types";

export class HudController {
  public readonly element: HTMLElement;

  private readonly health: HTMLElement;
  private readonly experience: HTMLElement;
  private readonly level: HTMLElement;
  private readonly elapsed: HTMLElement;
  private readonly defeated: HTMLElement;
  private readonly extraction: HTMLElement;
  private readonly pauseButton: HTMLButtonElement;

  constructor(private readonly onPause: () => void) {
    this.element = document.createElement("section");
    this.element.className = "game-region game-hud";
    this.element.setAttribute("aria-label", "전투 정보");

    const stats = document.createElement("div");
    stats.className = "hud-stats";
    this.health = this.createStat(stats, "체력");
    this.experience = this.createStat(stats, "경험치");
    this.level = this.createStat(stats, "레벨");
    this.elapsed = this.createStat(stats, "시간");
    this.defeated = this.createStat(stats, "처치");
    this.extraction = this.createStat(stats, "탈출");

    this.pauseButton = document.createElement("button");
    this.pauseButton.type = "button";
    this.pauseButton.className = "hud-pause-button";
    this.pauseButton.textContent = "일시정지";
    this.pauseButton.addEventListener("click", this.onPause);

    this.element.append(stats, this.pauseButton);
    this.element.hidden = true;
  }

  update(state: DeepReadonly<RunState>, visible: boolean): void {
    this.element.hidden = !visible;
    if (!visible) return;

    this.health.textContent = `${Math.ceil(state.player.health)} / ${GAME_CONFIG.maxHealth}`;
    this.experience.textContent = String(state.player.experience);
    this.level.textContent = String(state.player.level);
    this.elapsed.textContent = formatElapsedTime(state.elapsedMs);
    this.defeated.textContent = String(state.defeatedEnemies);
    this.extraction.textContent = state.extraction.isOpen ? "개방" : "봉쇄";
  }

  destroy(): void {
    this.pauseButton.removeEventListener("click", this.onPause);
    this.element.remove();
  }

  private createStat(container: HTMLElement, label: string): HTMLElement {
    const item = document.createElement("div");
    item.className = "hud-stat";
    const labelElement = document.createElement("span");
    labelElement.className = "hud-label";
    labelElement.textContent = label;
    const value = document.createElement("strong");
    value.textContent = "-";
    item.append(labelElement, value);
    container.append(item);
    return value;
  }
}

function formatElapsedTime(milliseconds: number): string {
  const totalSeconds = Math.floor(milliseconds / 1_000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
