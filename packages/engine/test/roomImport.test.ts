// Room import from DXF (docs/NERAVNI_ZIDOVI.md §5): fixtures/rooms 01–10 give the walls, angles and openings of their JSON.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { importedRoom, importRoom, wallFit, type Project } from '../src';

const dir = new URL('../../../fixtures/rooms/', import.meta.url);
const rooms = readdirSync(dir).filter(f => /^\d\d-.*\.json$/.test(f)).map(f => ({ ...JSON.parse(readFileSync(new URL(f, dir), 'utf8')), dxf: readFileSync(new URL(f.replace('.json', '.dxf'), dir), 'latin1') }));
const near = (a: number, b: number, tol: number, what: string) => expect(Math.abs(a - b), `${what}: ${a} vs ${b}`).toBeLessThanOrEqual(tol);

describe('importRoom — fixtures/rooms', () => {
  for (const r of rooms.filter(x => x.id !== '07-stub-nisa')) it(`${r.id}: ${r.name}`, () => {
    const got = importRoom(r.dxf), tol = r.tolerance;
    expect(got.units).toEqual({ insunits: 4, known: true });
    expect(got.walls.map(w => w.id)).toEqual(r.walls.map((w: any) => w.id));
    got.walls.forEach((w, i) => {
      const want = r.walls[i];
      near(w.length, want.length, Math.max(1, tol), `${w.id} length`);
      near(w.a.x, want.a[0], tol + 0.1, `${w.id} a.x`); near(-w.a.y, want.a[1], tol + 0.1, `${w.id} a.y`);
      near(w.angleAtStart, want.angleAtStart, r.style === 'skener' ? 0.5 : 0.1, `${w.id} angle`);
      if (r.style !== 'skener') expect(w.thickness, `${w.id} thickness`).toBe(want.thickness);
      expect(!!w.profile, `${w.id} has profile`).toBe(want.profile.length > 0);
      if (w.profile) for (const p of want.profile) near(w.profile.find(x => x.at === p.at)!.dev, p.dev, tol, `${w.id} dev@${p.at}`);
    });
    const opening = (o: any) => `${o.wall ?? o.wallId} ${o.kind}`;
    expect(got.openings.map(opening).sort()).toEqual(r.openings.map(opening).sort());
    for (const o of r.openings) {
      const g = got.openings.find(x => x.wallId === o.wall && x.kind === o.kind)!;
      near(g.offset, o.offset, Math.max(1, tol), `${opening(o)} offset`); near(g.width, o.width, Math.max(1, 2 * tol), `${opening(o)} width`);
    }
  });

  it('07: the column on A becomes an obstacle and A + E one wall; the niche stays walls', () => {
    const r = rooms.find(x => x.id === '07-stub-nisa')!;
    const got = importRoom(r.dxf);
    expect(got.walls.length).toBe(8);
    expect(got.walls[0].length).toBe(4200);
    expect(got.obstacles).toEqual([{ kind: 'column', wallId: 'A', offset: 1500, width: 300, depth: 250 }]);
    expect(importRoom(r.dxf, { columns: false }).walls.length).toBe(12);
    // outside corners (the niche's mouth) lengthen the inner face: was 150 − 2 · 100 = −50 ("NaN mm" on the plan)
    expect(importedRoom(got, { height: 2600 }).walls.map(w => w.length)).toEqual(got.walls.map(w => w.length));
  });

  it('09 (scanner) gives the same analysis as 08 within ±2 mm', () => {
    const [a, b] = ['08-kombinovano', '09-skener'].map(id => rooms.find(x => x.id === id)!);
    const fit = (x: any) => {
      const imp = importRoom(x.dxf);
      const room = importedRoom(imp, { height: 2600 });
      room.walls = room.walls.map(w => ({ ...w, ...(w.id === 'B' && { plumb: 8 }) }));
      room.floor = [{ wallId: 'A', start: 0, end: -9 }];
      const p = { room, elements: [] } as unknown as Project;
      return wallFit(p, x.settings, x.runs);
    };
    const fa = fit(a), fb = fit(b);
    expect(fb.warnings.map(w => w.code)).toEqual(fa.warnings.map(w => w.code));
    fa.runs.forEach((r, i) => near(fb.runs[i].maxGap, r.maxGap, 2, `run ${i}`));
  });

  it('10 (architect): the kitchen, not the outer face or the room next door; furniture and text ignored', () => {
    const r = rooms.find(x => x.id === '10-arhitekta')!;
    const got = importRoom(r.dxf);
    expect(got.rooms.length).toBe(1);
    expect(got.layers.find(l => l.name === 'A-NAMESTAJ')?.role).toBe('ignore');
    expect(got.layers.find(l => l.name === 'A-KOTE')?.role).toBe('ignore');
  });

  it('importedRoom: axis points give back the inner lengths (syncWalls); off-square corners within th/2 · cot', () => {
    const r = rooms.find(x => x.id === '01-pravougaona')!;
    importedRoom(importRoom(r.dxf), { height: 2600 }).walls.forEach((w, i) => near(w.length, r.walls[i].length, 1, `${w.id}`));
    const r2 = rooms.find(x => x.id === '02-ugao-87')!;
    const room = importedRoom(importRoom(r2.dxf), { height: 2600 });
    room.walls.forEach((w, i) => near(w.length, r2.walls[i].length, 6, `${w.id}`)); // 100 · cot 87° ≈ 5
    expect(room.openings[0]).toMatchObject({ id: 'O1', wallId: 'D', kind: 'door' });
  });

  it('no units in the file: asked, and the chosen unit scales', () => {
    const r = rooms.find(x => x.id === '01-pravougaona')!;
    const noUnits = r.dxf.replace(/9\r?\n\$INSUNITS\r?\n70\r?\n4\r?\n/, '');
    expect(importRoom(noUnits).units.known).toBe(false);
    expect(importRoom(noUnits, { unitMm: 10 }).walls[0].length).toBe(36000);
    expect(importRoom(r.dxf, { scale: 0.5 }).walls[0].length).toBe(1800);
  });
});
