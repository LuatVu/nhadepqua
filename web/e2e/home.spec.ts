import { expect, test } from "@playwright/test";
import { backendUp } from "./backend";

// SEO smoke checks for the home page (docs/conventions/seo.md): content is in the
// server-rendered HTML, document language is Vietnamese, and a title is set.
test("home page is server-rendered in Vietnamese", async ({ request }) => {
  const response = await request.get("/");
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toContain('<html lang="vi"');
  expect(html).toContain("Mua bán, cho thuê nhà đất trên toàn quốc");
  expect(html).toContain('"@type":"WebSite"');
});

test("home page shows the heading and logo", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Nhà Đẹp Quá/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Mua bán, cho thuê nhà đất trên toàn quốc",
  );
  await expect(page.getByRole("img", { name: "Nhà Đẹp Quá" }).first()).toBeVisible();
});

test("page has no horizontal scroll", async ({ page }) => {
  await page.goto("/");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test.describe("with backend data", () => {
  test.beforeEach(async () => {
    test.skip(!(await backendUp()), "API not running");
  });

  test("hero slideshow and search lead to a flat listing URL", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: /Dừng chạy ảnh nền/ })).toBeVisible();
    await page.getByRole("radio", { name: "Cho thuê" }).click();
    await page.getByLabel("Tỉnh / thành phố").selectOption({ label: "Hà Nội" });
    await page.getByRole("button", { name: "Tìm kiếm" }).click();
    await expect(page).toHaveURL(/\/cho-thue-nha-dat-ha-noi$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cho thuê nhà đất tại Hà Nội");
  });

  test("search down to a ward", async ({ page }) => {
    await page.goto("/");
    const ward = page.getByLabel("Phường / xã");
    await expect(ward).toBeDisabled();
    await page.getByLabel("Tỉnh / thành phố").selectOption({ label: "Hà Nội" });
    await expect(ward).toBeEnabled();
    await ward.selectOption({ label: "Phường Ba Đình" });
    await page.getByRole("button", { name: "Tìm kiếm" }).click();
    await expect(page).toHaveURL(/\/mua-ban-nha-dat-ha-noi-phuong-ba-dinh$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Mua bán nhà đất tại Phường Ba Đình, Hà Nội",
    );
  });
});
