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

export type StarterWeaponId = "basic-laser" | "rapid-gun" | "wave-cannon";

export interface PlayerCombatStats {
  moveSpeed: number;
  attackIntervalMs: number;
  attackDamage: number;
  attackRange: number;
  dashDurationMs: number;
  /** 돌진 사용 후 설정되는 전체 재사용 대기시간입니다. */
  dashCooldownDurationMs: number;
  pickupRadius: number;
  /** 연쇄 공격이 추가로 맞힐 수 있는 적 수입니다. */
  chainTargets: number;
  /** 연쇄 대상에 적용하는 원래 공격력의 비율입니다. */
  chainDamageMultiplier: number;
  projectilePierces: number;
  /** 실드 방어 한 번이 다시 준비되는 간격입니다. */
  shieldRechargeDurationMs: number;
}

export interface PlayerState {
  position: Vec2;
  lastMove: Vec2;
  health: number;
  experience: number;
  level: number;
  attackCooldownMs: number;
  /** 현재 돌진을 다시 사용할 때까지 남은 시간입니다. */
  dashCooldownMs: number;
  dashRemainingMs: number;
  invulnerabilityMs: number;
  /** 다음 실드 방어가 준비될 때까지 남은 시간입니다. */
  shieldCooldownMs: number;
  /** 현재 즉시 사용할 수 있는 실드 방어 횟수입니다. */
  shieldCharges: number;
  /** 재충전으로 보관할 수 있는 최대 실드 방어 횟수입니다. */
  shieldMaxCharges: number;
  upgradeStacks: Record<UpgradeId, number>;
  combat: PlayerCombatStats;
}

export type RegularEnemyType = "chaser" | "dasher" | "shooter" | "elite";
export type EnemyType = RegularEnemyType | "ground-boss" | "flight-boss";
export type EnemyDashPhase = "telegraph" | "dashing" | "recovering";

export interface EnemyState {
  id: string;
  position: Vec2;
  velocity: Vec2;
  health: number;
  maxHealth: number;
  type: EnemyType;
  attackCooldownMs?: number;
  dashCooldownMs?: number;
  dashPhase?: EnemyDashPhase;
  dashPhaseRemainingMs?: number;
  dashDirection?: Vec2;
  flightDirection?: -1 | 1;
}

export type ProjectileType = "player" | "enemy";

export interface ProjectileState {
  id: string;
  position: Vec2;
  velocity: Vec2;
  health: number;
  type: ProjectileType;
  damage: number;
  targetId: string | null;
  remainingPierces: number;
  chainTargets: number;
  chainDamageMultiplier: number;
  hitEnemyIds: string[];
  remainingLifetimeMs: number;
}

export interface PickupState {
  id: string;
  position: Vec2;
  experienceValue: number;
  collected: boolean;
}

export type CombatMode = "ground" | "flight";
export type StagePhase = "survive" | "boss";
export type StageBackgroundKey =
  | "lab-floor"
  | "neon-sky"
  | "rain-alley"
  | "asteroid-field"
  | "robot-factory"
  | "enemy-fleet";

export interface StageState {
  number: number;
  mode: CombatMode;
  phase: StagePhase;
  elapsedMs: number;
  backgroundKey: StageBackgroundKey;
  bossId: string | null;
}

export interface StageDefinition {
  stageNumber: number;
  mode: CombatMode;
  backgroundKey: StageBackgroundKey;
  cycle: number;
}

export interface StageDifficulty {
  enemyHealthMultiplier: number;
  enemyDamageMultiplier: number;
  spawnBudgetMultiplier: number;
  bossHealth: number;
}

export type DeepReadonly<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends readonly (infer Item)[]
    ? readonly DeepReadonly<Item>[]
    : T extends object
      ? { readonly [Key in keyof T]: DeepReadonly<T[Key]> }
      : T;

export interface RunState {
  runElapsedMs: number;
  spawnAccumulatorMs: number;
  nextEnemyId: number;
  nextProjectileId: number;
  nextPickupId: number;
  status: "running" | "choosing-upgrade" | "shopping" | "paused" | "lost";
  stage: StageState;
  upgradeChoices: UpgradeId[];
  player: PlayerState;
  enemies: EnemyState[];
  projectiles: ProjectileState[];
  pickups: PickupState[];
  researchData: number;
  defeatedEnemies: number;
}

export interface RunResult {
  status: "lost";
  stageNumber: number;
  elapsedMs: number;
  defeatedEnemies: number;
  earnedParts: number;
}

export interface SaveWarningEvent {
  type: "save-warning";
  message: string;
}

export type SessionEvent =
  | { type: "player-hit"; damage: number; health: number }
  | { type: "level-up"; level: number }
  | { type: "upgrade-applied"; upgradeId: UpgradeId }
  | { type: "enemy-defeated"; enemyId: string }
  | { type: "stage-started"; stageNumber: number; mode: CombatMode }
  | { type: "boss-spawned"; enemyId: string; mode: CombatMode }
  | { type: "boss-defeated"; enemyId: string; mode: CombatMode }
  | { type: "shop-opened" }
  | { type: "run-ended"; result: RunResult }
  | SaveWarningEvent;

export interface RandomSource {
  next(): number;
}
