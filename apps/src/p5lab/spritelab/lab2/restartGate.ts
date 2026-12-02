// Spaces out a scene's restarts, so the scene is seen running between them.
// A restart asked for too soon after the last one waits until the quiet
// time is up.

export const RESTART_QUIET_MS = 1000;

export interface RestartGate {
  /** True to restart now; false when the restart waits. */
  request(now: number): boolean;
  /** True when the quiet time is up for a waiting restart, which then stops waiting. */
  due(now: number): boolean;
  restarted(now: number): void;
  /** The quiet time carries on across runs, because every restart begins a run. */
  newRun(): void;
}

export function createRestartGate(quietMs = RESTART_QUIET_MS): RestartGate {
  let lastRestartAt: number | null = null;
  let waiting = false;
  const quiet = (now: number) =>
    lastRestartAt !== null && now - lastRestartAt < quietMs;
  return {
    request(now) {
      waiting = quiet(now);
      return !waiting;
    },
    due(now) {
      if (!waiting || quiet(now)) {
        return false;
      }
      waiting = false;
      return true;
    },
    restarted(now) {
      lastRestartAt = now;
      waiting = false;
    },
    newRun() {
      waiting = false;
    },
  };
}
