import { describe, expect, it } from "vitest";
import { apiSort, listingQuery, parseListingParams } from "./listing-params";

describe("parseListingParams", () => {
  it("defaults to page 1 without filters", () => {
    expect(parseListingParams({})).toEqual({
      page: 1,
      sort: "",
      q: "",
      priceMin: undefined,
      priceMax: undefined,
      hasFilters: false,
    });
  });

  it("reads Vietnamese params and ignores junk", () => {
    const params = parseListingParams({
      trang: "3",
      "sap-xep": "gia-tang",
      q: " can ho ",
      "gia-tu": "1000000000",
      "gia-den": "abc",
    });
    expect(params).toMatchObject({ page: 3, sort: "gia-tang", q: "can ho", priceMin: 1e9, priceMax: undefined, hasFilters: true });
    expect(parseListingParams({ trang: "-2", "sap-xep": "hack" })).toMatchObject({ page: 1, sort: "", hasFilters: false });
    expect(parseListingParams({ trang: "999999" }).page).toBe(500);
  });

  it("pagination alone is not a filter", () => {
    expect(parseListingParams({ trang: "2" }).hasFilters).toBe(false);
  });
});

describe("listingQuery / apiSort", () => {
  it("builds query strings without page 1", () => {
    expect(listingQuery({ page: 1 })).toBe("");
    expect(listingQuery({ page: 2, sort: "moi-nhat" })).toBe("?sap-xep=moi-nhat&trang=2");
    expect(listingQuery({ q: "nhà đẹp" })).toBe("?q=nh%C3%A0+%C4%91%E1%BA%B9p");
  });

  it("maps sorts to the API", () => {
    expect(apiSort("gia-giam")).toBe("-price");
    expect(apiSort("")).toBe("default");
  });
});
