import { test, expect, addTask, openToday, taskToggle } from "./fixtures";

test("adding and completing tasks works with no connection", async ({ page, context }) => {
  await openToday(page);
  await context.setOffline(true);
  await addTask(page, "Offline task");
  await taskToggle(page, "Offline task").click();
  await expect(page.getByRole("button", { name: 'Mark "Offline task" as uncompleted' })).toBeVisible();
  await context.setOffline(false);
});

test("switching pages while offline keeps working", async ({ page, context }) => {
  await openToday(page);
  await page.goto("/insights");
  await expect(page.locator("h1").first()).toBeVisible({ timeout: 30_000 });
  await openToday(page);
  await context.setOffline(true);
  for (const name of ["Insights", "Today"]) {
    await page.evaluate((n) => {
      const a = [...document.querySelectorAll("a")].find((x) => x.textContent?.trim().startsWith(n));
      a?.click();
    }, name);
    await expect(page.locator("h1").first()).toBeVisible();
  }
  await context.setOffline(false);
});
