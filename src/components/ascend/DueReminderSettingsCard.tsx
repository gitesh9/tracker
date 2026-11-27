import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  DEFAULT_DUE_REMINDERS,
  LEAD_OPTIONS,
  loadDueReminderSettings,
  openDueItems,
  saveDueReminderSettings,
  type DueReminderSettings,
} from "@/lib/ascend/due-reminders";
import { todayISO } from "@/lib/ascend/cadence";
import { useTasks } from "@/lib/ascend/queries";

function Row({ id, label, hint, checked, onChange, disabled }: {
  id: string; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-1.5">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-xs font-medium">{label}</Label>
        {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
      </div>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

function TimeRow({ id, label, value, onChange, disabled }: {
  id: string; label: string; value: string | null; onChange: (v: string | null) => void; disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-1.5">
      <Label htmlFor={`${id}-on`} className="text-xs font-medium">{label}</Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="time"
          aria-label={`${label} time`}
          value={value ?? ""}
          disabled={disabled || value === null}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className="h-8 w-28"
        />
        <Switch
          id={`${id}-on`}
          aria-label={`Toggle ${label.toLowerCase()}`}
          checked={value !== null}
          disabled={disabled}
          onCheckedChange={(on) => onChange(on ? (id === "due-evening" ? "20:00" : "09:00") : null)}
        />
      </div>
    </div>
  );
}

export function DueReminderSettingsCard() {
  const [s, setS] = useState<DueReminderSettings>(DEFAULT_DUE_REMINDERS);
  const { data: tasks = [] } = useTasks();
  useEffect(() => setS(loadDueReminderSettings()), []);
  const update = (patch: Partial<DueReminderSettings>) => {
    const next = { ...s, ...patch };
    setS(next);
    saveDueReminderSettings(next);
  };
  const off = !s.enabled;
  const dueNow = openDueItems(tasks, { ...s, enabled: true }, todayISO()).length;

  return (
    <section className="glass-panel space-y-2 rounded-2xl p-4" aria-labelledby="due-reminders-title">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p id="due-reminders-title" className="flex items-center gap-2 text-sm font-medium">
            <BellRing className="size-4 text-primary" /> Due task &amp; habit reminders
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground" data-testid="due-count">
            {dueNow === 0 ? "Nothing open today." : `${dueNow} open today match these settings.`}
          </p>
        </div>
        <Switch
          aria-label="Toggle due reminders"
          checked={s.enabled}
          onCheckedChange={(v) => update({ enabled: v })}
        />
      </div>
      <div className={off ? "pointer-events-none opacity-50" : undefined} aria-disabled={off}>
        <Row id="due-tasks" label="One-off tasks" checked={s.includeTasks} disabled={off} onChange={(v) => update({ includeTasks: v })} />
        <Row id="due-habits" label="Habits (repeating)" checked={s.includeHabits} disabled={off} onChange={(v) => update({ includeHabits: v })} />
        <Row id="due-overdue" label="Include overdue tasks" checked={s.includeOverdue} disabled={off} onChange={(v) => update({ includeOverdue: v })} />
        <TimeRow id="due-morning" label="Morning list" value={s.morningTime} disabled={off} onChange={(v) => update({ morningTime: v })} />
        <TimeRow id="due-evening" label="Evening nudge" value={s.eveningTime} disabled={off} onChange={(v) => update({ eveningTime: v })} />
        <div className="flex flex-wrap items-center justify-between gap-2 py-1.5">
          <Label htmlFor="due-lead" className="text-xs font-medium">Before a task's set time</Label>
          <select
            id="due-lead"
            disabled={off}
            value={s.leadMinutes === null ? "off" : String(s.leadMinutes)}
            onChange={(e) => update({ leadMinutes: e.target.value === "off" ? null : Number(e.target.value) })}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
          >
            <option value="off">Off</option>
            {LEAD_OPTIONS.map((m) => (
              <option key={m} value={m}>{m === 0 ? "At the time" : `${m} min before`}</option>
            ))}
          </select>
        </div>
        <Row id="due-quiet" label="Quiet hours" hint="No reminders during this window." checked={s.quietHours} disabled={off} onChange={(v) => update({ quietHours: v })} />
        {s.quietHours && (
          <div className="flex flex-wrap items-center gap-2 pb-1 text-xs">
            <Input aria-label="Quiet hours start" type="time" value={s.quietStart} disabled={off} onChange={(e) => e.target.value && update({ quietStart: e.target.value })} className="h-8 w-28" />
            <span className="text-muted-foreground">to</span>
            <Input aria-label="Quiet hours end" type="time" value={s.quietEnd} disabled={off} onChange={(e) => e.target.value && update({ quietEnd: e.target.value })} className="h-8 w-28" />
          </div>
        )}
        <p className="text-[11px] text-muted-foreground">Set a time on any task in its edit window. These reminders appear while Ascend is open on this device.</p>
      </div>
    </section>
  );
}
