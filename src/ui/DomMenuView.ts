import type { RunResult, UpgradeId } from "../core/types";
import { UPGRADE_DEFINITIONS } from "../data/upgrades";
import type {
  MenuCommand,
  MenuViewPort,
  ResultViewModel,
  StartViewModel,
} from "./MenuController";

export class DomMenuView implements MenuViewPort {
  public readonly startElement: HTMLElement;
  public readonly upgradeElement: HTMLElement;
  public readonly pauseElement: HTMLElement;
  public readonly stageShopElement: HTMLElement;
  public readonly resultElement: HTMLElement;
  public readonly saveWarningElement: HTMLElement;
  public readonly assetErrorElement: HTMLElement;
  public readonly orientationElement: HTMLElement;

  private readonly lobbyBalance: HTMLElement;
  private readonly weaponOptions: HTMLElement;
  private readonly skillOptions: HTMLElement;
  private readonly startButton: HTMLButtonElement;
  private readonly upgradeButtons: HTMLButtonElement[];
  private readonly resultText: HTMLElement;
  private readonly saveWarningText: HTMLElement;
  private readonly assetErrorText: HTMLElement;
  private readonly cleanupListeners: (() => void)[] = [];
  private lobbyCleanupListeners: (() => void)[] = [];

  constructor(
    private readonly onCommand: (command: MenuCommand) => void,
    onRetryAssets: () => void,
  ) {
    this.startElement = this.createRegion("game-start", "게임 시작");
    const lobbyContent = document.createElement("div");
    lobbyContent.className = "lobby-content";

    const lobbyHeader = document.createElement("header");
    lobbyHeader.className = "lobby-header";
    const title = document.createElement("h1");
    title.className = "menu-title";
    title.textContent = "NEON ESCAPE";
    const subtitle = this.createText("네온 시티");
    subtitle.classList.add("lobby-subtitle");
    this.lobbyBalance = this.createText("");
    this.lobbyBalance.classList.add("lobby-balance");
    this.lobbyBalance.setAttribute("aria-live", "polite");
    lobbyHeader.append(title, subtitle, this.lobbyBalance);

    const weaponShop = document.createElement("section");
    weaponShop.className = "lobby-section weapon-shop";
    weaponShop.append(this.createSectionHeading("무기 상점"));
    this.weaponOptions = document.createElement("div");
    this.weaponOptions.className = "weapon-options";
    weaponShop.append(this.weaponOptions);

    const skillShop = document.createElement("section");
    skillShop.className = "lobby-section skill-shop";
    skillShop.append(this.createSectionHeading("스킬 상점"));
    this.skillOptions = document.createElement("div");
    this.skillOptions.className = "skill-options";
    skillShop.append(this.skillOptions);

    const lobbyActions = document.createElement("div");
    lobbyActions.className = "lobby-actions";
    this.startButton = this.createButton("무기를 먼저 구매하세요", () =>
      this.onCommand({ type: "start" }),
    );
    this.startButton.classList.add("lobby-start-button");
    this.startButton.disabled = true;
    lobbyActions.append(this.startButton);

    lobbyContent.append(lobbyHeader, weaponShop, skillShop, lobbyActions);
    this.startElement.append(lobbyContent);

    this.upgradeElement = this.createRegion("game-upgrade", "레벨업 보상");
    this.upgradeElement.append(this.createHeading("레벨업 보상"));
    this.upgradeButtons = [0, 1, 2].map((index) => {
      const button = this.createButton("보상 선택", () =>
        this.onCommand({ type: "select-upgrade", index }),
      );
      this.upgradeElement.append(button);
      return button;
    });

    this.pauseElement = this.createRegion("game-pause", "일시정지");
    this.pauseElement.append(
      this.createHeading("일시정지"),
      this.createButton("계속", () => this.onCommand({ type: "resume" })),
      this.createButton("게임 나가기", () => this.onCommand({ type: "quit" })),
    );

    this.stageShopElement = this.createRegion("game-stage-shop", "상점 대기");
    this.stageShopElement.append(
      this.createHeading("상점"),
      this.createText("다음 스테이지를 준비하고 있습니다."),
      this.createButton("다음 스테이지", () => this.onCommand({ type: "continue-stage" })),
    );

    this.resultElement = this.createRegion("game-result", "게임 결과");
    this.resultElement.setAttribute("aria-live", "polite");
    this.resultText = this.createText("");
    this.resultElement.append(
      this.createHeading("게임 결과"),
      this.resultText,
      this.createButton("재도전", () => this.onCommand({ type: "restart" })),
      this.createButton("로비로 돌아가기", () => this.onCommand({ type: "quit" })),
    );

    this.saveWarningElement = this.createRegion("game-save-warning", "저장 경고");
    this.saveWarningElement.setAttribute("aria-live", "assertive");
    this.saveWarningText = this.createText("");
    this.saveWarningElement.append(this.saveWarningText);

    this.assetErrorElement = this.createRegion("game-asset-error", "게임 파일 오류");
    this.assetErrorElement.setAttribute("aria-live", "assertive");
    this.assetErrorText = this.createText("");
    this.assetErrorElement.append(
      this.createHeading("게임 파일 오류"),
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
    this.lobbyBalance.textContent = `보유 부품 ${model.parts}`;
    this.startButton.disabled = !model.canStart;
    this.startButton.textContent = model.canStart ? "게임 시작" : "무기를 먼저 구매하세요";
    this.lobbyCleanupListeners.forEach((cleanup) => cleanup());
    this.lobbyCleanupListeners = [];
    this.weaponOptions.replaceChildren();
    this.skillOptions.replaceChildren();

    model.weaponCards.forEach((card) => {
      const option = document.createElement("article");
      option.className = "weapon-option";
      if (card.equipped) option.classList.add("is-equipped");

      const header = document.createElement("div");
      header.className = "product-header";
      const name = this.createProductName(card.name);
      const price = this.createText(`${card.cost} 부품`);
      price.classList.add("product-price");
      header.append(name, price);

      const summary = this.createText(card.summary);
      summary.classList.add("product-description");
      const button = document.createElement("button");
      button.type = "button";

      if (card.equipped) {
        button.textContent = "장착 중";
        button.disabled = true;
      } else if (card.owned) {
        button.textContent = "장착하기";
        this.addLobbyCommand(button, {
          type: "equip-starter-weapon",
          weaponId: card.id,
        });
      } else if (card.canBuy) {
        button.textContent = `${card.cost} 부품으로 구매`;
        this.addLobbyCommand(button, {
          type: "buy-starter-weapon",
          weaponId: card.id,
        });
      } else {
        button.textContent = "부품 부족";
        button.disabled = true;
      }

      option.append(header, summary, button);
      this.weaponOptions.append(option);
    });

    model.unlockCards.forEach((card) => {
      const option = document.createElement("article");
      option.className = "skill-option";
      const name = this.createProductName(card.name);
      const description = this.createText(card.description);
      description.classList.add("product-description");
      const button = document.createElement("button");
      button.type = "button";

      if (card.unlocked) {
        button.textContent = "보유 중";
        button.disabled = true;
      } else if (!model.canStart) {
        button.textContent = "무기 구매 후 이용";
        button.disabled = true;
      } else if (card.canUnlock) {
        button.textContent = `${card.cost} 부품으로 구매`;
        this.addLobbyCommand(button, { type: "unlock", upgradeId: card.id });
      } else {
        button.textContent = "부품 부족";
        button.disabled = true;
      }

      option.append(name, description, button);
      this.skillOptions.append(option);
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
      button.textContent =
        upgradeId === undefined ? "보상 선택" : UPGRADE_DEFINITIONS[upgradeId].name;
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
    this.lobbyCleanupListeners.forEach((cleanup) => cleanup());
    this.cleanupListeners.forEach((cleanup) => cleanup());
    this.startElement.remove();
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

  private createSectionHeading(text: string): HTMLElement {
    const element = document.createElement("h2");
    element.className = "lobby-section-title";
    element.textContent = text;
    return element;
  }

  private createProductName(text: string): HTMLElement {
    const element = document.createElement("h3");
    element.className = "menu-text product-name";
    element.textContent = text;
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

  private addLobbyCommand(button: HTMLButtonElement, command: MenuCommand): void {
    const onClick = () => this.onCommand(command);
    button.addEventListener("click", onClick);
    this.lobbyCleanupListeners.push(() => button.removeEventListener("click", onClick));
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
