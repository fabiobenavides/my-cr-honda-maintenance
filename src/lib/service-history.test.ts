import { describe, expect, it, jest } from '@jest/globals';
import type { ServiceRecord } from '../types';
import { createServiceHistoryWriter } from './service-history';

const first: ServiceRecord = {
  id: 'revision-1', date: '2026-11-01', km: 40_000, serviceCode: 'B',
  workshop: 'FACO', cost: 45_000, completedTaskIds: ['aceite'], photoUris: ['original', 'guardar'],
};
const second: ServiceRecord = {
  ...first, id: 'revision-2', date: '2026-11-20', km: 45_000, photoUris: ['otra'],
};

describe('edición de revisiones guardadas', () => {
  it('espera el guardado, conserva el ID, actualiza el orden y borra solo fotos retiradas', async () => {
    let finish!: () => void;
    const persist = jest.fn((_records: ServiceRecord[]) => new Promise<void>((resolve) => {
      finish = resolve;
    }));
    const publish = jest.fn();
    const deletePhoto = jest.fn(async (_uri: string) => {});
    const writer = createServiceHistoryWriter(persist, publish, deletePhoto);
    writer.initialize([second, first]);
    publish.mockClear();

    const pending = writer.update(first.id, {
      date: '2026-11-25', km: 46_000, cost: 47_000, photoUris: ['guardar', 'nueva'],
    });
    await Promise.resolve();
    const updated = { ...first, date: '2026-11-25', km: 46_000, cost: 47_000, photoUris: ['guardar', 'nueva'] };
    expect(persist).toHaveBeenCalledWith([updated, second]);
    expect(publish).not.toHaveBeenCalled();
    expect(deletePhoto).not.toHaveBeenCalled();

    finish();
    await pending;
    expect(publish).toHaveBeenCalledWith([updated, second]);
    expect(deletePhoto).toHaveBeenCalledTimes(1);
    expect(deletePhoto).toHaveBeenCalledWith('original');
  });

  it('preserva el registro y sus fotos al fallar la escritura, y permite reintentar', async () => {
    const persist = jest.fn(async (_records: ServiceRecord[]) => {});
    persist.mockRejectedValueOnce(new Error('Sin espacio'));
    const publish = jest.fn();
    const deletePhoto = jest.fn(async (_uri: string) => {});
    const writer = createServiceHistoryWriter(persist, publish, deletePhoto);
    writer.initialize([first]);
    publish.mockClear();

    await expect(writer.update(first.id, { photoUris: [] })).rejects.toThrow('Sin espacio');
    expect(publish).not.toHaveBeenCalled();
    expect(deletePhoto).not.toHaveBeenCalled();

    await writer.update(first.id, { workshop: 'Taller de prueba' });
    expect(publish).toHaveBeenCalledWith([{ ...first, workshop: 'Taller de prueba' }]);
    expect(deletePhoto).not.toHaveBeenCalled();
  });

  it('conserva ambos cambios al marcar dos tareas pendientes rápidamente', async () => {
    const persist = jest.fn(async (_records: ServiceRecord[]) => {});
    const writer = createServiceHistoryWriter(persist, jest.fn(), async () => {});
    writer.initialize([first]);
    await Promise.all(['frenos', 'llantas'].map((taskId) =>
      writer.update(first.id, (record) => ({
        completedTaskIds: [...(record.completedTaskIds ?? []), taskId],
      })),
    ));
    expect(persist).toHaveBeenLastCalledWith([
      { ...first, completedTaskIds: ['aceite', 'frenos', 'llantas'] },
    ]);
  });

  it('no crea un registro si el que se intenta editar ya no existe', async () => {
    const persist = jest.fn(async (_records: ServiceRecord[]) => {});
    const writer = createServiceHistoryWriter(persist, jest.fn(), async () => {});
    writer.initialize([second]);
    await expect(writer.update(first.id, { cost: 0 })).rejects.toThrow('ya no existe');
    expect(persist).not.toHaveBeenCalled();
  });
});
