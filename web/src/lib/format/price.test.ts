import { describe, expect, it } from "vitest";
import cases from "../../../../docs/conventions/test-cases/price-format.json";
import { formatArea, formatDate, formatPrice, type PriceUnit } from "./price";

describe("formatPrice (shared cases)", () => {
  it.each(cases)("$input -> $expected", ({ input, expected }) => {
    expect(formatPrice(input.price, (input as { unit?: PriceUnit }).unit)).toBe(expected);
  });
});

describe("formatArea / formatDate", () => {
  it("formats area and Vietnam-time dates", () => {
    expect(formatArea(75.5)).toBe("75,5 m²");
    expect(formatDate("2026-12-04T18:30:00Z")).toBe("05/12/2026");
    expect(formatDate(null)).toBe("");
  });
});
