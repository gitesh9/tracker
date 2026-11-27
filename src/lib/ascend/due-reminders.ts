import type { Task } from "./types";
import { isCarriedForward, isCompletedOn, isDueOn, toISO } from "./cadence";

/** Device-level preferences for reminders about due tasks and habits. */
export type DueReminderSettings = {
  enabled: boolean;
  includeTasks: boolean;
  includeHabits: boolean;
  includeOverdue: boolean;
  /** "HH:MM" morning list of what's due, or null for off. */
  morningTime: string | null;
  /** "HH:MM" nudge for anything still open, or null for off. */
  eveningTime: string | null;
  /** Minutes before a task's set time to remind; null turns timed reminders off. */
  leadMinutes: number | null;
  quietHours: boolean;
  quietStart: string;
  quietEnd: string;
};

export const DEFAULT_DUE_REMINDERS: DueReminderSettings = {
  enabled: true,
  includeTasks: true,
  includeHabits: true,
  includeOverdue: true,
  morningTime: "09:00",
  eveningTime: "20:00",
  leadMinutes: 10,
  quietHours: true,
  quietStart: "22:00",
  quietEnd: "07:00",
};

export const LEAD_OPTIONS = [0, 5, 10, 15, 30, 60] as const;
/** Late wake-ups (device asleep) still get a reminder within this window. */
export const CATCH_UP_MINUTES = 15;
const KEY = "ascend.due-reminders.v1";
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseTime(value: string | null | undefined): number | null {
  const m = TIME_RE.exec(String(value ?? "").slice(0, 5));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Repair anything malformed so a bad saved value can never break reminders. */
export function normalizeSettings(raw: unknown): DueReminderSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_DUE_REMINDERS;
  const bool = (k: keyof DueReminderSettings) =>
    typeof r[k] === "boolean" ? (r[k] as boolean) : (d[k] as boolean);
  const time = (k: "morningTime" | "eveningTime", allowNull: boolean) => {
    if (allowNull && r[k] === null) return null;
    return parseTime(r[k] as string) !== null ? String(r[k]).slice(0, 5) : d[k];
  };
  const req = (k: "quietStart" | "quietEnd") =>
    parseTime(r[k] as string) !== null ? String(r[k]).slice(0, 5) : d[k];
  const lead = r["leadMinutes"];
  return {
    enabled: bool("enabled"),
    includeTasks: bool("includeTasks"),
    includeHabits: bool("includeHabits"),
    includeOverdue: bool("includeOverdue"),
    morningTime: time("morningTime", true),
    eveningTime: time("eveningTime", true),
    leadMinutes:
      lead === null
        ? null
        : typeof lead === "number" && Number.isFinite(lead) && lead >= 0 && lead <= 240
          ? Math.round(lead)
          : d.leadMinutes,
    quietHours: bool("quietHours"),
    quietStart: req("quietStart"),
    quietEnd: req("quietEnd"),
  };
}

export function loadDueReminderSettings(): DueReminderSettings {
  if (typeof localStorage === "undefined") return DEFAULT_DUE_REMINDERS;
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? normalizeSettings(JSON.parse(raw)) : DEFAULT_DUE_REMINDERS;
  } catch {
    return DEFAULT_DUE_REMINDERS;
  }
}

export function saveDueReminderSettings(next: DueReminderSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(normalizeSettings(next)));
    window.dispatchEvent(new Event("ascend:due-reminders-changed"));
  } catch {
    // private mode: settings stay for this session only
  }
}

/** Quiet hours may cross midnight (22:00 → 07:00). Equal start/end means no quiet time. */
export function inQuietHours(s: DueReminderSettings, minutes: number): boolean {
  if (!s.quietHours) return false;
  const a = parseTime(s.quietStart) ?? 0;
  const b = parseTime(s.quietEnd) ?? 0;
  if (a === b) return false;
  return a < b ? minutes >= a && minutes < b : minutes >= a || minutes < b;
}

/** "HH:MM" (daily time) or a full timestamp (only counts on its own local day). */
export function scheduledMinutes(value: string | null, iso: string): number | null {
  if (!value) return null;
  if (!value.includes("T")) return parseTime(value);
  const d = new Date(value);
  if (Number.isNaN(d.getTime()) || toISO(d) !== iso) return null;
  return d.getHours() * 60 + d.getMinutes();
}

export const isHabit = (t: Task) => (t.frequency_type ?? "once") !== "once";

/** Tasks/habits still open today that match the chosen kinds. */
export function openDueItems(tasks: Task[], s: DueReminderSettings, iso: string): Task[] {
  return tasks.filter((t) => {
    if (!t || t.is_completed || isCompletedOn(t, iso)) return false;
    if (isHabit(t) ? !s.includeHabits : !s.includeTasks) return false;
    if (isDueOn(t, iso)) return true;
    return s.includeOverdue && !isHabit(t) && isCarriedForward(t, iso);
  });
}

export type PlannedReminder = { key: string; title: string; body: string; tag: string };

function listBody(items: Task[]): string {
  const names = items.slice(0, 3).map((t) => t.title || "Untitled");
  const more = items.length > 3 ? ` +${items.length - 3} more` : "";
  return names.join(", ") + more;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * Decide which reminders should fire right now. Pure: same input → same output,
 * and `fired` keys stop anything firing twice on the same day.
 */
export function planDueReminders(
  tasks: Task[],
  settings: DueReminderSettings,
  now: Date,
  fired: (key: string) => boolean,
): PlannedReminder[] {
  if (!settings.enabled) return [];
  const iso = toISO(now);
  const minutes = now.getHours() * 60 + now.getMinutes();
  if (inQuietHours(settings, minutes)) return [];
  const within = (target: number | null) =>
    target !== null && minutes >= target && minutes <= target + CATCH_UP_MINUTES;
  const open = openDueItems(tasks, settings, iso);
  const out: PlannedReminder[] = [];

  const morning = parseTime(settings.morningTime);
  if (open.length && within(morning)) {
    const key = `due:${iso}:morning`;
    if (!fired(key))
      out.push({
        key,
        tag: "ascend-due-morning",
        title: `${plural(open.length, "thing")} due today`,
        body: listBody(open),
      });
  }

  const evening = parseTime(settings.eveningTime);
  if (open.length && within(evening)) {
    const key = `due:${iso}:evening`;
    if (!fired(key))
      out.push({
        key,
        tag: "ascend-due-evening",
        title: `Still open: ${plural(open.length, "item")}`,
        body: listBody(open),
      });
  }

  if (settings.leadMinutes !== null) {
    for (const t of open) {
      if (!t.scheduled_at) continue;
      const at = scheduledMinutes(t.scheduled_at, iso);
      if (at === null) continue;
      const target = at - settings.leadMinutes;
      if (target < 0 || !within(target)) continue;
      const key = `due:${iso}:task:${t.id}`;
      if (fired(key)) continue;
      out.push({
        key,
        tag: `ascend-due-${t.id}`,
        title: settings.leadMinutes === 0 ? `Now: ${t.title}` : `In ${settings.leadMinutes} min: ${t.title}`,
        body: t.definition_of_done || (isHabit(t) ? "Keep your habit going." : "Scheduled task"),
      });
    }
  }
  return out;
}
