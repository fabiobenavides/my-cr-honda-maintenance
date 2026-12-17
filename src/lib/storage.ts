import AsyncStorage from '@react-native-async-storage/async-storage';
import type { InspectionRecord, MarchamoRecord, RepairRecord, ServiceRecord, Vehicle } from '../types';

const VEHICLE_KEY = '@my-car-maintenance/vehicle';
const HISTORY_KEY = '@my-car-maintenance/history';
/** Clave aparte para no mezclar arreglos con el historial que usa el plan. */
const REPAIRS_KEY = '@my-car-maintenance/repairs';
const LEGACY_VEHICLE_KEY = '@mantenimiento-honda/vehicle';
const LEGACY_HISTORY_KEY = '@mantenimiento-honda/history';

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
  const raw = await readWithMigration(VEHICLE_KEY, LEGACY_VEHICLE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Vehicle;
  } catch {
    return null;
  }
}

export async function saveVehicle(vehicle: Vehicle): Promise<void> {
  await AsyncStorage.setItem(VEHICLE_KEY, JSON.stringify(vehicle));
}

export async function loadHistory(): Promise<ServiceRecord[]> {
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
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

export async function loadRepairs(): Promise<RepairRecord[]> {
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
  await AsyncStorage.setItem(REPAIRS_KEY, JSON.stringify(repairs));
}

const INSPECTIONS_KEY = '@my-car-maintenance/inspections';

export async function loadInspections(): Promise<InspectionRecord[]> {
  // No confundir un fallo de lectura con una lista vacía que luego se pueda sobrescribir.
  const raw = await AsyncStorage.getItem(INSPECTIONS_KEY);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error('Historial de inspecciones inválido.');
  return parsed as InspectionRecord[];
}

export async function saveInspections(records: InspectionRecord[]): Promise<void> {
  await AsyncStorage.setItem(INSPECTIONS_KEY, JSON.stringify(records));
}

const MARCHAMO_KEY = '@my-car-maintenance/marchamos';

export async function loadMarchamos(): Promise<MarchamoRecord[]> {
  const raw = await AsyncStorage.getItem(MARCHAMO_KEY);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error('Historial de marchamos inválido.');
  return parsed as MarchamoRecord[];
}

export async function saveMarchamos(records: MarchamoRecord[]): Promise<void> {
  await AsyncStorage.setItem(MARCHAMO_KEY, JSON.stringify(records));
}
