import { describe, expect, it, jest } from '@jest/globals';
import { saveServiceWithDraftPhotos, type ServicePhotoDraft } from './service-photo-draft';

jest.mock('react-native', () => ({ Platform: { OS: 'web' } }));

const photos: ServicePhotoDraft[] = [
  { kind: 'saved', uri: 'original' },
  { kind: 'picked', uri: 'temporal', mimeType: 'image/jpeg' },
];

describe('fotos del borrador de una revisión', () => {
  it('copia solo las nuevas y conserva las referencias de las originales', async () => {
    const copy = jest.fn(async (_uri: string, _mimeType?: string) => 'nueva');
    const remove = jest.fn(async (_uri: string) => {});
    const save = jest.fn(async (_uris: string[] | undefined) => {});
    await saveServiceWithDraftPhotos(photos, copy, remove, save);
    expect(copy).toHaveBeenCalledTimes(1);
    expect(copy).toHaveBeenCalledWith('temporal', 'image/jpeg');
    expect(save).toHaveBeenCalledWith(['original', 'nueva']);
    expect(remove).not.toHaveBeenCalled();
  });

  it('si no se guarda el registro, limpia las nuevas sin eliminar las originales', async () => {
    const remove = jest.fn(async (_uri: string) => {});
    await expect(saveServiceWithDraftPhotos(
      photos, async () => 'nueva', remove, async () => { throw new Error('Sin espacio'); },
    )).rejects.toThrow('Sin espacio');
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith('nueva');
  });

  it('si falla una copia, limpia las copias previas y no cambia el registro', async () => {
    const copy = jest.fn(async (_uri: string, _mimeType?: string) => 'nueva');
    copy.mockResolvedValueOnce('nueva').mockRejectedValueOnce(new Error('Sin archivo'));
    const remove = jest.fn(async (_uri: string) => {});
    const save = jest.fn(async (_uris: string[] | undefined) => {});
    await expect(saveServiceWithDraftPhotos(
      [...photos, { kind: 'picked', uri: 'faltante' }], copy, remove, save,
    )).rejects.toThrow('Sin archivo');
    expect(save).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledWith('nueva');
  });
});
