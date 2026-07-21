import { describe, expect, it, vi } from "vitest";
import { GAME_CONFIG } from "../../core/config";
import type { GameSession } from "../../core/GameSession";
import { createInitialRunState } from "../../core/state";
import type { RunState } from "../../core/types";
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

interface ChainableSprite {
  destroy: ReturnType<typeof vi.fn>;
  setDisplaySize: ReturnType<typeof vi.fn>;
  setPosition: ReturnType<typeof vi.fn>;
  setVisible: ReturnType<typeof vi.fn>;
  setRotation: ReturnType<typeof vi.fn>;
  setTexture: ReturnType<typeof vi.fn>;
}

interface ChainableTileSprite {
  tilePositionY: number;
  setDepth: ReturnType<typeof vi.fn>;
  setOrigin: ReturnType<typeof vi.fn>;
  setTexture: ReturnType<typeof vi.fn>;
  setTint: ReturnType<typeof vi.fn>;
}

function createChainableSprite(): ChainableSprite {
  const sprite = {} as ChainableSprite;
  sprite.destroy = vi.fn();
  sprite.setDisplaySize = vi.fn(() => sprite);
  sprite.setPosition = vi.fn(() => sprite);
  sprite.setVisible = vi.fn(() => sprite);
  sprite.setRotation = vi.fn(() => sprite);
  sprite.setTexture = vi.fn(() => sprite);
  return sprite;
}

function createChainableTileSprite(): ChainableTileSprite {
  const tileSprite = { tilePositionY: 0 } as ChainableTileSprite;
  tileSprite.setDepth = vi.fn(() => tileSprite);
  tileSprite.setOrigin = vi.fn(() => tileSprite);
  tileSprite.setTexture = vi.fn(() => tileSprite);
  tileSprite.setTint = vi.fn(() => tileSprite);
  return tileSprite;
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
        tilePositionY: 0,
        setOrigin: vi.fn(() => tile),
        setDepth: vi.fn(() => tile),
        setTexture: vi.fn(() => tile),
        setTint: vi.fn(() => tile),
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
    expect(sprite).toHaveBeenCalledTimes(4);

    scene.init();
    scene.create();

    expect(sprite).toHaveBeenCalledTimes(8);
    expect(container).toHaveBeenCalledTimes(8);
    expect(session.getState()).toBe(state);
    expect(session.step).not.toHaveBeenCalled();
  });
});

describe("GameScene stage rendering", () => {
  it("destroys removed entity sprites so different ids do not accumulate", () => {
    const state = createInitialRunState();
    const session = {
      getState: vi.fn(() => state),
      step: vi.fn(),
    } as unknown as GameSession;
    const scene = new GameScene(session);
    const sprites: ChainableSprite[] = [];
    const sprite = vi.fn(() => {
      const nextSprite = createChainableSprite();
      sprites.push(nextSprite);
      return nextSprite;
    });
    const container = vi.fn(() => {
      const layer = { add: vi.fn(), setDepth: vi.fn(() => layer) };
      return layer;
    });

    Object.assign(scene, {
      add: {
        container,
        sprite,
        tileSprite: vi.fn(() => createChainableTileSprite()),
      },
      cameras: {
        main: {
          setBounds: vi.fn(),
          setViewport: vi.fn(),
          setScroll: vi.fn(),
          setZoom: vi.fn(),
        },
      },
      textures: { exists: () => true },
    });

    scene.create();

    for (let index = 0; index < 20; index += 1) {
      state.enemies = [{
        id: `enemy-${index}`,
        type: "chaser",
        position: { x: index, y: index },
        velocity: { x: 1, y: 0 },
        health: 10,
        maxHealth: 10,
      }];
      state.projectiles = [{
        id: `projectile-${index}`,
        type: "player",
        position: { x: index, y: index },
        velocity: { x: 1, y: 0 },
        health: 1,
        damage: 1,
        targetId: null,
        remainingPierces: 0,
        chainTargets: 0,
        chainDamageMultiplier: 0,
        hitEnemyIds: [],
        remainingLifetimeMs: 1_000,
      }];
      state.pickups = [{
        id: `pickup-${index}`,
        position: { x: index, y: index },
        experienceValue: 1,
        collected: false,
      }];
      (scene as unknown as { render: (nextState: RunState) => void }).render(state);

      state.enemies = [];
      state.projectiles = [];
      state.pickups = [];
      (scene as unknown as { render: (nextState: RunState) => void }).render(state);
    }

    expect(sprites).toHaveLength(61);
    expect(sprites.slice(1).every((entitySprite) => entitySprite.destroy.mock.calls.length === 1)).toBe(true);
    const spriteMaps = scene as unknown as {
      enemySprites: Map<string, ChainableSprite>;
      projectileSprites: Map<string, ChainableSprite>;
      pickupSprites: Map<string, ChainableSprite>;
    };
    expect(spriteMaps.enemySprites.size).toBe(0);
    expect(spriteMaps.projectileSprites.size).toBe(0);
    expect(spriteMaps.pickupSprites.size).toBe(0);
  });

  it("switches the existing player, chaser, and background between ground and flight assets", () => {
    const state = createInitialRunState();
    state.enemies.push({
      id: "enemy-1",
      type: "chaser",
      position: { x: 100, y: 100 },
      velocity: { x: 1, y: 0 },
      health: 10,
      maxHealth: 10,
    });
    const session = {
      getState: vi.fn(() => state),
      step: vi.fn(),
    } as unknown as GameSession;
    const scene = new GameScene(session);
    const sprites: ChainableSprite[] = [];
    const sprite = vi.fn(() => {
      const nextSprite = createChainableSprite();
      sprites.push(nextSprite);
      return nextSprite;
    });
    const tile = createChainableTileSprite();
    const tileSprite = vi.fn(() => tile);
    const container = vi.fn(() => {
      const layer = {
        add: vi.fn(),
        setDepth: vi.fn(() => layer),
      };
      return layer;
    });

    Object.assign(scene, {
      add: { container, sprite, tileSprite },
      cameras: {
        main: {
          setBounds: vi.fn(),
          setViewport: vi.fn(),
          setScroll: vi.fn(),
          setZoom: vi.fn(),
        },
      },
      textures: { exists: () => true },
    });

    scene.create();

    expect(tileSprite).toHaveBeenCalledWith(
      0,
      0,
      GAME_CONFIG.logicalWidth,
      GAME_CONFIG.logicalHeight,
      "stage-lab-floor",
    );
    expect(sprites).toHaveLength(2);
    expect(sprites[0]?.setTexture).toHaveBeenLastCalledWith("player-agent");
    expect(sprites[0]?.setDisplaySize).toHaveBeenLastCalledWith(64, 64);
    expect(sprites[1]?.setTexture).toHaveBeenLastCalledWith("enemy-chaser");

    state.stage.mode = "flight";
    state.stage.backgroundKey = "neon-sky";
    (scene as unknown as { render: (nextState: RunState) => void }).render(state);

    expect(sprites).toHaveLength(2);
    expect(tile.setTexture).toHaveBeenLastCalledWith("stage-neon-sky");
    expect(sprites[0]?.setTexture).toHaveBeenLastCalledWith("ship-hull-tier-0");
    expect(sprites[0]?.setDisplaySize).toHaveBeenLastCalledWith(80, 80);
    expect(sprites[1]?.setTexture).toHaveBeenLastCalledWith("enemy-flight-chaser");
  });

  it("scrolls only flight backgrounds and caps the cycle tint intensity", () => {
    const state = createInitialRunState();
    state.stage.mode = "flight";
    state.stage.backgroundKey = "neon-sky";
    state.stage.number = 43;
    const session = {
      getState: vi.fn(() => state),
      step: vi.fn(() => []),
    } as unknown as GameSession;
    const scene = new GameScene(session);
    const tile = createChainableTileSprite();

    Object.assign(scene, {
      add: {
        container: vi.fn(() => {
          const layer = { add: vi.fn(), setDepth: vi.fn(() => layer) };
          return layer;
        }),
        sprite: vi.fn(() => createChainableSprite()),
        tileSprite: vi.fn(() => tile),
      },
      cameras: {
        main: {
          setBounds: vi.fn(),
          setViewport: vi.fn(),
          setScroll: vi.fn(),
          setZoom: vi.fn(),
        },
      },
      textures: { exists: () => true },
    });

    scene.create();
    scene.update(0, 100);

    expect(tile.tilePositionY).toBe(-8);
    expect(tile.setTint).toHaveBeenLastCalledWith(0xffd1db);

    state.stage.mode = "ground";
    scene.update(0, 100);

    expect(tile.tilePositionY).toBe(-8);
  });
});
