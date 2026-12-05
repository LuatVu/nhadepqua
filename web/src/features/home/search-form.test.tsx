import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SearchForm } from "./search-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const provinces = [
  { code: "01", name: "Hà Nội", fullName: "Thành phố Hà Nội", slug: "ha-noi", imageUrl: null },
  { code: "79", name: "Hồ Chí Minh", fullName: "Thành phố Hồ Chí Minh", slug: "ho-chi-minh", imageUrl: null },
];
const propertyTypes = [{ code: "CHCC", slug: "can-ho-chung-cu", label: "Căn hộ chung cư" }];

describe("SearchForm", () => {
  beforeEach(() => push.mockReset());

  it("goes to the nationwide sell listing by default", () => {
    render(<SearchForm provinces={provinces} propertyTypes={propertyTypes} />);
    fireEvent.click(screen.getByRole("button", { name: "Tìm kiếm" }));
    expect(push).toHaveBeenCalledWith("/mua-ban-nha-dat");
  });

  it("builds the flat URL from the choices and keeps the keyword as ?q", () => {
    render(<SearchForm provinces={provinces} propertyTypes={propertyTypes} />);
    fireEvent.click(screen.getByRole("radio", { name: "Cho thuê" }));
    fireEvent.change(screen.getByLabelText("Loại nhà đất"), { target: { value: "can-ho-chung-cu" } });
    fireEvent.change(screen.getByLabelText("Tỉnh / thành phố"), { target: { value: "ha-noi" } });
    fireEvent.change(screen.getByLabelText("Từ khoá"), { target: { value: " view hồ " } });
    fireEvent.submit(screen.getByRole("search"));
    expect(push).toHaveBeenCalledWith("/cho-thue-can-ho-chung-cu-ha-noi?q=view%20h%E1%BB%93");
    expect(screen.getByRole("radio", { name: "Cho thuê" })).toHaveAttribute("aria-checked", "true");
  });
});
