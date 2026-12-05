import { describe, expect, it } from "vitest";
import { isSameOrigin } from "./same-origin";

describe("isSameOrigin", () => {
  it("accepts our own origin, also behind a proxy", () => {
    expect(isSameOrigin(new Headers({ origin: "http://localhost:3000", host: "localhost:3000" }))).toBe(true);
    expect(
      isSameOrigin(new Headers({ origin: "https://nhadepqua.com.vn", host: "web:3000", "x-forwarded-host": "nhadepqua.com.vn" })),
    ).toBe(true);
    expect(isSameOrigin(new Headers({ "sec-fetch-site": "same-origin", host: "localhost:3000" }))).toBe(true);
  });

  it("refuses other sites and requests without origin information", () => {
    expect(isSameOrigin(new Headers({ origin: "https://evil.example", host: "localhost:3000" }))).toBe(false);
    expect(isSameOrigin(new Headers({ origin: "null", host: "localhost:3000" }))).toBe(false);
    expect(isSameOrigin(new Headers({ host: "localhost:3000" }))).toBe(false);
  });
});
