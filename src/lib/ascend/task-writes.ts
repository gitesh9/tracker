/** Serialize persistence per task, without delaying its optimistic screen update. */
const writes = new Map<string, Promise<unknown>>();

export function persistTaskWrite<T>(id: string, write: () => Promise<T>): Promise<T> {
  const previous = writes.get(id) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(write);
  writes.set(id, next);
  void next.finally(() => {
    if (writes.get(id) === next) writes.delete(id);
  }).catch(() => undefined);
  return next;
}
/**
 * Rapid edits to one task are merged: while a save is waiting its turn, newer
 * changes join it instead of queueing another save. Nine quick taps become one
 * or two saves, so nothing is still waiting when the app is closed.
 */
const pendingPatches = new Map<string, Record<string, unknown>>();

export function queueTaskPatch<T>(
  id: string,
  patch: Record<string, unknown>,
  write: (merged: Record<string, unknown>) => Promise<T>,
  onIdle?: () => void,
): Promise<T | null> {
  pendingPatches.set(id, { ...(pendingPatches.get(id) ?? {}), ...patch });
  return persistTaskWrite(id, async () => {
    const merged = pendingPatches.get(id);
    if (!merged) return null; // already saved by an earlier turn
    pendingPatches.delete(id);
    try {
      return await write(merged);
    } finally {
      if (!pendingPatches.has(id)) onIdle?.();
    }
  });
}

export function pendingPatchFor(id: string): Record<string, unknown> | undefined {
  return pendingPatches.get(id);
}
