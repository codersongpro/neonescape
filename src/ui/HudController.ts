import type { DeepReadonly, RunState } from "../core/types";
import { buildHudViewModel } from "./hudModel";

export class HudController {
  public readonly element: HTMLElement;

  private readonly health: HTMLElement;
  private readonly experience: HTMLElement;
  private readonly level: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly objective: HTMLElement;
  private readonly defeated: HTMLElement;
  private readonly boss: HTMLElement;
  private readonly bossName: HTMLElement;
  private readonly bossHealth: HTMLElement;
  private readonly bossFill: HTMLElement;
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
    this.stage = this.createStat(stats, "스테이지");
    this.objective = this.createStat(stats, "목표");
    this.defeated = this.createStat(stats, "처치");

    this.boss = document.createElement("div");
    this.boss.className = "hud-boss";
    this.bossName = document.createElement("strong");
    this.bossName.className = "hud-boss-name";
    this.bossHealth = document.createElement("span");
    this.bossHealth.className = "hud-boss-health";
    const bossHeader = document.createElement("div");
    bossHeader.className = "hud-boss-header";
    bossHeader.append(this.bossName, this.bossHealth);
    const bossBar = document.createElement("div");
    bossBar.className = "hud-boss-bar";
    this.bossFill = document.createElement("div");
    this.bossFill.className = "hud-boss-fill";
    bossBar.append(this.bossFill);
    this.boss.append(bossHeader, bossBar);

    this.pauseButton = document.createElement("button");
    this.pauseButton.type = "button";
    this.pauseButton.className = "hud-pause-button";
    this.pauseButton.textContent = "일시 정지";
    this.pauseButton.addEventListener("click", this.onPause);

    this.element.append(stats, this.boss, this.pauseButton);
    this.element.hidden = true;
  }

  update(state: DeepReadonly<RunState>, visible: boolean): void {
    this.element.hidden = !visible;
    if (!visible) return;

    const model = buildHudViewModel(state);
    this.health.textContent = model.health;
    this.experience.textContent = model.experience;
    this.level.textContent = model.level;
    this.stage.textContent = model.stage;
    this.objective.textContent = model.objective;
    this.defeated.textContent = model.defeated;
    this.boss.hidden = model.boss === undefined;
    if (model.boss !== undefined) {
      this.bossName.textContent = model.boss.name;
      this.bossHealth.textContent = model.boss.health;
      this.bossFill.style.width = `${model.boss.ratio * 100}%`;
    }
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
