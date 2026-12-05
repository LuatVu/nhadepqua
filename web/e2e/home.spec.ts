import { expect, test } from "@playwright/test";

// SEO smoke checks for the home page (docs/conventions/seo.md): content is in the
// server-rendered HTML, document language is Vietnamese, and a title is set.
test("home page is server-rendered in Vietnamese", async ({ request }) => {
  const response = await request.get("/");
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toContain('<html lang="vi"');
  expect(html).toContain("Mua bán, cho thuê nhà đất trên toàn quốc");
});

test("home page shows the heading and logo", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Nhà Đẹp Quá/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Mua bán, cho thuê nhà đất trên toàn quốc",
  );
  await expect(page.getByRole("img", { name: "Nhà Đẹp Quá" })).toBeVisible();
});

test("page has no horizontal scroll", async ({ page }) => {
  await page.goto("/");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
