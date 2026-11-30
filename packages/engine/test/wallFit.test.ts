// Uneven walls: every room in fixtures/rooms gives exactly its `expected` (tools/make_rooms.py, docs/NERAVNI_ZIDOVI.md §3).
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_FIT, fitRuns, wallFit, type Element, type Project } from '../src';

const dir = new URL('../../../fixtures/rooms/', import.meta.url);
const rooms = readdirSync(dir).filter(f => /^\d\d-.*\.json$/.test(f)).map(f => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));

const KIND = { base: 'base', wall: 'wall', tall: 'tall' } as const;
/** The room as a project: walls with their profile / plumb, one unit per run. */
function project(r: any): Project {
  const elements = r.runs.map((x: any, i: number): Element => ({ id: `E${i}`, label: `E${i}`, kind: KIND[x.band as keyof typeof KIND], wallId: x.wall,
    offset: x.from, width: x.to - x.from, height: 720, depth: 560, materials: { carcass: 'iv18', front: 'iv18' } }));
  return {
    id: r.id, name: r.name, unit: 'mm', presetId: 'en1116', rules: {} as Project['rules'], materials: {}, elements,
    room: { height: r.height, openings: [], installations: [],
      walls: r.walls.map((w: any) => ({ id: w.id, length: w.length, thickness: w.thickness, angleToPrev: 0, a: { x: w.a[0], y: w.a[1] }, b: { x: w.b[0], y: w.b[1] },
        ...(w.profile.length && { profile: w.profile }), ...(w.plumb && { plumb: w.plumb }) })),
      ...(r.floor && { floor: [{ wallId: r.floor.wall, start: r.floor.start, end: r.floor.end }] }) },
  };
}

/** Same shape and strings; numbers within `tol`. */
function close(got: unknown, want: unknown, tol: number, path = ''): void {
  if (typeof want === 'number') { expect(typeof got, path).toBe('number'); expect(Math.abs((got as number) - want), `${path}: ${got} vs ${want}`).toBeLessThanOrEqual(tol + 1e-9); return; }
  if (want && typeof want === 'object') {
    expect(got && typeof got === 'object', path).toBe(true);
    const keys = new Set([...Object.keys(want), ...Object.keys(got as object).filter(k => k !== 'key')]);
    for (const k of keys) close((got as any)[k], (want as any)[k], tol, `${path}.${k}`);
    return;
  }
  expect(got, path).toEqual(want);
}

describe('wallFit — fixtures/rooms', () => {
  it('has the 10 rooms', () => expect(rooms.length).toBe(10));
  for (const r of rooms) it(`${r.id}: ${r.name}`, () => {
    const p = project(r);
    expect(fitRuns(p).length).toBe(r.runs.length);
    const got = wallFit(p, r.settings);
    // corners are found by shared end points, not in contour order: compare as sets
    const order = (cs: any[]) => [...cs].sort((a, b) => a.between.join().localeCompare(b.between.join()));
    close({ ...got, corners: order(got.corners) }, { ...r.expected, corners: order(r.expected.corners) }, r.tolerance);
  });
});

describe('wallFit — project shapes', () => {
  it('Brzi start room (no points): corner A/B found; straight walls, no warnings; default settings', () => {
    const p = project(rooms[0]);
    p.room.walls = [{ id: 'A', length: 3600, thickness: 100, angleToPrev: 0 }, { id: 'B', length: 3000, thickness: 100, angleToPrev: 0 }];
    const f = wallFit(p, DEFAULT_FIT);
    expect(f.corners).toEqual([{ between: ['A', 'B'], angle: 90, deviation: 0 }]);
    expect(f.warnings).toEqual([]);
  });
  it('units with a gap between them are two runs; warning keys are stable', () => {
    const p = project(rooms[4]); // 05: bow +12 on A
    p.elements = [{ ...p.elements[0], width: 1200 }, { ...p.elements[0], id: 'X', offset: 2400, width: 1200 }];
    expect(fitRuns(p).map(r => [r.from, r.to])).toEqual([[0, 1200], [2400, 3600]]);
    expect(wallFit(p).warnings.map(w => w.key)).toEqual(['zid:A:base:0', 'zid:A:base:2720']);
  });
});
