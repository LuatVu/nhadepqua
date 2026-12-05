import { expect, test } from "@playwright/test";
import { backendUp } from "./backend";

// Status codes and indexing rules of flat URLs (docs/conventions/seo.md).
test.describe("flat URL routing", () => {
  test.beforeEach(async () => {
    test.skip(!(await backendUp()), "API not running");
  });

  test("listing page is indexable with canonical and breadcrumbs", async ({ request }) => {
    const response = await request.get("/mua-ban-nha-dat");
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain("<title>Mua bán nhà đất toàn quốc | Nhà Đẹp Quá</title>");
    expect(html).toMatch(/<link rel="canonical" href="[^"]+\/mua-ban-nha-dat"/);
    expect(html).not.toContain('name="robots"');
    expect(html).toContain('"@type":"BreadcrumbList"');
  });

  test("filtered listing is noindex with canonical to the plain listing", async ({ request }) => {
    const html = await (await request.get("/mua-ban-nha-dat?sap-xep=moi-nhat")).text();
    expect(html).toContain('<meta name="robots" content="noindex, follow"');
    expect(html).toMatch(/<link rel="canonical" href="[^"]+\/mua-ban-nha-dat"/);
  });

  test("unknown, removed and old URLs get the right status", async ({ request }) => {
    expect((await request.get("/khong-co-trang-nay")).status()).toBe(404);
    expect((await request.get("/abc-pr999999999")).status()).toBe(404);
    const notFound = await request.get("/khong-co-trang-nay");
    expect(await notFound.text()).toContain("Không tìm thấy trang");
    const gone = await request.get("/ban-nha-cu-1712345678901");
    expect(gone.status()).toBe(410);
    expect(await gone.text()).toContain("Nội dung này không còn");
    const old = await request.get("/mua-ban-nha-dat/ha-noi", { maxRedirects: 0 });
    expect(old.status()).toBe(301);
    expect(old.headers().location).toMatch(/\/mua-ban-nha-dat-ha-noi$/);
  });

  test("post detail opens from a listing card", async ({ page, request }) => {
    await page.goto("/mua-ban-nha-dat");
    const first = page.locator("main article a").first();
    const href = (await first.getAttribute("href"))!;
    expect(href).toMatch(/-pr\d+$/);
    await first.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // Structured data and canonical are in the server HTML that crawlers read.
    const html = await (await request.get(href)).text();
    expect(html).toContain('"@type":"RealEstateListing"');
    expect(html).toContain(`${href}"`);
  });

  test("province listing links down to wards that have posts", async ({ request }) => {
    const html = await (await request.get("/mua-ban-nha-dat-ha-noi")).text();
    expect(html).toContain("Theo phường / xã");
    expect(html).toMatch(/href="\/mua-ban-nha-dat-ha-noi-(phuong|xa)-[a-z0-9-]+"/);
  });

  test("sitemap index lists listing and post sitemaps", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain("/sitemaps/listings.xml");
    expect(xml).toContain("/sitemaps/posts-0.xml");
  });
});
