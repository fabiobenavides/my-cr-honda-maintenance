import type { InspectionRecord, LocalNotice, Vehicle } from '../types';
import { costaRicaDay as inspectionDay, formatIsoDate, parseFlexibleDate } from './format';
import { parseOptionalOdometerKm } from './odometer';
import { normalizePlate } from './plate';

const DAY_MS = 86_400_000;
export { costaRicaDay as inspectionDay } from './format';

function shiftDay(day: string, offset: number): string {
  return new Date(Date.parse(day) + offset * DAY_MS).toISOString().slice(0, 10);
}

export function inspectionMonth(plate?: string): number | null {
  const digit = /\d$/.exec(normalizePlate(plate ?? ''))?.[0];
  return digit == null ? null : Number(digit) || 10;
}

export function inspectionMonthLabel(month: number): string {
  return new Intl.DateTimeFormat('es-CR', { month: 'long', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2026, month - 1, 1)));
}

function calendarWindow(year: number, month: number) {
  return {
    opens: new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 10),
    starts: new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10),
  };
}

const BIENNIAL_MAX_AGE = 5;

/** Ley de Tránsito 9078, art. 30(d–e), para automóviles particulares. */
export function inspectionIntervalYears(modelYear: number, cycleYear: number): 1 | 2 {
  return cycleYear - modelYear <= BIENNIAL_MAX_AGE ? 2 : 1;
}

function monthPeriod(year: number, month: number) {
  return {
    ...calendarWindow(year, month),
    due: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10),
    official: false,
  };
}

function estimatedAfterApproval(modelYear: number, month: number, visitDate: string) {
  const year = Number(visitDate.slice(0, 4));
  // Una inspección de enero hecha en diciembre pertenece a la convocatoria de enero.
  const cycleYear = year + (month === 1 && visitDate.slice(5, 7) === '12' ? 1 : 0);
  const interval = inspectionIntervalYears(modelYear, cycleYear);
  // Sin tarjeta, no asumimos vigencia más allá de la entrada al régimen anual.
  // Es un aviso conservador; una fecha anotada en la tarjeta prevalece.
  const firstAnnualYear = modelYear + BIENNIAL_MAX_AGE + 1;
  const estimatedYear = Math.min(cycleYear + interval, Math.max(cycleYear + 1, firstAnnualYear));
  return monthPeriod(estimatedYear, month);
}

export function sortInspections(records: InspectionRecord[]): InspectionRecord[] {
  return records.slice().sort((a, b) => b.date.localeCompare(a.date));
}

/** Corrige únicamente la vigencia de una aprobación sin alterar su historial. */
export function updateInspectionValidity(
  records: InspectionRecord[], id: string, value: string,
): InspectionRecord[] {
  const record = records.find((item) => item.id === id);
  if (!record || record.result !== 'passed') {
    throw new Error('No encontramos una inspección aprobada para editar.');
  }
  const officialDate = parseFlexibleDate(value);
  if (value.trim() && (!officialDate || officialDate < record.date)) {
    throw new Error('Ingresá una fecha válida igual o posterior a la inspección.');
  }
  return records.map((item) => item.id === id
    ? { ...item, officialDate: officialDate ?? undefined }
    : item);
}

function sameVehicle(record: InspectionRecord, plate: string): boolean {
  const saved = record.plate ?? '';
  // Una placa agregada después admite registros que no tenían placa.
  return !saved || !plate || saved === plate;
}

export function inspectionStatus(
  vehicle: Pick<Vehicle, 'plate' | 'year'>,
  records: InspectionRecord[],
  now: Date,
) {
  const today = inspectionDay(now);
  const plate = normalizePlate(vehicle.plate ?? '');
  const month = inspectionMonth(plate);
  const relevant = sortInspections(records.filter((r) => sameVehicle(r, plate)));
  const latest = relevant[0];
  const initial = latest?.initialId ? relevant.find((r) => r.id === latest.initialId) : latest;
  const currentYear = Number(today.slice(0, 4));
  const intervalYears = inspectionIntervalYears(vehicle.year, currentYear);
  const officialDue = latest?.result === 'passed' ? latest.officialDate : undefined;
  // Sin inspección aprobada conocida, la placa sola no determina el año del ciclo bienal.
  const upcomingPlateYear = month != null && Number(today.slice(5, 7)) > month
    ? currentYear + 1
    : currentYear;
  const periodic = officialDue
    ? {
        ...calendarWindow(Number(officialDue.slice(0, 4)), Number(officialDue.slice(5, 7))),
        due: officialDue,
        official: true,
      }
    : month != null && latest?.result === 'passed'
      ? estimatedAfterApproval(vehicle.year, month, initial?.date ?? latest.date)
      : month != null && inspectionIntervalYears(vehicle.year, upcomingPlateYear) === 1
        ? monthPeriod(upcomingPlateYear, month)
        : null;

  let followUp: {
    initialId: string; type: 'partial' | 'full' | 'unknown';
    deadline: string | null; official: boolean; remaining: number | null;
  } | null = null;
  if (latest?.result === 'failed' && initial) {
    const blocking = latest.defects.filter((defect) => defect.severity !== 'Leve').length;
    const attemptChain = relevant.filter((r) => r.id === initial.id || r.initialId === initial.id);
    const lastFullIndex = attemptChain.findIndex((r) => r.type !== 'partial');
    const base = attemptChain[lastFullIndex] ?? initial;
    const originalBlocking = base.defects.filter((defect) => defect.severity !== 'Leve').length;
    const type = blocking > 1 ? 'full' : blocking === 1 || (latest.type === 'partial' && originalBlocking === 1)
      ? 'partial'
      : 'unknown';
    const officialDate = attemptChain.slice(0, lastFullIndex + 1).find((r) => r.officialDate)?.officialDate;
    // Un intento parcial fallido no vuelve a iniciar el cómputo.
    const deadline = officialDate ?? (type === 'partial' && originalBlocking === 1
      ? shiftDay(base.date, 30)
      : null);
    followUp = {
      initialId: initial.id, type, deadline, official: Boolean(officialDate),
      remaining: deadline == null ? null : (Date.parse(deadline) - Date.parse(today)) / DAY_MS,
    };
  }
  return { today, month, intervalYears, periodic, followUp, latest };
}

export function inspectionNotices(
  vehicle: Pick<Vehicle, 'plate' | 'year'>, records: InspectionRecord[], now: Date,
): LocalNotice[] {
  const { periodic, followUp } = inspectionStatus(vehicle, records, now);
  const result: LocalNotice[] = [];
  const add = (day: string, title: string, body: string) => {
    const date = new Date(day + 'T15:00:00Z'); // 9 a. m. en Costa Rica.
    if (date.getTime() > now.getTime() + 5000) result.push({ date, title, body });
  };
  if (followUp) {
    if (followUp.deadline) {
      add(shiftDay(followUp.deadline, -7), 'Seguimiento de inspección vehicular',
        (followUp.official ? 'Fecha indicada: ' : 'Fecha estimada; confirmala en el informe: ') +
        formatIsoDate(followUp.deadline) + '. Este aviso no autoriza circular.');
      add(shiftDay(followUp.deadline, -1), 'Seguimiento de inspección: falta un día',
        followUp.official ? 'Consultá la fecha de tu informe.' : 'Plazo estimado. Confirmá la fecha que indica el informe.');
    }
  } else if (periodic) {
    const monthLabel = inspectionMonthLabel(Number(periodic.starts.slice(5, 7)));
    const note = periodic.official
      ? 'Vigencia anotada: ' + formatIsoDate(periodic.due) + '.'
      : 'Confirmá el vencimiento en tu tarjeta.';
    add(periodic.opens, 'Ya podés adelantar la inspección',
      'Tu mes de inspección es ' + monthLabel + '. Ya empezó el mes para adelantarla. ' + note);
    add(periodic.starts, 'Este mes te toca la inspección',
      'Ya empezó ' + monthLabel + ', tu mes de inspección vehicular. ' + note);
  }
  return result;
}

type InspectionInput = {
  date: string; cost: string; km?: string; result?: InspectionRecord['result']; type: InspectionRecord['type'];
  officialDate: string; defects: InspectionRecord['defects']; initialId?: string; plate?: string;
};

export function buildInspection(input: InspectionInput, now: Date, id: string) {
  const errors: Record<string, string> = {};
  const date = parseFlexibleDate(input.date);
  if (!date || date > inspectionDay(now)) errors.date = 'Ingresá una fecha válida que no esté en el futuro.';
  const costText = input.cost.trim().replace(',', '.');
  const cost = Number(costText);
  if (!/^\d+(\.\d{1,2})?$/.test(costText) || !Number.isSafeInteger(Math.round(cost * 100))) {
    errors.cost = 'Ingresá el monto en colones sin separadores de miles (0 si no pagaste).';
  }
  const km = parseOptionalOdometerKm(input.km ?? '');
  if (km === null) errors.km = 'Ingresá kilómetros enteros sin separadores, o dejalo vacío.';
  if (!input.result) errors.result = 'Indicá si pasó o no pasó.';
  if (input.type !== 'initial' && !input.initialId) errors.save = 'No se encontró la inspección original.';
  const officialDate = parseFlexibleDate(input.officialDate);
  if (input.officialDate.trim() && (!officialDate || (date && officialDate < date))) {
    errors.officialDate = 'Ingresá una fecha igual o posterior a la inspección.';
  }
  const defects = input.defects.map((defect) => ({ ...defect, description: defect.description.trim() }));
  if (defects.some((defect) => !defect.description)) errors.defects = 'Describí cada falta o quitá las filas vacías.';
  const record: InspectionRecord | null = Object.keys(errors).length || !date || !input.result ? null : {
    id, date, cost, km: km ?? undefined, result: input.result, type: input.type, initialId: input.initialId,
    officialDate: officialDate ?? undefined, defects, plate: normalizePlate(input.plate ?? '') || undefined,
  };
  return { record, errors };
}
