import { describe, expect, it } from "vitest";
import { NAV_ITEMS, isCurrentSection } from "./nav-links";

const item = (label: string) => NAV_ITEMS.find((i) => i.label === label)!;

describe("isCurrentSection", () => {
  it("marks listing roots and their province or type pages", () => {
    expect(isCurrentSection("/moi-gioi", item("Môi giới"))).toBe(true);
    expect(isCurrentSection("/moi-gioi-ha-noi", item("Môi giới"))).toBe(true);
    expect(isCurrentSection("/mua-ban-can-ho-chung-cu-ha-noi", item("Mua bán"))).toBe(true);
    expect(isCurrentSection("/mau-nha-ong", item("Mẫu nhà"))).toBe(true);
    expect(isCurrentSection("/nha-thiet-ke", item("Nhà thiết kế"))).toBe(true);
  });

  it("does not mark other sections or look-alike paths", () => {
    expect(isCurrentSection("/du-an", item("Môi giới"))).toBe(false);
    expect(isCurrentSection("/moi-gioibds", item("Môi giới"))).toBe(false);
    expect(isCurrentSection("/", item("Mua bán"))).toBe(false);
  });

  it("lists every section once, in menu order", () => {
    expect(NAV_ITEMS.map((i) => i.label)).toEqual(["Mua bán", "Cho thuê", "Dự án", "Môi giới", "Doanh nghiệp", "Mẫu nhà", "Nhà thiết kế"]);
  });
});
