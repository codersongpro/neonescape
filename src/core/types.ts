export interface Vec2 {
  x: number;
  y: number;
}

export interface ActionState {
  move: Vec2;
  dashPressed: boolean;
  pausePressed: boolean;
  upgradeChoice: 0 | 1 | 2 | null;
}

export interface InputSnapshot {
  actions: ActionState;
  lastActiveAt: number;
}

export type UpgradeId =
  | "overcharge"
  | "rapid-fire"
  | "chain-lightning"
  | "piercing-core"
  | "dash-drive"
  | "pickup-field"
  | "shield-generator"
  | "bio-repair";

export interface PlayerCombatStats {
  moveSpeed: number;
  attackIntervalMs: number;
  attackDamage: number;
  attackRange: number;
  dashDurationMs: number;
  pickupRadius: number;
  chainTargets: number;
  projectilePierces: number;
}

export interface PlayerState {
  position: Vec2;
  lastMove: Vec2;
  health: number;
  experience: number;
  level: number;
  attackCooldownMs: number;
  dashCooldownMs: number;
  dashRemainingMs: number;
  invulnerabilityMs: number;
  upgradeStacks: Record<UpgradeId, number>;
  combat: PlayerCombatStats;
}

export type EnemyType = "chaser" | "dasher" | "shooter" | "elite";

export interface EnemyState {
  id: string;
  position: Vec2;
  velocity: Vec2;
  health: number;
  type: EnemyType;
}

export type ProjectileType = "player" | "enemy";

export interface ProjectileState {
  id: string;
  position: Vec2;
  velocity: Vec2;
  health: number;
  type: ProjectileType;
}

export interface PickupState {
  id: string;
  position: Vec2;
  experienceValue: number;
  collected: boolean;
}

export interface ExtractionState {
  isOpen: boolean;
  position: Vec2;
  dwellMs: number;
}

export interface RunState {
  elapsedMs: number;
  status: "running" | "choosing-upgrade" | "paused" | "won" | "lost";
  player: PlayerState;
  enemies: EnemyState[];
  projectiles: ProjectileState[];
  pickups: PickupState[];
  extraction: ExtractionState;
  researchData: number;
  defeatedEnemies: number;
}

export interface RunResult {
  status: "won" | "lost";
  elapsedMs: number;
  defeatedEnemies: number;
  researchData: number;
}

export interface SaveWarningEvent {
  type: "save-warning";
  message: string;
}

export type SessionEvent =
  | { type: "player-hit"; damage: number; health: number }
  | { type: "level-up"; level: number }
  | { type: "upgrade-applied"; upgradeId: UpgradeId }
  | { type: "extraction-opened" }
  | { type: "run-ended"; result: RunResult }
  | SaveWarningEvent;

export interface RandomSource {
  next(): number;
}
