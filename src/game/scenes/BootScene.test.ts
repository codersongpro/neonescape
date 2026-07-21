import { describe, expect, it, vi } from "vitest";
import { ASSET_MANIFEST } from "../../data/assetManifest";
import { retryAssetLoading } from "../assetRecovery";

vi.mock("phaser", () => {
  class Scene {
    public constructor(_key: string) {}
  }

  return {
    default: {
      Scene,
      Loader: { Events: { FILE_LOAD_ERROR: "file-load-error" } },
      Math: { Angle: { Between: () => 0 } },
      Geom: { Point: class {} },
    },
  };
});

import { BootScene } from "./BootScene";

function createHarness() {
  const scene = new BootScene();
  const load = {
    on: vi.fn(),
    off: vi.fn(),
    image: vi.fn(),
  };
  const textures = {
    exists: vi.fn((key: string) => key === "player-agent"),
    remove: vi.fn(),
  };
  const events = { emit: vi.fn() };
  const sceneManager = { start: vi.fn() };
  const gameSceneManager = { start: vi.fn() };
  Object.assign(scene, {
    load,
    textures,
    game: { events, scene: gameSceneManager },
    scene: sceneManager,
  });

  return { events, gameSceneManager, load, scene, sceneManager, textures };
}

describe("BootScene", () => {
  it("does not load removed extraction assets", () => {
    const { load, scene } = createHarness();

    scene.preload();

    expect(load.image).not.toHaveBeenCalledWith(
      "extraction-gate",
      "/assets/environment/extraction-gate.png",
    );
    expect(load.image).not.toHaveBeenCalledWith(
      "facility-floor",
      "/assets/environment/facility-floor.png",
    );
  });

  it("필수 에셋 실패 키를 전달하고 게임 장면을 시작하지 않는다", () => {
    const { events, load, scene, sceneManager } = createHarness();
    scene.init();
    const failureHandler = load.on.mock.calls[0]?.[1] as ((file: { key: string }) => void) | undefined;

    failureHandler?.({ key: "enemy-chaser" });
    scene.create();

    expect(events.emit).toHaveBeenCalledWith("assets-failed", ["enemy-chaser"]);
    expect(sceneManager.start).not.toHaveBeenCalled();
    expect(load.off).toHaveBeenCalledWith("file-load-error", expect.any(Function), scene);
  });

  it("재시도 초기화 후 모든 에셋을 다시 요청하고 정상 장면을 시작한다", () => {
    const { events, gameSceneManager, load, scene, sceneManager, textures } = createHarness();
    scene.init();
    const failureHandler = load.on.mock.calls[0]?.[1] as ((file: { key: string }) => void) | undefined;
    failureHandler?.({ key: "enemy-chaser" });
    scene.create();

    expect(events.emit).toHaveBeenCalledWith("assets-failed", ["enemy-chaser"]);
    expect(sceneManager.start).not.toHaveBeenCalled();

    retryAssetLoading(gameSceneManager);
    expect(gameSceneManager.start).toHaveBeenCalledWith("boot");

    events.emit.mockClear();
    scene.init();
    scene.preload();
    scene.create();

    expect(textures.remove).toHaveBeenCalledWith("player-agent");
    expect(load.image.mock.calls).toEqual(
      ASSET_MANIFEST.map(({ key, path }) => [key, path]),
    );
    expect(events.emit).toHaveBeenCalledWith("assets-ready");
    expect(sceneManager.start).toHaveBeenCalledWith("game");
  });
});
