import { describe, expect, it } from "vitest";
import { afterSignIn, isSiteEntry, isStaff } from "./staff";

describe("staff landing page", () => {
  it("knows staff roles", () => {
    expect(isStaff(["ADMIN"])).toBe(true);
    expect(isStaff(["DESIGNER", "MODERATOR"])).toBe(true);
    expect(isStaff(["DESIGNER"])).toBe(false);
    expect(isStaff([])).toBe(false);
  });

  it("sends staff to /admin after sign-in unless a page asked to come back", () => {
    expect(afterSignIn("/", ["ADMIN"])).toBe("/admin");
    expect(afterSignIn("/", ["MODERATOR"])).toBe("/admin");
    expect(afterSignIn("/", ["DESIGNER"])).toBe("/");
    expect(afterSignIn("/dang-tin", ["ADMIN"])).toBe("/dang-tin");
  });

  it("tells opening the site from moving inside it", () => {
    expect(isSiteEntry(new Headers({ "sec-fetch-site": "none" }))).toBe(true);
    expect(isSiteEntry(new Headers({ "sec-fetch-site": "cross-site" }))).toBe(true);
    expect(isSiteEntry(new Headers({ "sec-fetch-site": "same-origin" }))).toBe(false);
    expect(isSiteEntry(new Headers({ "sec-fetch-site": "none", rsc: "1" }))).toBe(false);
    // Without Fetch Metadata: the Referer decides, also behind a proxy.
    expect(isSiteEntry(new Headers({ host: "localhost:3000" }))).toBe(true);
    expect(isSiteEntry(new Headers({ host: "localhost:3000", referer: "http://localhost:3000/mua-ban" }))).toBe(false);
    expect(
      isSiteEntry(new Headers({ host: "web:3000", "x-forwarded-host": "nhadepqua.com.vn", referer: "https://nhadepqua.com.vn/" })),
    ).toBe(false);
    expect(isSiteEntry(new Headers({ host: "localhost:3000", referer: "https://www.google.com/" }))).toBe(true);
  });
});
