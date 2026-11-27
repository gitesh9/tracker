import { test, expect, addTask, openToday, taskToggle } from "./fixtures";

test("the First Step badge pops up once and never again", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("e2e.badges", "1");
  });
  await page.goto("/");
  await page.evaluate(() => localStorage.removeItem("ascend.badges.celebrated.v1"));
  await openToday(page);
  // Starter tasks are not "earned" — no badge yet.
  await expect(page.getByText("First Step")).toHaveCount(0);
  await addTask(page, "Badge task");
  await taskToggle(page, "Badge task").click();
  await expect(page.getByText("First Step")).toBeVisible();
  await page.getByRole("button", { name: "Keep climbing" }).click();
  await expect(page.getByText("First Step")).toHaveCount(0);
  await page.waitForTimeout(1500);
  await expect(page.getByText("First Step")).toHaveCount(0);
  await page.reload();
  await expect(taskToggle(page, "Badge task")).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await expect(page.getByText("First Step")).toHaveCount(0);
});
