import type { OdometerReading, Vehicle } from '../types';
import { parseIsoDate } from './format';

const DAY_MS = 86_400_000;
export const AVERAGE_MONTH_DAYS = 365.25 / 12;
const costaRicaDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Costa_Rica',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function odometerDay(now: Date): string {
  const parts = costaRicaDay.formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  return [part('year'), part('month'), part('day')].join('-');
}

export class InvalidOdometerReading extends Error {}

export function registerOdometerReading(vehicle: Vehicle, km: number, now: Date): Vehicle {
  if (!Number.isSafeInteger(km) || km < 0) throw new InvalidOdometerReading('Ingresá un kilometraje entero de 0 o más.');
  const date = odometerDay(now);
  const readings = vehicle.odometer?.readings ?? [];
  const latest = readings.at(-1);
  if (latest && date < latest.date) throw new InvalidOdometerReading('Revisá la fecha del dispositivo antes de guardar.');
  const sameDay = latest?.date === date;
  const minimumKm = sameDay && vehicle.currentKm === latest.km
    ? latest.minimumKm
    : Math.max(vehicle.currentKm, latest?.km ?? 0);
  if (km < minimumKm) {
    throw new InvalidOdometerReading('La lectura no puede ser menor al kilometraje anterior.');
  }

  return {
    ...vehicle,
    currentKm: km,
    updatedAt: now.toISOString(),
    registeredAt: vehicle.registeredAt ?? vehicle.updatedAt,
    odometer: {
      startingKm: vehicle.odometer?.startingKm ?? vehicle.currentKm,
      readings: [...(sameDay ? readings.slice(0, -1) : readings), { date, km, minimumKm }],
    },
  };
}

/** Promedio ponderado por tiempo, no por la frecuencia con que se anotan lecturas. */
export function measuredKmPerMonth(readings: readonly OdometerReading[]): number | null {
  const first = readings[0];
  const last = readings.at(-1);
  if (!first || !last || !parseIsoDate(first.date) || !parseIsoDate(last.date)) return null;
  const days = (Date.parse(last.date) - Date.parse(first.date)) / DAY_MS;
  return days > 0 && last.km >= first.km ? (last.km - first.km) * AVERAGE_MONTH_DAYS / days : null;
}

export function mileageProjection(vehicle: Vehicle) {
  const readings = vehicle.odometer?.readings ?? [];
  const latest = readings.at(-1);
  const measured = measuredKmPerMonth(readings);
  return {
    kmPerMonth: measured ?? vehicle.avgKmPerMonth,
    // Anclá la proyección a la fecha de la lectura, no al día que se vuelve a abrir la app.
    from: latest?.km === vehicle.currentKm ? new Date(latest.date + 'T18:00:00Z') : undefined,
    trackedFromKm: vehicle.odometer?.startingKm,
    measured,
  };
}

/** Campo opcional de lecturas de documentos, sin redondear ni aceptar separadores. */
export function parseOptionalOdometerKm(input: string): number | undefined | null {
  const text = input.trim();
  if (!text) return undefined;
  const km = Number(text);
  return /^\d+$/.test(text) && Number.isSafeInteger(km) ? km : null;
}
