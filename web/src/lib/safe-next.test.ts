import { describe, expect, it } from "vitest";
import { safeNextPath } from "./safe-next";

describe("safeNextPath", () => {
  it("keeps paths of this site", () => {
    expect(safeNextPath("/quan-ly-tin?trang-thai=DRAFT")).toBe("/quan-ly-tin?trang-thai=DRAFT");
    expect(safeNextPath(["/dang-tin"])).toBe("/dang-tin");
  });

  it("refuses other sites, loops and empty values", () => {
    for (const value of ["https://evil.example", "//evil.example", "/\\evil.example", "/dang-nhap?next=/x", "/api/bff/me", "", undefined, null]) {
      expect(safeNextPath(value)).toBe("/");
    }
  });
});
