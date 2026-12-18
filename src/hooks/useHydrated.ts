import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** False during server render and hydration, true after: gate browser-only reads on it. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}
