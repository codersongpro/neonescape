import type { RunResult, UpgradeId } from "../core/types";
import type {
  MenuCommand,
  MenuViewPort,
  ResultViewModel,
  StartViewModel,
} from "./MenuController";

const UPGRADE_LABELS: Readonly<Record<UpgradeId, string>> = {
  overcharge: "과충전",
  "rapid-fire": "연사 회로",
  "chain-lightning": "연쇄 전류",
  "piercing-core": "관통 코어",
  "dash-drive": "부스트 구동기",
  "pickup-field": "수집장",
  "shield-generator": "보호막 생성기",
  "bio-repair": "생체 수복",
};

export class DomMenuView implements MenuViewPort {
  public readonly startElement: HTMLElement;
  public readonly researchElement: HTMLElement;
  public readonly upgradeElement: HTMLElement;
  public readonly pauseElement: HTMLElement;
  public readonly stageShopElement: HTMLElement;
  public readonly resultElement: HTMLElement;
  public readonly saveWarningElement: HTMLElement;
  public readonly assetErrorElement: HTMLElement;
  public readonly orientationElement: HTMLElement;

  private readonly researchBalance: HTMLElement;
  private readonly researchOptions: HTMLElement;
  private readonly upgradeButtons: HTMLButtonElement[];
  private readonly resultText: HTMLElement;
  private readonly saveWarningText: HTMLElement;
  private readonly assetErrorText: HTMLElement;
  private readonly cleanupListeners: (() => void)[] = [];
  private researchCleanupListeners: (() => void)[] = [];

  constructor(
    private readonly onCommand: (command: MenuCommand) => void,
    onRetryAssets: () => void,
  ) {
    this.startElement = this.createRegion("game-start", "작전 시작");
    const title = document.createElement("h1");
    title.className = "menu-title";
    title.textContent = "NEON ESCAPE";
    this.startElement.append(
      title,
      this.createText("격리구역 회수 작전"),
      this.createButton("솔로 작전 시작", () => this.onCommand({ type: "start" })),
    );

    this.researchElement = this.createRegion("game-research", "연구 해금");
    const researchHeader = document.createElement("div");
    researchHeader.className = "research-header";
    const researchTitle = this.createText("연구 해금");
    researchTitle.classList.add("menu-heading");
    this.researchBalance = this.createText("");
    researchHeader.append(researchTitle, this.researchBalance);
    this.researchOptions = document.createElement("div");
    this.researchOptions.className = "research-options";
    this.researchElement.append(researchHeader, this.researchOptions);

    this.upgradeElement = this.createRegion("game-upgrade", "강화 선택");
    this.upgradeElement.append(this.createHeading("강화 선택"));
    this.upgradeButtons = [0, 1, 2].map((index) => {
      const button = this.createButton("강화", () =>
        this.onCommand({ type: "select-upgrade", index }),
      );
      this.upgradeElement.append(button);
      return button;
    });

    this.pauseElement = this.createRegion("game-pause", "일시정지");
    this.pauseElement.append(
      this.createHeading("일시정지"),
      this.createButton("계속", () => this.onCommand({ type: "resume" })),
      this.createButton("작전 종료", () => this.onCommand({ type: "quit" })),
    );

    this.stageShopElement = this.createRegion("game-stage-shop", "상점 대기");
    this.stageShopElement.append(
      this.createHeading("상점"),
      this.createText("다음 스테이지를 준비하고 있습니다."),
      this.createButton("다음 스테이지", () => this.onCommand({ type: "continue-stage" })),
    );

    this.resultElement = this.createRegion("game-result", "작전 결과");
    this.resultElement.setAttribute("aria-live", "polite");
    this.resultText = this.createText("");
    this.resultElement.append(
      this.createHeading("작전 결과"),
      this.resultText,
      this.createButton("재도전", () => this.onCommand({ type: "restart" })),
      this.createButton("기지로 복귀", () => this.onCommand({ type: "quit" })),
    );

    this.saveWarningElement = this.createRegion("game-save-warning", "저장 경고");
    this.saveWarningElement.setAttribute("aria-live", "assertive");
    this.saveWarningText = this.createText("");
    this.saveWarningElement.append(this.saveWarningText);

    this.assetErrorElement = this.createRegion("game-asset-error", "에셋 오류");
    this.assetErrorElement.setAttribute("aria-live", "assertive");
    this.assetErrorText = this.createText("");
    this.assetErrorElement.append(
      this.createHeading("에셋 오류"),
      this.assetErrorText,
      this.createButton("다시 시도", onRetryAssets),
    );

    this.orientationElement = this.createRegion("game-orientation", "화면 회전 안내");
    this.orientationElement.setAttribute("aria-live", "assertive");
    this.orientationElement.append(this.createHeading("가로로 돌려 주세요"));

    this.hideFlowRegions();
    this.saveWarningElement.hidden = true;
    this.assetErrorElement.hidden = true;
    this.orientationElement.hidden = true;
  }

  appendTo(root: HTMLElement): void {
    root.append(
      this.startElement,
      this.researchElement,
      this.upgradeElement,
      this.pauseElement,
      this.stageShopElement,
      this.resultElement,
      this.saveWarningElement,
      this.assetErrorElement,
      this.orientationElement,
    );
  }

  showStart(model: StartViewModel): void {
    this.hideFlowRegions();
    this.saveWarningElement.hidden = true;
    this.startElement.hidden = false;
    this.researchElement.hidden = false;
    this.researchBalance.textContent = `보유 연구 데이터 ${model.researchData}`;
    this.researchCleanupListeners.forEach((cleanup) => cleanup());
    this.researchCleanupListeners = [];
    this.researchOptions.replaceChildren();

    model.unlockCards.forEach((card) => {
      const option = document.createElement("div");
      option.className = "research-option";
      const name = this.createText(card.name);
      name.classList.add("research-name");
      const description = this.createText(card.description);
      description.classList.add("research-description");
      const button = this.createResearchButton(
        card.unlocked ? "해금 완료" : `${card.cost} 해금`,
        () => this.onCommand({ type: "unlock", upgradeId: card.id }),
      );
      button.disabled = card.unlocked || !card.canUnlock;
      option.append(name, description, button);
      this.researchOptions.append(option);
    });
  }

  showGameplay(): void {
    this.hideFlowRegions();
    this.saveWarningElement.hidden = true;
  }

  showUpgrade(choices: readonly UpgradeId[]): void {
    this.hideFlowRegions();
    this.upgradeElement.hidden = false;
    this.upgradeButtons.forEach((button, index) => {
      const upgradeId = choices[index];
      button.textContent = upgradeId === undefined ? "강화" : UPGRADE_LABELS[upgradeId];
      button.hidden = upgradeId === undefined;
    });
  }

  showPause(): void {
    this.hideFlowRegions();
    this.pauseElement.hidden = false;
  }

  showStageShop(): void {
    this.hideFlowRegions();
    this.stageShopElement.hidden = false;
  }

  showResult(model: ResultViewModel): void {
    this.hideFlowRegions();
    this.resultElement.hidden = false;
    this.resultText.textContent = formatResult(model.result);
  }

  showSaveWarning(message: string): void {
    this.saveWarningText.textContent = message;
    this.saveWarningElement.hidden = false;
  }

  setPortrait(portrait: boolean): void {
    this.orientationElement.hidden = !portrait;
  }

  showAssetError(failedKeys: readonly string[]): void {
    this.assetErrorText.textContent = failedKeys.join(", ");
    this.assetErrorElement.hidden = false;
  }

  clearAssetError(): void {
    this.assetErrorElement.hidden = true;
  }

  destroy(): void {
    this.researchCleanupListeners.forEach((cleanup) => cleanup());
    this.cleanupListeners.forEach((cleanup) => cleanup());
    this.startElement.remove();
    this.researchElement.remove();
    this.upgradeElement.remove();
    this.pauseElement.remove();
    this.stageShopElement.remove();
    this.resultElement.remove();
    this.saveWarningElement.remove();
    this.assetErrorElement.remove();
    this.orientationElement.remove();
  }

  private hideFlowRegions(): void {
    this.startElement.hidden = true;
    this.researchElement.hidden = true;
    this.upgradeElement.hidden = true;
    this.pauseElement.hidden = true;
    this.stageShopElement.hidden = true;
    this.resultElement.hidden = true;
  }

  private createRegion(className: string, label: string): HTMLElement {
    const element = document.createElement("section");
    element.className = `game-region ${className}`;
    element.setAttribute("aria-label", label);
    return element;
  }

  private createHeading(text: string): HTMLElement {
    const element = this.createText(text);
    element.classList.add("menu-heading");
    return element;
  }

  private createText(text: string): HTMLElement {
    const element = document.createElement("p");
    element.className = "menu-text";
    element.textContent = text;
    return element;
  }

  private createButton(text: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.addEventListener("click", onClick);
    this.cleanupListeners.push(() => button.removeEventListener("click", onClick));
    return button;
  }

  private createResearchButton(text: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.addEventListener("click", onClick);
    this.researchCleanupListeners.push(() => button.removeEventListener("click", onClick));
    return button;
  }
}

function formatResult(result: RunResult): string {
  return `스테이지 ${result.stageNumber} · 플레이 시간 ${formatElapsedTime(result.elapsedMs)} · 처치 ${result.defeatedEnemies}`;
}

function formatElapsedTime(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1_000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
