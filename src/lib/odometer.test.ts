import { expect, test } from '@jest/globals';
import { effectiveDueDate, vehicleSchedule } from './schedule';
import { measuredKmPerMonth, mileageProjection, odometerDay, registerOdometerReading } from './odometer';
import type { ServiceRecord, Vehicle } from '../types';

const vehicle: Vehicle = {
  brand: 'Honda', dealerId: 'faco', model: 'CR-V', year: 2021,
  currentKm: 46_000, avgKmPerMonth: 550, updatedAt: '2026-01-01T18:00:00Z',
};
const read = (previous: Vehicle, km: number, day: string) =>
  registerOdometerReading(previous, km, new Date(day + 'T18:00:00Z'));

test('legacy and the first reading keep the manual average and existing time limits', () => {
  expect(mileageProjection(vehicle)).toMatchObject({ measured: null, kmPerMonth: 550 });
  const next = read(vehicle, 46_200, '2026-02-01');
  expect(next.currentKm).toBe(46_200);
  expect(next.registeredAt).toBe(vehicle.updatedAt);
  expect(mileageProjection(next)).toMatchObject({ measured: null, kmPerMonth: 550 });
  expect(vehicleSchedule(next, []).reminders[0].dueDate)
    .toEqual(vehicleSchedule(vehicle, []).reminders[0].dueDate);
});

test('uses elapsed time and actual distance, anchored to the latest reading', () => {
  let next = read(vehicle, 46_000, '2026-02-01');
  next = read(next, 46_400, '2026-02-05');
  next = read(next, 47_200, '2026-03-03');
  expect(mileageProjection(next).measured).toBeCloseTo(1217.5);
  const [service] = vehicleSchedule(next, []).upcoming;
  expect(service.km).toBe(50_000);
  expect(service.estimatedDate?.toISOString()).toBe('2026-05-12T18:00:00.000Z');
  expect(effectiveDueDate(service)).toEqual(service.estimatedDate);
  next = read(next, 48_000, '2026-03-13');
  expect(vehicleSchedule(next, []).upcoming[0].estimatedDate?.toISOString())
    .toBe('2026-04-22T18:00:00.000Z');
});

test('uses the last reading of the same Costa Rica day, without duplicating it', () => {
  const first = read(vehicle, 46_100, '2026-02-01');
  const updated = registerOdometerReading(first, 46_300, new Date('2026-02-02T04:00:00Z'));
  expect(odometerDay(new Date('2026-02-02T06:00:00Z'))).toBe('2026-02-02');
  expect(updated.odometer?.readings).toEqual([{ date: '2026-02-01', km: 46_300, minimumKm: 46_000 }]);
  expect(mileageProjection(updated).measured).toBeNull();
  expect(first.currentKm).toBe(46_100);
  expect(read(updated, 46_120, '2026-02-01').currentKm).toBe(46_120);
  expect(() => read(updated, 45_999, '2026-02-01')).toThrow(/anterior/);
  expect(() => read({ ...updated, currentKm: 46_400 }, 46_300, '2026-02-01')).toThrow(/anterior/);
});

test('still honors the earlier time limit when distance is not accumulating', () => {
  const first = read(vehicle, 46_000, '2026-02-01');
  const parked = read(first, 46_000, '2026-03-03');
  expect(mileageProjection(parked).kmPerMonth).toBe(0);
  const [service] = vehicleSchedule(parked, []).upcoming;
  expect(service.estimatedDate).toBeNull();
  expect(effectiveDueDate(service)).toEqual(service.timeDueDate);
  expect(service.timeDueDate).not.toBeNull();
});

test('keeps a crossed milestone pending, then advances after a service at or beyond it', () => {
  const next = read(vehicle, 50_100, '2026-02-01');
  expect(vehicleSchedule(next, []).upcoming[0]).toMatchObject({ km: 50_000, isNext: true });
  const done: ServiceRecord = { id: 'x', date: '2026-02-01', km: 50_100, serviceCode: 'A', workshop: '', cost: 0 };
  expect(vehicleSchedule(next, [done]).upcoming[0].km).toBe(55_000);
});

test('does not mark old milestones as overdue when first tracking begins above them', () => {
  const next = read({ ...vehicle, currentKm: 51_000 }, 51_500, '2026-02-01');
  expect(vehicleSchedule(next, []).upcoming[0].km).toBe(55_000);
});

test('rejects decreasing/invalid readings and time reversal', () => {
  const first = read(vehicle, 46_100, '2026-02-03');
  for (const invalid of [NaN, Infinity, 46_099, 46_100.1, Number.MAX_SAFE_INTEGER + 1]) {
    expect(() => read(first, invalid, '2026-02-04')).toThrow();
  }
  expect(() => read(first, 46_100, '2026-02-02')).toThrow(/fecha/);
  expect(measuredKmPerMonth([])).toBeNull();
});
