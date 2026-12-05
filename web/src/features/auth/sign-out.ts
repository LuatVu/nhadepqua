"use client";

import { hardNavigate } from "./hard-navigate";
import { notifySessionChanged } from "./use-signed-in-user";

/** Ends the session (this device, or every device) and returns to the home page. */
export async function signOut(everywhere = false): Promise<void> {
  await fetch(`/api/auth/${everywhere ? "logout-all" : "logout"}`, { method: "POST" }).catch(() => undefined);
  notifySessionChanged();
  hardNavigate("/");
}
