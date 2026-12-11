export type Resolution =
  | { kind: "listing" | "post" | "design-listing" | "design" | "designer" | "designer-listing" | "landing-listing" | "landing" }
  | { kind: "redirect"; location: string; statusCode: number }
  | { kind: "gone" | "not_found" };

/**
 * Small in-memory TTL cache for path resolutions in proxy.ts, so each crawler hit
 * does not call the backend. Bounded: oldest entries are dropped first.
 */
export class ResolveCache {
  private readonly entries = new Map<string, { value: Resolution; expires: number }>();

  constructor(
    private readonly ttlMs = 60_000,
    private readonly maxEntries = 5_000,
    private readonly now: () => number = Date.now,
  ) {}

  clear(): void {
    this.entries.clear();
  }

  async get(path: string, load: (path: string) => Promise<Resolution>): Promise<Resolution> {
    const hit = this.entries.get(path);
    if (hit && hit.expires > this.now()) return hit.value;
    const value = await load(path);
    this.entries.delete(path);
    this.entries.set(path, { value, expires: this.now() + this.ttlMs });
    if (this.entries.size > this.maxEntries) {
      this.entries.delete(this.entries.keys().next().value!);
    }
    return value;
  }
}

/**
 * The one cache of this server process. Kept on globalThis so route handlers can clear
 * it after a user changes a post (proxy.ts and route handlers are separate bundles).
 * Other instances behind a load balancer catch up within the TTL (60 s).
 */
export function sharedResolveCache(): ResolveCache {
  const holder = globalThis as { __ndqResolveCache?: ResolveCache };
  holder.__ndqResolveCache ??= new ResolveCache();
  return holder.__ndqResolveCache;
}
