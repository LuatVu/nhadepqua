import { describe, expect, it, vi } from "vitest";
import { ResolveCache } from "./resolve-cache";

describe("ResolveCache", () => {
  it("reuses results until they expire", async () => {
    let now = 0;
    const cache = new ResolveCache(1000, 10, () => now);
    const load = vi.fn(async () => ({ kind: "listing" as const }));
    await cache.get("/a", load);
    await cache.get("/a", load);
    expect(load).toHaveBeenCalledTimes(1);
    now = 1001;
    await cache.get("/a", load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("drops the oldest entry when full", async () => {
    const cache = new ResolveCache(60_000, 2);
    const load = vi.fn(async () => ({ kind: "gone" as const }));
    await cache.get("/1", load);
    await cache.get("/2", load);
    await cache.get("/3", load);
    await cache.get("/1", load);
    expect(load).toHaveBeenCalledTimes(4);
  });

  it("does not cache failures", async () => {
    const cache = new ResolveCache();
    await expect(cache.get("/x", async () => Promise.reject(new Error("down")))).rejects.toThrow();
    const load = vi.fn(async () => ({ kind: "not_found" as const }));
    await cache.get("/x", load);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
