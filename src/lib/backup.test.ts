import { describe, expect, test, jest } from '@jest/globals';
import { type BackupData, parseCarBackup, serializeCarBackup } from './backup-model';
import { makePortableBackup, restorePortableBackup } from './backup-transfer';
import type { PhotoKind } from './photos';

const image = 'data:image/png;base64,iVBORw0KGgo=';
const data: BackupData = {
  vehicle: { brand:'Honda',dealerId:'faco',model:'CR-V',year:2021,currentKm:46000,avgKmPerMonth:900,updatedAt:'2026-12-20T14:00:00.000Z',plate:'ABC121',
    odometer:{startingKm:45000,readings:[{date:'2026-12-01',km:45000,minimumKm:44000},{date:'2026-12-20',km:46000,minimumKm:45000}]}, photoUris:[image]},
  history:[{id:'service',date:'2026-11-30',km:45000,workshop:'FACO',cost:120000.50,serviceCode:'A',completedTaskIds:['oil'],photoUris:[image]}],
  repairs:[{id:'repair',date:'2026-12-02',description:'Reparación',cost:1000,km:45200,photoUris:[image]}],
  inspections:[
    {id:'first',date:'2026-12-10',type:'initial',result:'failed',cost:7000,defects:[{severity:'Grave',description:'Emisiones'}],photoUris:[image]},
    {id:'pass',date:'2026-12-20',type:'partial',initialId:'first',result:'passed',cost:2500,km:46000,defects:[],officialDate:'2029-01-31',photoUris:[image]},
  ],
  marchamos:[{id:'marchamo',coverageYear:2027,date:'2026-12-20',cost:120000,km:46000,plate:'ABC121'}],
};
const now = new Date('2026-12-24T14:00:00.000Z');

describe('portable car maintenance backup', () => {
  test('preserves all data, history, photos, task completion, and exact official validity', () => {
    const backup = parseCarBackup(serializeCarBackup(data, now));
    expect(backup.data).toEqual(data);
    expect(backup.data.inspections[1].officialDate).toBe('2029-01-31');
    expect(backup.app).toBe('my-car-maintenance');
  });
  test('supports old records without optional fields and empty onboarding', () => {
    const empty: BackupData = { vehicle:null, history:[], repairs:[], inspections:[], marchamos:[] };
    expect(parseCarBackup(serializeCarBackup(empty)).data).toEqual(empty);
    const old: BackupData = {...empty,vehicle:{brand:'Honda',dealerId:'faco',model:'Civic',year:2010,currentKm:90000,avgKmPerMonth:500,updatedAt:now.toISOString()}};
    expect(parseCarBackup(serializeCarBackup(old)).data).toEqual(old);
  });
  test('rejects unknown app and version, malformed and cross-app backups, unsafe URLs and bad references', () => {
    const base = JSON.parse(serializeCarBackup(data,now));
    const cases = [
      {...base,app:'maleta-lista'},
      {...base,version:2},
      {...base,data:{...base.data,vehicle:{...base.data.vehicle,photoUris:['https://example.com/photo.png']}}},
      {...base,data:{...base.data,vehicle:{...base.data.vehicle,photoUris:['data:image/svg+xml;base64,AAAA']}}},
      {...base,data:{...base.data,vehicle:{...base.data.vehicle,currentKm:-1}}},
      {...base,data:{...base.data,inspections:[...base.data.inspections,{...base.data.inspections[1],id:'other',initialId:'missing'}]}},
      {...base,data:{...base.data,history:[base.data.history[0],base.data.history[0]]}},
      {...base,data:{...base.data,marchamos:[{...base.data.marchamos[0],date:'2026-02-30'}]}},
    ];
    for (const item of cases) expect(() => parseCarBackup(JSON.stringify(item))).toThrow();
    expect(() => parseCarBackup('{broken')).toThrow();
  });
  test('exports local photos with their record association and fails if any are missing', async () => {
    const read = jest.fn(async (_uri: string, _kind: PhotoKind) => image);
    const native = {...data, vehicle:{...data.vehicle!,photoUris:['file:///docs/vehicle-photos/a.png']}};
    expect(parseCarBackup(await makePortableBackup(native, read, now)).data).toEqual(data);
    expect(read).toHaveBeenCalledWith('file:///docs/vehicle-photos/a.png','vehicle');
    await expect(makePortableBackup(native, async () => {throw Error('missing')})).rejects.toThrow('missing');
  });
  test('cancel does not create files or write storage; restore creates distinct staged files and commits once', async () => {
    const backup = parseCarBackup(serializeCarBackup(data,now));
    let n = 0;
    const write = jest.fn(async (_photo: string, kind: PhotoKind) => 'file:///restored/' + kind + '/photo-' + ++n);
    const remove = jest.fn(async () => {});
    const save = jest.fn(async (_data: BackupData) => {});
    await expect(restorePortableBackup(backup,false,write,remove,save)).resolves.toBeNull();
    expect(write).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled();
    const restored = await restorePortableBackup(backup,true,write,remove,save);
    expect(write).toHaveBeenCalledTimes(5);
    expect(save).toHaveBeenCalledTimes(1); expect(save).toHaveBeenCalledWith(restored!);
    expect(remove).not.toHaveBeenCalled();
    expect(restored?.inspections[1].officialDate).toBe('2029-01-31');
    expect(restored?.vehicle?.photoUris).toEqual(['file:///restored/vehicle/photo-1']);
    expect(backup.data).toEqual(data);
  });
  test('removes only newly staged photos after file or storage failure, never commits a partial import', async () => {
    const backup = parseCarBackup(serializeCarBackup(data));
    let n = 0;
    const write = jest.fn(async () => {if (++n === 3) throw Error('no space'); return 'new-'+n;});
    const remove = jest.fn(async () => {});
    const save = jest.fn(async () => {});
    await expect(restorePortableBackup(backup,true,write,remove,save)).rejects.toThrow('no space');
    expect(save).not.toHaveBeenCalled();
    expect(remove.mock.calls).toEqual([['new-1','vehicle'],['new-2','service']]);
    remove.mockClear();
    const all = jest.fn(async (_p: string,kind: PhotoKind) => 'new-'+kind+'-'+ ++n);
    await expect(restorePortableBackup(backup,true,all,remove,async () => {throw Error('storage full')})).rejects.toThrow('storage full');
    expect(remove).toHaveBeenCalledTimes(5);
    expect(backup.data).toEqual(data);
  });
});

describe('photo-free backups', () => {
  test('exports all records without reading or changing any original photo, even if missing', async () => {
    const { withoutBackupPhotos } = await import('./backup-transfer');
    const original = JSON.stringify(data);
    const read = jest.fn(async (_uri: string, _kind: PhotoKind) => { throw Error('missing'); });
    const serialized = await makePortableBackup(data, read, now, false);
    const backup = parseCarBackup(serialized);
    expect(read).not.toHaveBeenCalled();
    expect(backup.photosIncluded).toBe(false);
    expect(backup.data).toEqual(withoutBackupPhotos(data));
    expect(JSON.stringify(data)).toBe(original);
    expect(backup.data.inspections[1].officialDate).toBe('2029-01-31');
    expect(backup.data.vehicle?.photoUris).toBeUndefined();
    expect(backup.data.history[0].photoUris).toBeUndefined();
    expect(backup.data.repairs[0].photoUris).toBeUndefined();
    expect(backup.data.inspections[1].photoUris).toBeUndefined();
    const write = jest.fn(async () => image);
    const persist = jest.fn(async (_d: BackupData) => {});
    await restorePortableBackup(backup, true, write, async () => {}, persist);
    expect(write).not.toHaveBeenCalled();
    expect(persist).toHaveBeenCalledWith(backup.data);
  });

  test('includes images by default and accepts older v1 backups without the flag', async () => {
    const read = jest.fn(async (_uri: string, _kind: PhotoKind) => image);
    const backup = parseCarBackup(await makePortableBackup(data, read, now));
    expect(backup.photosIncluded).toBe(true);
    expect(backup.data).toEqual(data);
    const { photosIncluded: _flag, ...old } = backup;
    expect(parseCarBackup(JSON.stringify(old)).data).toEqual(data);
    expect(() => parseCarBackup(JSON.stringify({...backup,photosIncluded:false}))).toThrow();
  });
});

test('roundtrip de intervalos de próxima revisión y compatibilidad con respaldo legado', () => {
  const updated: BackupData = {...data, history: [{...data.history[0], nextIntervalKm: 7500}]};
  expect(parseCarBackup(serializeCarBackup(updated)).data).toEqual(updated);
  expect(parseCarBackup(serializeCarBackup(data)).data.history[0].nextIntervalKm).toBeUndefined();
  for (const nextIntervalKm of [0, -1, 1.5, 100001]) {
    expect(() => serializeCarBackup({...data,history:[{...data.history[0],nextIntervalKm}]})).toThrow();
  }
});
