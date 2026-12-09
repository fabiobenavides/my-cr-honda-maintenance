import { MAX_SERVICE_PHOTOS, optionalPhotoUris } from './photos';

export type ServicePhotoDraft =
  | { kind: 'saved'; uri: string }
  | { kind: 'picked'; uri: string; mimeType?: string };

/** Copy only newly picked photos, and only after the user submits. */
export async function saveServiceWithDraftPhotos(
  draft: ServicePhotoDraft[],
  copyPhoto: (uri: string, mimeType?: string) => Promise<string>,
  removePhoto: (uri: string) => Promise<void>,
  save: (photoUris: string[] | undefined) => Promise<void>,
): Promise<void> {
  const copied: string[] = [];
  const uris: string[] = [];
  try {
    for (const photo of draft.slice(0, MAX_SERVICE_PHOTOS)) {
      if (photo.kind === 'saved') {
        uris.push(photo.uri);
      } else {
        const uri = await copyPhoto(photo.uri, photo.mimeType);
        copied.push(uri);
        uris.push(uri);
      }
    }
    await save(optionalPhotoUris(uris, MAX_SERVICE_PHOTOS));
  } catch (error) {
    await Promise.allSettled(copied.map((uri) => removePhoto(uri)));
    throw error;
  }
}
