import { beforeEach, describe, expect, it, vi } from "vitest";

const inserted: unknown[] = [];
vi.mock("@/lib/db/pglite", () => ({
  insertMissing: async (_t: string, rows: unknown[]) => {
    inserted.push(...rows);
    return rows.length;
  },
}));

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};

const { notePendingCreate, clearPendingCreate, replayPendingCreates } = await import("@/lib/ascend/pending-creates");

describe("new tasks survive a quick reload", () => {
  beforeEach(() => {
    store.clear();
    inserted.length = 0;
  });
  it("replays a task that was not yet confirmed saved", async () => {
    notePendingCreate("tasks", { id: "a", title: "Quick" });
    expect(await replayPendingCreates()).toBe(1);
    expect(inserted).toEqual([{ id: "a", title: "Quick" }]);
    expect(store.size).toBe(0);
  });
  it("forgets a task once it is confirmed saved", async () => {
    notePendingCreate("tasks", { id: "a", title: "Quick" });
    clearPendingCreate("a");
    expect(await replayPendingCreates()).toBe(0);
  });
  it("ignores rows without an id and corrupted notes", async () => {
    notePendingCreate("tasks", { title: "no id" });
    expect(store.size).toBe(0);
    store.set("ascend.pending-creates.v1", "{bad");
    expect(await replayPendingCreates()).toBe(0);
  });
});

describe("unsaved edits survive a quick reload", () => {
  beforeEach(() => store.clear());
  it("merges edits and hands them back once", async () => {
    const { notePendingEdit, takePendingEdits } = await import("@/lib/ascend/pending-creates");
    notePendingEdit("tasks", "t", { a: 1 });
    notePendingEdit("tasks", "t", { b: 2, a: 3 });
    expect(takePendingEdits()).toEqual([{ id: "t", table: "tasks", patch: { a: 3, b: 2 } }]);
    expect(takePendingEdits()).toEqual([]);
  });
  it("forgets an edit once saved", async () => {
    const { notePendingEdit, clearPendingEdit, takePendingEdits } = await import("@/lib/ascend/pending-creates");
    notePendingEdit("tasks", "t", { a: 1 });
    clearPendingEdit("t");
    expect(takePendingEdits()).toEqual([]);
  });
});
