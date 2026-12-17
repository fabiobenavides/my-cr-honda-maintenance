import { expect, test } from '@jest/globals';
import { costaRicaDay } from './format';
import { buildMarchamo, marchamoCoverageYear, marchamoNotices, marchamoRecordForYear, saveMarchamoInList } from './marchamo';
import type { MarchamoRecord } from '../types';

const now = new Date('2026-12-16T16:00:00Z');
const input = { coverageYear: '2027', date: '16/12/2026', cost: '174000,50', km: '' };
const original: MarchamoRecord = { id: '1', coverageYear: 2027, date: '2026-11-14', cost: 174000, plate: 'ABC120' };

test('noviembre y diciembre sugieren el marchamo del siguiente año en Costa Rica', () => {
  expect(marchamoCoverageYear(costaRicaDay(new Date('2026-11-01T04:00:00Z')))).toBe(2026);
  expect(marchamoCoverageYear(costaRicaDay(new Date('2026-11-01T06:00:00Z')))).toBe(2027);
  expect(marchamoCoverageYear('2026-12-31')).toBe(2027);
  expect(marchamoCoverageYear('2027-01-01')).toBe(2027);
});

test('guarda monto y fecha por separado del año de vigencia; el kilometraje puede omitirse', () => {
  expect(buildMarchamo(input, now, '2', ' abc-120 ').record).toEqual({
    id: '2', coverageYear: 2027, date: '2026-12-16', cost: 174000.5, km: undefined, plate: 'ABC-120',
  });
  expect(buildMarchamo({ ...input, km: '52300' }, now, '2').record?.km).toBe(52300);
  expect(buildMarchamo({ ...input, coverageYear: '2026', date: '10/01/2026' }, now, '2').record?.coverageYear).toBe(2026);
});

test('no acepta montos ilegibles, kilometraje negativo, ni año o fecha de pago futuros', () => {
  expect(buildMarchamo({ ...input, coverageYear: '2029', date: '17/12/2026', cost: '-5', km: '12.3' }, now, '2').errors)
    .toMatchObject({ coverageYear: expect.any(String), date: expect.any(String), cost: expect.any(String), km: expect.any(String) });
  expect(buildMarchamo({ ...input, date: '10/10/2026' }, now, '2').errors.coverageYear).toBeDefined();
  expect(buildMarchamo({ ...input, cost: '' }, now, '2').record).toBeNull();
});

test('no duplica el mismo vehículo y año, pero permite editar sin alterar otros pagos', () => {
  const otherYear = { ...original, id: '3', coverageYear: 2026 };
  expect(() => saveMarchamoInList([original], { ...original, id: '2' })).toThrow(/Ya hay/);
  const edited = saveMarchamoInList([original, otherYear], { ...original, cost: 175000, km: 53000 });
  expect(edited).toEqual([{ ...original, cost: 175000, km: 53000 }, otherYear]);
  expect(marchamoRecordForYear(edited, 2027, 'OTHER9')).toBeUndefined();
});

test('el pago anticipado cancela el aviso de su período y conserva el del próximo año', () => {
  const nov = new Date('2026-11-15T16:00:00Z');
  expect(marchamoNotices([], nov, 'ABC120')[0]).toMatchObject({ title: 'Marchamo 2027', date: new Date('2026-12-01T15:00:00Z') });
  expect(marchamoNotices([original], nov, 'ABC120')[0]).toMatchObject({ title: 'Marchamo 2028', date: new Date('2027-12-01T15:00:00Z') });
  expect(marchamoNotices([], now, 'ABC120')[0]?.date).toEqual(new Date('2027-12-01T15:00:00Z'));
});
