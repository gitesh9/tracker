import { describe, expect, it } from "vitest";
import {
  DEFAULT_DUE_REMINDERS as D,
  inQuietHours,
  normalizeSettings,
  openDueItems,
  parseTime,
  planDueReminders,
  scheduledMinutes,
} from "@/lib/ascend/due-reminders";
import type { Task } from "@/lib/ascend/types";

const task = (p: Partial<Task>) =>
  ({ id: "t1", title: "Read", frequency_type: "once", completed_dates: [], weekdays: [], due_date: "2026-11-26",
     is_completed: false, target_days_per_week: 3, frequency_days: 1, scheduled_at: null, created_at: "2026-11-01T00:00:00", ...p }) as Task;
const at = (hm: string) => new Date(`2026-11-26T${hm}:00`);
const never = () => false;

describe("due reminder settings", () => {
  it("parses only valid 24h times", () => {
    expect(parseTime("09:30")).toBe(570);
    expect(parseTime("23:59:00")).toBe(1439);
    expect(parseTime("24:00")).toBeNull();
    expect(parseTime("9:30")).toBeNull();
    expect(parseTime(null)).toBeNull();
  });
  it("repairs corrupted saved settings to defaults", () => {
    expect(normalizeSettings("junk")).toEqual(D);
    const n = normalizeSettings({ enabled: "yes", morningTime: "99:00", leadMinutes: -5, quietStart: 3 });
    expect(n.enabled).toBe(true);
    expect(n.morningTime).toBe("09:00");
    expect(n.leadMinutes).toBe(10);
    expect(n.quietStart).toBe("22:00");
  });
  it("keeps deliberate 'off' choices", () => {
    const n = normalizeSettings({ morningTime: null, eveningTime: null, leadMinutes: null, enabled: false });
    expect([n.morningTime, n.eveningTime, n.leadMinutes, n.enabled]).toEqual([null, null, null, false]);
  });
  it("quiet hours across midnight", () => {
    expect(inQuietHours(D, 23 * 60)).toBe(true);
    expect(inQuietHours(D, 6 * 60 + 59)).toBe(true);
    expect(inQuietHours(D, 7 * 60)).toBe(false);
    expect(inQuietHours({ ...D, quietStart: "13:00", quietEnd: "14:00" }, 13 * 60 + 30)).toBe(true);
    expect(inQuietHours({ ...D, quietStart: "08:00", quietEnd: "08:00" }, 8 * 60)).toBe(false);
    expect(inQuietHours({ ...D, quietHours: false }, 23 * 60)).toBe(false);
  });
});

describe("which items count as due", () => {
  const habit = task({ id: "h", title: "Run", frequency_type: "daily" });
  const done = task({ id: "d", completed_dates: ["2026-11-26"], frequency_type: "daily" });
  const overdue = task({ id: "o", due_date: "2026-11-20" });
  const future = task({ id: "f", due_date: "2026-12-01" });
  it("includes due habits and tasks, skips done and future", () => {
    const ids = openDueItems([task({}), habit, done, future], { ...D, includeOverdue: false }, "2026-11-26").map((t) => t.id);
    expect(ids).toEqual(["t1", "h"]);
  });
  it("filters by kind", () => {
    expect(openDueItems([task({}), habit], { ...D, includeHabits: false }, "2026-11-26").map((t) => t.id)).toEqual(["t1"]);
    expect(openDueItems([task({}), habit], { ...D, includeTasks: false }, "2026-11-26").map((t) => t.id)).toEqual(["h"]);
  });
  it("completed one-off tasks never remind", () => {
    expect(openDueItems([task({ is_completed: true })], D, "2026-11-26")).toEqual([]);
  });
});

describe("planning reminders", () => {
  it("sends the morning list at the chosen time and lists up to 3 names", () => {
    const tasks = ["A", "B", "C", "D"].map((t, i) => task({ id: `${i}`, title: t }));
    const [r] = planDueReminders(tasks, D, at("09:00"), never);
    expect(r?.title).toBe("4 things due today");
    expect(r?.body).toBe("A, B, C +1 more");
  });
  it("uses singular wording for one item", () => {
    expect(planDueReminders([task({})], D, at("09:05"), never)[0]?.title).toBe("1 thing due today");
  });
  it("catches up within 15 minutes but not after", () => {
    expect(planDueReminders([task({})], D, at("09:15"), never)).toHaveLength(1);
    expect(planDueReminders([task({})], D, at("09:16"), never)).toHaveLength(0);
    expect(planDueReminders([task({})], D, at("08:59"), never)).toHaveLength(0);
  });
  it("never fires the same reminder twice a day", () => {
    const fired = new Set<string>();
    const run = () => planDueReminders([task({})], D, at("09:02"), (k) => fired.has(k)).forEach((r) => fired.add(r.key));
    run(); run();
    expect(fired.size).toBe(1);
  });
  it("evening nudge only when something is still open", () => {
    expect(planDueReminders([task({})], D, at("20:00"), never)[0]?.title).toBe("Still open: 1 item");
    expect(planDueReminders([task({ is_completed: true })], D, at("20:00"), never)).toHaveLength(0);
  });
  it("respects master switch, off times and quiet hours", () => {
    expect(planDueReminders([task({})], { ...D, enabled: false }, at("09:00"), never)).toHaveLength(0);
    expect(planDueReminders([task({})], { ...D, morningTime: null }, at("09:00"), never)).toHaveLength(0);
    expect(planDueReminders([task({})], { ...D, morningTime: "23:00" }, at("23:00"), never)).toHaveLength(0);
  });
  it("reminds before a task's set time", () => {
    const t = task({ scheduled_at: "14:30", title: "Call mom" });
    const s = { ...D, morningTime: null, eveningTime: null };
    expect(planDueReminders([t], s, at("14:20"), never)[0]?.title).toBe("In 10 min: Call mom");
    expect(planDueReminders([t], { ...s, leadMinutes: 0 }, at("14:30"), never)[0]?.title).toBe("Now: Call mom");
    expect(planDueReminders([t], { ...s, leadMinutes: null }, at("14:20"), never)).toHaveLength(0);
    expect(planDueReminders([t], s, at("14:50"), never)).toHaveLength(0);
  });
  it("skips lead time that would land before midnight", () => {
    const t = task({ scheduled_at: "00:05" });
    expect(planDueReminders([t], { ...D, quietHours: false, leadMinutes: 30 }, at("00:00"), never)).toHaveLength(0);
  });
  it("full timestamps only count on their own day", () => {
    expect(scheduledMinutes("2026-11-26T10:00:00", "2026-11-26")).toBe(600);
    expect(scheduledMinutes("2026-11-27T10:00:00", "2026-11-26")).toBeNull();
    expect(scheduledMinutes("garbageT", "2026-11-26")).toBeNull();
  });
  it("handles empty and large task lists quickly", () => {
    expect(planDueReminders([], D, at("09:00"), never)).toEqual([]);
    const many = Array.from({ length: 20000 }, (_, i) => task({ id: `${i}`, frequency_type: "daily" }));
    const t0 = performance.now();
    expect(planDueReminders(many, D, at("09:00"), never)[0]?.title).toBe("20000 things due today");
    expect(performance.now() - t0).toBeLessThan(500);
  });
});
