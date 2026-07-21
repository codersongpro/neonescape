import { GAME_CONFIG } from "../core/config";
import type { DeepReadonly, EnemyState, RunState } from "../core/types";

export interface BossHudViewModel {
  name: string;
  health: string;
  ratio: number;
}

export interface HudViewModel {
  health: string;
  experience: string;
  level: string;
  stage: string;
  objective: string;
  defeated: string;
  boss?: BossHudViewModel;
}

export function buildHudViewModel(state: DeepReadonly<RunState>): HudViewModel {
  const boss = findBoss(state);

  return {
    health: `${Math.max(0, Math.ceil(state.player.health))} / ${GAME_CONFIG.maxHealth}`,
    experience: String(state.player.experience),
    level: String(state.player.level),
    stage: `스테이지 ${state.stage.number}`,
    objective:
      state.stage.phase === "survive"
        ? formatTime(GAME_CONFIG.stageDurationMs - state.stage.elapsedMs)
        : "보스 격파",
    defeated: String(state.defeatedEnemies),
    ...(boss === undefined ? {} : { boss: buildBossModel(boss) }),
  };
}

function findBoss(state: DeepReadonly<RunState>): DeepReadonly<EnemyState> | undefined {
  if (state.stage.phase !== "boss" || state.stage.bossId === null) return undefined;

  return state.enemies.find((enemy) => enemy.id === state.stage.bossId);
}

function buildBossModel(boss: DeepReadonly<EnemyState>): BossHudViewModel {
  const maxHealth = Math.max(0, boss.maxHealth);
  const health = Math.max(0, boss.health);

  return {
    name: boss.type === "flight-boss" ? "비행 보스" : "지상 보스",
    health: `${Math.ceil(health)} / ${Math.ceil(maxHealth)}`,
    ratio: maxHealth === 0 ? 0 : Math.min(1, health / maxHealth),
  };
}

function formatTime(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1_000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
