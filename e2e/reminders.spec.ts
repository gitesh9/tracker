import { test, expect, addTask, openToday } from "./fixtures";

const card = (page: import("@playwright/test").Page) => page.locator("section", { has: page.getByText("Due task & habit reminders") });

test.describe("due task & habit reminders @new", () => {
  test("settings card shows and changes are remembered after reload", async ({ page }) => {
    await page.goto("/settings");
    const c = card(page);
    await expect(c).toBeVisible({ timeout: 30_000 });
    await c.getByLabel("Habits (repeating)").click();
    await c.locator("#due-lead").selectOption("30");
    await c.getByLabel("Morning list time").fill("07:45");
    await page.reload();
    await expect(card(page).getByLabel("Habits (repeating)")).toHaveAttribute("aria-checked", "false");
    await expect(card(page).locator("#due-lead")).toHaveValue("30");
    await expect(card(page).getByLabel("Morning list time")).toHaveValue("07:45");
  });

  test("turning reminders off disables the other controls", async ({ page }) => {
    await page.goto("/settings");
    const c = card(page);
    await c.getByRole("switch", { name: "Toggle due reminders" }).click();
    await expect(c.getByLabel("One-off tasks")).toBeDisabled();
    await expect(c.locator("#due-lead")).toBeDisabled();
  });

  test("turning off the evening nudge disables its time", async ({ page }) => {
    await page.goto("/settings");
    const c = card(page);
    await c.getByRole("switch", { name: "Toggle evening nudge" }).click();
    await expect(c.getByLabel("Evening nudge time")).toBeDisabled();
  });

  test("morning list pops up at the chosen time with what's due", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-11-26T08:59:30") });
    await openToday(page);
    await addTask(page, "Submit report");
    await page.clock.fastForward("01:00");
    // Starter tasks count too, so the exact number varies.
    await expect(page.getByText(/^\d+ things? due today$/)).toBeVisible({ timeout: 20_000 });
  });

  test("nothing pops up during quiet hours", async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem("ascend.due-reminders.v1", JSON.stringify({ morningTime: "23:00", quietHours: true })),
    );
    await page.clock.install({ time: new Date("2026-11-26T22:59:30") });
    await openToday(page);
    await addTask(page, "Late task");
    await page.clock.fastForward("01:00");
    await page.waitForTimeout(1500);
    await expect(page.getByText(/things? due today/)).toHaveCount(0);
  });

  test("a task with a set time reminds 10 minutes before", async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem("ascend.due-reminders.v1", JSON.stringify({ morningTime: null, eveningTime: null, leadMinutes: 10 })),
    );
    await page.clock.install({ time: new Date("2026-11-26T14:00:00") });
    await openToday(page);
    await addTask(page, "Doctor call");
    await page.getByRole("button", { name: 'Edit task "Doctor call"' }).click();
    await page.locator("#edit-task-time").fill("14:30");
    await page.getByRole("button", { name: /^save/i }).click();
    await page.clock.fastForward("20:30");
    await expect(page.getByText("In 10 min: Doctor call")).toBeVisible({ timeout: 20_000 });
  });

  test("corrupted saved settings don't break the page", async ({ page, errors }) => {
    await page.addInitScript(() => localStorage.setItem("ascend.due-reminders.v1", "{not json"));
    await page.goto("/settings");
    await expect(card(page)).toBeVisible({ timeout: 30_000 });
    expect(errors).toEqual([]);
  });
});
