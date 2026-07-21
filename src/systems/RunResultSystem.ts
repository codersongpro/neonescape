import type { RunState, SessionEvent } from "../core/types";

export function endRun(state: RunState): SessionEvent[] {
  if (state.status === "lost") return [];

  const event: SessionEvent = {
    type: "run-ended",
    result: {
      status: "lost",
      stageNumber: state.stage.number,
      elapsedMs: state.runElapsedMs,
      defeatedEnemies: state.defeatedEnemies,
    },
  };

  state.status = "lost";
  return [event];
}
