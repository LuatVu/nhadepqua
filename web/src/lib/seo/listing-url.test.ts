import { describe, expect, it } from "vitest";
import { listingPath } from "./listing-url";

describe("listingPath", () => {
  it("builds flat listing URLs in fixed order", () => {
    expect(listingPath({ tx: "SELL" })).toBe("/mua-ban-nha-dat");
    expect(listingPath({ tx: "RENT", typeSlug: "can-ho-chung-cu" })).toBe("/cho-thue-can-ho-chung-cu");
    expect(listingPath({ tx: "SELL", provinceSlug: "ha-noi" })).toBe("/mua-ban-nha-dat-ha-noi");
    expect(
      listingPath({ tx: "SELL", typeSlug: "nha-rieng", provinceSlug: "ha-noi", wardSlug: "phuong-ba-dinh" }),
    ).toBe("/mua-ban-nha-rieng-ha-noi-phuong-ba-dinh");
  });

  it("ignores a ward without a province", () => {
    expect(listingPath({ tx: "SELL", wardSlug: "phuong-ba-dinh" })).toBe("/mua-ban-nha-dat");
  });
});
