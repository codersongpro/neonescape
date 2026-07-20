import { GAME_CONFIG } from "../core/config";
import type { RunResult, RunState, SessionEvent } from "../core/types";

export const EXTRACTION_RADIUS = 56;
export const EXTRACTION_DWELL_MS = 1_000;
export const MAX_EXTRACTION_DELTA_MS = 60_000;

export function getExtractionBonus(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < GAME_CONFIG.extractionOpenMs) {
    return 0;
  }

  const bonusSteps = Math.floor((elapsedMs - GAME_CONFIG.extractionOpenMs) / 5_000);
  return Math.min(0.5, Math.max(0, bonusSteps * 0.1));
}

export function updateExtraction(state: RunState, deltaMs: number): SessionEvent[] {
  if (
    state.status !== "running" ||
    !Number.isFinite(deltaMs) ||
    deltaMs <= 0 ||
    deltaMs > MAX_EXTRACTION_DELTA_MS
  ) {
    return [];
  }

  const events: SessionEvent[] = [];
  const startElapsedMs = state.elapsedMs;
  const endElapsedMs = startElapsedMs + deltaMs;

  if (!state.extraction.isOpen && endElapsedMs >= GAME_CONFIG.extractionOpenMs) {
    state.extraction.isOpen = true;
    events.push({ type: "extraction-opened" });
  }

  if (!state.extraction.isOpen) {
    return events;
  }

  const activeStartMs = Math.max(startElapsedMs, GAME_CONFIG.extractionOpenMs);
  const activeEndMs = Math.min(endElapsedMs, GAME_CONFIG.runDurationMs);
  const activeDeltaMs = Math.max(0, activeEndMs - activeStartMs);

  if (isInsideExtraction(state)) {
    const remainingDwellMs = Math.max(0, EXTRACTION_DWELL_MS - state.extraction.dwellMs);
    const winElapsedMs = activeStartMs + remainingDwellMs;

    if (activeDeltaMs + 1e-6 >= remainingDwellMs && winElapsedMs < GAME_CONFIG.runDurationMs) {
      state.extraction.dwellMs = EXTRACTION_DWELL_MS;
      return [...events, endRun(state, "won", winElapsedMs)];
    }

    state.extraction.dwellMs += activeDeltaMs;
  } else {
    state.extraction.dwellMs = 0;
  }

  if (endElapsedMs >= GAME_CONFIG.runDurationMs) {
    return [...events, endRun(state, "lost", GAME_CONFIG.runDurationMs)];
  }

  return events;
}

export function calculateResearchReward(result: RunResult): number {
  const rawResearchData = Number.isSafeInteger(result.researchData) && result.researchData >= 0
    ? result.researchData
    : 0;
  const multiplier = result.status === "won" ? 1 + getExtractionBonus(result.elapsedMs) : 0.5;
  const reward = Math.floor(rawResearchData * multiplier);

  return Number.isSafeInteger(reward) && reward >= 0 ? reward : 0;
}

function isInsideExtraction(state: RunState): boolean {
  const xDistance = state.player.position.x - state.extraction.position.x;
  const yDistance = state.player.position.y - state.extraction.position.y;
  return xDistance * xDistance + yDistance * yDistance <= EXTRACTION_RADIUS * EXTRACTION_RADIUS;
}

export function endRun(state: RunState, status: "won" | "lost", elapsedMs: number): SessionEvent {
  state.status = status;
  state.elapsedMs = elapsedMs;

  return {
    type: "run-ended",
    result: {
      status,
      elapsedMs,
      defeatedEnemies: state.defeatedEnemies,
      researchData: state.researchData,
    },
  };
}
