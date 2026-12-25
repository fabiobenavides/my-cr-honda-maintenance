import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { decodePhotoData, MAX_BACKUP_BYTES, MAX_PHOTO_BYTES, parseCarBackup, type CarBackup } from './backup-model';
import { deletePhoto, photoDir, type PhotoKind } from './photos';

function missingPhoto(): never {
  throw new Error('No pudimos leer una foto del historial. No se creó un respaldo incompleto.');
}

function photoMime(filename: string): string {
  const ext = filename.split('.').at(-1)?.toLowerCase();
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext && ['png','webp','gif','heic','heif','bmp'].includes(ext)) return 'image/' + ext;
  return missingPhoto();
}

export async function readPortablePhoto(uri: string, kind: PhotoKind): Promise<string> {
  if (uri.startsWith('data:')) { decodePhotoData(uri); return uri; }
  if (Platform.OS === 'web') {
    // Blob URLs are local to the current web session. Never fetch a remote or
    // supplied file:// URL, even if an old record happens to contain one.
    if (!uri.startsWith('blob:')) return missingPhoto();
    try {
      const result = await fetch(uri);
      if (!result.ok) return missingPhoto();
      const blob = await result.blob();
      if (blob.size > MAX_PHOTO_BYTES) return missingPhoto();
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      decodePhotoData(data);
      return data;
    } catch { return missingPhoto(); }
  }
  const { Directory, File, Paths } = await import('expo-file-system');
  const dir = new Directory(Paths.document, photoDir(kind));
  const prefix = dir.uri.replace(/\/$/, '') + '/';
  const filename = uri.startsWith(prefix) ? uri.slice(prefix.length) : '';
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9]+$/.test(filename)) return missingPhoto();
  try {
    const file = new File(dir, filename);
    if (!file.exists || file.size > MAX_PHOTO_BYTES) return missingPhoto();
    const data = 'data:' + photoMime(filename) + ';base64,' + await file.base64();
    decodePhotoData(data);
    return data;
  } catch { return missingPhoto(); }
}

export async function writePortablePhoto(data: string, kind: PhotoKind): Promise<string> {
  const photo = decodePhotoData(data);
  if (Platform.OS === 'web') return data;
  const { Directory, File, Paths } = await import('expo-file-system');
  const dir = new Directory(Paths.document, photoDir(kind));
  if (!dir.exists) await dir.create({ intermediates: true, idempotent: true });
  const dest = new File(dir, 'restored-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.' + photo.extension);
  if (dest.exists) throw new Error('No pudimos crear un archivo de foto único.');
  try {
    await dest.create({ overwrite: false });
    await dest.write(photo.base64, { encoding: 'base64' });
    return dest.uri;
  } catch (error) {
    await deletePhoto(dest.uri, kind);
    throw error;
  }
}

export async function shareBackup(serialized: string): Promise<void> {
  const filename = 'my-car-maintenance-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([serialized], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url; link.download = filename;
    try { document.body.append(link); link.click(); }
    finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 30_000); }
    return;
  }
  if (!await Sharing.isAvailableAsync()) throw new Error('No está disponible el menú para compartir archivos.');
  const { File, Paths } = await import('expo-file-system');
  // Cache only, not remote. The share target is chosen by the person.
  const file = new File(Paths.cache, filename);
  await file.create({ overwrite: false });
  await file.write(serialized);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Guardar o compartir respaldo' });
}

export async function pickNativeBackup(): Promise<CarBackup | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ['application/json','text/plain','application/octet-stream'], copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  if (asset.size != null && asset.size > MAX_BACKUP_BYTES) throw new Error('El respaldo supera el límite de 64 MB.');
  const { File } = await import('expo-file-system');
  const file = new File(asset.uri);
  if (file.size > MAX_BACKUP_BYTES) throw new Error('El respaldo supera el límite de 64 MB.');
  return parseCarBackup(await file.text());
}

export function pickWebBackup(): Promise<CarBackup | null> {
  // Expo document-picker does not guarantee browser cancellation events.
  // Use a local input with the standardized cancel event; never upload.
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json'; input.style.display = 'none';
    const cleanup = () => input.remove();
    input.addEventListener('cancel', () => { cleanup(); resolve(null); }, { once: true });
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      cleanup();
      if (!file) { resolve(null); return; }
      try {
        if (file.size > MAX_BACKUP_BYTES) throw new Error('El respaldo supera el límite de 64 MB.');
        resolve(parseCarBackup(await file.text()));
      } catch (error) { reject(error); }
    }, { once: true });
    document.body.append(input);
    input.click();
  });
}
