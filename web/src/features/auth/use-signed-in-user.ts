"use client";

import { useSyncExternalStore } from "react";

const HINT = "ndq_user";
const listeners = new Set<() => void>();

function read(): string | null {
  const match = document.cookie.split("; ").find((part) => part.startsWith(`${HINT}=`));
  if (!match) return null;
  try {
    return decodeURIComponent(match.slice(HINT.length + 1)) || "Tài khoản";
  } catch {
    return "Tài khoản";
  }
}

/** Call after sign-in or sign-out so every component reads the cookie again. */
export function notifySessionChanged(): void {
  for (const listener of listeners) listener();
}

/**
 * Display name of the signed-in user from the non-secret hint cookie, null when signed
 * out. Always null during server rendering, so public pages stay cacheable.
 */
export function useSignedInUser(): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      window.addEventListener("focus", listener);
      return () => {
        listeners.delete(listener);
        window.removeEventListener("focus", listener);
      };
    },
    read,
    () => null,
  );
}
