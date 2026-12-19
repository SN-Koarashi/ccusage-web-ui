"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * False during server rendering and during hydration, true afterwards.
 * useSyncExternalStore uses the server snapshot for the hydration pass, so
 * the first client render always matches the server HTML.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
