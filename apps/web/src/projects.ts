// Projects of the workshop and "Nastavi gde si stao" (docs/TOK_PROJEKTA.md, design/Projekti.dc.html).
// The open project lives in store.ts; every change of it is copied here with the time, so Projekti can list them all.
// Resume = the last project screen per project (route + label), saved on every screen change, plus what each screen
// remembers (`ui`: selection, zoom / pan, tab — useResumed).
// Signed in, sync.ts copies the list to the workshop's projects on the server (serverId / pushedAt below); signed out it is
// this tab's memory only (docs/BACKEND_MIGRATION.md step 4; an old `kroj-projects` copy is taken in once, see below).
import type { Project } from 'engine';
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useProject } from './store';

export interface Resume { path: string; label: string; at: string; ui?: Record<string, unknown> }
export interface StoredProject {
  project: Project; updatedAt: string; resume?: Resume;
  /** sync.ts: id on the server, its last known `updatedAt`, and the local `updatedAt` last sent. */
  serverId?: string; serverUpdatedAt?: string; pushedAt?: string;
}

export const useProjects = create<{ list: Record<string, StoredProject>; remove: (id: string) => void }>()(
  set => ({ list: {}, remove: id => set(s => { const { [id]: _, ...list } = s.list; return { list }; }) }),
);
export const LEGACY_PROJECTS = 'kroj-projects';
try {
  const list = (JSON.parse(localStorage.getItem(LEGACY_PROJECTS) ?? 'null') as { state?: { list?: Record<string, StoredProject> } } | null)?.state?.list;
  if (list) useProjects.setState({ list });
} catch { /* private mode or a broken copy */ }

/** A new id for a project made now (Brzi start, empty room, AI). */
export const newProjectId = () => `p-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function store(p: Project, resume?: Resume) {
  useProjects.setState(s => ({ list: { ...s.list, [p.id]: { ...s.list[p.id], project: p, updatedAt: new Date().toISOString(), resume: resume ?? s.list[p.id]?.resume } } }));
}
// Keep the list in step with the open project (also the one already open when the app starts).
useProject.subscribe((s, prev) => { if (s.project && s.project !== prev.project) store(s.project); });
const open = useProject.getState().project;
if (open && useProjects.getState().list[open.id]?.project !== open) store(open);

/** Query parameter of project screens with the open project's server id (main.tsx ResumeTracker, sync.ts reopen). */
export const PROJECT_PARAM = 'p';
/** A screen that shows the open project (workshop steps and the customer's planner). */
export const isProjectPath = (path: string) => resumeLabel(path) !== null || /^\/kupac\/(prostor|zid|prilagodjeni|izgled|pregled|posalji)\b/.test(path);

/** Screen of a project route, as the resume button names it ("Elementi · D2"). Null = not a project screen. */
export function resumeLabel(path: string): string | null {
  const [, a, b] = path.split('?')[0].split('/');
  switch (a) {
    case 'projekat': return 'Prostor';
    case 'zid': return b ? `Prostor · Zid ${decodeURIComponent(b)}` : 'Prostor';
    case 'nacrti': return 'Nacrti';
    case '3d': return '3D';
    case 'element': return `Elementi · ${decodeURIComponent(b ?? '')}`;
    case 'prilagodjeni': return 'Elementi · prilagođeni';
    case 'krojna-lista': return 'Krojna lista';
    case 'poredjenje': return 'Krojna lista · poređenje';
    case 'ponuda': return 'Ponuda';
    default: return null;
  }
}

/** Remembers the screen of the open project (called on every route change). */
export function saveResume(path: string) {
  const p = useProject.getState().project, label = resumeLabel(path);
  if (!p || !label) return;
  const cur = useProjects.getState().list[p.id];
  if (cur?.resume?.path === path) return;
  store(cur?.project ?? p, { path, label, at: new Date().toISOString(), ...(cur?.resume?.ui && { ui: cur.resume.ui }) });
}

/** Screen state kept per project for "Nastavi gde si stao" (selection, zoom / pan, tab); `key` like 'editor.view'.
 * Saving waits 400 ms (panning changes it on every pointer move) and does not count as an edit of the project. */
export function useResumed<T>(key: string, initial: T): [T, (v: T | ((prev: T) => T)) => void] {
  const id = useProject(s => s.project?.id);
  const stored = () => (id ? useProjects.getState().list[id]?.resume?.ui?.[key] as T | undefined : undefined);
  const [value, setValue] = useState<T>(() => stored() ?? initial);
  const loaded = useRef(id);
  // Another project opened on the same screen (Učitaj primer, Novi prazan prostor): its remembered state, if it has one
  // (else the screen's own reset, e.g. the empty room's 8 m view, stays).
  useEffect(() => { if (loaded.current !== id) { loaded.current = id; const v = stored(); if (v !== undefined) setValue(v); } }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const timer = useRef<number>(undefined);
  const set = (v: T | ((prev: T) => T)) => setValue(prev => {
    const next = typeof v === 'function' ? (v as (p: T) => T)(prev) : v;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (!id) return;
      useProjects.setState(s => {
        const cur = s.list[id];
        return cur?.resume ? { list: { ...s.list, [id]: { ...cur, resume: { ...cur.resume, ui: { ...cur.resume.ui, [key]: next } } } } } : s;
      });
    }, 400);
    return next;
  });
  return [value, set];
}

/** "danas, 21:48", "juče, 17:05", "pre 3 dana", "pre 1 nedelje", "12. 11." (design Projekti). */
export function editedText(iso: string, now = new Date()) {
  const d = new Date(iso), day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86400000), time = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (days <= 0) return `danas, ${time}`;
  if (days === 1) return `juče, ${time}`;
  if (days < 7) return `pre ${days} dana`;
  if (days < 28) return `pre ${Math.floor(days / 7)} nedelje`;
  return `${d.getDate()}. ${d.getMonth() + 1}.`;
}
