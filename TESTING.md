# Testing Ascend

Two kinds of automatic checks:

| Kind | Where | Run with | Checks |
|---|---|---|---|
| Logic tests | `src/test/*.test.ts` | `bun run test` | Schedules, saving, sync merge, squads, reminders, growth tree, server routes |
| Browser tests | `e2e/*.spec.ts` | `bun run e2e` | Real pages on 6 devices: pages, tasks, reminders, badges, offline, speed, layout |

## Devices covered (`playwright.config.ts`)
desktop Chrome (1280px), desktop Firefox, iPad, Pixel 7 (Android), iPhone 14 (Safari engine), iPhone SE at 320px.

## Running
```bash
bun run test                                   # logic tests (seconds)
bun run e2e                                    # every device against the preview (localhost:8080)
bunx playwright test --project=phone-iphone    # one device
bunx playwright test e2e/tasks.spec.ts         # one file
bunx playwright test -g "rapid clicking"       # one test by name
E2E_BASE_URL=https://tracker-1524.ai.studio bun run e2e:live --grep-invert @new   # live site
bunx playwright show-report /tmp/playwright-report   # open the HTML report
```
Tests tagged `@new` cover features not yet published; drop `--grep-invert @new` after you publish.
Speed budgets are stricter on the live site; the preview gets extra room (`PERF_FACTOR` overrides it).

## Adding a logic test
1. Create `src/test/<topic>.test.ts`.
2. Import the function from `@/lib/...`, build tiny inputs, assert exact outputs:
```ts
import { describe, expect, it } from "vitest";
import { isDueOn } from "@/lib/ascend/cadence";
it("weekday tasks skip other days", () => {
  expect(isDueOn({ frequency_type: "weekdays", weekdays: [1], due_date: "2026-01-01" } as never, "2026-01-08")).toBe(false);
});
```
3. For server behaviour, extend `src/test/server-flows.test.ts` (runs real routes on an in-memory database).

## Adding a browser test
1. Create `e2e/<feature>.spec.ts` and import from `./fixtures` (not `@playwright/test`) — this gives every test a fresh device with the welcome guide and badge pop-ups out of the way, and collects page errors in `errors`.
2. Use helpers: `openToday`, `addTask`, `taskToggle`, `noHorizontalScroll`, `isPhone`.
3. Find things the way a person does: `page.getByRole("button", { name: "Add task" })`, `getByLabel`, `getByText`. Avoid CSS class names.
4. Time-based features: `await page.clock.install({ time: new Date("2026-11-26T08:59:30") })` before opening, then `page.clock.fastForward("01:00")`.
5. Offline: `await context.setOffline(true)`.
6. Phone-only/desktop-only: `test.skip(!isPhone(page), "phones only")`.
```ts
import { test, expect, openToday, addTask } from "./fixtures";
test("my feature", async ({ page, errors }) => {
  await openToday(page);
  await addTask(page, "Example");
  await expect(page.getByText("Example")).toBeVisible();
  expect(errors).toEqual([]);
});
```

## Not covered on purpose
AI calls and Google sign-in (external services). Test their surrounding logic with logic tests and mocked responses instead.
