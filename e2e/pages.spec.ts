import { test, expect, noHorizontalScroll } from "./fixtures";

const PAGES = ["/", "/today", "/goals", "/focus", "/insights", "/calendar", "/tree", "/team", "/achieved", "/settings", "/auth"];

test.describe("every page", () => {
  for (const path of PAGES) {
    test(`${path} loads, has a title and fits the screen`, async ({ page, errors }) => {
      const res = await page.goto(path);
      expect(res?.status() ?? 200).toBeLessThan(400);
      await expect(page.locator("h1").first()).toBeVisible({ timeout: 30_000 });
      await expect(page).toHaveTitle(/Ascend/);
      await page.waitForTimeout(500);
      await noHorizontalScroll(page);
      expect(errors).toEqual([]);
    });
  }

  test("each page has its own title and description", async ({ page }) => {
    test.setTimeout(180_000);
    const seen = new Map<string, string>();
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.locator("h1").first()).toBeVisible({ timeout: 30_000 });
      const title = await page.title();
      const desc = await page.locator('meta[name="description"]').last().getAttribute("content");
      expect(desc?.length ?? 0).toBeGreaterThan(20);
      expect(seen.has(title), `${path} reuses title of ${seen.get(title)}`).toBe(false);
      seen.set(title, path);
    }
  });

  test("unknown address shows a friendly not-found page", async ({ page }) => {
    await page.goto("/this-page-does-not-exist");
    await expect(page.getByText(/not found|doesn't exist|404/i).first()).toBeVisible();
  });
});
