import type { ServiceRecord } from '../types';

type ServicePatch = Partial<Omit<ServiceRecord, 'id'>>;
export type ServiceUpdate = ServicePatch | ((record: ServiceRecord) => ServicePatch);

const sortHistory = (records: ServiceRecord[]): ServiceRecord[] =>
  records.sort((a, b) => b.km - a.km || b.date.localeCompare(a.date));

/** Serialize local history writes and publish them only after storage confirms the save. */
export function createServiceHistoryWriter(
  persist: (records: ServiceRecord[]) => Promise<void>,
  onSaved: (records: ServiceRecord[]) => void,
  deletePhoto: (uri: string) => Promise<void>,
) {
  let records: ServiceRecord[] = [];
  let queue: Promise<void> = Promise.resolve();

  function write(change: (current: ServiceRecord[]) => ServiceRecord[]): Promise<void> {
    const operation = queue.then(async () => {
      const previous = records;
      const next = change(previous);
      if (next === previous) return;
      await persist(next);
      records = next;
      onSaved(next);

      const retained = new Set(next.flatMap((record) => record.photoUris ?? []));
      const removed = new Set(previous.flatMap((record) => record.photoUris ?? []));
      await Promise.all(
        [...removed].filter((uri) => !retained.has(uri)).map(async (uri) => {
          try {
            await deletePhoto(uri);
          } catch {
            // The record was saved. Photo cleanup must not make the save appear to fail.
          }
        }),
      );
    });
    queue = operation.catch(() => {});
    return operation;
  }

  return {
    flush: () => queue,
    initialize(initial: ServiceRecord[]) {
      records = initial;
      onSaved(initial);
    },
    add(record: ServiceRecord) {
      return write((current) => sortHistory([record, ...current]));
    },
    update(id: string, update: ServiceUpdate) {
      return write((current) => {
        const original = current.find((record) => record.id === id);
        if (!original) throw new Error('La revisión ya no existe.');
        const patch = typeof update === 'function' ? update(original) : update;
        return sortHistory(current.map((record) =>
          record.id === id ? { ...record, ...patch, id: record.id } : record,
        ));
      });
    },
    remove(id: string) {
      return write((current) => {
        const next = current.filter((record) => record.id !== id);
        return next.length === current.length ? current : next;
      });
    },
  };
}
