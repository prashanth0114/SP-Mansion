import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { useEffect, useState } from 'react';

import { newId } from './db';
import { storage } from './firebase';
import type { StoredFile } from './types';

export type LocalFile = { id: string; name: string; uri: string; contentType: string };

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_EDGE = 1600;

/** Phone photos are 4-10 MB. This keeps ID text readable at a few hundred KB. */
async function shrink(a: { uri: string; width?: number; height?: number }, name: string): Promise<LocalFile> {
  const context = ImageManipulator.manipulate(a.uri);
  const [w, h] = [a.width ?? 0, a.height ?? 0];
  if (Math.max(w, h) > MAX_EDGE) context.resize(w >= h ? { width: MAX_EDGE } : { height: MAX_EDGE });
  const saved = await (await context.renderAsync()).saveAsync({ compress: 0.75, format: SaveFormat.JPEG });
  return { id: newId(), name: `${name.replace(/\.[^.]+$/, '')}.jpg`, uri: saved.uri, contentType: 'image/jpeg' };
}

export async function takePhoto(name: string): Promise<LocalFile[]> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) throw new Error('Camera access is off. Allow it for Illam in your phone settings.');
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  return r.canceled ? [] : [await shrink(r.assets[0], name)];
}

export async function pickPhotos(name: string, multiple: boolean): Promise<LocalFile[]> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: multiple, quality: 1 });
  if (r.canceled) return [];
  return Promise.all(r.assets.map((a, i) => shrink(a, a.fileName ?? `${name} ${i + 1}`)));
}

export async function pickDocuments(multiple = true): Promise<LocalFile[]> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png'], multiple, copyToCacheDirectory: true });
  if (r.canceled) return [];
  const files = r.assets.map((a) => ({
    id: newId(), name: a.name, uri: a.uri, size: a.size ?? 0,
    contentType: a.mimeType ?? (/\.pdf$/i.test(a.name) ? 'application/pdf' : 'image/jpeg'),
  }));
  const big = files.find((f) => f.size > MAX_BYTES);
  if (big) throw new Error(`${big.name} is larger than 10 MB.`);
  return files.map(({ size: _, ...f }) => f);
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

export async function upload(tenantId: string, file: LocalFile): Promise<StoredFile> {
  const path = `tenants/${tenantId}/${file.id}`;
  await uploadBytes(ref(storage, path), await toBlob(file.uri), { contentType: file.contentType });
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
