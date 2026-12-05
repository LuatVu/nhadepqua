import { expect, test, type Page } from "@playwright/test";
import { backendUp } from "./backend";

// Signed-in flows on the real UI, with the development sign-in of the API
// (DEV_LOGIN_ENABLED=true in backend/.env). No images: R2 is not needed.
test.describe("signed-in user", () => {
  test.beforeEach(async () => {
    test.skip(!(await backendUp()), "API not running");
  });

  async function signIn(page: Page, next = "/quan-ly-tin") {
    await page.goto(next);
    await expect(page).toHaveURL(/\/dang-nhap\?next=/);
    const email = `ui-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@e2e.test`;
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Tên hiển thị").fill("Anh Kiểm Thử");
    await page.getByRole("button", { name: "Đăng nhập thử" }).click();
    await expect(page).toHaveURL(new RegExp(`${next}$`));
  }

  test("protected pages send to sign-in and come back", async ({ page }) => {
    await signIn(page, "/tai-khoan");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tài khoản");
    // getByRole skips the hidden sign-in page that Next keeps for back navigation.
    await expect(page.getByRole("textbox", { name: /Tên hiển thị/ })).toHaveValue("Anh Kiểm Thử");
    // The header shows the user instead of "Đăng nhập".
    await expect(page.getByRole("banner").getByText("Anh Kiểm Thử")).toBeVisible();
    await expect(page.getByRole("banner").getByRole("link", { name: "Đăng nhập" })).toHaveCount(0);
  });

  test("posts, publishes with the free quota, hides and deletes", async ({ page }) => {
    await signIn(page, "/dang-tin");
    await expect(page.getByText("Còn 5 lượt đăng tin thường miễn phí")).toBeVisible();

    // Server validation shows next to the fields.
    await page.getByRole("button", { name: "Đăng tin", exact: true }).click();
    await expect(page.getByText("Vui lòng kiểm tra lại các ô được đánh dấu.")).toBeVisible();

    await page.getByRole("radio", { name: "Cho thuê" }).check();
    await page.getByLabel("Loại nhà đất").selectOption({ label: "Căn hộ chung cư" });
    await page.getByLabel("Tỉnh / thành phố").selectOption({ label: "Hà Nội" });
    await page.getByLabel("Phường / xã").selectOption({ label: "Phường Ba Đình" });
    await page.getByLabel("Tiêu đề").fill("Cho thuê căn hộ 2 phòng ngủ gần hồ Trúc Bạch");
    await page.getByLabel("Mô tả").fill("Căn hộ tầng cao, nội thất đầy đủ, gần hồ, chỗ để xe rộng, vào ở ngay.");
    await page.getByLabel(/Giá thuê mỗi tháng/).fill("15000000");
    await expect(page.getByText("= 15 triệu/tháng")).toBeVisible();
    await page.getByLabel("Diện tích (m²)").fill("75");
    await page.getByLabel("Số điện thoại").fill("0912 345 678");
    await page.getByRole("button", { name: "Đăng tin", exact: true }).click();

    await expect(page).toHaveURL(/\/quan-ly-tin\?trang-thai=dang-hien-thi/);
    await expect(page.getByText("Đã đăng tin.")).toBeVisible();
    await expect(page.getByText("4/5")).toBeVisible();
    const row = page.getByRole("listitem").filter({ hasText: "Cho thuê căn hộ 2 phòng ngủ gần hồ Trúc Bạch" });
    await expect(row.getByText("Đang hiển thị")).toBeVisible();

    // The public page exists.
    const href = await row.getByRole("link", { name: /Cho thuê căn hộ/ }).getAttribute("href");
    expect((await page.request.get(href!)).status()).toBe(200);

    await row.getByRole("button", { name: "Ẩn" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: "Trúc Bạch" })).toHaveCount(0);
    await page.getByRole("link", { name: /Đã ẩn \(1\)/ }).click();
    const hidden = page.getByRole("listitem").filter({ hasText: "Trúc Bạch" });
    await expect(hidden.getByText("Đã ẩn", { exact: true })).toBeVisible();

    page.once("dialog", (dialog) => void dialog.accept());
    await hidden.getByRole("button", { name: "Xoá" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: "Trúc Bạch" })).toHaveCount(0);
    expect((await page.request.get(href!)).status()).toBe(410);
  });

  test("saves a post from a listing and finds it in saved posts", async ({ page }) => {
    await signIn(page, "/tin-da-luu");
    await expect(page.getByText("Bạn chưa lưu tin nào.")).toBeVisible();
    await page.goto("/mua-ban-nha-dat");
    const first = page.locator("main article").first();
    const title = (await first.getByRole("heading").textContent())!;
    await first.getByRole("button", { name: "Lưu tin" }).click();
    await expect(first.getByRole("button", { name: "Bỏ lưu tin" })).toBeVisible();
    await page.goto("/tin-da-luu");
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  });

  test("signed-out heart asks to sign in", async ({ page }) => {
    await page.goto("/mua-ban-nha-dat");
    await page.locator("main article").first().getByRole("button", { name: "Lưu tin" }).click();
    await expect(page).toHaveURL(/\/dang-nhap\?next=%2Fmua-ban-nha-dat/);
  });

  test("signs out and deletes the account", async ({ page }) => {
    await signIn(page, "/tai-khoan");
    await page.getByRole("button", { name: "Xoá tài khoản" }).click();
    await page.getByRole("button", { name: "Tôi hiểu, xoá tài khoản" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("banner").getByRole("link", { name: "Đăng nhập" })).toBeVisible();
    await page.goto("/tai-khoan");
    await expect(page).toHaveURL(/\/dang-nhap/);
  });
});
