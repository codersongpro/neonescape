import Phaser from "phaser";
import { ASSET_MANIFEST } from "../../data/assetManifest";
import { GameScene } from "./GameScene";

export class BootScene extends Phaser.Scene {
  public static readonly KEY = "boot";

  private readonly failedAssetKeys = new Set<string>();

  public constructor() {
    super(BootScene.KEY);
  }

  public init(): void {
    this.failedAssetKeys.clear();
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, this.recordLoadFailure, this);
  }

  public preload(): void {
    for (const asset of ASSET_MANIFEST) {
      // 재시작 시에도 같은 키를 새 파일 요청으로 다시 검증합니다.
      if (this.textures.exists(asset.key)) this.textures.remove(asset.key);
      this.load.image(asset.key, asset.path);
    }
  }

  public create(): void {
    this.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, this.recordLoadFailure, this);

    const failedKeys = [...this.failedAssetKeys];
    if (failedKeys.length > 0) {
      this.game.events.emit("assets-failed", failedKeys);
      return;
    }

    this.game.events.emit("assets-ready");
    this.scene.start(GameScene.KEY);
  }

  private readonly recordLoadFailure = (file: Phaser.Loader.File): void => {
    this.failedAssetKeys.add(file.key);
  };
}
