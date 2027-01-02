import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { useEffect, useState } from 'react';

import { newId } from './db';
import { storage } from './firebase';
import type { StoredFile } from './types';

export type LocalFile = { id: string; name: string; uri: string; contentType: string };

/** Also enforced by storage.rules. */
export const MAX_MB = 5;
const MAX_BYTES = MAX_MB * 1024 * 1024;

/** Longest side in pixels, and JPEG quality. An ID stays readable; a face is only ever shown small. */
const DOCUMENT = { edge: 1600, compress: 0.65 };
const FACE = { edge: 720, compress: 0.65 };
type Quality = typeof DOCUMENT;

/** Phone photos are 4-10 MB. Every image goes through here and comes out as a few hundred KB, which keeps the Firebase bill down. */
async function shrink(uri: string, name: string, q: Quality): Promise<LocalFile> {
  let image = await ImageManipulator.manipulate(uri).renderAsync();
  const [w, h] = [image.width, image.height];
  if (Math.max(w, h) > q.edge) image = await ImageManipulator.manipulate(image).resize(w >= h ? { width: q.edge } : { height: q.edge }).renderAsync();
  const saved = await image.saveAsync({ compress: q.compress, format: SaveFormat.JPEG });
  return { id: newId(), name: `${name.replace(/\.[^.]+$/, '')}.jpg`, uri: saved.uri, contentType: 'image/jpeg' };
}

/** One at a time: several full-size photos in memory at once can crash a cheap phone. */
async function shrinkAll(list: { uri: string; name: string }[], q: Quality): Promise<LocalFile[]> {
  const out: LocalFile[] = [];
  for (const a of list) out.push(await shrink(a.uri, a.name, q));
  return out;
}

export async function takePhoto(name: string, face = false): Promise<LocalFile[]> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) throw new Error('Camera access is off. Allow it for Illam in your phone settings.');
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  return r.canceled ? [] : [await shrink(r.assets[0].uri, name, face ? FACE : DOCUMENT)];
}

export async function pickPhotos(name: string, face = false): Promise<LocalFile[]> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: !face, quality: 1 });
  if (r.canceled) return [];
  return shrinkAll(r.assets.map((a, i) => ({ uri: a.uri, name: a.fileName ?? `${name} ${i + 1}` })), face ? FACE : DOCUMENT);
}

export async function pickDocuments(): Promise<LocalFile[]> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png'], multiple: true, copyToCacheDirectory: true });
  if (r.canceled) return [];
  const isPdf = (a: { name: string; mimeType?: string }) => a.mimeType === 'application/pdf' || /\.pdf$/i.test(a.name);
  const pdfs = r.assets.filter(isPdf);
  // A PDF cannot be compressed here, so a big one is turned away.
  const big = pdfs.find((a) => (a.size ?? 0) > MAX_BYTES);
  if (big) throw new Error(`${big.name} is larger than ${MAX_MB} MB. Take a photo of it instead.`);
  return [
    ...pdfs.map((a) => ({ id: newId(), name: a.name, uri: a.uri, contentType: 'application/pdf' })),
    ...(await shrinkAll(r.assets.filter((a) => !isPdf(a)), DOCUMENT)),
  ];
}

/** XMLHttpRequest reads file:// paths on every platform; fetch does not. */
function toBlob(uri: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.onload = () => resolve(x.response as Blob);
    x.onerror = () => reject(new Error('Could not read the selected file.'));
    x.responseType = 'blob';
    x.open('GET', uri);
    x.send();
  });
}

/** Faces are kept apart from ID proofs, because staff may see only the faces. */
export async function upload(tenantId: string, file: LocalFile, folder: 'tenants' | 'photos' = 'tenants'): Promise<StoredFile> {
  const path = `${folder}/${tenantId}/${file.id}`;
  const blob = await toBlob(file.uri);
  if (blob.size > MAX_BYTES) throw new Error(`${file.name} is larger than ${MAX_MB} MB.`);
  try {
    // Files never change under the same name, so phones may keep them instead of downloading again.
    await uploadBytes(ref(storage, path), blob, { contentType: file.contentType, cacheControl: 'private, max-age=31536000, immutable' });
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'storage/unknown' || code === 'storage/object-not-found' || code === 'storage/bucket-not-found') {
      throw new Error('Could not upload the file. Check that Storage is set up in Firebase.');
    }
    throw e;
  }
  return { id: file.id, name: file.name, path, contentType: file.contentType };
}

/** Best effort: a leftover file is harmless, and nothing can list or open it from the app. */
export async function removeFiles(files: { path: string }[]) {
  await Promise.allSettled(files.map((f) => deleteObject(ref(storage, f.path))));
}

const urls = new Map<string, Promise<string>>();
export function fileUrl(path: string): Promise<string> {
  let url = urls.get(path);
  if (!url) {
    url = getDownloadURL(ref(storage, path));
    urls.set(path, url);
    url.catch(() => urls.delete(path));
  }
  return url;
}

export function useFileUrl(path: string | undefined): string | undefined {
  const [loaded, setLoaded] = useState<{ path: string; url: string }>();
  useEffect(() => {
    if (!path) return;
    let live = true;
    fileUrl(path).then((url) => live && setLoaded({ path, url }), () => {});
    return () => { live = false; };
  }, [path]);
  return loaded?.path === path ? loaded?.url : undefined;
}
