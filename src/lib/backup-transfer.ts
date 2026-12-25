import { type BackupData, type CarBackup, MAX_BACKUP_BYTES, serializeCarBackup, validateCarBackup } from './backup-model';
import type { PhotoKind } from './photos';

type ConvertPhoto = (uri: string, kind: PhotoKind) => Promise<string>;

export async function mapBackupPhotos(data: BackupData, convert: ConvertPhoto): Promise<BackupData> {
  async function convertRecord<T extends { photoUris?: string[] }>(record: T, kind: PhotoKind): Promise<T> {
    if (!record.photoUris) return { ...record };
    const photoUris: string[] = [];
    for (const uri of record.photoUris) photoUris.push(await convert(uri, kind));
    return { ...record, photoUris };
  }
  async function convertList<T extends { photoUris?: string[] }>(records: T[], kind: PhotoKind) {
    const results: T[] = [];
    for (const record of records) results.push(await convertRecord(record, kind));
    return results;
  }
  return {
    vehicle: data.vehicle ? await convertRecord(data.vehicle, 'vehicle') : null,
    history: await convertList(data.history, 'service'),
    repairs: await convertList(data.repairs, 'service'),
    inspections: await convertList(data.inspections, 'inspection'),
    marchamos: data.marchamos.map((record) => ({ ...record })),
  };
}

export function withoutBackupPhotos(data: BackupData): BackupData {
  function strip<T extends { photoUris?: string[] }>(record: T): T {
    const copy = { ...record };
    delete copy.photoUris;
    return copy;
  }
  return {
    ...data,
    vehicle: data.vehicle ? strip(data.vehicle) : null,
    history: data.history.map(strip),
    repairs: data.repairs.map(strip),
    inspections: data.inspections.map(strip),
  };
}

export async function makePortableBackup(data: BackupData, read: ConvertPhoto, now = new Date(), includePhotos = true): Promise<string> {
  // Do not read photos at all when the user excludes them: this permits a
  // smaller backup even if a historical image is missing or very large.
  if (!includePhotos) return serializeCarBackup(withoutBackupPhotos(data), now, false);
  let length = 0;
  const portable = await mapBackupPhotos(data, async (uri, kind) => {
    const photo = await read(uri, kind);
    length += photo.length;
    if (length > MAX_BACKUP_BYTES) throw new Error('El respaldo supera el límite de 64 MB.');
    return photo;
  });
  return serializeCarBackup(portable, now);
}

/** Stage each imported photo under a new name, then commit all record references.
 * A failure leaves the previous data and photos untouched. */
export async function restorePortableBackup(
  backup: CarBackup,
  confirmed: boolean,
  write: ConvertPhoto,
  remove: (uri: string, kind: PhotoKind) => Promise<void>,
  commit: (data: BackupData) => Promise<void>,
): Promise<BackupData | null> {
  if (!confirmed) return null;
  const validated = validateCarBackup(backup);
  const staged: { uri: string; kind: PhotoKind }[] = [];
  try {
    const data = await mapBackupPhotos(validated.data, async (photo, kind) => {
      const uri = await write(photo, kind);
      staged.push({ uri, kind });
      return uri;
    });
    await commit(data);
    return data;
  } catch (error) {
    await Promise.all(staged.map(({ uri, kind }) => remove(uri, kind).catch(() => {})));
    throw error;
  }
}
