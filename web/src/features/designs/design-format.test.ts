import { describe, expect, it } from "vitest";
import { designSpecs, formatBytes, formatCost, formatLot, lotLabel } from "./design-format";

describe("design formats", () => {
  it("formats lot sizes", () => {
    expect(formatLot(5, 20)).toBe("5 × 20 m");
    expect(formatLot(5.5, 18.25)).toBe("5,5 × 18,25 m");
    expect(formatLot(null, 20)).toBeNull();
    expect(lotLabel("10x20")).toBe("10 × 20 m");
  });

  it("formats estimated costs", () => {
    expect(formatCost(null, null)).toBeNull();
    expect(formatCost(2_100_000_000, null)).toBe("≈ 2,1 tỷ");
    expect(formatCost(1_900_000_000, 2_300_000_000)).toBe("1,9 – 2,3 tỷ");
    expect(formatCost(850_000_000, 1_200_000_000)).toBe("850 triệu – 1,2 tỷ");
  });

  it("joins the main facts", () => {
    expect(designSpecs({ lotWidthM: 5, lotLengthM: 20, floors: 3, bedrooms: 4 })).toBe("5 × 20 m · 3 tầng · 4 phòng ngủ");
    expect(designSpecs({ lotWidthM: null, lotLengthM: null, floors: 1, bedrooms: null })).toBe("1 tầng");
  });

  it("formats file sizes", () => {
    expect(formatBytes(8.2 * 1024 * 1024)).toBe("8,2 MB");
    expect(formatBytes(300 * 1024)).toBe("300 KB");
  });
});
