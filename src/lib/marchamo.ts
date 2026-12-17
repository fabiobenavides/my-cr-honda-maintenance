import type { LocalNotice, MarchamoRecord } from '../types';
import { costaRicaDay, parseFlexibleDate } from './format';
import { normalizePlate } from './plate';

export function marchamoCoverageYear(date: string): number {
  const year = Number(date.slice(0, 4));
  return Number(date.slice(5, 7)) >= 11 ? year + 1 : year;
}

export function sameMarchamoVehicle(record: MarchamoRecord, plate?: string): boolean {
  // La app mantiene un vehículo. Los registros guardados antes de anotar su placa
  // siguen visibles bajo el mismo perfil.
  const current = normalizePlate(plate ?? '');
  return !record.plate || !current || record.plate === current;
}

export function marchamoRecordForYear(records: MarchamoRecord[], year: number, plate?: string) {
  return records.find((record) => record.coverageYear === year && sameMarchamoVehicle(record, plate));
}

export function marchamoNotices(records: MarchamoRecord[], now: Date, plate?: string): LocalNotice[] {
  const year = Number(costaRicaDay(now).slice(0, 4));
  // Programa el próximo diciembre aunque este año ya se haya registrado el pago.
  for (const notificationYear of [year, year + 1]) {
    const coverage = notificationYear + 1;
    const date = new Date(notificationYear + '-12-01T15:00:00Z'); // 9 a. m. en Costa Rica.
    if (date.getTime() > now.getTime() + 5000 && !marchamoRecordForYear(records, coverage, plate)) {
      return [{ date, title: 'Marchamo ' + coverage, body: 'Revisá el pago del derecho de circulación antes de que termine diciembre.' }];
    }
  }
  return [];
}

export function saveMarchamoInList(records: MarchamoRecord[], record: MarchamoRecord): MarchamoRecord[] {
  if (records.some((current) => current.id !== record.id && current.coverageYear === record.coverageYear && sameMarchamoVehicle(current, record.plate))) {
    throw new DuplicateMarchamoError('Ya hay un marchamo registrado para ese año. Editá el existente.');
  }
  return [record, ...records.filter((current) => current.id !== record.id)]
    .sort((a, b) => b.coverageYear - a.coverageYear);
}

export class DuplicateMarchamoError extends Error {}

export function buildMarchamo(
  fields: { coverageYear: string; date: string; cost: string; km: string },
  now: Date,
  id: string,
  plate?: string,
) {
  const errors: Record<string, string> = {};
  const today = costaRicaDay(now);
  const date = parseFlexibleDate(fields.date);
  if (!date || date > today) errors.date = 'Ingresá una fecha de pago válida que no esté en el futuro.';

  const yearText = fields.coverageYear.trim();
  const coverageYear = Number(yearText);
  if (!/^\d{4}$/.test(yearText) || coverageYear < 1900 || coverageYear > marchamoCoverageYear(today)) {
    errors.coverageYear = 'Ingresá el año de vigencia que indica el recibo.';
  } else if (date && coverageYear > marchamoCoverageYear(date)) {
    errors.coverageYear = 'El año de vigencia no coincide con la fecha de pago.';
  }

  const costText = fields.cost.trim().replace(',', '.');
  const cost = Number(costText);
  if (!/^\d+(\.\d{1,2})?$/.test(costText) || !Number.isSafeInteger(Math.round(cost * 100))) {
    errors.cost = 'Ingresá el monto en colones sin separadores de miles.';
  }

  const kmText = fields.km.trim();
  const km = kmText === '' ? undefined : Number(kmText);
  if (km !== undefined && (!/^\d+$/.test(kmText) || !Number.isSafeInteger(km))) {
    errors.km = 'Ingresá kilómetros enteros sin separadores, o dejalo vacío.';
  }

  const record: MarchamoRecord | null = !date || Object.keys(errors).length ? null : {
    id, coverageYear, date, cost, km, plate: normalizePlate(plate ?? '') || undefined,
  };
  return { record, errors };
}
