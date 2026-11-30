// Preferences and drafts (docs/BACKEND_MIGRATION.md step 6): help on/off, 3D view, panel sizes, chat dock, Pošalji drafts,
// the open project. In memory; signed in they are the user's "prefs" key on the server (remote.ts), signed out they last
// as long as the tab.
import { create } from 'zustand';

export const usePrefs = create<{ v: Record<string, string> }>()(() => ({ v: {} }));
export const getPref = (k: string): string | null => usePrefs.getState().v[k] ?? null;
export const usePref = (k: string): string | null => usePrefs(s => s.v[k] ?? null);
export function setPref(k: string, x: string | null) {
  if (getPref(k) === x) return;
  usePrefs.setState(s => { const v = { ...s.v }; if (x === null) delete v[k]; else v[k] = x; return { v }; });
}
