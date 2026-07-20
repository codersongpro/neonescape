export interface InputCapabilities {
  coarsePointer: boolean;
  maxTouchPoints: number;
}

export function isPortrait(width: number, height: number): boolean {
  return height > width;
}

export function shouldUseTouchControls(capabilities: InputCapabilities): boolean {
  return capabilities.coarsePointer || capabilities.maxTouchPoints > 0;
}
