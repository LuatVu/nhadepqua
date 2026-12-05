import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RESERVED_PREFIXES, STATIC_SEGMENTS } from "./routes";

const appDir = join(__dirname, "..", "app");

describe("route table", () => {
  it("lists every top-level static route folder", () => {
    const folders = readdirSync(appDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !/^[[(_@]/.test(d.name))
      .map((d) => d.name);
    for (const folder of folders) {
      expect(STATIC_SEGMENTS, `add "${folder}" to STATIC_SEGMENTS`).toContain(folder);
    }
  });

  it("no static route uses a reserved SEO prefix", () => {
    for (const segment of STATIC_SEGMENTS) {
      for (const prefix of RESERVED_PREFIXES) {
        expect(segment.startsWith(prefix), `${segment} starts with ${prefix}`).toBe(false);
      }
    }
  });
});
