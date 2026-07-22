import type { RunState, SessionEvent } from "../core/types";

export function endRun(state: RunState): SessionEvent[] {
  if (state.status === "lost") return [];

  const event: SessionEvent = {
    type: "run-ended",
    result: {
      status: "lost",
      stageNumber: state.stage.number,
      elapsedMs: normalizeElapsedMs(state.runElapsedMs),
      defeatedEnemies: state.defeatedEnemies,
      earnedParts: normalizeReward(state.researchData),
    },
  };

  state.status = "lost";
  return [event];
}

function normalizeElapsedMs(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  return Math.min(Math.floor(elapsedMs), Number.MAX_SAFE_INTEGER);
}

function normalizeReward(reward: number): number {
  if (!Number.isFinite(reward) || reward <= 0) return 0;
  return Math.min(Math.floor(reward), Number.MAX_SAFE_INTEGER);
}
