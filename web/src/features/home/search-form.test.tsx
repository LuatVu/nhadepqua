import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchForm } from "./search-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const provinces = [
  { code: "01", name: "Hà Nội", fullName: "Thành phố Hà Nội", slug: "ha-noi", imageUrl: null },
  { code: "79", name: "Hồ Chí Minh", fullName: "Thành phố Hồ Chí Minh", slug: "ho-chi-minh", imageUrl: null },
];
const propertyTypes = [{ code: "CHCC", slug: "can-ho-chung-cu", label: "Căn hộ chung cư" }];
const hanoiWards = [
  { code: "00004", name: "Ba Đình", fullName: "Phường Ba Đình", slug: "phuong-ba-dinh" },
  { code: "09877", name: "An Khánh", fullName: "Xã An Khánh", slug: "xa-an-khanh" },
];

const fetchMock = vi.fn();

function respondWith(data: unknown, ok = true) {
  fetchMock.mockResolvedValueOnce({ ok, status: ok ? 200 : 500, json: async () => ({ data }) });
}

describe("SearchForm", () => {
  beforeEach(() => {
    push.mockReset();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("goes to the nationwide sell listing by default, ward disabled", () => {
    render(<SearchForm provinces={provinces} propertyTypes={propertyTypes} />);
    expect(screen.getByLabelText("Phường / xã")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Tìm kiếm" }));
    expect(push).toHaveBeenCalledWith("/mua-ban-nha-dat");
  });

  it("loads the wards of the chosen province and searches at ward level", async () => {
    respondWith(hanoiWards);
    render(<SearchForm provinces={provinces} propertyTypes={propertyTypes} />);
    fireEvent.click(screen.getByRole("radio", { name: "Cho thuê" }));
    fireEvent.change(screen.getByLabelText("Loại nhà đất"), { target: { value: "can-ho-chung-cu" } });
    fireEvent.change(screen.getByLabelText("Tỉnh / thành phố"), { target: { value: "01" } });
    expect(fetchMock).toHaveBeenCalledWith("/api/catalog/provinces/01/wards");

    const ward = screen.getByLabelText("Phường / xã");
    await waitFor(() => expect(ward).toBeEnabled());
    // Sorted by Vietnamese name: An Khánh before Ba Đình
    expect([...ward.querySelectorAll("option")].map((o) => o.textContent)).toEqual([
      "Tất cả phường / xã",
      "Xã An Khánh",
      "Phường Ba Đình",
    ]);
    fireEvent.change(ward, { target: { value: "phuong-ba-dinh" } });
    fireEvent.change(screen.getByLabelText("Từ khoá"), { target: { value: " view hồ " } });
    fireEvent.submit(screen.getByRole("search"));
    expect(push).toHaveBeenCalledWith("/cho-thue-can-ho-chung-cu-ha-noi-phuong-ba-dinh?q=view%20h%E1%BB%93");
  });

  it("clears the ward when the province changes and reuses loaded lists", async () => {
    respondWith(hanoiWards);
    respondWith([{ code: "26734", name: "Bến Nghé", fullName: "Phường Bến Nghé", slug: "phuong-ben-nghe" }]);
    render(<SearchForm provinces={provinces} propertyTypes={propertyTypes} />);
    const province = screen.getByLabelText("Tỉnh / thành phố");
    const ward = screen.getByLabelText("Phường / xã");

    fireEvent.change(province, { target: { value: "01" } });
    await waitFor(() => expect(ward).toBeEnabled());
    fireEvent.change(ward, { target: { value: "phuong-ba-dinh" } });
    fireEvent.change(province, { target: { value: "79" } });
    await waitFor(() => expect(screen.getByRole("option", { name: "Phường Bến Nghé" })).toBeInTheDocument());
    expect(ward).toHaveValue("");
    fireEvent.change(province, { target: { value: "01" } });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole("button", { name: "Tìm kiếm" }));
    expect(push).toHaveBeenCalledWith("/mua-ban-nha-dat-ha-noi");
  });

  it("still searches the province when the ward list fails to load", async () => {
    respondWith(null, false);
    render(<SearchForm provinces={provinces} propertyTypes={propertyTypes} />);
    fireEvent.change(screen.getByLabelText("Tỉnh / thành phố"), { target: { value: "79" } });
    await waitFor(() =>
      expect(screen.getByRole("option", { name: "Không tải được danh sách" })).toBeInTheDocument(),
    );
    expect(screen.getByLabelText("Phường / xã")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Tìm kiếm" }));
    expect(push).toHaveBeenCalledWith("/mua-ban-nha-dat-ho-chi-minh");
  });
});
