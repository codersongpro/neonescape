export type GameConfig = Readonly<{
  logicalWidth: number;
  logicalHeight: number;
  runDurationMs: number;
  extractionOpenMs: number;
  maxHealth: number;
  moveSpeed: number;
  attackIntervalMs: number;
  attackDamage: number;
  attackRange: number;
  dashDurationMs: number;
  dashCooldownMs: number;
  hitInvulnerabilityMs: number;
}>;

export const GAME_CONFIG: GameConfig = {
  logicalWidth: 1280,
  logicalHeight: 720,
  runDurationMs: 240_000,
  extractionOpenMs: 210_000,
  maxHealth: 100,
  moveSpeed: 220,
  attackIntervalMs: 650,
  attackDamage: 10,
  attackRange: 360,
  dashDurationMs: 140,
  dashCooldownMs: 3_000,
  hitInvulnerabilityMs: 600,
};
