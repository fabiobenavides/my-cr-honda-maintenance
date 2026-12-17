import type { InspectionRecord, MarchamoRecord, OdometerReading, Vehicle } from '../types';
import { parseIsoDate } from './format';
import { normalizePlate } from './plate';

type DocumentReading = { date: string; km?: number; plate?: string; source: 'inspection' | 'marchamo' };

/**
 * Las lecturas se derivan de los documentos, no se escriben encima del odómetro.
 * Así una corrección se refleja enseguida y no deja una lectura fantasma.
 */
export function withDocumentMileage(
  vehicle: Vehicle, inspections: readonly InspectionRecord[], marchamos: readonly MarchamoRecord[],
): Vehicle {
  const documents: DocumentReading[] = [
    ...inspections.map((record) => ({ ...record, source: 'inspection' as const })),
    ...marchamos.map((record) => ({ ...record, source: 'marchamo' as const })),
  ];
  const manual = vehicle.odometer?.readings ?? [];
  const days = new Map<string, OdometerReading[]>();
  const plate = normalizePlate(vehicle.plate ?? '');
  for (const { date, km, plate: sourcePlate, source } of documents) {
    const sourceVehicle = normalizePlate(sourcePlate ?? '');
    if (plate && sourceVehicle && plate !== sourceVehicle) continue;
    if (km == null || !Number.isSafeInteger(km) || km < 0 || !parseIsoDate(date)) continue;
    const readings = days.get(date) ?? [];
    readings.push({ date, km, minimumKm: km, source });
    days.set(date, readings);
  }

  // Desde la más nueva, mantener una serie no decreciente. Las lecturas
  // directas fijan los límites y tienen prioridad si coinciden en fecha.
  const accepted: OdometerReading[] = [];
  let index = manual.length - 1;
  let maxKm = Infinity;
  for (const date of [...days.keys()].sort().reverse()) {
    while (index >= 0 && manual[index].date > date) {
      maxKm = Math.min(maxKm, manual[index].km);
      index--;
    }
    if (manual[index]?.date === date) continue;
    const minKm = manual[index]?.km ?? 0;
    const candidates = days.get(date)!;
    const best = candidates.sort((a, b) => b.km - a.km)
      .find((point) => point.km >= minKm && point.km <= maxKm);
    if (best) {
      accepted.push(best);
      maxKm = best.km;
    }
  }

  if (accepted.length === 0) return vehicle;
  const readings = [...manual, ...accepted].sort((a, b) => a.date.localeCompare(b.date));
  return {
    ...vehicle,
    currentKm: Math.max(vehicle.currentKm, readings.at(-1)!.km),
    odometer: {
      startingKm: vehicle.odometer?.startingKm ?? vehicle.currentKm,
      readings,
    },
  };
}
