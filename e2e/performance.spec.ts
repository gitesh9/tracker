import { test, expect, openToday, addTask, taskToggle } from "./fixtures";

/**
 * Budgets are realistic for a phone-class device. The preview dev server is unbundled
 * and slower, so it gets a looser multiplier than the live site.
 */
const live = !!process.env["E2E_BASE_URL"];
const k = Number(process.env["PERF_FACTOR"] ?? (live ? 1 : 4));

test.describe("speed", () => {
  test("home page first paint and load", async ({ page }) => {
    await page.goto("/");
    const t = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
      const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
      return { dcl: nav.domContentLoadedEventEnd, fcp };
    });
    console.log(`home: DCL ${Math.round(t.dcl)}ms FCP ${Math.round(t.fcp)}ms`);
    expect(t.dcl).toBeLessThan(2500 * k);
    if (t.fcp) expect(t.fcp).toBeLessThan(2500 * k);
  });

  test("app opens Today quickly", async ({ page }) => {
    const t0 = Date.now();
    await openToday(page);
    const ms = Date.now() - t0;
    console.log(`today ready: ${ms}ms`);
    // The preview loads the local database without bundling, so it gets extra room.
    expect(ms).toBeLessThan(live ? 5000 : 20000);
  });

  test("switching pages is fast after first load", async ({ page }) => {
    await openToday(page);
    await page.goto("/insights");
    await expect(page.locator("h1").first()).toBeVisible({ timeout: 30_000 });
    await openToday(page);
    const times: number[] = [];
    for (const to of ["/goals", "/settings", "/today"]) {
      const t0 = Date.now();
      await page.evaluate((p) => {
        const a = document.querySelector(`a[href="${p}"]`) as HTMLAnchorElement | null;
        a?.click();
      }, to);
      await page.waitForURL(`**${to}`);
      await expect(page.locator("h1").first()).toBeVisible();
      times.push(Date.now() - t0);
    }
    console.log(`page switches: ${times.join(", ")}ms`);
    for (const ms of times) expect(ms).toBeLessThan(1500 * k);
  });

  test("ticking a task responds instantly", async ({ page }) => {
    await openToday(page);
    await addTask(page, "Speed check");
    const t0 = Date.now();
    await taskToggle(page, "Speed check").click();
    await expect(page.getByRole("button", { name: 'Mark "Speed check" as uncompleted' })).toBeVisible();
    const ms = Date.now() - t0;
    console.log(`complete: ${ms}ms`);
    expect(ms).toBeLessThan(500 * k);
  });

  test("layout stays steady while loading (low layout shift)", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "layout-shift API is Chromium-only");
    await page.goto("/");
    await page.waitForTimeout(2000);
    const cls = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let sum = 0;
          new PerformanceObserver((l) => {
            for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[])
              if (!e.hadRecentInput) sum += e.value;
          }).observe({ type: "layout-shift", buffered: true });
          setTimeout(() => resolve(sum), 300);
        }),
    );
    console.log(`CLS: ${cls.toFixed(3)}`);
    expect(cls).toBeLessThan(0.1);
  });
});
