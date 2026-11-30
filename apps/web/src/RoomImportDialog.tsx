// "Uvezi prostor iz crteža" (design/screens/UvozProstora, docs/NERAVNI_ZIDOVI.md §5): a DXF from a laser scanner, an
// architect or CAD; the sketch is always shown before anything is loaded (Crtež · Prepoznato · Odstupanja ×20).
// The engine does the work (importRoom / importedRoom / wallFit); this is the dialog around it.
import { useMemo, useRef, useState } from 'react';
import { importedRoom, importRoom, parseDxf, wallFit, type Element, type LayerRole, type Project, type Room, type RoomImport } from 'engine';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tip, type HelpKey } from './help';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

const ROLE_COL: Record<LayerRole, string> = { walls: '#1C1B19', openings: '#2E6B4E', ignore: '#B5AEA2' };
const SOL: Record<string, string> = { silikon: 'silikon', lajsna: 'lajsna', maska: 'maska', skrojiti: 'skrojiti', proveri: 'proveri' };
const f1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('sr-Latn');
const plural = (n: number, one: string, few: string, many: string) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many}`;

interface Loaded { name: string; size: number; text: string }

/** Room + units the import would give: units and installations stay on walls that keep their id and length (±50 mm). */
export function roomFromImport(imp: RoomImport, project: Project, plumb: Record<string, number>, floor: number): { room: Room; elements: Element[] } {
  const room = importedRoom(imp, { height: project.room.height });
  const stays = (wallId?: string) => {
    const old = project.room.walls.find(w => w.id === wallId), now = room.walls.find(w => w.id === wallId);
    return !!old && !!now && Math.abs(old.length - now.length) <= 50;
  };
  room.walls = room.walls.map(w => (plumb[w.id] ? { ...w, plumb: plumb[w.id] } : w));
  // `side` was the old wall's; on the imported wall the default (towards the room) is right.
  const noSide = <T extends { side?: 1 | -1 }>({ side: _, ...x }: T) => x as T;
  room.installations = project.room.installations.filter(i => stays(i.wallId)).map(noSide);
  if (floor && room.walls[0]) room.floor = [{ wallId: room.walls[0].id, start: 0, end: floor }];
  return { room, elements: project.elements.filter(e => stays(e.wallId)).map(noSide) };
}

export function RoomImportDialog({ open, onOpenChange, project, onLoad }: {
  open: boolean; onOpenChange: (o: boolean) => void; project: Project; onLoad: (r: { room: Room; elements: Element[] }) => void;
}) {
  const [file, setFile] = useState<Loaded | null>(null);
  const [error, setError] = useState('');
  const [roles, setRoles] = useState<Record<string, LayerRole>>({});
  const [mode, setMode] = useState<'raw' | 'prep' | 'dev'>('prep');
  const [keep, setKeep] = useState(true);
  const [check, setCheck] = useState('');
  const [plumb, setPlumb] = useState<Record<string, number>>({});
  const [floor, setFloor] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (!/\.dxf$/i.test(f.name)) { setError('Za sada se uvozi DXF (R12 … 2018, ASCII). DWG sačuvaj kao DXF u svom programu.'); return; }
    setError(''); setRoles({}); setCheck(''); setPlumb({}); setFloor(0);
    // DXF from Serbian CAD is usually cp1250; layer names and numbers are ASCII either way.
    setFile({ name: f.name, size: f.size, text: new TextDecoder('windows-1250').decode(await f.arrayBuffer()) });
  };

  const base = useMemo(() => (file ? importRoom(file.text, { roles }) : null), [file, roles]);
  const wallA = base?.walls[0]?.length ?? 0;
  const scale = Number(check) && wallA && Math.abs(Number(check) - wallA) >= 3 ? Number(check) / wallA : 1;
  const imp = useMemo(() => (file ? importRoom(file.text, { roles, scale, straighten: !keep }) : null), [file, roles, scale, keep]);
  const plan = useMemo(() => (file ? parseDxf(file.text) : null), [file]);
  const result = useMemo(() => (imp && imp.walls.length ? roomFromImport(imp, project, plumb, floor) : null), [imp, project, plumb, floor]);
  const fit = useMemo(() => {
    if (!result) return null;
    const p = { ...project, room: result.room, elements: result.elements };
    // No units yet: a default kitchen along wall A (base + wall units) shows where the gaps would be.
    const A = result.room.walls[0];
    return wallFit(p, undefined, result.elements.length ? undefined : [{ wall: A.id, band: 'base', from: 0, to: A.length }, { wall: A.id, band: 'wall', from: 0, to: A.length }]);
  }, [result, project]);

  const hasWalls = !!imp?.walls.length;
  const warn = fit?.warnings.length ?? 0;
  const roleOf = (layer: string) => imp?.layers.find(l => l.name === layer)?.role ?? 'ignore';

  // ---------- sketch (plan mm, Y down)
  const sketch = useMemo(() => {
    if (!imp || !plan) return null;
    const k = scale, paths: { d: string; s: string; w: number; f?: string; da?: string; op?: number }[] = [], texts: { x: number; y: number; t: string; fs: number; f: string; fw?: number; mono?: boolean }[] = [];
    const pts = hasWalls ? imp.walls.flatMap(w => [w.a, w.b]) : plan.entities.flatMap(e => e.pts.map(([x, y]) => ({ x: x * k, y: y * k })));
    if (!pts.length) return null;
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const vb = { x: Math.min(...xs) - 700, y: Math.min(...ys) - 700, w: Math.max(...xs) - Math.min(...xs) + 1400, h: Math.max(...ys) - Math.min(...ys) + 1400 };
    const u = Math.max(vb.w / 900, vb.h / 470); // svg units per screen px (sketch box ≈ 900 × 470 px at 1440 × 920)
    const raw = (faint: boolean) => plan.entities.filter(e => e.type !== 'TEXT' && e.type !== 'MTEXT').forEach(e => {
      const role = roleOf(e.layer), d = e.pts.map(([x, y], i) => `${i ? 'L' : 'M'}${Math.round(x * k)} ${Math.round(y * k)}`).join('') + (e.closed ? 'Z' : '');
      paths.push(faint ? { d, s: role === 'ignore' ? '#E4DFD6' : '#CFC8BC', w: u, da: role === 'ignore' ? `${3 * u} ${3 * u}` : undefined }
        : { d, s: ROLE_COL[role], w: (role === 'walls' ? 1.7 : role === 'openings' ? 1.4 : 1) * u, da: role === 'ignore' ? `${3 * u} ${3 * u}` : undefined });
    });
    const inward = (() => { const p = imp.walls.map(w => w.a); return p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y; }, 0) > 0 ? 1 : -1; })();
    const geo = imp.walls.map(w => {
      const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, nx = -uy * inward, ny = ux * inward;
      const dev = (t: number) => { const pr = w.profile; if (!pr?.length) return 0; const i = Math.min(pr.length - 1, Math.floor(t / 100)), j = Math.min(pr.length - 1, i + 1); return pr[i].dev + (pr[j].dev - pr[i].dev) * ((t - pr[i].at) / 100 || 0); };
      const pt = (t: number, d: number) => ({ x: w.a.x + ux * t + nx * d, y: w.a.y + uy * t + ny * d });
      const face = (ex: number) => { const n = Math.max(8, Math.round(L / 50)); return Array.from({ length: n + 1 }, (_, i) => { const t = (L * i) / n, p = pt(t, dev(t) * ex); return `${i ? 'L' : 'M'}${Math.round(p.x)} ${Math.round(p.y)}`; }).join(''); };
      return { w, L, pt, face, nx, ny };
    });
    const badge = (x: number, y: number, t: string) => {
      const r = 11 * u;
      paths.push({ d: `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`, s: 'none', w: 1, f: '#1F2B24' });
      texts.push({ x, y: y + 4.2 * u, t, fs: 12 * u, f: '#FFFFFF', fw: 700 });
    };
    const pill = (x: number, y: number, t: string, bg: string, fg: string) => {
      const fs = 11.5, w = (t.length * fs * 0.56 + 14) * u, h = (fs + 9) * u;
      paths.push({ d: `M${x - w / 2 + h / 2} ${y - h / 2}H${x + w / 2 - h / 2}A${h / 2} ${h / 2} 0 0 1 ${x + w / 2 - h / 2} ${y + h / 2}H${x - w / 2 + h / 2}A${h / 2} ${h / 2} 0 0 1 ${x - w / 2 + h / 2} ${y - h / 2}Z`, s: 'none', w: 1, f: bg });
      texts.push({ x, y: y + fs * 0.36 * u, t, fs: fs * u, f: fg, fw: 600 });
    };
    const angles = () => geo.forEach((g, i) => {
      if (Math.abs(g.w.angleAtStart - 90) < 0.05) return;
      const prev = geo[(i - 1 + geo.length) % geo.length], dx = g.nx + prev.nx, dy = g.ny + prev.ny, dl = Math.hypot(dx, dy) || 1;
      pill(g.w.a.x + (dx / dl) * 70 * u, g.w.a.y + (dy / dl) * 70 * u, `${f1(g.w.angleAtStart)}°`, '#FBE3D3', '#7C2D0A');
    });
    const labels = (lengths: boolean) => geo.forEach(g => {
      const m = g.pt(g.L / 2, -g.w.thickness - 34 * u);
      badge(m.x, m.y, g.w.id);
      if (lengths) texts.push({ x: m.x, y: m.y + 30 * u, t: String(g.w.length), fs: 11 * u, f: '#5F5A52', mono: true });
    });
    if (mode === 'raw') raw(false);
    else if (!hasWalls) raw(true);
    else if (mode === 'prep') {
      raw(true);
      paths.push({ d: `${geo.map((g, i) => `${i ? 'L' : 'M'}${g.w.a.x} ${g.w.a.y}`).join('')}Z`, s: 'none', w: 1, f: '#E9F3EC', op: 0.9 });
      geo.forEach(g => paths.push({ d: g.face(1), s: '#2E6B4E', w: 3.2 * u }));
      imp.openings.forEach(o => {
        const g = geo.find(x => x.w.id === o.wallId);
        if (!g) return;
        const a = g.pt(o.offset, 0), b = g.pt(o.offset + o.width, 0);
        if (o.kind === 'window') paths.push({ d: `M${a.x} ${a.y}L${b.x} ${b.y}`, s: '#4A86B8', w: 6 * u });
        else {
          const r = o.width, e = g.pt(o.offset, r);
          paths.push({ d: `M${a.x} ${a.y}L${b.x} ${b.y}`, s: '#FFFFFF', w: 7 * u });
          paths.push({ d: `M${e.x} ${e.y}A${r} ${r} 0 0 ${inward > 0 ? 0 : 1} ${b.x} ${b.y}M${a.x} ${a.y}L${e.x} ${e.y}`, s: '#2E6B4E', w: 1.2 * u });
        }
      });
      labels(true); angles();
      imp.obstacles.forEach(o => { const g = geo.find(x => x.w.id === o.wallId); if (g) { const m = g.pt((o.offset ?? 0) + o.width / 2, o.depth + 40 * u); pill(m.x, m.y, `Stub ${o.width}×${o.depth} → prepreka`, '#1F2B24', '#FFFFFF'); } });
    } else {
      geo.forEach(g => { const a = g.pt(0, 0), b = g.pt(g.L, 0); paths.push({ d: `M${a.x} ${a.y}L${b.x} ${b.y}`, s: '#C9C2B6', w: u, da: `${4 * u} ${4 * u}` }); });
      geo.forEach(g => paths.push({ d: g.face(20), s: '#1F2B24', w: 2.4 * u }));
      const off = { base: 330, tall: 330, wall: 560 }, col = { base: '#2E6B4E', tall: '#C49A6C', wall: '#6B4A33' };
      fit?.runs.forEach(r => {
        const g = geo.find(x => x.w.id === r.wall);
        if (!g) return;
        const a = g.pt(r.from, off[r.band]), b = g.pt(r.to, off[r.band]);
        paths.push({ d: `M${a.x} ${a.y}L${b.x} ${b.y}`, s: col[r.band], w: 10 * u, op: 0.28 });
        r.strips.forEach(st => {
          const a2 = g.pt(st.from, off[r.band]), b2 = g.pt(st.to, off[r.band]), m = g.pt((st.from + st.to) / 2, off[r.band] + 34 * u);
          paths.push({ d: `M${a2.x} ${a2.y}L${b2.x} ${b2.y}`, s: '#C2410C', w: 10 * u });
          texts.push({ x: m.x, y: m.y + (r.band === 'tall' ? -58 * u : 0), t: `${f1(st.maxGap)} · ${SOL[st.solution ?? ''] ?? ''}`, fs: 11 * u, f: '#7C2D0A', fw: 600 });
        });
      });
      angles(); labels(false);
    }
    return { vb: `${Math.round(vb.x)} ${Math.round(vb.y)} ${Math.round(vb.w)} ${Math.round(vb.h)}`, paths, texts };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imp, plan, mode, fit, scale, hasWalls]);

  const kind = !imp ? '' : imp.rooms.length && file && /SCAN|SKEN/i.test(imp.layers.map(l => l.name).join()) ? 'Izvoz sa laserskog skenera'
    : imp.walls.some(w => w.thickness !== 200) ? 'Plan arhitekte' : 'Crtež iz CAD programa';
  const scanner = kind === 'Izvoz sa laserskog skenera', arch = kind === 'Plan arhitekte';
  const ents = plan?.entities.length ?? 0, nLayers = imp?.layers.length ?? 0;
  const walls = imp?.walls.length ?? 0, openings = imp?.openings.length ?? 0, obstacles = imp?.obstacles.length ?? 0;
  const units = plan ? (plan.insunits === null ? 'jedinice nepoznate — uzeto mm' : `jedinice ${({ 1: 'in', 4: 'mm', 5: 'cm', 6: 'm' } as Record<number, string>)[plan.insunits] ?? 'mm'} ($INSUNITS)`) : '';
  const points = plan?.entities.reduce((s, e) => s + (roleOf(e.layer) === 'walls' ? e.pts.length : 0), 0) ?? 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} aria-describedby="uvoz-d"
        className="top-[76px] right-10 bottom-5 left-10 flex w-auto max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-xl p-0 sm:max-w-none">
        <header className="flex items-center gap-3.5 border-b px-5 py-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <DialogTitle className="m-0 text-[20px] font-semibold">Uvezi prostor iz crteža</DialogTitle>
            <DialogDescription id="uvoz-d" className="m-0 text-[13.5px] text-muted-foreground">DXF sa laserskog skenera, od arhitekte ili iz CAD-a. Pre učitavanja proveri skicu: zidove, uglove i koliko zidovi odstupaju od prave linije.</DialogDescription>
          </div>
          <Button variant="ghost" size="icon" aria-label="Zatvori" onClick={() => onOpenChange(false)}><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></Button>
        </header>
        <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col gap-2.5 px-5 pt-3.5 pb-4">
            <div className="flex items-center gap-3">
              <h3 className="m-0 min-w-0 flex-1 truncate text-[15px] font-semibold">Skica pre učitavanja{file && <> · <span className="font-normal text-muted-foreground">{file.name}</span></>}
                {imp?.notes.length ? <span className="mt-0.5 block text-[12.5px] font-normal whitespace-normal text-muted-foreground">{imp.notes.join(' ')}</span> : null}</h3>
              <Seg label="Prikaz skice" className="w-[380px]" value={mode} onChange={setMode} options={[['raw', 'Crtež'], ['prep', 'Prepoznato'], ['dev', 'Odstupanja ×20']]} />
            </div>
            <div className="relative min-h-0 flex-1 overflow-hidden rounded-[10px] border bg-[#FBFAF7] bg-[linear-gradient(#EFEBE4_1px,transparent_1px),linear-gradient(90deg,#EFEBE4_1px,transparent_1px)] bg-[size:24px_24px]">
              {sketch ? (
                <svg viewBox={sketch.vb} role="img" aria-label="Skica prostora iz datoteke" className="block h-full w-full">
                  {sketch.paths.map((q, i) => <path key={i} d={q.d} fill={q.f ?? 'none'} stroke={q.s} strokeWidth={q.w} strokeDasharray={q.da} opacity={q.op} strokeLinecap="round" strokeLinejoin="round" />)}
                  {sketch.texts.map((t, i) => <text key={i} x={t.x} y={t.y} fontSize={t.fs} fill={t.f} textAnchor="middle" fontWeight={t.fw ?? 500} fontFamily={t.mono ? "'IBM Plex Mono', monospace" : "'IBM Plex Sans', sans-serif"}>{t.t}</text>)}
                </svg>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-[14px] text-muted-foreground">
                  <span>Izaberi DXF datoteku — skica se pojavljuje ovde pre nego što se išta učita.</span>
                  <Button onClick={() => input.current?.click()}>Izaberi datoteku</Button>
                </div>
              )}
              {imp && !hasWalls && <div role="status" className="absolute top-3 right-3 left-3 rounded-lg bg-warn-soft px-3.5 py-2.5 text-[14px] text-warn-ink">Nijedan sloj nije označen kao <strong>Zidovi</strong>. Izaberi sloj sa zidovima desno, u koraku 2.</div>}
            </div>
            {hasWalls && (
              <div className="max-h-[172px] flex-none overflow-auto rounded-lg border">
                <Table className="text-[13px]">
                  <TableHeader className="sticky top-0 bg-[#FAF8F4]"><TableRow><TableHead>Zid</TableHead><TableHead className="text-right">Dužina</TableHead><TableHead className="text-right">Ugao na početku</TableHead><TableHead className="text-right">Ravnost (max − min)</TableHead><TableHead className="text-right">Visak</TableHead></TableRow></TableHeader>
                  <TableBody className="font-mono text-[12.5px]">
                    {imp!.walls.map(w => {
                      const col = imp!.obstacles.find(o => o.wallId === w.id), pl = plumb[w.id] ?? 0, bad = Math.abs(w.angleAtStart - 90) >= 0.3;
                      const flat = keep ? w.flatness : 0, red = 'font-semibold text-warn-ink';
                      return (
                        <TableRow key={w.id}>
                          <TableCell className="font-sans font-semibold">{w.id}</TableCell>
                          <TableCell className="text-right">{w.length}{col ? ` · stub na ${col.offset}` : ''}</TableCell>
                          <TableCell className={`text-right ${bad ? red : ''}`}>{f1(w.angleAtStart)}°</TableCell>
                          <TableCell className={`text-right ${flat > 2 ? red : ''}`}>{flat ? `${f1(flat)} mm` : '—'}</TableCell>
                          <TableCell className={`text-right ${pl > 2 ? red : ''}`}>{pl ? `${f1(pl)} mm` : '—'}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
          <aside aria-label="Podešavanja uvoza" className="w-[410px] flex-none overflow-y-auto border-l bg-white">
            <Section n={1} title="Datoteka">
              <input ref={input} type="file" accept=".dxf" className="hidden" aria-label="DXF datoteka" onChange={e => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
              {file && (
                <div className="flex items-center gap-3">
                  <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" fill="#F3F1EC" stroke="#1D4632" strokeWidth="1.5" strokeLinejoin="round" /><path d="M14 3v5h5" fill="none" stroke="#1D4632" strokeWidth="1.5" strokeLinejoin="round" /><text x="12" y="17" textAnchor="middle" fontSize="5.2" fontWeight="700" fill="#1D4632" fontFamily="IBM Plex Sans, sans-serif">DXF</text></svg>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5"><strong className="truncate font-mono text-[14px] font-medium">{file.name}</strong>
                    <span className="text-[12.5px] text-muted-foreground">DXF · {f1(file.size / 1024)} KB · {units}</span>
                    <span className="text-[12.5px] text-muted-foreground">{kind} · {ents} entiteta u {plural(nLayers, 'sloju', 'sloja', 'slojeva').replace(/^\d+ /, `${nLayers} `)}</span></div>
                </div>
              )}
              <Button variant="outline" size="sm" className="self-start" onClick={() => input.current?.click()}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M7 9l5-5 5 5M5 20h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>{file ? 'Izaberi drugu datoteku' : 'Izaberi datoteku'}
              </Button>
              {error && <p role="alert" className="m-0 text-[13px] text-warn-ink">{error}</p>}
              {hasWalls && <>
                <label className="mt-1 flex flex-col gap-2 text-[14px] font-medium"><span className="flex items-center gap-1.5">Kontrolna mera<Tip k="uvoz.kontrolna" /></span>
                  <div className="flex items-center gap-2.5"><span className="flex-1 text-[13px] font-normal text-muted-foreground">Zid A u crtežu: {wallA} mm</span>
                    <Input inputMode="numeric" aria-label="Izmerena dužina zida A u mm" className="w-[110px] text-right" value={check || String(wallA)} onChange={e => setCheck(e.target.value)} />
                    <span className="text-[13px] font-normal text-muted-foreground">mm</span></div>
                </label>
                <p className="m-0 text-[13px] leading-[1.45] text-muted-foreground">{scale === 1 ? 'Mera se slaže — razmera 1 : 1.' : `Razmera ${f1(scale * 100)} % — ceo crtež se skalira.`}</p>
              </>}
            </Section>
            {imp && (
              <Section n={2} title="Slojevi" tip="uvoz.slojevi">
                {imp.layers.map(l => (
                  <div key={l.name} className="flex items-center gap-2.5">
                    <span aria-hidden="true" className="size-2.5 flex-none rounded-[3px]" style={{ background: ROLE_COL[l.role] }} />
                    <div className="flex min-w-0 flex-1 flex-col"><span className="truncate font-mono text-[13px] font-medium">{l.name}</span><span className="text-[12px] text-muted-foreground">{l.count} {l.count === 1 ? 'entitet' : 'entiteta'}</span></div>
                    <Seg sm label={`Uloga sloja ${l.name}`} className="w-[214px]" value={l.role} onChange={r => setRoles({ ...roles, [l.name]: r })}
                      options={[['walls', 'Zidovi'], ['openings', 'Otvori'], ['ignore', 'Ne uvozi']]} />
                  </div>
                ))}
              </Section>
            )}
            {hasWalls && <>
              <Section n={3} title="Zidovi">
                <p className="m-0 text-[13px] leading-[1.45] text-muted-foreground">{scanner ? `${points} tačaka skenera → ${plural(walls, 'zid', 'zida', 'zidova')}. Odstupanja od prave linije čuvaju se kao profil zida.`
                  : arch ? 'Dve linije po zidu: uzima se unutrašnja strana izabrane prostorije, debljina zida iz razmaka linija.' : 'Zidovi su zatvorena linija na sloju zidova; luk i krivina se dele na zidove sa profilom.'}</p>
                {imp!.rooms.length > 1 && <div role="status" className="rounded-lg bg-accent-soft px-3.5 py-2.5 text-[14px] text-accent-ink">U crtežu su {imp!.rooms.length} prostorije. Izabrana je {imp!.rooms[imp!.picked].name ? <strong>{imp!.rooms[imp!.picked].name}</strong> : 'najveća'}.</div>}
                <Seg sm label="Oblik zidova" value={keep ? 'keep' : 'straight'} onChange={v => setKeep(v === 'keep')} options={[['keep', 'Zadrži stvarni oblik'], ['straight', 'Ispravi zidove']]} />
                <p className="m-0 text-[13px] leading-[1.45] text-muted-foreground">„Zadrži stvarni oblik“: elementi ostaju pravi, a Kroj pokazuje gde su zazori i šta treba za montažu (lajsna, skrojavanje, silikon). „Ispravi“: zidovi postaju prave linije, bez upozorenja.</p>
              </Section>
              <Section n={4} title="Merenja kojih nema u crtežu" tip="uvoz.merenja">
                <div className="flex flex-col gap-1.5"><span className="text-[13px] font-medium">Visak — vrh zida u odnosu na dno (mm, + = ka prostoriji)</span>
                  <div className="grid grid-cols-4 gap-2">{imp!.walls.slice(0, 4).map(w => (
                    <label key={w.id} className="flex items-center gap-1.5 text-[13px] font-semibold">{w.id}
                      <Input inputMode="numeric" aria-label={`Visak zida ${w.id} u mm`} placeholder="0" className="h-8 px-2 text-[13px]" value={plumb[w.id] ? String(plumb[w.id]) : ''}
                        onChange={e => setPlumb({ ...plumb, [w.id]: Number(e.target.value) || 0 })} />
                    </label>))}</div>
                </div>
                <label className="flex flex-col gap-2 text-[14px] font-medium"><span>Pod — razlika duž zida A (mm)</span>
                  <Input inputMode="numeric" placeholder="0" className="w-[110px]" value={floor ? String(floor) : ''} onChange={e => setFloor(Number(e.target.value) || 0)} /></label>
              </Section>
            </>}
          </aside>
        </div>
        <footer className="flex items-center gap-3 border-t bg-[#FAF8F4] px-5 py-3.5">
          {hasWalls && <>
            <span className="text-[14px] font-medium">{plural(walls, 'zid', 'zida', 'zidova')} · {plural(openings, 'otvor', 'otvora', 'otvora')}{obstacles ? ` · ${obstacles} prepreka` : ''}</span>
            <span className={`rounded-full border px-2.5 py-[3px] text-[13px] font-medium ${warn ? 'border-[#F0B08C] bg-[#FBE3D3] text-[#7C2D0A]' : 'border-[#B9D8BF] bg-[#E4F1E6] text-[#1F5A2A]'}`}>
              {warn ? `${warn} ${warn === 1 ? 'upozorenje' : 'upozorenja'} za montažu` : 'Bez upozorenja'}</span>
          </>}
          <span className="flex-1" />
          <span className="max-w-[360px] text-right text-[12.5px] text-muted-foreground">Elementi koji već postoje ostaju na svojim zidovima (zidovi se uparuju po dužini).</span>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Otkaži</Button>
          <Button disabled={!result} onClick={() => result && onLoad(result)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>Učitaj u prostor
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

/** The reference's segmented switch (ui-tabs): shadcn Tabs without panels, like the 3D view switches. */
function Seg<T extends string>({ label, value, onChange, options, className, sm }: { label: string; value: T; onChange: (v: T) => void; options: [T, string][]; className?: string; sm?: boolean }) {
  return (
    <Tabs value={value} onValueChange={v => onChange(v as T)}>
      <TabsList aria-label={label} className={cn('w-full', sm && 'h-8', className)}>
        {options.map(([v, t]) => <TabsTrigger key={v} value={v} className={sm ? 'px-1 text-[12.5px]' : ''}>{t}</TabsTrigger>)}
      </TabsList>
    </Tabs>
  );
}

function Section({ n, title, tip, children }: { n: number; title: string; tip?: HelpKey; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5 border-b border-[#EAE6DE] px-5 py-4">
      <h3 className="m-0 flex items-center gap-2 text-[13px] font-semibold tracking-[.04em] text-muted-foreground uppercase">
        <span className="size-5 flex-none rounded-full bg-[#1F2B24] text-center font-mono text-[11px] leading-5 tracking-normal text-white">{n}</span>{title}{tip && <Tip k={tip} />}
      </h3>
      {children}
    </div>
  );
}
