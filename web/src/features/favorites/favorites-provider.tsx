"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { bff } from "@/lib/api/bff";
import { useSignedInUser } from "../auth/use-signed-in-user";

interface FavoritesState {
  /** null until loaded (or signed out) */
  ids: Set<number> | null;
  toggle(publicId: number): Promise<"saved" | "removed" | "signin" | "error">;
}

const FavoritesContext = createContext<FavoritesState>({ ids: null, toggle: async () => "signin" });

/**
 * Public IDs of the user's saved posts, loaded once per page view when signed in, so
 * cards on cached public pages can show their heart without a request each.
 */
export function FavoritesProvider({ children }: { children: ReactNode }) {
  const user = useSignedInUser();
  // Kept with the user it belongs to: after sign-out (or another sign-in) it no longer applies.
  const [loaded, setLoaded] = useState<{ user: string; ids: Set<number> } | null>(null);
  const ids = user && loaded?.user === user ? loaded.ids : null;
  const setIds = useCallback(
    (update: (current: Set<number> | null) => Set<number>) =>
      setLoaded((state) => (user ? { user, ids: update(state?.user === user ? state.ids : null) } : state)),
    [user],
  );

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    bff
      .GET("/api/v1/me/favorites/ids")
      .then((result) => {
        if (!cancelled && result.data) setLoaded({ user, ids: new Set(result.data.data) });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user]);

  const toggle = useCallback(
    async (publicId: number) => {
      if (!user) return "signin" as const;
      const saved = ids?.has(publicId) ?? false;
      const path = { params: { path: { publicId } } };
      const result = saved
        ? await bff.DELETE("/api/v1/me/favorites/{publicId}", path).catch(() => null)
        : await bff.PUT("/api/v1/me/favorites/{publicId}", path).catch(() => null);
      if (!result) return "error" as const;
      if (result.response.status === 401) return "signin" as const;
      if (!result.response.ok) return "error" as const;
      setIds((current) => {
        const next = new Set(current ?? []);
        if (saved) next.delete(publicId);
        else next.add(publicId);
        return next;
      });
      return saved ? ("removed" as const) : ("saved" as const);
    },
    [ids, user, setIds],
  );

  const value = useMemo(() => ({ ids, toggle }), [ids, toggle]);
  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites(): FavoritesState {
  return useContext(FavoritesContext);
}
