// Pictures as files on the server (docs/BACKEND_MIGRATION.md step 5): a store keeps an image as a data URL in memory, the
// server document keeps `file:<id>` (the bytes are in /files, not in the JSON). Uploaded once per image (cache by content).
import { api, apiFile } from './session';

const IMAGE = /^data:image\/(png|jpeg|webp);base64,/;
const MAX = 5 * 1024 * 1024;
const ids = new Map<string, string>(), urls = new Map<string, string>(); // data URL → file id, file id → data URL

export const isRef = (v: unknown): v is string => typeof v === 'string' && v.startsWith('file:');

/** The server form of a data URL: `file:<id>` (uploaded to `filesPath` the first time); other values stay as they are. */
export async function toRef(v: string, filesPath: string): Promise<string> {
  if (!IMAGE.test(v) || v.length > (MAX / 3) * 4 + 100) return v; // SVG (DXF underlay), too big: inline
  let id = ids.get(v);
  if (!id) {
    id = (await api<{ id: string }>('POST', filesPath, { data: v.slice(v.indexOf(',') + 1) })).id;
    ids.set(v, id); urls.set(id, v);
  }
  return `file:${id}`;
}

/** The data URL of a `file:<id>` (fetched once); other values stay as they are. */
export async function fromRef(v: string): Promise<string> {
  if (!isRef(v)) return v;
  const id = v.slice(5);
  let u = urls.get(id);
  if (!u) {
    const b = await apiFile(`/files/${id}`);
    u = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b); });
    urls.set(id, u); ids.set(u, id);
  }
  return u;
}

/** Where a store base's files go: the workshop's or the user's own. */
export const filesOf = (storeBase: string) => storeBase.replace(/\/store$/, '/files');
