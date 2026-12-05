import { expect, test, type Page } from "@playwright/test";
import { backendUp } from "./backend";

// Wallet, packages and paid post actions on the real UI. No money moves: a new user has
// an empty wallet and five free posts, PayOS is never opened.
test.describe("wallet, packages, paid post actions", () => {
  test.beforeEach(async () => {
    test.skip(!(await backendUp()), "API not running");
  });

  async function signIn(page: Page, next: string) {
    await page.goto(next);
    await expect(page).toHaveURL(/\/dang-nhap\?next=/);
    await page.getByLabel("Email").fill(`pay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@e2e.test`);
    await page.getByLabel("Tên hiển thị").fill("Chị Thanh Toán");
    await page.getByRole("button", { name: "Đăng nhập thử" }).click();
    await expect(page).toHaveURL(new RegExp(`${next}$`));
  }

  test("wallet page shows balances, history and checks the top-up amount", async ({ page }) => {
    await signIn(page, "/vi-tien");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ví tiền");
    await expect(page.getByText("Chưa có giao dịch nào.")).toBeVisible();
    const amount = page.getByRole("textbox", { name: "Số tiền nạp (đ)" });
    await amount.fill("5000");
    await page.getByRole("button", { name: /^Nạp/ }).click();
    await expect(page.getByText("Tối thiểu 10.000đ.")).toBeVisible();
    await page.getByRole("button", { name: "500.000đ" }).click();
    await expect(amount).toHaveValue("500.000");
    await expect(page.getByRole("button", { name: "Nạp 500.000đ" })).toBeVisible();
  });

  test("packages page lists weighted prices", async ({ page }) => {
    await signIn(page, "/goi-dang-tin");
    const diamond = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Vip Kim Cương" }) });
    await expect(diamond.getByText("6 tháng")).toBeVisible();
    await expect(diamond.getByText("10.500.000đ")).toBeVisible();
    await diamond.getByRole("button", { name: "Mua gói" }).click();
    const dialog = page.getByRole("dialog", { name: "Mua Vip Kim Cương" });
    await expect(dialog.getByText("Số dư không đủ.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: /Thanh toán/ })).toBeDisabled();
    await dialog.getByRole("button", { name: "Huỷ" }).click();
    await expect(dialog).toHaveCount(0);
  });

  test("publish at a chosen level, renew with a package post, bump needs money", async ({ page }) => {
    await signIn(page, "/dang-tin");
    await page.getByLabel("Loại nhà đất").selectOption({ label: "Căn hộ chung cư" });
    await page.getByLabel("Tỉnh / thành phố").selectOption({ label: "Hà Nội" });
    await page.getByLabel("Phường / xã").selectOption({ label: "Phường Ba Đình" });
    await page.getByLabel("Tiêu đề").fill("Bán căn hộ 3 phòng ngủ view hồ Tây đẹp");
    await page.getByLabel("Mô tả").fill("Căn hộ góc, ba phòng ngủ, ban công rộng nhìn hồ Tây, sổ hồng chính chủ.");
    await page.getByLabel("Diện tích (m²)").fill("98");
    await page.getByLabel("Số điện thoại").fill("0912 345 678");
    await page.getByRole("button", { name: "Lưu nháp" }).click();
    await expect(page).toHaveURL(/\/quan-ly-tin\?trang-thai=nhap/);

    const row = page.getByRole("listitem").filter({ hasText: "view hồ Tây" });
    await row.getByRole("button", { name: "Đăng tin" }).click();
    let dialog = page.getByRole("dialog", { name: "Đăng tin" });
    // NORMAL is paid by the free package; DIAMOND would cost 200.000đ the user does not have.
    await expect(dialog.getByRole("radio", { name: "Tin thường" })).toBeChecked();
    await expect(dialog.getByText("Dùng 1 lượt của")).toBeVisible();
    await dialog.getByRole("radio", { name: /kim cương/i }).check();
    await expect(dialog.getByText("Số dư không đủ cho lựa chọn này.")).toBeVisible();
    await dialog.getByRole("radio", { name: "Tin thường" }).check();
    await dialog.getByRole("button", { name: "Xác nhận" }).click();
    await expect(dialog).toHaveCount(0);

    await page.getByRole("link", { name: /Đang hiển thị/ }).click();
    const live = page.getByRole("listitem").filter({ hasText: "view hồ Tây" });
    await expect(live.getByText("Đang hiển thị", { exact: true })).toBeVisible();

    await live.getByRole("button", { name: "Gia hạn" }).click();
    dialog = page.getByRole("dialog", { name: "Gia hạn tin" });
    await expect(dialog.getByText("Dùng 1 lượt của")).toBeVisible();
    await dialog.getByRole("button", { name: "Xác nhận" }).click();
    await expect(live.getByText("Gia hạn tin thành công. Đã dùng 1 lượt gói.")).toBeVisible();
    await expect(page.getByText("3/5")).toBeVisible();

    await live.getByRole("button", { name: "Đẩy tin" }).click();
    dialog = page.getByRole("dialog", { name: "Đẩy tin lên đầu" });
    await expect(dialog.getByText("5.000đ", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Thanh toán 5.000đ" })).toBeDisabled();
    await dialog.getByRole("link", { name: "Nạp tiền" }).first().click();
    await expect(page).toHaveURL(/\/vi-tien$/);
  });
});
