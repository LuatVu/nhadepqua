import { describe, expect, it } from "vitest";
import { designQuery, parseDesignParams } from "./design-listing-params";

describe("design listing params", () => {
  it("reads valid filters and ignores the rest", () => {
    const params = parseDesignParams({ tang: "3", dat: "5x20", "phong-ngu": "abc", "chi-phi": "-1", trang: "2" });
    expect(params).toMatchObject({ floors: 3, lot: "5x20", bedrooms: undefined, costMax: undefined, page: 2, hasFilters: true });
  });

  it("treats the plain page as unfiltered", () => {
    expect(parseDesignParams({ trang: "3" }).hasFilters).toBe(false);
    expect(parseDesignParams({ "sap-xep": "xem-nhieu" }).hasFilters).toBe(true);
  });

  it("refuses odd lot values", () => {
    expect(parseDesignParams({ dat: "5x20; drop" }).lot).toBeUndefined();
  });

  it("round-trips through the query string", () => {
    const query = designQuery({ floors: 3, lot: "5x20", sort: "xem-nhieu", page: 2 });
    expect(query).toBe("?tang=3&dat=5x20&sap-xep=xem-nhieu&trang=2");
    const back = parseDesignParams(Object.fromEntries(new URLSearchParams(query.slice(1))));
    expect(back).toMatchObject({ floors: 3, lot: "5x20", sort: "xem-nhieu", page: 2 });
    expect(designQuery({ sort: "moi-nhat", page: 1 })).toBe("");
  });
});
