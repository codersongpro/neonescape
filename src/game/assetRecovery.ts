export interface SceneStarter {
  start(sceneKey: string): unknown;
}

export function retryAssetLoading(sceneStarter: SceneStarter): void {
  sceneStarter.start("boot");
}
