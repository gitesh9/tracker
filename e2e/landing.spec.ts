import { test, expect, isPhone, openToday } from "./fixtures";

test.describe("home page & navigation", () => {
  test("hero and main button lead into the app", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toBeVisible();
    await page.getByRole("link", { name: /open ascend|get started|start/i }).first().click();
    await expect(page).toHaveURL(/\/today|\/auth/);
  });

  test("sample data can be loaded and cleared", async ({ page }) => {
    await page.goto("/");
    const btn = page.getByRole("button", { name: /Try with sample data/ });
    await expect(btn).toBeEnabled({ timeout: 30_000 });
    await page.waitForLoadState("networkidle").catch(() => {});
    await btn.click();
    await expect(page).toHaveURL(/\/today/, { timeout: 30_000 });
    await expect(page.getByRole("button", { name: /^Complete "/ }).first()).toBeVisible({ timeout: 30_000 });
    await page.goto("/");
    await page.getByRole("button", { name: /Clear sample data/ }).click();
    await expect(page.getByRole("button", { name: /Try with sample data/ })).toBeVisible({ timeout: 30_000 });
  });

  test("navigation works on this screen size", async ({ page }) => {
    await openToday(page);
    if (isPhone(page)) {
      await page.getByRole("button", { name: "More sections" }).click();
      await page.getByRole("link", { name: /Settings/ }).last().click();
    } else {
      await page.getByRole("link", { name: /^Settings/ }).first().click();
    }
    await expect(page).toHaveURL(/\/settings/);
    await page.goBack();
    await expect(page).toHaveURL(/\/today/);
  });

  test("tap targets on phones are at least 40px", async ({ page }) => {
    test.skip(!isPhone(page), "phones only");
    await openToday(page);
    const small = await page.locator("nav a, nav button").evaluateAll((els) =>
      els.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 40 || r.width < 40); }).length,
    );
    expect(small).toBe(0);
  });

  test("all buttons have readable names", async ({ page }) => {
    await openToday(page);
    const unnamed = await page.locator("button:visible").evaluateAll((els) =>
      els.filter((e) => !(e.getAttribute("aria-label") || e.textContent?.trim() || e.getAttribute("title"))).length,
    );
    expect(unnamed).toBe(0);
  });

  test("keyboard can reach the add box", async ({ page, browserName }) => {
    test.skip(isPhone(page) || browserName === "webkit", "keyboard on desktop");
    await openToday(page);
    let reached = false;
    for (let i = 0; i < 40 && !reached; i++) {
      await page.keyboard.press("Tab");
      reached = await page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.placeholder?.startsWith("Gym") ?? false);
    }
    expect(reached).toBe(true);
  });
});
