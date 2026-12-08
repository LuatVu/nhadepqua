import { describe, expect, it } from "vitest";
import { initialDesignValues, millionsToVnd, parseDecimal, toDesignBody } from "./design-form-values";

describe("design form values", () => {
  it("parses decimals with a comma or a dot", () => {
    expect(parseDecimal("5,5")).toBe(5.5);
    expect(parseDecimal(" 20 ")).toBe(20);
    expect(parseDecimal("")).toBeNull();
  });

  it("sends costs as whole VND", () => {
    expect(millionsToVnd("2100")).toBe(2_100_000_000);
    expect(millionsToVnd("")).toBeNull();
  });

  it("builds the request body and round-trips a saved design", () => {
    const values = { ...initialDesignValues(null, "TOWNHOUSE"), title: " Nhà ống 3 tầng ", description: "Mô tả", floors: "3", lotWidthM: "5", lotLengthM: "20", estCostMinMillion: "1900" };
    const body = toDesignBody(values, null);
    expect(body).toMatchObject({ title: "Nhà ống 3 tầng", houseType: "TOWNHOUSE", style: null, floors: 3, lotWidthM: 5, estCostMin: 1_900_000_000, estCostMax: null });
    const back = initialDesignValues({ ...body, estCostMin: 1_900_000_000 } as never, "X");
    expect(back.estCostMinMillion).toBe("1900");
    expect(back.houseType).toBe("TOWNHOUSE");
  });
});
