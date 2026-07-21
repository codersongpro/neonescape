import Phaser from "phaser";
import { GAME_CONFIG } from "../../core/config";
import type { GameSession } from "../../core/GameSession";
import type { InputRouter } from "../../input/InputRouter";
import type {
  ActionState,
  DeepReadonly,
  EnemyState,
  PickupState,
  ProjectileState,
  RunState,
  SessionEvent,
} from "../../core/types";

const IDLE_ACTIONS: ActionState = {
  move: { x: 0, y: 0 },
  dashPressed: false,
  pausePressed: false,
  upgradeChoice: null,
};

const ENEMY_TEXTURE_KEYS: Readonly<Record<EnemyState["type"], string>> = {
  chaser: "enemy-chaser",
  dasher: "enemy-dasher",
  shooter: "enemy-shooter",
  elite: "enemy-elite",
  "ground-boss": "enemy-elite",
  "flight-boss": "enemy-elite",
};

const WORLD_DEPTH = {
  floor: 0,
  extraction: 10,
  pickups: 20,
  projectiles: 30,
  enemies: 40,
  player: 50,
} as const;

export class GameScene extends Phaser.Scene {
  public static readonly KEY = "game";

  private playerSprite?: Phaser.GameObjects.Sprite;
  private extractionSprite?: Phaser.GameObjects.Sprite;
  private enemySprites = new Map<string, Phaser.GameObjects.Sprite>();
  private projectileSprites = new Map<string, Phaser.GameObjects.Sprite>();
  private pickupSprites = new Map<string, Phaser.GameObjects.Sprite>();
  private playerLayer?: Phaser.GameObjects.Container;
  private enemyLayer?: Phaser.GameObjects.Container;
  private projectileLayer?: Phaser.GameObjects.Container;
  private pickupLayer?: Phaser.GameObjects.Container;
  private extractionLayer?: Phaser.GameObjects.Container;

  public constructor(
    private readonly session: GameSession,
    private readonly inputRouter?: InputRouter,
    private readonly onSessionEvents?: (events: readonly SessionEvent[]) => void,
  ) {
    super(GameScene.KEY);
  }

  public init(): void {
    this.playerSprite = undefined;
    this.extractionSprite = undefined;
    this.enemySprites.clear();
    this.projectileSprites.clear();
    this.pickupSprites.clear();
    this.playerLayer = undefined;
    this.enemyLayer = undefined;
    this.projectileLayer = undefined;
    this.pickupLayer = undefined;
    this.extractionLayer = undefined;
  }

  public create(): void {
    this.cameras.main.setBounds(0, 0, GAME_CONFIG.logicalWidth, GAME_CONFIG.logicalHeight);
    this.cameras.main.setViewport(0, 0, GAME_CONFIG.logicalWidth, GAME_CONFIG.logicalHeight);
    this.cameras.main.setScroll(0, 0);
    this.cameras.main.setZoom(1);

    this.add
      .tileSprite(0, 0, GAME_CONFIG.logicalWidth, GAME_CONFIG.logicalHeight, "facility-floor")
      .setOrigin(0)
      .setDepth(WORLD_DEPTH.floor);

    this.extractionLayer = this.add.container(0, 0).setDepth(WORLD_DEPTH.extraction);
    this.pickupLayer = this.add.container(0, 0).setDepth(WORLD_DEPTH.pickups);
    this.projectileLayer = this.add.container(0, 0).setDepth(WORLD_DEPTH.projectiles);
    this.enemyLayer = this.add.container(0, 0).setDepth(WORLD_DEPTH.enemies);
    this.playerLayer = this.add.container(0, 0).setDepth(WORLD_DEPTH.player);

    this.createGeneratedTextures();
    this.render(this.session.getState());
  }

  public update(_time: number, delta: number): void {
    const events = this.session.step(delta, this.inputRouter?.read() ?? IDLE_ACTIONS);
    if (events.length > 0) this.onSessionEvents?.(events);
    this.render(this.session.getState());
  }

  private render(state: DeepReadonly<RunState>): void {
    this.syncPlayer(state);
    this.syncEnemies(state.enemies);
    this.syncProjectiles(state.projectiles);
    this.syncPickups(state.pickups);
    this.syncExtraction(state);
  }

  private syncPlayer(state: DeepReadonly<RunState>): void {
    if (this.playerSprite === undefined) {
      this.playerSprite = this.add.sprite(0, 0, "player-agent").setDisplaySize(64, 64);
      this.playerLayer?.add(this.playerSprite);
    }

    const { lastMove, position } = state.player;
    this.playerSprite.setPosition(position.x, position.y).setVisible(true);
    if (lastMove.x !== 0 || lastMove.y !== 0) {
      this.playerSprite.setRotation(Phaser.Math.Angle.Between(0, 0, lastMove.x, lastMove.y));
    }
  }

  private syncEnemies(enemies: readonly DeepReadonly<EnemyState>[]): void {
    const visibleIds = new Set<string>();

    for (const enemy of enemies) {
      visibleIds.add(enemy.id);
      let sprite = this.enemySprites.get(enemy.id);
      if (sprite === undefined) {
        sprite = this.add.sprite(0, 0, ENEMY_TEXTURE_KEYS[enemy.type]);
        this.enemyLayer?.add(sprite);
        this.enemySprites.set(enemy.id, sprite);
      }

      const size = enemy.type === "elite" ? 76 : 56;
      sprite
        .setTexture(ENEMY_TEXTURE_KEYS[enemy.type])
        .setDisplaySize(size, size)
        .setPosition(enemy.position.x, enemy.position.y)
        .setRotation(Phaser.Math.Angle.Between(0, 0, enemy.velocity.x, enemy.velocity.y))
        .setVisible(true);
    }

    this.hideMissingSprites(this.enemySprites, visibleIds);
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

    this.hideMissingSprites(this.projectileSprites, visibleIds);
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

    this.hideMissingSprites(this.pickupSprites, visibleIds);
  }

  private syncExtraction(state: DeepReadonly<RunState>): void {
    if (this.extractionSprite === undefined) {
      this.extractionSprite = this.add.sprite(0, 0, "extraction-gate").setDisplaySize(96, 96);
      this.extractionLayer?.add(this.extractionSprite);
    }

    this.extractionSprite
      .setPosition(state.extraction.position.x, state.extraction.position.y)
      .setVisible(state.extraction.isOpen);
  }

  private hideMissingSprites(
    sprites: ReadonlyMap<string, Phaser.GameObjects.Sprite>,
    visibleIds: ReadonlySet<string>,
  ): void {
    for (const [id, sprite] of sprites) {
      if (!visibleIds.has(id)) sprite.setVisible(false);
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
