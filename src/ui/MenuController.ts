import type { GameSession } from "../core/GameSession";
import type { DeepReadonly, RunState, UpgradeId } from "../core/types";
import type { TouchInput } from "../input/TouchInput";

const UPGRADE_LABELS: Readonly<Record<UpgradeId, string>> = {
  overcharge: "과충전",
  "rapid-fire": "연사 회로",
  "chain-lightning": "연쇄 전류",
  "piercing-core": "관통 코어",
  "dash-drive": "돌진 구동기",
  "pickup-field": "수집장",
  "shield-generator": "보호막 생성기",
  "bio-repair": "생체 수복",
};

export class MenuController {
  public readonly startElement: HTMLElement;
  public readonly researchElement: HTMLElement;
  public readonly upgradeElement: HTMLElement;
  public readonly pauseElement: HTMLElement;
  public readonly resultElement: HTMLElement;
  public readonly assetErrorElement: HTMLElement;
  public readonly orientationElement: HTMLElement;

  private readonly startButton: HTMLButtonElement;
  private readonly upgradeButtons: HTMLButtonElement[];
  private readonly resultText: HTMLElement;
  private readonly assetErrorText: HTMLElement;
  private readonly cleanupListeners: (() => void)[] = [];
  private started = false;
  private assetErrorVisible = false;
  private portrait = false;

  constructor(
    private readonly session: GameSession,
    private readonly touchInput: TouchInput,
    onRetryAssets: () => void,
  ) {
    this.startElement = this.createRegion("game-start", "작전 시작");
    this.startButton = this.createButton("작전 시작", () => {
      if (this.portrait) return;
      this.started = true;
      this.session.resume();
    });
    this.startElement.append(this.startButton);

    this.researchElement = this.createRegion("game-research", "연구 해금");
    this.researchElement.append(this.createText("연구 해금"));
    this.researchElement.hidden = true;

    this.upgradeElement = this.createRegion("game-upgrade", "강화 선택");
    this.upgradeElement.append(this.createText("강화 선택"));
    this.upgradeButtons = [0, 1, 2].map((index) => {
      const button = this.createButton("강화", () => this.touchInput.chooseUpgrade(index));
      this.upgradeElement.append(button);
      return button;
    });
    this.upgradeElement.hidden = true;

    this.pauseElement = this.createRegion("game-pause", "일시정지");
    this.pauseElement.append(this.createText("일시정지"), this.createButton("계속", () => this.session.resume()));
    this.pauseElement.hidden = true;

    this.resultElement = this.createRegion("game-result", "작전 결과");
    this.resultElement.setAttribute("aria-live", "polite");
    this.resultText = this.createText("");
    this.resultElement.append(this.createText("작전 결과"), this.resultText);
    this.resultElement.hidden = true;

    this.assetErrorElement = this.createRegion("game-asset-error", "에셋 오류");
    this.assetErrorElement.setAttribute("aria-live", "assertive");
    this.assetErrorText = this.createText("");
    this.assetErrorElement.append(
      this.createText("에셋 오류"),
      this.assetErrorText,
      this.createButton("다시 시도", onRetryAssets),
    );
    this.assetErrorElement.hidden = true;

    this.orientationElement = this.createRegion("game-orientation", "화면 회전 안내");
    this.orientationElement.setAttribute("aria-live", "assertive");
    this.orientationElement.append(this.createText("가로로 돌려 주세요"));
    this.orientationElement.hidden = true;
  }

  appendTo(root: HTMLElement): void {
    root.append(
      this.startElement,
      this.researchElement,
      this.upgradeElement,
      this.pauseElement,
      this.resultElement,
      this.assetErrorElement,
      this.orientationElement,
    );
  }

  update(state: DeepReadonly<RunState>): void {
    const blockingOverlayVisible = this.portrait || this.assetErrorVisible;
    const showStart = !this.started && !blockingOverlayVisible;
    this.startElement.hidden = !showStart;
    this.upgradeElement.hidden = state.status !== "choosing-upgrade" || blockingOverlayVisible;
    this.pauseElement.hidden = !this.started || state.status !== "paused" || blockingOverlayVisible;
    this.resultElement.hidden =
      blockingOverlayVisible || (state.status !== "won" && state.status !== "lost");

    if (state.status === "choosing-upgrade") {
      this.upgradeButtons.forEach((button, index) => {
        const upgradeId = state.upgradeChoices[index];
        button.textContent = upgradeId === undefined ? "강화" : UPGRADE_LABELS[upgradeId];
        button.hidden = upgradeId === undefined;
      });
    }

    if (state.status === "won" || state.status === "lost") {
      this.resultText.textContent = state.status === "won" ? "탈출 성공" : "작전 실패";
    }
  }

  setPortrait(portrait: boolean): void {
    this.portrait = portrait;
    this.orientationElement.hidden = !portrait;
  }

  showAssetError(failedKeys: readonly string[]): void {
    this.assetErrorVisible = true;
    this.assetErrorText.textContent = failedKeys.join(", ");
    this.assetErrorElement.hidden = false;
  }

  clearAssetError(): void {
    this.assetErrorVisible = false;
    this.assetErrorElement.hidden = true;
  }

  destroy(): void {
    this.cleanupListeners.forEach((cleanup) => cleanup());
    this.startElement.remove();
    this.researchElement.remove();
    this.upgradeElement.remove();
    this.pauseElement.remove();
    this.resultElement.remove();
    this.assetErrorElement.remove();
    this.orientationElement.remove();
  }

  private createRegion(className: string, label: string): HTMLElement {
    const element = document.createElement("section");
    element.className = `game-region ${className}`;
    element.setAttribute("aria-label", label);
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
}
