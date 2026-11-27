import { test, expect, addTask, openToday, quickAdd, taskToggle } from "./fixtures";

test.describe("tasks on Today", () => {
  test.beforeEach(async ({ page }) => openToday(page));

  test("add button stays disabled for empty or blank input", async ({ page }) => {
    const add = page.getByRole("button", { name: "Add task" });
    await expect(add).toBeDisabled();
    await quickAdd(page).fill("    ");
    await expect(add).toBeDisabled();
  });

  test("adding a task puts it in On deck and clears the box", async ({ page }) => {
    await addTask(page, "Write cover letter");
    await expect(quickAdd(page)).toHaveValue("");
    const onDeck = page.locator("section", { has: page.getByText("On deck", { exact: true }) });
    await expect(onDeck.getByRole("button", { name: 'Complete "Write cover letter"' })).toBeVisible();
  });

  test("Enter key adds a task", async ({ page }) => {
    await quickAdd(page).fill("Stretch 10 min");
    await quickAdd(page).press("Enter");
    await expect(taskToggle(page, "Stretch")).toBeVisible();
  });

  test("completing moves it to Done, undo moves it back", async ({ page }) => {
    await addTask(page, "Call the bank");
    await taskToggle(page, "Call the bank").click();
    await expect(page.getByRole("button", { name: 'Mark "Call the bank" as uncompleted' })).toBeVisible();
    await expect(page.getByText(/\d+ complete/)).toBeVisible();
    await page.getByRole("button", { name: 'Mark "Call the bank" as uncompleted' }).click();
    await expect(page.getByRole("button", { name: 'Complete "Call the bank"' })).toBeVisible();
  });

  test("rapid clicking never loses the task and ends in the right state", async ({ page }) => {
    await addTask(page, "Rapid toggle");
    for (let i = 0; i < 9; i++) await taskToggle(page, "Rapid toggle").first().click({ timeout: 5000 });
    // Odd number of clicks → done
    await expect(page.getByRole("button", { name: 'Mark "Rapid toggle" as uncompleted' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: 'Mark "Rapid toggle" as uncompleted' })).toBeVisible({ timeout: 30_000 });
  });

  test("tasks survive a reload", async ({ page }) => {
    await addTask(page, "Persist me");
    await page.waitForTimeout(Number(process.env["PERSIST_WAIT"] ?? 800));
    await page.reload();
    await expect(taskToggle(page, "Persist me")).toBeVisible({ timeout: 30_000 });
  });

  test("odd input is shown as plain text (emoji, other scripts, markup)", async ({ page }) => {
    const weird = `<img src=x onerror=alert(1)> नमस्ते 🚀`;
    let dialog = false;
    page.on("dialog", () => (dialog = true));
    await addTask(page, weird);
    expect(dialog).toBe(false);
    await expect(page.getByText("नमस्ते 🚀", { exact: false }).first()).toBeVisible();
  });

  test("a very long title wraps without breaking the layout", async ({ page }) => {
    const long = "Practise " + "consistently ".repeat(25);
    await addTask(page, long.trim());
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("many tasks stay usable", async ({ page }) => {
    for (let i = 1; i <= 12; i++) {
      await quickAdd(page).fill(`Bulk task ${i}`);
      await quickAdd(page).press("Enter");
    }
    for (const i of [1, 6, 12]) await expect(taskToggle(page, `Bulk task ${i}`)).toBeVisible();
    const t0 = Date.now();
    await taskToggle(page, "Bulk task 7").click();
    await expect(page.getByRole("button", { name: 'Mark "Bulk task 7" as uncompleted' })).toBeVisible();
    expect(Date.now() - t0).toBeLessThan(process.env["E2E_BASE_URL"] ? 1000 : 4000);
  });

  test("editing a task saves a new title and time @new", async ({ page }) => {
    await addTask(page, "Edit me");
    await page.getByRole("button", { name: 'Edit task "Edit me"' }).click();
    const title = page.locator("#edit-task-title");
    await title.fill("Edited task");
    await page.locator("#edit-task-time").fill("14:30");
    await page.getByRole("button", { name: /^save/i }).click();
    await expect(taskToggle(page, "Edited task")).toBeVisible();
    await page.getByRole("button", { name: 'Edit task "Edited task"' }).click();
    await expect(page.locator("#edit-task-time")).toHaveValue("14:30");
  });
});
