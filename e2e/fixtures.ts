import { test as base, expect, type Page } from "@playwright/test";

/** Every test starts on a fresh device with the welcome guide already seen. */
export const test = base.extend<{ errors: string[] }>({
  errors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && !/Failed to load resource|favicon|ERR_INTERNET_DISCONNECTED|net::|fonts\.(gstatic|googleapis)\.com|downloadable font/i.test(m.text()))
        errors.push(m.text());
    });
    await page.addInitScript((ALL_BADGES) => {
      try {
        localStorage.setItem("ascend.welcome.done.v1", "1");
        // Badge pop-ups are tested on their own (badges.spec.ts); keep them out of the way here.
        if (!sessionStorage.getItem("e2e.badges"))
          localStorage.setItem("ascend.badges.celebrated.v1", JSON.stringify(ALL_BADGES));
      } catch {
        /* ignore */
      }
    }, BADGES);
    await use(errors);
  }, { auto: true }],
});
export { expect };

export const BADGES = ["first_step", "ten_done", "fifty_done", "two_hundred_done", "streak_3", "streak_7", "streak_30", "focus_60", "focus_600", "goal_done", "all_domains"];

export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;

export async function openToday(page: Page) {
  await page.goto("/today");
  await expect(quickAdd(page)).toBeVisible({ timeout: 30_000 });
}

export const quickAdd = (page: Page) => page.getByPlaceholder(/Gym 3x per week/);

export async function addTask(page: Page, title: string) {
  await quickAdd(page).fill(title);
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(taskToggle(page, title)).toBeVisible();
}

/** The round complete/undo button on a task card. */
export const taskToggle = (page: Page, title: string) =>
  page.getByRole("button", { name: new RegExp(`^(Complete|Mark) "${escape(title)}"`) });

export const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "page should not scroll sideways").toBeLessThanOrEqual(1);
}
