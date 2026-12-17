import { describe, expect, test } from '@jest/globals';
import type { InspectionRecord } from '../types';
import { buildInspection, inspectionDay, inspectionIntervalYears, inspectionMonth, inspectionNotices, inspectionStatus } from './inspections';

const oldCar = { plate: 'BCD120', year: 2019 };
const base: InspectionRecord = {
  id: 'original', date: '2026-10-31', cost: 7_000, plate: 'BCD120', type: 'initial',
  result: 'failed', defects: [{ severity: 'Grave', description: 'Emisiones' }],
};

describe('convocatoria por placa', () => {
  test('los dígitos 1 a 9 corresponden a enero a septiembre, y 0 a octubre', () => {
    expect(Array.from({ length: 10 }, (_, n) => inspectionMonth(' bcd-01' + n))).toEqual([10, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(inspectionMonth('BC10D')).toBeNull();
    expect(inspectionMonth()).toBeNull();
  });

  test('usa Costa Rica y permite anticipar enero en diciembre del año anterior', () => {
    const now = new Date('2026-12-01T04:30:00Z');
    expect(inspectionDay(now)).toBe('2026-11-30');
    const car = { ...oldCar, plate: 'A01' };
    expect(inspectionStatus(car, [], now).periodic).toEqual({ official: false, opens: '2026-12-01', starts: '2027-01-01', due: '2027-01-31' });
    expect(inspectionNotices(car, [], now).map((r) => r.date.toISOString()))
      .toEqual(['2026-12-01T15:00:00.000Z', '2027-01-01T15:00:00.000Z']);
  });

  test('una fecha oficial a mitad de mes no cambia el primer día de los avisos', () => {
    const record: InspectionRecord = { ...base, result: 'passed', date: '2026-03-10', officialDate: '2027-03-15' };
    const notices = inspectionNotices(oldCar, [record], new Date('2027-01-31T18:00:00Z'));
    expect(notices.map((notice) => notice.date.toISOString())).toEqual(['2027-02-01T15:00:00.000Z', '2027-03-01T15:00:00.000Z']);
    expect(notices.map((notice) => notice.title)).toEqual(['Ya podés adelantar la inspección', 'Este mes te toca la inspección']);
    expect(inspectionNotices(oldCar, [record], new Date('2027-02-15T18:00:00Z')).map((notice) => notice.date.toISOString()))
      .toEqual(['2027-03-01T15:00:00.000Z']);
  });

  test('una aprobación anual sin fecha en la convocatoria apunta a la del año siguiente', () => {
    const approved: InspectionRecord = { ...base, date: '2026-09-10', result: 'passed' };
    expect(inspectionStatus(oldCar, [approved], new Date('2026-10-04T16:00:00Z')).periodic?.due)
      .toBe('2027-10-31');
  });

  test('artículo 30: dos años hasta cinco años modelo inclusive, anual a partir de seis', () => {
    expect(inspectionIntervalYears(2021, 2026)).toBe(2);
    expect(inspectionIntervalYears(2020, 2026)).toBe(1);
  });

  test('programa avisos en el año bienal, no en el siguiente, si ya hay una aprobación', () => {
    const model = { ...oldCar, year: 2024 };
    const approved: InspectionRecord = { ...base, date: '2026-09-15', result: 'passed' };
    const now = new Date('2026-09-20T16:00:00Z');
    expect(inspectionStatus(model, [approved], now).periodic?.due).toBe('2028-10-31');
    expect(inspectionNotices(model, [approved], now).map((notice) => notice.date.toISOString()))
      .toEqual(['2028-09-01T15:00:00.000Z', '2028-10-01T15:00:00.000Z']);
  });

  test('si se adelanta enero a diciembre, el bienio se cuenta desde la convocatoria de enero', () => {
    const car = { plate: 'BCD121', year: 2024 };
    const approved: InspectionRecord = { ...base, plate: car.plate, date: '2026-12-15', result: 'passed' };
    expect(inspectionStatus(car, [approved], new Date('2026-12-17T16:00:00Z')).periodic?.due).toBe('2029-01-31');
  });

  test('al entrar a la regla anual da un aviso conservador, sin acortar la vigencia anotada', () => {
    const atBoundary = { ...oldCar, year: 2021 };
    const approved: InspectionRecord = { ...base, result: 'passed' };
    const now = new Date('2027-02-15T16:00:00Z');
    expect(inspectionStatus(atBoundary, [approved], now).periodic).toMatchObject({ due: '2027-10-31', official: false });
    expect(inspectionStatus(atBoundary, [{ ...approved, officialDate: '2028-10-31' }], now).periodic)
      .toMatchObject({ due: '2028-10-31', official: true });
  });

  test('no mueve una fecha estimada pasada hacia adelante sin una nueva aprobación', () => {
    const approved: InspectionRecord = { ...base, result: 'passed' };
    const now = new Date('2028-11-15T16:00:00Z');
    expect(inspectionStatus(oldCar, [approved], now).periodic?.due).toBe('2027-10-31');
    expect(inspectionNotices(oldCar, [approved], now)).toEqual([]);
  });

  test('usa la vigencia anotada y no inventa el año de renovación de un vehículo nuevo', () => {
    const now = new Date('2026-11-01T15:00:00Z');
    const newCar = { ...oldCar, year: 2025 };
    expect(inspectionStatus(newCar, [], now).periodic).toBeNull();
    const approved: InspectionRecord = { ...base, result: 'passed', officialDate: '2028-10-31' };
    expect(inspectionStatus(newCar, [approved], now).periodic?.due).toBe('2028-10-31');
    expect(inspectionStatus(newCar, [{ ...approved, plate: 'OTHER9' }], now).periodic).toBeNull();
  });
});

describe('seguimiento', () => {
  const now = new Date('2026-11-15T16:00:00Z');

  test('un defecto grave: 30 días calendario, cruzando de mes, con avisos', () => {
    expect(inspectionStatus(oldCar, [base], now).followUp).toMatchObject({
      type: 'partial', deadline: '2026-11-30', remaining: 15, official: false,
    });
    expect(inspectionNotices(oldCar, [base], now).map((r) => r.date.toISOString()))
      .toEqual(['2026-11-23T15:00:00.000Z', '2026-11-29T15:00:00.000Z']);
    expect(inspectionStatus(oldCar, [base], new Date('2026-12-01T15:00:00Z')).followUp?.remaining).toBe(-1);
  });

  test('dos defectos bloqueantes requieren una inspección completa; una falta leve no cuenta', () => {
    const record: InspectionRecord = {
      ...base, defects: [...base.defects, { severity: 'Peligrosa', description: 'Frenos' }],
    };
    expect(inspectionStatus(oldCar, [record], now).followUp).toMatchObject({ type: 'full', deadline: null });
    expect(inspectionStatus(oldCar, [{ ...base, defects: [...base.defects, { severity: 'Leve', description: 'Otra' }] }], now)
      .followUp?.type).toBe('partial');
  });

  test('las reinspecciones fallidas no reinician el plazo y la aprobación cierra el seguimiento', () => {
    const original = { ...base, officialDate: '2026-11-24' };
    const partial: InspectionRecord = { ...base, id: 'partial', date: '2026-11-04', type: 'partial', initialId: base.id };
    expect(inspectionStatus(oldCar, [partial, original], now).followUp).toMatchObject({ deadline: '2026-11-24', official: true });
    const approval: InspectionRecord = { ...partial, id: 'pass', result: 'passed', officialDate: '2027-10-31' };
    expect(inspectionStatus(oldCar, [approval, partial, original], now).followUp).toBeNull();
    expect(inspectionStatus(oldCar, [approval, partial, original], now).periodic?.due).toBe('2027-10-31');
  });

  test('una nueva inspección completa abre un nuevo plazo si ahora solo tiene un defecto bloqueante', () => {
    const next: InspectionRecord = { ...base, id: 'full', type: 'full', initialId: base.id, date: '2026-11-08' };
    const partial: InspectionRecord = { ...base, id: 'partial', type: 'partial', initialId: base.id, date: '2026-11-09' };
    expect(inspectionStatus(oldCar, [partial, next, base], now).followUp?.deadline).toBe('2026-12-08');
  });

  test('sin clasificación ni fecha informada no adivina el trámite ni el plazo', () => {
    expect(inspectionStatus(oldCar, [{ ...base, defects: [] }], now).followUp)
      .toMatchObject({ type: 'unknown', deadline: null, remaining: null });
  });
});

test('valida fechas, costo y descripción, y conserva un monto con centavos', () => {
  const now = new Date('2026-11-15T15:00:00Z');
  const input = { date: '31/10/2026', cost: '7000,50', result: 'failed', type: 'initial', officialDate: '', defects: base.defects } as const;
  expect(buildInspection(input, now, 'a').record).toMatchObject({ date: '2026-10-31', cost: 7000.5 });
  expect(buildInspection({ ...input, date: '16/11/2026', cost: '', officialDate: '1/11/2026', defects: [{ severity: 'Leve', description: ' ' }] }, now, 'a').errors)
    .toMatchObject({ date: expect.any(String), cost: expect.any(String), officialDate: expect.any(String), defects: expect.any(String) });
});
