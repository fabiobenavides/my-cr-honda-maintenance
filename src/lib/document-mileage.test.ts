import { expect, test } from '@jest/globals';
import type { InspectionRecord, MarchamoRecord, Vehicle } from '../types';
import { withDocumentMileage } from './document-mileage';
import { buildInspection } from './inspections';
import { mileageProjection, registerOdometerReading } from './odometer';
import { vehicleSchedule } from './schedule';

const vehicle: Vehicle = {
  brand: 'Honda', dealerId: 'faco', model: 'CR-V', year: 2021, plate: 'AB120',
  currentKm: 46_000, avgKmPerMonth: 550, updatedAt: '2026-09-01T18:00:00Z',
};

const inspection: InspectionRecord = {
  id: 'inspection', date: '2026-10-01', type: 'initial', result: 'failed',
  cost: 8000, km: 46_500, defects: [], plate: 'AB120',
};
const marchamo: MarchamoRecord = {
  id: 'marchamo', date: '2026-12-01', coverageYear: 2027, cost: 150000, km: 48_100, plate: 'AB120',
};
const manual = (km: number, date: string) => registerOdometerReading(vehicle, km, new Date(date + 'T18:00:00Z'));

test('combina una inspección fallida y un marchamo para recalcular el promedio y la próxima fecha', () => {
  const combined = withDocumentMileage(vehicle, [inspection], [marchamo]);
  expect(combined.odometer?.readings.map((r) => [r.source, r.km]))
    .toEqual([['inspection', 46500], ['marchamo', 48100]]);
  expect(mileageProjection(combined).measured).toBeCloseTo(798.3607);
  expect(combined.currentKm).toBe(48100);
  expect(vehicle.currentKm).toBe(46000);
  expect(vehicle.odometer).toBeUndefined();
  const [service] = vehicleSchedule(combined, []).upcoming;
  expect(service.km).toBe(50000);
  expect(service.estimatedDate?.toISOString()).toBe('2027-02-12T04:30:00.000Z');
});

test('una reinspección con más km mantiene el hito cruzado visible', () => {
  const next = { ...inspection, type: 'partial', result: 'passed', initialId: inspection.id, date: '2026-10-10', km: 50_100 } satisfies InspectionRecord;
  const combined = withDocumentMileage(vehicle, [next, inspection], []);
  expect(vehicleSchedule(combined, []).upcoming[0]).toMatchObject({ km: 50000, isNext: true });
});

test('conserva el promedio manual si una de las dos fechas no tiene kilometraje', () => {
  const combined = withDocumentMileage(vehicle, [{ ...inspection, km: undefined }], [marchamo]);
  expect(mileageProjection(combined)).toMatchObject({ measured: null, kmPerMonth: 550 });
});

test('prefiere una lectura manual del mismo día y excluye otra placa o retrocesos', () => {
  const start = manual(47000, '2026-10-01');
  const forms: InspectionRecord[] = [
    { ...inspection, km: 47500 },
    { ...inspection, date: '2026-10-04', km: 46900 },
    { ...inspection, date: '2026-11-01', km: 49900, plate: 'OTHER' },
    { ...inspection, date: '2026-09-02', km: 50500 },
  ];
  const combined = withDocumentMileage(start, forms, [marchamo]);
  expect(combined.odometer?.readings.map((r) => r.km)).toEqual([47000, 48100]);
});

test('no duplica documentos del mismo día y toma el kilometraje mayor que sí es coherente', () => {
  const start = manual(49000, '2026-12-10');
  const forms = [
    { ...inspection, date: marchamo.date, km: 51000 },
    { ...inspection, date: marchamo.date, km: 48200 },
  ];
  expect(withDocumentMileage(start, forms, [marchamo]).odometer?.readings.map((r) => r.km))
    .toEqual([48200, 49000]);
});

test('editar el kilometraje de un marchamo no deja un punto viejo en el promedio', () => {
  const first = withDocumentMileage(vehicle, [inspection], [marchamo]);
  const corrected = withDocumentMileage(vehicle, [inspection], [{ ...marchamo, km: 47500 }]);
  expect(corrected.currentKm).toBe(47500);
  expect(mileageProjection(corrected).measured).toBeLessThan(mileageProjection(first).measured!);
  const cleared = withDocumentMileage(vehicle, [inspection], [{ ...marchamo, km: undefined }]);
  expect(cleared.odometer?.readings).toHaveLength(1);
});

test('el campo de inspección permite omitir el dato y rechaza decimales o negativos', () => {
  const now = new Date('2026-12-01T17:00:00Z');
  const input = { date: '01/10/2026', cost: '8000', type: 'initial', result: 'failed', officialDate: '', defects: [] } as const;
  expect(buildInspection({ ...input, defects: [], km: '' }, now, '1').record?.km).toBeUndefined();
  expect(buildInspection({ ...input, defects: [], km: '46500' }, now, '1').record?.km).toBe(46500);
  expect(buildInspection({ ...input, defects: [], km: '46.500' }, now, '1').errors.km).toBeDefined();
  expect(buildInspection({ ...input, defects: [], km: '-1' }, now, '1').record).toBeNull();
});
