import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MenuCommand, StartViewModel } from "./MenuController";
import { DomMenuView } from "./DomMenuView";

class TestClassList {
  constructor(private readonly owner: TestElement) {}

  add(...tokens: string[]): void {
    const names = new Set(this.owner.className.split(/\s+/).filter(Boolean));
    tokens.forEach((token) => names.add(token));
    this.owner.className = [...names].join(" ");
  }

  contains(token: string): boolean {
    return this.owner.className.split(/\s+/).includes(token);
  }
}

class TestElement {
  readonly children: TestElement[] = [];
  readonly classList = new TestClassList(this);
  className = "";
  textContent = "";
  hidden = false;
  disabled = false;
  type = "";

  private parentElement?: TestElement;
  private readonly attributes = new Map<string, string>();
  private readonly listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();

  constructor(readonly tagName: string) {}

  append(...elements: TestElement[]): void {
    elements.forEach((element) => {
      element.parentElement = this;
      this.children.push(element);
    });
  }

  replaceChildren(...elements: TestElement[]): void {
    this.children.forEach((child) => {
      child.parentElement = undefined;
    });
    this.children.length = 0;
    this.append(...elements);
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
    const listeners = this.listeners.get(type) ?? new Set();
    listeners.add(listener);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
    this.listeners.get(type)?.delete(listener);
  }

  click(): void {
    if (this.disabled) return;

    const event = { type: "click", currentTarget: this, target: this } as unknown as Event;
    this.listeners.get("click")?.forEach((listener) => {
      if (typeof listener === "function") {
        listener.call(this as unknown as EventTarget, event);
      } else {
        listener.handleEvent(event);
      }
    });
  }

  remove(): void {
    if (this.parentElement === undefined) return;
    const index = this.parentElement.children.indexOf(this);
    if (index >= 0) this.parentElement.children.splice(index, 1);
    this.parentElement = undefined;
  }
}

class TestDocument {
  createElement(tagName: string): TestElement {
    return new TestElement(tagName.toUpperCase());
  }
}

const BASE_MODEL: StartViewModel = {
  parts: 100,
  canStart: false,
  weaponCards: [
    {
      id: "basic-laser",
      name: "기본 레이저",
      summary: "균형 잡힌 무기",
      cost: 100,
      owned: false,
      equipped: false,
      canBuy: true,
    },
    {
      id: "rapid-gun",
      name: "연사총",
      summary: "빠르게 공격하는 무기",
      cost: 100,
      owned: true,
      equipped: false,
      canBuy: false,
    },
    {
      id: "wave-cannon",
      name: "파동포",
      summary: "느리지만 강한 무기",
      cost: 100,
      owned: true,
      equipped: true,
      canBuy: false,
    },
  ],
  unlockCards: [
    {
      id: "overcharge",
      name: "공격력 강화",
      description: "공격력이 올라갑니다.",
      cost: 50,
      unlocked: true,
      canUnlock: false,
    },
    {
      id: "rapid-fire",
      name: "공격 속도",
      description: "공격 속도가 빨라집니다.",
      cost: 50,
      unlocked: false,
      canUnlock: false,
    },
  ],
};

describe("DomMenuView 시작 로비", () => {
  let commands: MenuCommand[];
  let view: DomMenuView;

  beforeEach(() => {
    vi.stubGlobal("document", new TestDocument() as unknown as Document);
    commands = [];
    view = new DomMenuView((command) => commands.push(command), () => undefined);
  });

  afterEach(() => {
    view.destroy();
    vi.unstubAllGlobals();
  });

  it("제목, 보유 부품, 무기 상점, 스킬 상점, 시작 버튼을 순서대로 표시한다", () => {
    view.showStart(BASE_MODEL);

    const lobby = findByClass(view.startElement, "lobby-content");
    expect(lobby.children.map(({ className }) => className)).toEqual([
      "lobby-header",
      "lobby-section weapon-shop",
      "lobby-section skill-shop",
      "lobby-actions",
    ]);
    expect(textOf(lobby.children[0])).toContain("NEON ESCAPE");
    expect(textOf(lobby.children[0])).toContain("보유 부품 100");
    expect(textOf(lobby.children[1])).toContain("무기 상점");
    expect(textOf(lobby.children[2])).toContain("스킬 상점");
    expect(textOf(lobby.children[3])).toContain("무기를 먼저 구매하세요");
  });

  it("무기 구매와 장착 명령을 보내고 상태 버튼을 비활성화한다", () => {
    view.showStart({ ...BASE_MODEL, canStart: true });

    const buyButton = buttonIn(articleNamed(view.startElement, "기본 레이저"));
    const equipButton = buttonIn(articleNamed(view.startElement, "연사총"));
    const equippedButton = buttonIn(articleNamed(view.startElement, "파동포"));
    buyButton.click();
    equipButton.click();

    expect(commands).toEqual([
      { type: "buy-starter-weapon", weaponId: "basic-laser" },
      { type: "equip-starter-weapon", weaponId: "rapid-gun" },
    ]);
    expect(equippedButton.textContent).toBe("장착 중");
    expect(equippedButton.disabled).toBe(true);

    const insufficientWeapons = BASE_MODEL.weaponCards.map((card) => ({
      ...card,
      owned: false,
      equipped: false,
      canBuy: false,
    }));
    view.showStart({ ...BASE_MODEL, weaponCards: insufficientWeapons });
    const insufficientButton = buttonIn(articleNamed(view.startElement, "기본 레이저"));
    expect(insufficientButton.textContent).toBe("부품 부족");
    expect(insufficientButton.disabled).toBe(true);
  });

  it("시작 가능 여부에 따라 시작 버튼 문구와 상태를 바꾼다", () => {
    view.showStart(BASE_MODEL);
    const lockedButton = findButton(view.startElement, "무기를 먼저 구매하세요");
    lockedButton.click();
    expect(lockedButton.disabled).toBe(true);
    expect(commands).toEqual([]);

    view.showStart({ ...BASE_MODEL, canStart: true });
    const startButton = findButton(view.startElement, "게임 시작");
    startButton.click();
    expect(startButton.disabled).toBe(false);
    expect(commands).toEqual([{ type: "start" }]);
  });

  it("보유 스킬을 우선 표시하고 구매 가능한 스킬은 명령을 보낸다", () => {
    view.showStart(BASE_MODEL);
    const ownedWhileLocked = buttonIn(articleNamed(view.startElement, "공격력 강화"));
    const lockedSkill = buttonIn(articleNamed(view.startElement, "공격 속도"));
    expect(ownedWhileLocked.textContent).toBe("보유 중");
    expect(ownedWhileLocked.disabled).toBe(true);
    expect(lockedSkill.textContent).toBe("무기 구매 후 이용");
    expect(lockedSkill.disabled).toBe(true);

    view.showStart({
      ...BASE_MODEL,
      canStart: true,
      unlockCards: [
        BASE_MODEL.unlockCards[0],
        { ...BASE_MODEL.unlockCards[1], canUnlock: true },
        {
          id: "chain-lightning",
          name: "연쇄 공격",
          description: "공격이 주변 적에게 이어집니다.",
          cost: 50,
          unlocked: false,
          canUnlock: false,
        },
      ],
    });

    const purchaseButton = buttonIn(articleNamed(view.startElement, "공격 속도"));
    const insufficientButton = buttonIn(articleNamed(view.startElement, "연쇄 공격"));
    purchaseButton.click();
    expect(purchaseButton.textContent).toBe("50 부품으로 구매");
    expect(commands).toEqual([{ type: "unlock", upgradeId: "rapid-fire" }]);
    expect(insufficientButton.textContent).toBe("부품 부족");
    expect(insufficientButton.disabled).toBe(true);
  });

  it("무기와 스킬 상품명을 article 제목으로 제공한다", () => {
    view.showStart(BASE_MODEL);

    const articles = [
      ...findAllByClass(view.startElement, "weapon-option"),
      ...findAllByClass(view.startElement, "skill-option"),
    ];
    expect(articles).not.toHaveLength(0);
    articles.forEach((article) => {
      expect(findByClass(article, "product-name").tagName).toBe("H3");
    });
  });
});

function asTestElement(element: HTMLElement): TestElement {
  return element as unknown as TestElement;
}

function walk(element: HTMLElement | TestElement): TestElement[] {
  const root = element instanceof TestElement ? element : asTestElement(element);
  return [root, ...root.children.flatMap((child) => walk(child))];
}

function findByClass(element: HTMLElement | TestElement, className: string): TestElement {
  const match = walk(element).find((candidate) => candidate.classList.contains(className));
  if (match === undefined) throw new Error(`.${className} 요소를 찾지 못했습니다.`);
  return match;
}

function findAllByClass(element: HTMLElement | TestElement, className: string): TestElement[] {
  return walk(element).filter((candidate) => candidate.classList.contains(className));
}

function textOf(element: TestElement): string {
  return walk(element)
    .map(({ textContent }) => textContent)
    .filter(Boolean)
    .join(" ");
}

function articleNamed(element: HTMLElement, name: string): TestElement {
  const article = walk(element).find(
    (candidate) =>
      candidate.tagName === "ARTICLE" &&
      findAllByClass(candidate, "product-name").some(({ textContent }) => textContent === name),
  );
  if (article === undefined) throw new Error(`${name} 상품을 찾지 못했습니다.`);
  return article;
}

function buttonIn(element: TestElement): TestElement {
  const button = walk(element).find(({ tagName }) => tagName === "BUTTON");
  if (button === undefined) throw new Error("상품 버튼을 찾지 못했습니다.");
  return button;
}

function findButton(element: HTMLElement, text: string): TestElement {
  const button = walk(element).find(
    (candidate) => candidate.tagName === "BUTTON" && candidate.textContent === text,
  );
  if (button === undefined) throw new Error(`${text} 버튼을 찾지 못했습니다.`);
  return button;
}
