import Phaser from "phaser";
import { GAME_CONFIG } from "../../core/config";
import type { GameSession } from "../../core/GameSession";
import type { InputRouter } from "../../input/InputRouter";
import type {
  ActionState,
  CombatMode,
  DeepReadonly,
  EnemyState,
  PickupState,
  ProjectileState,
  RunState,
  SessionEvent,
  StageBackgroundKey,
} from "../../core/types";

const IDLE_ACTIONS: ActionState = {
  move: { x: 0, y: 0 },
  dashPressed: false,
  pausePressed: false,
  upgradeChoice: null,
};

const BACKGROUND_TEXTURE_KEYS: Readonly<Record<StageBackgroundKey, string>> = {
  "lab-floor": "stage-lab-floor",
  "neon-sky": "stage-neon-sky",
  "rain-alley": "stage-rain-alley",
  "asteroid-field": "stage-asteroid-field",
  "robot-factory": "stage-robot-factory",
  "enemy-fleet": "stage-enemy-fleet",
};

const ENEMY_TEXTURE_KEYS_BY_MODE: Readonly<
  Record<CombatMode, Readonly<Record<EnemyState["type"], string>>>
> = {
  ground: {
    chaser: "enemy-chaser",
    dasher: "enemy-dasher",
    shooter: "enemy-shooter",
    elite: "enemy-elite",
    "ground-boss": "enemy-ground-boss",
    "flight-boss": "enemy-flight-boss",
  },
  flight: {
    chaser: "enemy-flight-chaser",
    dasher: "enemy-flight-dasher",
    shooter: "enemy-flight-shooter",
    elite: "enemy-flight-elite",
    "ground-boss": "enemy-ground-boss",
    "flight-boss": "enemy-flight-boss",
  },
};

const WORLD_DEPTH = {
  floor: 0,
  pickups: 20,
  projectiles: 30,
  enemies: 40,
  player: 50,
} as const;

export class GameScene extends Phaser.Scene {
  public static readonly KEY = "game";

  private background?: Phaser.GameObjects.TileSprite;
  private playerSprite?: Phaser.GameObjects.Sprite;
  private enemySprites = new Map<string, Phaser.GameObjects.Sprite>();
  private projectileSprites = new Map<string, Phaser.GameObjects.Sprite>();
  private pickupSprites = new Map<string, Phaser.GameObjects.Sprite>();
  private playerLayer?: Phaser.GameObjects.Container;
  private enemyLayer?: Phaser.GameObjects.Container;
  private projectileLayer?: Phaser.GameObjects.Container;
  private pickupLayer?: Phaser.GameObjects.Container;

  public constructor(
    private readonly session: GameSession,
    private readonly inputRouter?: InputRouter,
    private readonly onSessionEvents?: (events: readonly SessionEvent[]) => void,
  ) {
    super(GameScene.KEY);
  }

  public init(): void {
    this.background = undefined;
    this.playerSprite = undefined;
    this.enemySprites.clear();
    this.projectileSprites.clear();
    this.pickupSprites.clear();
    this.playerLayer = undefined;
    this.enemyLayer = undefined;
    this.projectileLayer = undefined;
    this.pickupLayer = undefined;
  }

  public create(): void {
    this.cameras.main.setBounds(0, 0, GAME_CONFIG.logicalWidth, GAME_CONFIG.logicalHeight);
    this.cameras.main.setViewport(0, 0, GAME_CONFIG.logicalWidth, GAME_CONFIG.logicalHeight);
    this.cameras.main.setScroll(0, 0);
    this.cameras.main.setZoom(1);

    const initialState = this.session.getState();
    this.background = this.add
      .tileSprite(
        0,
        0,
        GAME_CONFIG.logicalWidth,
        GAME_CONFIG.logicalHeight,
        BACKGROUND_TEXTURE_KEYS[initialState.stage.backgroundKey],
      )
      .setOrigin(0)
      .setDepth(WORLD_DEPTH.floor);

    this.pickupLayer = this.add.container(0, 0).setDepth(WORLD_DEPTH.pickups);
    this.projectileLayer = this.add.container(0, 0).setDepth(WORLD_DEPTH.projectiles);
    this.enemyLayer = this.add.container(0, 0).setDepth(WORLD_DEPTH.enemies);
    this.playerLayer = this.add.container(0, 0).setDepth(WORLD_DEPTH.player);

    this.createGeneratedTextures();
    this.render(initialState);
  }

  public update(_time: number, delta: number): void {
    const events = this.session.step(delta, this.inputRouter?.read() ?? IDLE_ACTIONS);
    if (events.length > 0) this.onSessionEvents?.(events);
    this.render(this.session.getState(), delta);
  }

  private render(state: DeepReadonly<RunState>, delta = 0): void {
    this.syncBackground(state, delta);
    this.syncPlayer(state);
    this.syncEnemies(state.enemies, state.stage.mode);
    this.syncProjectiles(state.projectiles);
    this.syncPickups(state.pickups);
  }

  private syncBackground(state: DeepReadonly<RunState>, delta: number): void {
    const background = this.background;
    if (background === undefined) return;

    background.setTexture(BACKGROUND_TEXTURE_KEYS[state.stage.backgroundKey]);
    background.setTint(this.getCycleTint(state.stage.number));
    if (state.stage.mode === "flight") {
      background.tilePositionY -= delta * this.getBackgroundScrollSpeed();
    }
  }

  private getCycleTint(stageNumber: number): number {
    const cycle = Math.floor((stageNumber - 1) / 6);
    const intensity = Math.min(0.25, cycle * 0.04);
    const green = Math.round(255 + (71 - 255) * intensity);
    const blue = Math.round(255 + (111 - 255) * intensity);
    return (0xff << 16) | (green << 8) | blue;
  }

  private getBackgroundScrollSpeed(): number {
    return typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0.03
      : 0.08;
  }

  private syncPlayer(state: DeepReadonly<RunState>): void {
    if (this.playerSprite === undefined) {
      this.playerSprite = this.add.sprite(0, 0, "player-agent").setDisplaySize(64, 64);
      this.playerLayer?.add(this.playerSprite);
    }

    const { lastMove, position } = state.player;
    const isFlight = state.stage.mode === "flight";
    this.playerSprite
      .setTexture(isFlight ? "ship-hull-tier-0" : "player-agent")
      .setDisplaySize(isFlight ? 80 : 64, isFlight ? 80 : 64)
      .setPosition(position.x, position.y)
      .setVisible(true);
    if (lastMove.x !== 0 || lastMove.y !== 0) {
      this.playerSprite.setRotation(Phaser.Math.Angle.Between(0, 0, lastMove.x, lastMove.y));
    }
  }

  private syncEnemies(
    enemies: readonly DeepReadonly<EnemyState>[],
    mode: CombatMode,
  ): void {
    const visibleIds = new Set<string>();

    for (const enemy of enemies) {
      visibleIds.add(enemy.id);
      let sprite = this.enemySprites.get(enemy.id);
      const textureKey = ENEMY_TEXTURE_KEYS_BY_MODE[mode][enemy.type];
      if (sprite === undefined) {
        sprite = this.add.sprite(0, 0, textureKey);
        this.enemyLayer?.add(sprite);
        this.enemySprites.set(enemy.id, sprite);
      }

      const size = enemy.type === "elite" ? 76 : 56;
      sprite
        .setTexture(textureKey)
        .setDisplaySize(size, size)
        .setPosition(enemy.position.x, enemy.position.y)
        .setRotation(Phaser.Math.Angle.Between(0, 0, enemy.velocity.x, enemy.velocity.y))
        .setVisible(true);
    }

    this.destroyMissingSprites(this.enemySprites, visibleIds);
  }

  private syncProjectiles(projectiles: readonly DeepReadonly<ProjectileState>[]): void {
    const visibleIds = new Set<string>();

    for (const projectile of projectiles) {
      visibleIds.add(projectile.id);
      let sprite = this.projectileSprites.get(projectile.id);
      if (sprite === undefined) {
        sprite = this.add.sprite(0, 0, this.getProjectileTextureKey(projectile));
        this.projectileLayer?.add(sprite);
        this.projectileSprites.set(projectile.id, sprite);
      }

      sprite
        .setTexture(this.getProjectileTextureKey(projectile))
        .setPosition(projectile.position.x, projectile.position.y)
        .setRotation(Phaser.Math.Angle.Between(0, 0, projectile.velocity.x, projectile.velocity.y))
        .setVisible(true);
    }

    this.destroyMissingSprites(this.projectileSprites, visibleIds);
  }

  private syncPickups(pickups: readonly DeepReadonly<PickupState>[]): void {
    const visibleIds = new Set<string>();

    for (const pickup of pickups) {
      if (pickup.collected) continue;

      visibleIds.add(pickup.id);
      let sprite = this.pickupSprites.get(pickup.id);
      if (sprite === undefined) {
        sprite = this.add.sprite(0, 0, "energy-pickup");
        this.pickupLayer?.add(sprite);
        this.pickupSprites.set(pickup.id, sprite);
      }

      sprite.setPosition(pickup.position.x, pickup.position.y).setVisible(true);
    }

    this.destroyMissingSprites(this.pickupSprites, visibleIds);
  }

  private destroyMissingSprites(
    sprites: Map<string, Phaser.GameObjects.Sprite>,
    visibleIds: ReadonlySet<string>,
  ): void {
    for (const [id, sprite] of sprites) {
      if (visibleIds.has(id)) continue;
      sprite.destroy();
      sprites.delete(id);
    }
  }

  private getProjectileTextureKey(projectile: DeepReadonly<ProjectileState>): string {
    return projectile.type === "player" ? "player-projectile" : "enemy-projectile";
  }

  private createGeneratedTextures(): void {
    this.createCircleTexture("player-projectile", 12, 0x60f5ff);
    this.createCircleTexture("enemy-projectile", 12, 0xff476f);

    if (!this.textures.exists("energy-pickup")) {
      const graphics = this.add.graphics();
      graphics.fillStyle(0x9aff4f, 1);
      graphics.fillPoints([
        new Phaser.Geom.Point(10, 0),
        new Phaser.Geom.Point(20, 10),
        new Phaser.Geom.Point(10, 20),
        new Phaser.Geom.Point(0, 10),
      ]);
      graphics.generateTexture("energy-pickup", 20, 20);
      graphics.destroy();
    }
  }

  private createCircleTexture(key: string, diameter: number, color: number): void {
    if (this.textures.exists(key)) return;

    const graphics = this.add.graphics();
    graphics.fillStyle(color, 1);
    graphics.fillCircle(diameter / 2, diameter / 2, diameter / 2);
    graphics.generateTexture(key, diameter, diameter);
    graphics.destroy();
  }
}
