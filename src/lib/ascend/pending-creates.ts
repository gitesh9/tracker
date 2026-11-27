import { insertMissing, type LocalTable } from "@/lib/db/pglite";

/**
 * Tiny safety net for brand-new rows: the local database writes to disk a moment after
 * a save, so a reload right after creating something could lose it. New rows are noted
 * here until the database confirms them, and replayed (insert-if-missing only) on start.
 */
const KEY = "ascend.pending-creates.v1";
type Entry = { table: LocalTable; row: Record<string, unknown> };

function read(): Record<string, Entry> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
function write(v: Record<string, Entry>) {
  try {
    if (Object.keys(v).length) localStorage.setItem(KEY, JSON.stringify(v));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
}

export function notePendingCreate(table: LocalTable, row: Record<string, unknown>) {
  const id = row["id"];
  if (typeof id !== "string" || typeof localStorage === "undefined") return;
  write({ ...read(), [id]: { table, row } });
}

export function clearPendingCreate(id: string) {
  if (typeof localStorage === "undefined") return;
  const all = read();
  if (!(id in all)) return;
  delete all[id];
  write(all);
}

/** Never overwrites: rows that already exist (even deleted ones) are left alone. */
export async function replayPendingCreates(): Promise<number> {
  if (typeof localStorage === "undefined") return 0;
  const all = read();
  let n = 0;
  for (const { table, row } of Object.values(all)) {
    try {
      n += await insertMissing(table, [row]);
    } catch {
      return n; // keep the journal for next start
    }
  }
  write({});
  return n;
}

/* Unsaved edits: the merged latest patch per task, until the database confirms it. */
const EDITS = "ascend.pending-edits.v1";
type Edit = { table: LocalTable; patch: Record<string, unknown> };

function readEdits(): Record<string, Edit> {
  try {
    const v = JSON.parse(localStorage.getItem(EDITS) ?? "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
function writeEdits(v: Record<string, Edit>) {
  try {
    if (Object.keys(v).length) localStorage.setItem(EDITS, JSON.stringify(v));
    else localStorage.removeItem(EDITS);
  } catch {
    /* storage blocked */
  }
}

export function notePendingEdit(table: LocalTable, id: string, patch: Record<string, unknown>) {
  if (typeof localStorage === "undefined") return;
  const all = readEdits();
  all[id] = { table, patch: { ...(all[id]?.patch ?? {}), ...patch } };
  writeEdits(all);
}

export function clearPendingEdit(id: string) {
  if (typeof localStorage === "undefined") return;
  const all = readEdits();
  if (!(id in all)) return;
  delete all[id];
  writeEdits(all);
}

/** Hands back unsaved edits once (and forgets them) so start-up can re-apply them. */
export function takePendingEdits(): { table: LocalTable; id: string; patch: Record<string, unknown> }[] {
  if (typeof localStorage === "undefined") return [];
  const all = readEdits();
  writeEdits({});
  return Object.entries(all).map(([id, e]) => ({ id, table: e.table, patch: e.patch }));
}
