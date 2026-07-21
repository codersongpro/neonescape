import { describe, expect, it, vi } from "vitest";
import type { GameSession } from "../../core/GameSession";
import { createInitialRunState } from "../../core/state";
import type { InputRouter } from "../../input/InputRouter";

vi.mock("phaser", () => {
  class Scene {
    public constructor(_key: string) {}
  }

  return {
    default: {
      Scene,
      Math: { Angle: { Between: () => 0 } },
      Geom: { Point: class {} },
    },
  };
});

import { GameScene } from "./GameScene";

describe("GameScene input", () => {
  it("입력 라우터의 조작을 세션 단계에 전달한다", () => {
    const events = [{ type: "player-hit", damage: 10, health: 90 }] as const;
    const session = {
      getState: vi.fn(() => createInitialRunState()),
      step: vi.fn(() => events),
    } as unknown as GameSession;
    const router = {
      read: vi.fn(() => ({
        move: { x: 1, y: 0 },
        dashPressed: true,
        pausePressed: false,
        upgradeChoice: null,
      })),
    } as unknown as InputRouter;
    const onSessionEvents = vi.fn();
    const scene = new GameScene(session, router, onSessionEvents);
    vi.spyOn(scene as unknown as { render: () => void }, "render").mockImplementation(() => undefined);

    scene.update(0, 16);

    expect(session.step).toHaveBeenCalledWith(16, {
      move: { x: 1, y: 0 },
      dashPressed: true,
      pausePressed: false,
      upgradeChoice: null,
    });
    expect(onSessionEvents).toHaveBeenCalledWith(events);
  });
});

function createChainableSprite(): Record<string, unknown> {
  const sprite: Record<string, unknown> = {};
  for (const method of [
    "setDisplaySize",
    "setPosition",
    "setVisible",
    "setRotation",
    "setTexture",
  ]) {
    sprite[method] = vi.fn(() => sprite);
  }
  return sprite;
}

describe("GameScene lifecycle", () => {
  it("재시작 초기화 후 모든 렌더러 객체를 새로 생성하고 세션 상태는 유지한다", () => {
    const state = createInitialRunState();
    state.enemies.push({
      id: "enemy-1",
      type: "chaser",
      position: { x: 100, y: 100 },
      velocity: { x: 0, y: 0 },
      health: 10,
      maxHealth: 10,
    });
    state.projectiles.push({
      id: "projectile-1",
      type: "player",
      position: { x: 120, y: 100 },
      velocity: { x: 1, y: 0 },
      health: 1,
      damage: 10,
      targetId: "enemy-1",
      remainingPierces: 0,
      chainTargets: 0,
      chainDamageMultiplier: 0,
      hitEnemyIds: [],
      remainingLifetimeMs: 1_000,
    });
    state.pickups.push({
      id: "pickup-1",
      position: { x: 140, y: 100 },
      experienceValue: 1,
      collected: false,
    });

    const session = {
      getState: vi.fn(() => state),
      step: vi.fn(),
    } as unknown as GameSession;
    const scene = new GameScene(session);
    const sprite = vi.fn(() => createChainableSprite());
    const container = vi.fn(() => {
      const layer = {
        add: vi.fn(),
        setDepth: vi.fn(() => layer),
      };
      return layer;
    });
    const tileSprite = vi.fn(() => {
      const tile = {
        setOrigin: vi.fn(() => tile),
        setDepth: vi.fn(() => tile),
      };
      return tile;
    });
    const camera = {
      setBounds: vi.fn(),
      setViewport: vi.fn(),
      setScroll: vi.fn(),
      setZoom: vi.fn(),
    };

    Object.assign(scene, {
      add: { container, sprite, tileSprite },
      cameras: { main: camera },
      textures: { exists: () => true },
    });

    scene.create();
    expect(sprite).toHaveBeenCalledTimes(5);

    scene.init();
    scene.create();

    expect(sprite).toHaveBeenCalledTimes(10);
    expect(container).toHaveBeenCalledTimes(10);
    expect(session.getState()).toBe(state);
    expect(session.step).not.toHaveBeenCalled();
  });
});
