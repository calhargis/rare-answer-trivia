import { useSyncExternalStore } from "react";

/** Below this much visible height, the on-screen keyboard is taken to be open. */
const SHORT = 500;

function subscribe(onChange: () => void) {
  const vv = window.visualViewport;
  vv?.addEventListener("resize", onChange);
  return () => vv?.removeEventListener("resize", onChange);
}

/** True while the visible part of the page is short (keyboard open). */
export function useKeyboardOpen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => (window.visualViewport?.height ?? window.innerHeight) < SHORT,
    () => false,
  );
}
