import type { InspectionRecord, MarchamoRecord, RepairRecord, ServiceRecord, Vehicle } from '../types';
import { HONDA_MODELS, INSPECTION_SEVERITIES } from '../types';
import { parseIsoDate } from './format';
import { validServiceInterval } from './schedule';

export type BackupData = {
  vehicle: Vehicle | null;
  history: ServiceRecord[];
  repairs: RepairRecord[];
  inspections: InspectionRecord[];
  marchamos: MarchamoRecord[];
};

export type CarBackup = {
  app: 'my-car-maintenance';
  version: 1;
  exportedAt: string;
  /** Absent in older v1 files, true by default for new exports. */
  photosIncluded?: boolean;
  data: BackupData;
};

export const MAX_BACKUP_BYTES = 64 * 1024 * 1024;
export const MAX_PHOTO_BYTES = 12 * 1024 * 1024;
const invalid = (): never => { throw new Error('El respaldo no tiene un formato válido de My Car Maintenance.'); };

type Obj = Record<string, unknown>;
function object(value: unknown, required: string[], optional: string[] = []): Obj {
  if (typeof value !== 'object' || value === null || Array.isArray(value)
    || Object.getPrototypeOf(value) !== Object.prototype) return invalid();
  const obj = value as Obj;
  if (!required.every((k) => Object.hasOwn(obj, k))
    || Object.keys(obj).some((k) => !required.includes(k) && !optional.includes(k))) return invalid();
  return obj;
}
function text(value: unknown, max = 32768): string {
  if (typeof value !== 'string' || value.length > max) return invalid();
  return value;
}
function id(value: unknown): string {
  const val = text(value, 256);
  if (!val.trim()) return invalid();
  return val;
}
function num(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) return invalid();
  return value;
}
function year(value: unknown) {
  const n = num(value);
  if (!Number.isInteger(n) || n < 1900 || n > 9999) return invalid();
  return n;
}
function date(value: unknown): string {
  const val = text(value, 10);
  if (!parseIsoDate(val)) return invalid();
  return val;
}
function timestamp(value: unknown) {
  const val = text(value, 48);
  if (!/^\d{4}-\d{2}-\d{2}T/.test(val) || !Number.isFinite(Date.parse(val))) invalid();
}
function bool(value: unknown) { if (typeof value !== 'boolean') invalid(); }
function array(value: unknown, limit = 20000): unknown[] {
  if (!Array.isArray(value) || value.length > limit) return invalid();
  return value;
}
function opt(obj: Obj, key: string, validate: (value: unknown) => unknown) {
  if (Object.hasOwn(obj, key)) validate(obj[key]);
}

export function decodePhotoData(uri: unknown): { mime: string; base64: string; extension: string } {
  if (typeof uri !== 'string' || uri.length > Math.ceil(MAX_PHOTO_BYTES / 3) * 4 + 64) return invalid();
  const match = /^data:image\/(jpeg|jpg|png|webp|gif|heic|heif|bmp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(uri);
  if (!match || match[2].length % 4 !== 0) return invalid();
  const bytes = match[2].length / 4 * 3 - (match[2].endsWith('==') ? 2 : match[2].endsWith('=') ? 1 : 0);
  if (bytes > MAX_PHOTO_BYTES) return invalid();
  return { mime: 'image/' + (match[1] === 'jpg' ? 'jpeg' : match[1]), base64: match[2], extension: match[1] === 'jpeg' ? 'jpg' : match[1] };
}
function photos(value: unknown) { array(value, 20).forEach(decodePhotoData); }
function strings(value: unknown) { array(value, 1000).forEach((s) => text(s, 512)); }

function verifyVehicle(input: unknown) {
  if (input === null) return;
  const v = object(input, ['brand','dealerId','model','year','currentKm','avgKmPerMonth','updatedAt'],
    ['modelOther','odometer','registeredAt','plate','photoUris']);
  if (v.brand !== 'Honda' || v.dealerId !== 'faco' || !HONDA_MODELS.some((m) => m === v.model)) invalid();
  year(v.year); num(v.currentKm); if (num(v.avgKmPerMonth) <= 0) invalid(); timestamp(v.updatedAt);
  opt(v, 'modelOther', text); opt(v, 'registeredAt', timestamp); opt(v, 'plate', text); opt(v, 'photoUris', photos);
  if (v.odometer !== undefined) {
    const o = object(v.odometer, ['startingKm', 'readings']); num(o.startingKm);
    let previousDate = '', previousKm = 0;
    for (const input of array(o.readings)) {
      const r = object(input, ['date','km','minimumKm']);
      const d = date(r.date), km = num(r.km), min = num(r.minimumKm);
      if (d <= previousDate || km < previousKm || km < min) invalid();
      previousDate = d; previousKm = km;
    }
    if (previousKm > num(v.currentKm)) invalid();
  }
}
function verifyRecords(value: unknown, required: string[], optional: string[], validator: (r: Obj) => void): Obj[] {
  const ids = new Set<string>();
  return array(value).map((raw) => {
    const r = object(raw, ['id','date','cost', ...required], optional);
    const key = id(r.id);
    if (ids.has(key)) invalid();
    ids.add(key); date(r.date); num(r.cost);
    opt(r, 'km', num); opt(r, 'photoUris', photos);
    validator(r);
    return r;
  });
}

/** Validate the entire portable backup before writing anything; reject external URIs and unknown fields. */
export function validateCarBackup(input: unknown): CarBackup {
  const b = object(input, ['app','version','exportedAt','data'], ['photosIncluded']);
  opt(b, 'photosIncluded', bool);
  if (b.app !== 'my-car-maintenance' || b.version !== 1) invalid();
  timestamp(b.exportedAt);
  const d = object(b.data, ['vehicle','history','repairs','inspections','marchamos']);
  verifyVehicle(d.vehicle);
  verifyRecords(d.history, ['km','workshop','serviceCode'], ['includesRadiator','completedTaskIds','photoUris','nextIntervalKm'], (r) => {
    text(r.workshop); id(r.serviceCode); opt(r, 'includesRadiator', bool); opt(r, 'completedTaskIds', strings); opt(r, 'nextIntervalKm', (value) => { if (!validServiceInterval(value)) invalid(); });
  });
  verifyRecords(d.repairs, ['description'], ['workshop','km','photoUris'], (r) => { if (!text(r.description).trim()) invalid(); opt(r, 'workshop', text); });
  const inspections = verifyRecords(d.inspections, ['type','result','defects'], ['km','initialId','photoUris','officialDate','plate'], (r) => {
    if (!['initial','partial','full'].some((v) => v === r.type) || !['passed','failed'].some((v) => v === r.result)) invalid();
    if (r.type === 'initial' && r.initialId !== undefined) invalid();
    if (r.type !== 'initial') id(r.initialId);
    array(r.defects, 1000).forEach((raw) => {
      const defect = object(raw, ['severity','description']);
      if (!INSPECTION_SEVERITIES.some((s) => s === defect.severity)) invalid();
      if (!text(defect.description).trim()) invalid();
    });
    opt(r, 'plate', text);
    opt(r, 'officialDate', (value) => { if (date(value) < date(r.date)) invalid(); });
  });
  const initial = new Map(inspections.filter((r) => r.type === 'initial').map((r) => [r.id, r.date]));
  for (const r of inspections) if (r.type !== 'initial') {
    const original = initial.get(r.initialId);
    if (typeof original !== 'string' || date(r.date) < original) invalid();
  }
  verifyRecords(d.marchamos, ['coverageYear'], ['km','plate'], (r) => { year(r.coverageYear); opt(r, 'plate', text); });
  if (!d.vehicle && [d.history, d.repairs, d.inspections, d.marchamos].some((v) => array(v).length > 0)) invalid();
  if (b.photosIncluded === false) {
    const photoRecords = [d.vehicle, ...array(d.history), ...array(d.repairs), ...array(d.inspections)];
    if (photoRecords.some((v) => v !== null && (v as Obj).photoUris !== undefined && array((v as Obj).photoUris).length > 0)) invalid();
  }
  return input as CarBackup;
}

// Count UTF-8 bytes without relying on a browser-only TextEncoder implementation.
export function assertBackupSize(value: string): void {
  if (value.length > MAX_BACKUP_BYTES) throw new Error('El respaldo supera el límite de 64 MB.');
  let bytes = 0;
  for (const ch of value) {
    const code = ch.codePointAt(0)!;
    bytes += code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
    if (bytes > MAX_BACKUP_BYTES) throw new Error('El respaldo supera el límite de 64 MB.');
  }
}
export function parseCarBackup(serialized: string): CarBackup {
  assertBackupSize(serialized);
  let value: unknown;
  try { value = JSON.parse(serialized); } catch { return invalid(); }
  return validateCarBackup(value);
}
export function serializeCarBackup(data: BackupData, now = new Date(), photosIncluded = true): string {
  const backup = validateCarBackup({ app: 'my-car-maintenance', version: 1, exportedAt: now.toISOString(), photosIncluded, data });
  const result = JSON.stringify(backup);
  assertBackupSize(result);
  return result;
}
