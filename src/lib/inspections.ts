import type { InspectionRecord, Vehicle } from '../types';
import { formatIsoDate, parseFlexibleDate } from './format';
import { normalizePlate } from './plate';

const DAY_MS = 86_400_000;
const cr = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Costa_Rica', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function inspectionDay(now: Date): string {
  const parts = cr.formatToParts(now);
  return ['year', 'month', 'day'].map((key) => parts.find((p) => p.type === key)?.value).join('-');
}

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

function plateWindow(month: number, day: string) {
  let year = Number(day.slice(0, 4));
  if (Number(day.slice(5, 7)) > month) year++;
  return {
    ...calendarWindow(year, month),
    ends: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10),
  };
}

export function sortInspections(records: InspectionRecord[]): InspectionRecord[] {
  return records.slice().sort((a, b) => b.date.localeCompare(a.date));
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
  let window = month == null ? null : plateWindow(month, today);
  const recentlyApprovedWithoutDate = latest?.result === 'passed' && !latest.officialDate;
  // Hasta cinco años modelo, la ley dispone periodicidad bienal. Sin la vigencia
  // exacta, no afirmamos que le toca el año que viene ni la calculamos por aproximación.
  const annual = window != null && Number(window.ends.slice(0, 4)) - vehicle.year > 5;
  if (annual && month != null && window && recentlyApprovedWithoutDate && latest.date >= window.opens) {
    window = plateWindow(month, shiftDay(window.ends, 1));
  }
  const officialDue = latest?.result === 'passed' ? latest.officialDate : undefined;
  const periodic = officialDue
    ? {
        ...calendarWindow(Number(officialDue.slice(0, 4)), Number(officialDue.slice(5, 7))),
        due: officialDue,
        official: true,
      }
    : annual && window
      ? { due: window.ends, opens: window.opens, starts: window.starts, official: false }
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
  return { today, month, periodic, followUp, latest };
}

export type InspectionNotice = { date: Date; title: string; body: string };

export function inspectionNotices(
  vehicle: Pick<Vehicle, 'plate' | 'year'>, records: InspectionRecord[], now: Date,
): InspectionNotice[] {
  const { periodic, followUp } = inspectionStatus(vehicle, records, now);
  const result: InspectionNotice[] = [];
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
  date: string; cost: string; result?: InspectionRecord['result']; type: InspectionRecord['type'];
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
  if (!input.result) errors.result = 'Indicá si pasó o no pasó.';
  if (input.type !== 'initial' && !input.initialId) errors.save = 'No se encontró la inspección original.';
  const officialDate = parseFlexibleDate(input.officialDate);
  if (input.officialDate.trim() && (!officialDate || (date && officialDate < date))) {
    errors.officialDate = 'Ingresá una fecha igual o posterior a la inspección.';
  }
  const defects = input.defects.map((defect) => ({ ...defect, description: defect.description.trim() }));
  if (defects.some((defect) => !defect.description)) errors.defects = 'Describí cada falta o quitá las filas vacías.';
  const record: InspectionRecord | null = Object.keys(errors).length || !date || !input.result ? null : {
    id, date, cost, result: input.result, type: input.type, initialId: input.initialId,
    officialDate: officialDate ?? undefined, defects, plate: normalizePlate(input.plate ?? '') || undefined,
  };
  return { record, errors };
}
