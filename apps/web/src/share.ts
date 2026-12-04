// Sending files from the app (quote, cut list, inquiries): the system share sheet with the files attached (iPad/phone:
// Mail, Viber, WhatsApp…). Safari refuses share() when the tap is too long ago (a PDF took a moment): `ready` then holds the
// data and a "… pošalji" button sends it on the next tap; if the browser refuses again (desktop Chrome refuses some file types,
// e.g. XLSX), the files are downloaded and `note` says so. Without file sharing (desktop) the caller downloads instead.
import { zipSync } from 'fflate';
import { useState } from 'react';

export function useShare() {
  const [ready, setReady] = useState<ShareData | null>(null);
  const [note, setNote] = useState('');
  /** true = handled (shared, cancelled or waiting for a tap); false = this browser cannot share files. */
  async function share(data: ShareData): Promise<boolean> {
    if (!navigator.canShare?.(data)) return false;
    setNote('');
    try { await navigator.share(data); setReady(null); }
    catch (e) {
      const name = (e as Error).name;
      if (name === 'NotAllowedError') setReady(data);
      else if (name !== 'AbortError') throw e;
    }
    return true;
  }
  async function retry() {
    if (!ready) return;
    setReady(null);
    try { await navigator.share(ready); }
    catch (e) {
      if ((e as Error).name === 'AbortError') return;
      downloadFiles(ready.files ?? []);
      setNote('Ovaj browser ne dozvoljava slanje fajlova — preuzeti su, priloži ih u poruku.');
    }
  }
  return { share, ready, retry, note };
}

/** Downloads the files: one file as it is, several as one ZIP `<folder>.zip` with the files in the folder `<folder>/`
 *  (user 2026-12-04: „export svega da se exportuje u folderu, ili neki zip“; one download also avoids Chrome keeping only the
 *  last of several downloads). `folder` defaults to the first file's name without its extension. */
export function downloadFiles(files: File[], folder?: string) {
  if (!files.length) return;
  const save = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  if (files.length === 1) { save(files[0], files[0].name); return; }
  const dir = folder ?? files[0].name.replace(/\.[^.]+$/, '');
  void Promise.all(files.map(async f => [`${dir}/${f.name}`, new Uint8Array(await f.arrayBuffer())] as const))
    .then(entries => save(new Blob([zipSync(Object.fromEntries(entries), { level: 6 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' }), `${dir}.zip`));
}
