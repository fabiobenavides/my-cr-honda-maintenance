import AsyncStorage from '@react-native-async-storage/async-storage';
import type { BackupData } from './backup-model';
import type { InspectionRecord, MarchamoRecord, RepairRecord, ServiceRecord, Vehicle } from '../types';

const VEHICLE_KEY = '@my-car-maintenance/vehicle';
const HISTORY_KEY = '@my-car-maintenance/history';
/** Clave aparte para no mezclar arreglos con el historial que usa el plan. */
const REPAIRS_KEY = '@my-car-maintenance/repairs';
const LEGACY_VEHICLE_KEY = '@mantenimiento-honda/vehicle';
const LEGACY_HISTORY_KEY = '@mantenimiento-honda/history';
const SNAPSHOT_KEY = '@my-car-maintenance/restored-snapshot-v1';

// Existing installations keep their old storage keys until the first restore.
// Once restored, a single atomic snapshot is authoritative. No partial restore
// can mix the imported car, its histories or their photo references.
let writes = Promise.resolve();
function queued<T>(operation: () => Promise<T>): Promise<T> {
  const result = writes.then(operation);
  writes = result.then(() => {}, () => {});
  return result;
}
async function readSnapshot(): Promise<BackupData | null> {
  const raw = await AsyncStorage.getItem(SNAPSHOT_KEY);
  if (raw == null) return null;
  const data = JSON.parse(raw) as BackupData;
  if (!data || !Object.hasOwn(data, 'vehicle')
    || !Array.isArray(data.history) || !Array.isArray(data.repairs)
    || !Array.isArray(data.inspections) || !Array.isArray(data.marchamos)) {
    throw new Error('No pudimos leer los datos restaurados.');
  }
  return data;
}
function saveField<K extends keyof BackupData>(key: K, legacyKey: string, value: BackupData[K]): Promise<void> {
  return queued(async () => {
    const snapshot = await readSnapshot();
    await AsyncStorage.setItem(snapshot ? SNAPSHOT_KEY : legacyKey, JSON.stringify(snapshot
      ? { ...snapshot, [key]: value }
      : value));
  });
}

async function readWithMigration(currentKey: string, legacyKey: string): Promise<string | null> {
  const current = await AsyncStorage.getItem(currentKey);
  if (current != null) {
    return current;
  }

  const legacy = await AsyncStorage.getItem(legacyKey);
  if (legacy == null) {
    return null;
  }

  await AsyncStorage.setItem(currentKey, legacy);
  return legacy;
}

export async function loadVehicle(): Promise<Vehicle | null> {
  const snapshot = await readSnapshot();
  if (snapshot) return snapshot.vehicle;
  const raw = await readWithMigration(VEHICLE_KEY, LEGACY_VEHICLE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Vehicle;
  } catch {
    return null;
  }
}

export async function saveVehicle(vehicle: Vehicle): Promise<void> {
  await saveField('vehicle', VEHICLE_KEY, vehicle);
}

export async function loadHistory(): Promise<ServiceRecord[]> {
  const snapshot = await readSnapshot();
  if (snapshot) return snapshot.history;
  const raw = await readWithMigration(HISTORY_KEY, LEGACY_HISTORY_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as ServiceRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveHistory(history: ServiceRecord[]): Promise<void> {
  await saveField('history', HISTORY_KEY, history);
}

export async function loadRepairs(): Promise<RepairRecord[]> {
  const snapshot = await readSnapshot();
  if (snapshot) return snapshot.repairs;
  const raw = await AsyncStorage.getItem(REPAIRS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as RepairRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveRepairs(repairs: RepairRecord[]): Promise<void> {
  await saveField('repairs', REPAIRS_KEY, repairs);
}

const INSPECTIONS_KEY = '@my-car-maintenance/inspections';

export async function loadInspections(): Promise<InspectionRecord[]> {
  const snapshot = await readSnapshot();
  if (snapshot) return snapshot.inspections;
  // No confundir un fallo de lectura con una lista vacía que luego se pueda sobrescribir.
  const raw = await AsyncStorage.getItem(INSPECTIONS_KEY);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error('Historial de inspecciones inválido.');
  return parsed as InspectionRecord[];
}

export async function saveInspections(records: InspectionRecord[]): Promise<void> {
  await saveField('inspections', INSPECTIONS_KEY, records);
}

const MARCHAMO_KEY = '@my-car-maintenance/marchamos';

export async function loadMarchamos(): Promise<MarchamoRecord[]> {
  const snapshot = await readSnapshot();
  if (snapshot) return snapshot.marchamos;
  const raw = await AsyncStorage.getItem(MARCHAMO_KEY);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error('Historial de marchamos inválido.');
  return parsed as MarchamoRecord[];
}

export async function saveMarchamos(records: MarchamoRecord[]): Promise<void> {
  await saveField('marchamos', MARCHAMO_KEY, records);
}


// Read directly from persisted data (not a derived mileage view or default
// empty state after a failed read). A damaged category must block export.
export function loadBackupData(): Promise<BackupData> {
  return queued(async () => {
    const snapshot = await readSnapshot();
    if (snapshot) return snapshot;
    async function read(key: string, legacy?: string) {
      const value = await AsyncStorage.getItem(key) ?? (legacy ? await AsyncStorage.getItem(legacy) : null);
      return value == null ? null : JSON.parse(value);
    }
    const [vehicle, history, repairs, inspections, marchamos] = await Promise.all([
      read(VEHICLE_KEY, LEGACY_VEHICLE_KEY), read(HISTORY_KEY, LEGACY_HISTORY_KEY),
      read(REPAIRS_KEY), read(INSPECTIONS_KEY), read(MARCHAMO_KEY),
    ]);
    const arrays = [history, repairs, inspections, marchamos];
    if (arrays.some((records) => records !== null && !Array.isArray(records))) {
      throw new Error('Hay datos locales que no se pudieron abrir. No se exportó un respaldo incompleto.');
    }
    return { vehicle, history: history ?? [], repairs: repairs ?? [], inspections: inspections ?? [], marchamos: marchamos ?? [] };
  });
}

// The new snapshot is published in one write. Keep prior keys until the
// commit succeeds; afterwards remove them best-effort to avoid stale copies.
export function saveBackupData(data: BackupData): Promise<void> {
  return queued(async () => {
    await AsyncStorage.setItem(SNAPSHOT_KEY, JSON.stringify(data));
    for (const key of [VEHICLE_KEY, HISTORY_KEY, REPAIRS_KEY, INSPECTIONS_KEY, MARCHAMO_KEY, LEGACY_VEHICLE_KEY, LEGACY_HISTORY_KEY]) {
      try { await AsyncStorage.removeItem(key); } catch { /* authoritative snapshot already committed */ }
    }
  });
}
