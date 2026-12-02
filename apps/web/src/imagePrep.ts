// Pictures for the server (docs/ADMIN_KATALOG.md §7), made in the browser: no image library on the server.
/** A picture made ready in the browser (docs/ADMIN_KATALOG.md §7): long side ≤ 2000 px, plus a WebP thumbnail —
 * boards: the centre cut to 4:3, 480 × 360; anything else: long side 400. */
export async function prepare(file: File, board = false): Promise<{ data: string; thumb: string }> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Slika mora biti PNG, JPG ili WebP.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Slika je veća od 5 MB.');
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('Slika nije pročitana — fajl je oštećen ili nije slika.'); });
  const scaled = async (max: number, type: string, crop43 = false) => {
    const c = document.createElement('canvas');
    // source rect: the whole picture, or its largest centred 4:3 part
    const sw = crop43 ? Math.min(bmp.width, bmp.height * 4 / 3) : bmp.width, sh = crop43 ? sw * 3 / 4 : bmp.height;
    const k = crop43 ? 480 / sw : Math.min(1, max / Math.max(bmp.width, bmp.height));
    c.width = Math.round(sw * k); c.height = Math.round(sh * k);
    c.getContext('2d')!.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    return new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('Slika nije pročitana.'))), type, 0.88));
  };
  const b64 = async (b: Blob) => { const s = new Uint8Array(await b.arrayBuffer()); let t = ''; for (let i = 0; i < s.length; i += 0x8000) t += String.fromCharCode(...s.subarray(i, i + 0x8000)); return btoa(t); };
  const big = Math.max(bmp.width, bmp.height) > 2000 ? await scaled(2000, file.type === 'image/png' ? 'image/png' : 'image/jpeg') : file;
  return { data: await b64(big), thumb: await b64(await scaled(400, 'image/webp', board)) };
}

