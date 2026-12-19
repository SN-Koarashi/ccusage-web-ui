"use client";

import { useSyncExternalStore } from "react";

/**
 * The current time, rounded down to `stepMs` and updated every step. The
 * snapshot only changes once per step, and is 0 on the server and during
 * hydration (callers render times only after data has loaded anyway).
 */
export function useNow(stepMs = 30_000): number {
  return useSyncExternalStore(
    (onChange) => {
      const id = setInterval(onChange, stepMs);
      return () => clearInterval(id);
    },
    () => Math.floor(Date.now() / stepMs) * stepMs,
    () => 0,
  );
}
