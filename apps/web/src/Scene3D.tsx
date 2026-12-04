// 3D view (design/screens/Pogled3D.html): isometric scene drawn as SVG from the same project data as the plan and cut list.
// Projection as the design: 0.14 px/mm, x (wall A) → down-right, y (into the room) → down-left, z up; inner corner A/B at (430, 150).
// Camera presets switch the stage to the orbit R3F scene (SceneGL); "Snimak PNG" saves the shown view as PNG.
import {
  armB, elementBox, lAtEnd, lCorner, layerOf, withLGhosts, openingOf, sideOf, wallGeoms, wallHeightAt, wallPanels, wallPoint, worktops, worktopSpans, PRESETS,
  type Element, type OpeningKind, type Point, type Project, type WallGeom,
} from 'engine';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { setPref, usePref } from './prefs';
import { Link, Navigate } from 'react-router';
import { frontLayout } from './fronts';
import { Header } from './Header';
import { useResumed } from './projects';
import { Tip } from './help';
import { INSTALLATION_MARK, installationCard, ownName } from './labels';
import { APPS, comboFront, DEFAULT_FLOOR, DEFAULT_WALL, FLOORS, FRONT_COMBOS, FRONT_GROUPS, FRONTS, groupCarcass, groupFront, groupOf, HANDLE_COLORS, ownCarcassCount, withCarcass, realPalette, TECH, WALLS, withFrontMaterial, WTOPS, type FrontGroup, type Palette } from './look';
import { DECORS, decorMaterial, decorOf, MAKER_NOTE, WORKTOP_DECORS, worktopDecor, worktopKey, type Decor } from './decors';
import { Input } from '@/components/ui/input';
import { boardMaterial, catalogBoards, thumbUrl, useCatalog, useWorkshopCatalog, type CatalogBoard } from './catalogData';
import { useSession } from './session';
import { PlannerHeader } from './Planner';
import { useOfferImage } from './offerImage';
import { APP_FIXED, IconBtn, RAIL, RAIL_PRIM, RAIL_RADIO, RAIL_SEP, RAIL_TOG, RailIcon } from './ui';
import { RI } from './railIcons';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Toggle } from '@/components/ui/toggle';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ShareLink } from './ShareLink';
import { usePartner } from './partner';
import { Box, Camera, ChevronRight, Columns3, DoorOpen, Grid2x2, ImageIcon, Info, Moon, MousePointerClick, Move, Plus, Rotate3d, Sun, ZoomIn } from 'lucide-react';
import { Kbd } from '@/components/ui/kbd';
import { Popover, PopoverContent, PopoverHeader, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { LockedButton, useGate } from './locks';
import { cn } from '@/lib/utils';
import { useProject } from './store';
import type { Cam } from './SceneGL';

const SceneGL = lazy(() => import('./SceneGL').then(m => ({ default: m.SceneGL })));

const INK = '#1C1B19';
const UNDER_WORKTOP = new Set<Element['kind']>(['base', 'sink', 'drawer', 'oven', 'corner-blind', 'corner-l', 'appliance-front', 'filler']);
type P3 = [number, number, number];
type Layers = { walls: boolean; carcass: boolean; fronts: boolean; tops: boolean; dims: boolean };

type Shot = { cam: 'cur' | 'front' | 'corner'; size: 'fhd' | 'big'; toOffer: boolean };
// Tailwind classes of design/screens/Pogled3D.html (docs/UI_KOMPONENTE.md). Toggles stay buttons with aria-pressed.
// Under md the 3D and the panel stack and the page scrolls (customer Izgled on a phone).
const SIDE = 'box-content flex min-h-0 flex-[0_0_320px] flex-col gap-[18px] overflow-y-auto border-0 border-l border-solid border-border bg-white p-5 max-md:flex-none max-md:overflow-visible max-md:border-l-0 max-md:border-t';
const H2 = 'm-0 flex items-center text-lg font-semibold';
const SWITCH = 'cursor-pointer font-normal'; // Label + Switch row (on/off options use Switch, user 2026-11-24)
const OPENS: [OpeningKind, string][] = [['bar', 'Šipka'], ['knob', 'Dugme'], ['profile', 'Profil na vrhu'], ['push', 'Na pritisak']];

/** SVG element → PNG data URL at `w` × `h`, the drawing centred on the scene background. */
async function svgPng(svg: SVGSVGElement, w: number, h: number, night: boolean): Promise<string> {
  const vb = svg.viewBox.baseVal, img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), ctx = c.getContext('2d')!;
  ctx.fillStyle = '#E9E6DF'; ctx.fillRect(0, 0, w, h);
  const k = Math.min(w / vb.width, h / vb.height);
  if (night) ctx.filter = 'brightness(0.72) saturate(0.9)';
  ctx.drawImage(img, (w - vb.width * k) / 2, (h - vb.height * k) / 2, vb.width * k, vb.height * k);
  return c.toDataURL('image/png');
}

/** `customer`: step 3 "Izgled" of the customer flow (/kupac/izgled) — the customer's stepper instead of the workshop header. */
export function Scene3D({ customer }: { customer?: boolean }) {
  const project = useProject(s => s.project);
  const change = useProject(s => s.change);
  const partner = usePartner(project?.id); // shared session: the customer edits this kitchen too, no read-only link
  const gate = useGate(); // Slika za ponudu on the rail: Pro only
  const putImage = useOfferImage(s => s.put);
  const [decors, setDecors] = useState<'front' | 'top' | 'carcass' | null>(null);
  const [frontTarget, setFrontTarget] = useState<FrontGroup | undefined>(); // the group "+" was opened for (Kombinacija)
  const [carcassTarget, setCarcassTarget] = useState<FrontGroup | undefined>(); // same for Korpus · Po grupama
  const [carcassOpen, setCarcassOpen] = useState<FrontGroup | null>(null); // Po grupama: the group whose swatch row is open (one at a time)
  // The last chosen view stays (a workshop mostly works in Tehnički); first visit = Realni as the design.
  const real = usePref('kroj.3dview') !== 'tech';
  const setReal = (v: boolean) => setPref('kroj.3dview', v ? 'real' : 'tech');
  const [solid, setSolid] = useState(true);
  const [inst, setInst] = useState(true);
  const [opened, setOpened] = useState(false); // "Otvori": doors swing open, drawers pull out (animated, user 2026-11-25)
  const [sel, setSel] = useState<string | null>(null);
  const [layers, setLayers] = useState<Layers>({ walls: true, carcass: true, fronts: true, tops: true, dims: true });
  const [cam, setCam] = useResumed<Cam | null>('scene.cam', null);
  const [camN, setCamN] = useState(0); // a view button puts the camera back even when that view is already chosen
  const [shot, setShot] = useState<Shot | null>(null);
  const [shotState, setShotState] = useState<'' | 'busy' | 'done' | 'error'>('');
  const svgRef = useRef<SVGSVGElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  // Same palette object while the project is the same: a new one rebuilds the WebGL scene (and its materials) on every click.
  // A workshop tries on only the boards it added to Katalog i cene (user 2026-12-02: "doda te ploče i proba to na 3D");
  // the same board at more suppliers is one choice, the cheaper one is in Poređenje. Customers and demo keep the decor catalog.
  const realPal = useMemo(() => (project ? realPalette(project) : null), [project]);
  const shopItems = useWorkshopCatalog(), shopSuppliers = useCatalog(s => s.suppliers), fromCatalog = useSession(s => !!s.workshops[0]) && !customer;
  const katBoards = useMemo(() => catalogBoards(shopItems), [shopItems]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    for (const id of katBoards.map(b => b.item.images[0]).filter(Boolean)) if (!thumbs[id]) thumbUrl(id).then(u => live && setThumbs(t => ({ ...t, [id]: u })), () => {});
    return () => { live = false; };
  }, [katBoards]); // eslint-disable-line react-hooks/exhaustive-deps
  const [katFronts, katTops] = useMemo(() => {
    const asDecor = (b: CatalogBoard): Decor => {
      const a = b.item.attrs, hex = typeof a.boja_hex === 'string' && /^#[0-9a-f]{6}$/i.test(a.boja_hex) ? a.boja_hex : '#E7E1D5';
      // who sells it: the chosen item's supplier first, then the others with the same decor (user 2026-12-02)
      const firms = [...new Set([b.item, ...b.items].flatMap(i => [...i.supplierPrices].sort((x, y) => x.price - y.price)).map(p => shopSuppliers.find(f => f.id === p.supplierId)?.name).filter(Boolean))];
      const tip = `${b.item.name}\n${firms.length ? `${firms.length > 1 ? 'Dobavljači' : 'Dobavljač'}: ${firms.join(', ')}` : 'Bez dobavljača'}`;
      return { tip, maker: b.item.maker || 'Ostalo', code: String(a.dekor_sifra || b.item.code || ''), surface: `${a.debljina_mm ?? ''} mm`, name: b.item.name,
        kind: a.sara ? 'wood' : b.worktop ? 'stone' : 'uni', color: hex, img: thumbs[b.item.images[0]], material: boardMaterial(b), key: b.id };
    };
    return [katBoards.filter(b => !b.worktop && !b.back).map(asDecor), katBoards.filter(b => b.worktop).map(asDecor)];
  }, [katBoards, thumbs, shopSuppliers]);
  if (!project) return <Navigate to="/brzi-start" replace />;

  const pal = real && realPal ? realPal : TECH;
  const night = real && pal.night;
  const look = project.look ?? {};
  const setLook = (p: Partial<NonNullable<Project['look']>>) => change(pr => ({ ...pr, look: { ...pr.look, ...p } }));
  const download = (href: string, name = '3d-prikaz.png') => Object.assign(document.createElement('a'), { href, download: name }).click();
  const savePng = async () => {
    const gl = stageRef.current?.querySelector('canvas');
    if ((cam || real) && gl) return download(gl.toDataURL('image/png')); // Realni is always the WebGL scene, also before a camera preset
    const svg = svgRef.current;
    if (svg) download(await svgPng(svg, svg.viewBox.baseVal.width * 2, svg.viewBox.baseVal.height * 2, night));
  };
  // The WebGL view as it is, at the chosen size (path-traced „Visoko“ removed 2026-12-01: it froze the browser).
  const makeShot = async () => {
    if (!shot) return;
    setShotState('busy');
    try {
      const [w, h] = shot.size === 'big' ? [3000, 2000] : [1920, 1080];
      let png: string;
      if (shot.cam !== 'cur' || cam || real) {
        if (shot.cam !== 'cur') setCam(shot.cam === 'front' ? 'front' : 'iso');
        await new Promise(r => setTimeout(r, 400)); // let the scene render with the camera
        const gl = stageRef.current?.querySelector('canvas');
        if (!gl) throw new Error('no canvas');
        const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), ctx = c.getContext('2d')!;
        ctx.fillStyle = '#E9E6DF'; ctx.fillRect(0, 0, w, h);
        const k = Math.min(w / gl.width, h / gl.height);
        ctx.drawImage(gl, (w - gl.width * k) / 2, (h - gl.height * k) / 2, gl.width * k, gl.height * k);
        png = c.toDataURL('image/png');
      } else png = await svgPng(svgRef.current!, w, h, night);
      if (shot.toOffer) putImage(project.id, png); else download(png, 'slika-za-ponudu.png');
      setShotState('done');
    } catch { setShotState('error'); }
  };
  const mats = project.elements[0]?.materials;
  const matName = (id?: string) => (id ? project.materials[id]?.name ?? id : '—');
  const dims = PRESETS[project.presetId === 'none' ? 'workshop' : project.presetId];
  const wt = WTOPS.find(w => w[0] === (look.worktop ?? 'Hrast')) ?? WTOPS[0], topDecor = worktopDecor(look.worktop), app = APPS.find(a => a[0] === (look.applianceFinish ?? 'inox'))!;
  const wall = WALLS.find(w => w[0] === look.wall) ?? DEFAULT_WALL, floor = FLOORS.find(f => f[0] === look.floor) ?? FLOORS.find(f => f[0] === DEFAULT_FLOOR)!;
  const frontNow = (frontTarget ? groupFront(project, frontTarget) : mats?.front) ?? '';
  const frontDecor = fromCatalog ? katFronts.find(d => d.key === frontNow) : decorOf(project.materials[frontNow]?.name); // the decor the picker opens on
  const katTop = fromCatalog ? katTops.find(d => d.key === look.worktop) : undefined;
  // Decors added with "+" stay as their own swatches, newest first, at most 6 per group; "+" stays "+" (user 2026-11-26)
  const remember = (pr: Project, k: 'front' | 'top', id: string): Project => ({ ...pr, look: { ...pr.look, decors: { ...pr.look?.decors, [k]: [id, ...(pr.look?.decors?.[k] ?? []).filter(x => x !== id)].slice(0, 6) } } });
  const pickFront = (d: Decor, group?: FrontGroup) => change(p => (d.material ? withFrontMaterial(p, d.material, group) : remember(withFrontMaterial(p, decorMaterial(d), group), 'front', d.code)));
  // Korpus for the whole project (design Pogled3DKatalog): the most used carcass is the project's; picking moves every unit
  // on it to the new board, units changed one by one (Element → Korpus) keep theirs.
  // Korpus (design Pogled3DKatalog, Pogled3DIznad): Jedan dekor = the board most units have, picking moves every unit on it;
  // Po grupama = the same per group. Units changed one by one (Element → Korpus) keep theirs.
  const carcassMode = look.carcassMode ?? 'one', carcassCombo = carcassMode === 'combo';
  const carcassNow = groupCarcass(project) ?? '', ownCarcass = ownCarcassCount(project, carcassCombo);
  const katCarcass = katFronts.filter(d => (d.material?.thickness ?? 0) >= 16);
  const pickCarcass = (d: Decor, g?: FrontGroup) => change(p => withCarcass(p, d.material!, g));
  const setCarcassMode = (m: 'one' | 'combo') => change(p => {
    const q: Project = { ...p, look: { ...p.look, carcassMode: m } }, main = p.materials[groupCarcass(p) ?? ''];
    // Jedan dekor: every group's carcass takes the project's
    return m === 'one' && main ? FRONT_GROUPS.reduce<Project>((r, [g]) => withCarcass(r, main, g), q) : q;
  });
  const pickTop = (d: Decor) => change(p => (d.key ? { ...p, look: { ...p.look, worktop: d.key } } : remember({ ...p, look: { ...p.look, worktop: worktopKey(d) } }, 'top', worktopKey(d))));
  // fronts in more decors (user 2026-12-02, design Pogled3DDvaDekora): Jedan dekor | Kombinacija per group
  const frontIds = [...new Set(project.elements.map(e => e.materials.front))];
  const usedDecors = frontIds.map(id => decorOf(project.materials[id]?.name)?.code).filter((c): c is string => !!c);
  const frontMode = look.frontMode ?? (frontIds.length > 1 ? 'combo' : 'one');
  const presentGroups = FRONT_GROUPS.filter(([g]) => project.elements.some(e => groupOf(e) === g));
  const groupLabel = (g: FrontGroup, label: string) => (g === 'iznad' ? `${label} · ${project.elements.filter(e => groupOf(e) === g).map(e => e.label).join(', ')}` : label);
  const addedFront = [...new Set([...(look.decors?.front ?? []), ...usedDecors])].map(c => DECORS.find(d => d.code === c)).filter((d): d is Decor => !!d);
  const addedTop = [...new Set([...(look.decors?.top ?? []), ...(topDecor ? [worktopKey(topDecor)] : [])])].map(worktopDecor).filter((d): d is Decor => !!d);
  type Swatch = { name: string; bg: string; on: boolean; pick: () => void; tip?: string };
  const frontSwatches = (id: string | undefined, group?: FrontGroup) => fromCatalog ? {
    opts: katFronts.map((d): Swatch => ({ name: d.name, tip: d.tip, bg: decorBg(d), on: d.key === id, pick: () => pickFront(d, group) })), added: [],
    more: { open: () => { setFrontTarget(group); setDecors('front'); } }, moreLabel: 'Dekori fronti — sve ploče iz kataloga',
  } : ({
    opts: FRONTS.map(([n, bg, m]): Swatch => ({ name: n, bg, on: m.id === id, pick: () => change(p => withFrontMaterial(p, m, group)) })),
    added: addedFront.map((d): Swatch => ({ name: `${d.maker} ${d.code} ${d.name}`, bg: decorBg(d), on: decorOf(project.materials[id ?? '']?.name)?.code === d.code, pick: () => pickFront(d, group) })),
    more: { open: () => { setFrontTarget(group); setDecors('front'); } },
  });
  const setFrontMode = (m: 'one' | 'combo') => change(p => {
    const q = { ...p, look: { ...p.look, frontMode: m } };
    // Jedan dekor: every front takes the donji decor (what the scene then shows)
    const low = p.materials[groupFront(p, 'donji') ?? p.elements[0]?.materials.front ?? ''];
    return m === 'one' && low ? withFrontMaterial(q, low) : q;
  });
  const pickCombo = (c: (typeof FRONT_COMBOS)[number]) => change(p => FRONT_GROUPS.reduce<Project>((q, [g]) => withFrontMaterial(q, FRONTS[comboFront(c, g)][2], g), { ...p, look: { ...p.look, frontMode: 'combo' } }));
  const comboOn = (c: (typeof FRONT_COMBOS)[number]) => frontMode === 'combo' && presentGroups.every(([g]) => groupFront(project, g) === FRONTS[comboFront(c, g)][2].id);
  // Worktop up the wall (user 2026-12-02): per wall that has a worktop; ordered and priced with the worktops.
  const topWalls = [...new Set(worktops(project).map(t => t.wallId))];
  const onWall = project.worktopOnWall ?? [];
  const toggleWall = (id: string, v: boolean) => change(p => ({ ...p, worktopOnWall: v ? [...(p.worktopOnWall ?? []).filter(x => x !== id), id].sort() : (p.worktopOnWall ?? []).filter(x => x !== id) }));
  const wallSwitches = topWalls.length > 0 && (
    <div className="flex flex-col gap-1.5" role="group" aria-label="Radna ploča na zidu">
      {topWalls.map(id => <Label key={id} className={SWITCH}><Switch checked={onWall.includes(id)} onCheckedChange={v => toggleWall(id, v)} />Dodaj radnu ploču na zid {id}</Label>)}
    </div>);
  const groups: { title: string; cur: string; opts: Swatch[]; added?: Swatch[]; more?: { open: () => void }; moreLabel?: string; extra?: React.ReactNode; empty?: boolean }[] = [
    fromCatalog
      ? { title: 'Radna ploča', cur: katTop?.name ?? (katTops.length ? 'izaberi iz kataloga' : 'nema u katalogu'), more: { open: () => setDecors('top') }, moreLabel: KAT_MORE,
        opts: katTops.map(d => ({ name: d.name, tip: d.tip, bg: decorBg(d), on: d === katTop, pick: () => pickTop(d) })), extra: wallSwitches, empty: !katTops.length }
      : { title: 'Radna ploča', cur: topDecor ? `38 mm ${topDecor.name} ${topDecor.code}` : wt[2], more: { open: () => setDecors('top') },
        opts: WTOPS.map(([n, bg]) => ({ name: n, bg, on: !topDecor && n === wt[0], pick: () => setLook({ worktop: n }) })),
        added: addedTop.map(d => ({ name: `${d.maker} ${d.code} ${d.name}`, bg: decorBg(d), on: !!topDecor && worktopKey(topDecor) === worktopKey(d), pick: () => pickTop(d) })), extra: wallSwitches },
    { title: 'Aparati, sudopera, slavina', cur: `${app[1]} · generički`, opts: APPS.map(([k, n, bg]) => ({ name: n, bg, on: k === app[0], pick: () => setLook({ applianceFinish: k }) })) },
    { title: 'Zid', cur: wall[0], opts: WALLS.map(([n, bg]) => ({ name: n, bg, on: n === wall[0], pick: () => setLook({ wall: n }) })) },
    { title: 'Pod', cur: floor[0], opts: FLOORS.map(([n, bg]) => ({ name: n, bg, on: n === floor[0], pick: () => setLook({ floor: n }) })) },
  ];
  const op = project.opening?.kind;

  return (
    <div className={APP_FIXED}>
      {customer ? <PlannerHeader project={project} role="kupac" step={2} /> : <Header units />}
      <DecorPicker open={decors === 'front'} onOpenChange={o => setDecors(o ? 'front' : null)} current={frontDecor} list={fromCatalog ? katFronts : DECORS} title="Dekori fronti"
        text={`${fromCatalog ? 'Ploče iz tvog kataloga (Katalog i cene → Ploče); ista ploča kod više dobavljača je jedan izbor, cene po dobavljaču su u Poređenju.' : 'Ploče koje drže pilane u Srbiji.'} Izabrani dekor postaje materijal fronti ${frontTarget ? `grupe ${FRONT_GROUPS.find(g => g[0] === frontTarget)![1]}` : 'svih elemenata'} (krojna lista i cena se menjaju).`}
        note={fromCatalog ? undefined : `${MAKER_NOTE} EGGER slike posle prijave na myEGGER možeš da ubaciš u Admin → Biblioteka → Materijali.`} empty={fromCatalog && !katFronts.length ? KAT_EMPTY : undefined}
        onPick={d => { pickFront(d, frontTarget); setDecors(null); }} />
      {fromCatalog && <DecorPicker open={decors === 'carcass'} onOpenChange={o => setDecors(o ? 'carcass' : null)} current={katCarcass.find(d => d.key === (groupCarcass(project, carcassTarget) ?? ''))} list={katCarcass} title="Ploče za korpus"
        text={`Ploče iz tvog kataloga (Katalog i cene → Ploče). Izabrana postaje korpus ${carcassTarget ? `grupe ${FRONT_GROUPS.find(g => g[0] === carcassTarget)![1]}` : 'svih elemenata'}, osim onih kojima je korpus menjan pojedinačno (krojna lista i cena se menjaju).`}
        empty={!katCarcass.length ? KAT_EMPTY : undefined} onPick={d => { pickCarcass(d, carcassTarget); setDecors(null); }} />}
      <DecorPicker open={decors === 'top'} onOpenChange={o => setDecors(o ? 'top' : null)} current={fromCatalog ? katTop : topDecor} list={fromCatalog ? katTops : WORKTOP_DECORS} title="Dekori radnih ploča"
        text={fromCatalog ? 'Radne ploče iz tvog kataloga (Katalog i cene → Ploče → Radne ploče). Izabrana ide u 3D, sliku za ponudu i cenu (po metru ili komadu, kako je u katalogu).' : 'Radne ploče 38 mm koje drže stovarišta u Srbiji. Menja se izgled u 3D i na slici za ponudu; cena radne ploče ostaje iz cenovnika.'}
        note={fromCatalog ? undefined : `${MAKER_NOTE} EGGER slike posle prijave na myEGGER možeš da ubaciš u Admin → Biblioteka → Materijali.`} empty={fromCatalog && !katTops.length ? KAT_EMPTY : undefined}
        onPick={d => { pickTop(d); setDecors(null); }} />
      <div className="flex min-h-0 flex-1 max-md:flex-col max-md:overflow-y-auto">
        {/* tool rail (design Pogled3D, EDITOR_LAYOUT.md): view · Puno / Providno + Instalacije or Dan / Veče · camera · PNG, Slika za ponudu */}
        <nav aria-label="Alati 3D prikaza" className={RAIL}>
          <div role="radiogroup" aria-label="Vrsta prikaza" className="flex flex-col gap-1">
            <IconBtn side="right" role="radio" aria-checked={!real} tip="Tehnički — brz radni prikaz u bojama plana" aria-label="Tehnički prikaz" className={RAIL_RADIO} onClick={() => setReal(false)}><RailIcon d={RI.tehnicki} /></IconBtn>
            <IconBtn side="right" role="radio" aria-checked={real} tip="Realni — materijali, svetlo i senke" aria-label="Realni prikaz" className={RAIL_RADIO} onClick={() => setReal(true)}><RailIcon d={RI.realni} /></IconBtn>
          </div>
          <span className={RAIL_SEP} />
          {real
            ? <div role="radiogroup" aria-label="Svetlo" className="flex flex-col gap-1">
              {([['day', 'Dan', 'Dnevno svetlo', Sun], ['night', 'Veče', 'Večernje svetlo (LED ispod gornjih)', Moon]] as const).map(([v, t, tip, Icon]) => (
                <IconBtn key={v} side="right" role="radio" aria-checked={(look.light ?? 'day') === v} tip={tip} aria-label={t} className={RAIL_RADIO} onClick={() => setLook({ light: v })}><Icon className="size-5" /></IconBtn>))}
            </div>
            : <>
              <div role="radiogroup" aria-label="Način prikaza" className="flex flex-col gap-1">
                <IconBtn side="right" role="radio" aria-checked={solid} tip="Puno — neprovidni elementi" aria-label="Puno" className={RAIL_RADIO} onClick={() => setSolid(true)}><RailIcon d={RI.puno} /></IconBtn>
                <IconBtn side="right" role="radio" aria-checked={!solid} tip="Providno — vide se instalacije iza elemenata" aria-label="Providno" className={RAIL_RADIO} onClick={() => setSolid(false)}><RailIcon d={RI.providno} /></IconBtn>
              </div>
              <IconBtn side="right" aria-pressed={inst} tip="Instalacije: prikaži / sakrij" aria-label="Instalacije" className={RAIL_TOG} onClick={() => setInst(!inst)}><RailIcon d={RI.instalacije} /></IconBtn>
            </>}
          <span className={RAIL_SEP} />
          <div role="group" aria-label="Kamera" className="flex flex-col gap-1">
            {([['front', 'Pogled spreda', RI.spreda], ['top', 'Odozgo', RI.odozgo], ['iso', 'Izometrija', RI.izometrija]] as const).map(([k, t, d]) => (
              // a click on the chosen one re-frames it
              <IconBtn key={k} side="right" aria-pressed={cam === k} tip={k === 'top' ? 'Pogled odozgo' : t} aria-label={t} className={RAIL_RADIO.replaceAll('aria-checked', 'aria-pressed')} onClick={() => { setCam(k); setCamN(n => n + 1); }}><RailIcon d={d} /></IconBtn>))}
          </div>
          <span className="flex-1" />
          <IconBtn side="right" tip="Snimak ekrana (PNG)" aria-label="Snimak PNG" className="size-10 rounded-lg" onClick={savePng}><RailIcon d={RI.snimak} /></IconBtn>
          <IconBtn side="right" tip={gate.locked('quote.image') ? 'Slika za ponudu — u paketu Pro' : 'Slika za ponudu'} aria-label="Slika za ponudu" className={RAIL_PRIM}
            onClick={() => { if (gate.locked('quote.image')) { gate.allow('quote.image'); return; } setReal(true); setShot({ cam: 'cur', size: 'fhd', toOffer: true }); setShotState(''); }}><RailIcon d={RI.zaponudu} /></IconBtn>
          {gate.dialog}
        </nav>
        <main className="flex min-h-0 min-w-0 flex-auto flex-col overflow-hidden bg-[#E9E6DF] max-md:h-[70vh] max-md:flex-none">
          <div className="relative flex min-h-0 flex-1 items-center justify-center" ref={stageRef} onClick={() => !cam && setSel(null)} onPointerDown={() => !cam && setCam('iso')}>
            {cam || real || opened
              ? <Suspense fallback={null}><SceneGL project={project} cam={cam ?? 'iso'} camKey={camN} solid={real || solid} sel={sel} onSel={setSel} layers={layers} real={real ? pal : undefined} night={night} noOpen={customer} inst={!real && inst} open={opened} /></Suspense>
              : <Iso ref={svgRef} project={project} solid={real || solid} inst={!real && inst} sel={real ? null : sel} onSel={setSel} layers={layers} worktopThickness={dims.worktopThickness} pal={pal} />}
            {/* view tools inside the canvas, bottom-right (user 2026-11-25): light (Realni only) + PNG snapshot;
                the chosen light is dark like the active tool in Prostor (styled by aria-checked: the Tooltip trigger overwrites data-state); clicks must not reach the stage */}
            <div className="absolute right-5 bottom-5 z-10 flex items-center gap-1 rounded-lg border bg-white p-1 shadow-sm" onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
              <Tooltip><TooltipTrigger asChild><Toggle aria-label="Otvori krila i fioke" pressed={opened} onPressedChange={setOpened}
                className="aria-pressed:bg-dark aria-pressed:text-white aria-pressed:hover:bg-dark/90 aria-pressed:hover:text-white"><DoorOpen /></Toggle></TooltipTrigger>
                <TooltipContent side="top">{opened ? 'Zatvori krila i fioke' : 'Otvori krila i fioke'}</TooltipContent></Tooltip>
              {!customer && !partner && <ShareLink />}
              {/* mouse controls: was a card in the bottom-left, now on click (user 2026-11-25) */}
              <Popover>
                <Tooltip><TooltipTrigger asChild><PopoverTrigger asChild><Button variant="ghost" size="icon" aria-label="Upravljanje mišem"><Info /></Button></PopoverTrigger></TooltipTrigger>
                  <TooltipContent side="top">Upravljanje mišem</TooltipContent></Tooltip>
                <PopoverContent side="top" align="end" sideOffset={8} className="w-auto">
                  <PopoverHeader className="mb-3"><PopoverTitle>Upravljanje mišem</PopoverTitle></PopoverHeader>
                  {/* one row per action: icon · mouse input · result (user 2026-11-25: legend with icons, not plain text) */}
                  <ul className="m-0 grid list-none grid-cols-[auto_auto_1fr] items-center gap-x-3 gap-y-2.5 p-0 text-sm">
                    {([[Rotate3d, 'Levi klik + povlačenje', 'rotacija'], [Move, 'Desni klik + povlačenje', 'pomeranje'], [ZoomIn, 'Točkić', 'zum'], [MousePointerClick, 'Dvoklik na element', 'otvara parametre']] as const).map(([Icon, how, what]) => (
                      <li key={how} className="contents">
                        <span className="inline-flex size-7 items-center justify-center rounded-md bg-accent-soft text-accent-ink"><Icon className="size-4" aria-hidden="true" /></span>
                        <Kbd className="justify-self-start">{how}</Kbd>
                        <span className="text-muted-foreground">{what}</span>
                      </li>
                    ))}
                  </ul>
                </PopoverContent>
              </Popover>
            </div>
          </div>
        </main>
        {real ? (
          <TooltipProvider delayDuration={500} disableHoverableContent><aside aria-label="Izgled za kupca" className={SIDE}>
            <h2 className={H2}>Izgled za kupca<Tip k="scene.look" align="left" /></h2>
            <div className="flex flex-col gap-[8px]">
              <div className="flex justify-between items-baseline gap-2"><span className="text-sm font-medium">Fronte</span><span className="text-xs text-muted-foreground text-right">{frontIds.length} {frontIds.length === 1 ? 'dekor' : 'dekora'} fronti</span></div>
              {fromCatalog && !katFronts.length ? KAT_LINE : <>
              <Tabs value={frontMode} onValueChange={v => setFrontMode(v as 'one' | 'combo')}>
                <TabsList aria-label="Dekor fronti" className="w-full"><TabsTrigger value="one">Jedan dekor</TabsTrigger><TabsTrigger value="combo">Kombinacija</TabsTrigger></TabsList>
              </Tabs>
              {frontMode === 'one'
                ? <><Swatches {...frontSwatches(mats?.front)} title="Fronte" />
                  <span className="text-xs text-muted-foreground">{matName(mats?.front)} — sve fronte</span></>
                : <>
                  {!fromCatalog && <div className="flex flex-wrap gap-1" role="group" aria-label="Gotove kombinacije">
                    {FRONT_COMBOS.map(c => <Toggle key={c[0]} variant="outline" size="sm" className="font-normal" pressed={comboOn(c)} onPressedChange={() => pickCombo(c)}>{c[0]}</Toggle>)}
                  </div>}
                  {presentGroups.map(([g, label]) => {
                    const id = groupFront(project, g), follows = g === 'iznad' && id === groupFront(project, 'gornji');
                    return (
                      <div key={g} className="flex flex-col gap-[5px] pt-1">
                        <div className="flex justify-between gap-2 text-[12.5px]"><span className="font-semibold">{groupLabel(g, label)}</span><span className="text-muted-foreground">{FRONTS.find(f => f[2].id === id)?.[0] ?? matName(id)}{follows && ' · prati Gornji'}</span></div>
                        <Swatches {...frontSwatches(id, g)} title={label} small />
                      </div>
                    );
                  })}
                  <span className="text-xs leading-snug text-muted-foreground">{presentGroups.some(([g]) => g === 'iznad') && 'Red „Iznad“ se vidi samo kad u projektu postoji element iznad gornjeg; dok se ne izabere drugačije, prati Gornji. '}Pojedinačni element može imati svoj dekor (Prostor → Izabrano → Dekor fronte). Svaki dekor ide u krojnu listu i ponudu posebno.</span>
                </>}
              </>}
            </div>
            {fromCatalog && (
              <div className="flex flex-col gap-[8px]">
                <div className="flex justify-between items-baseline gap-2"><span className="text-sm font-medium">Korpus</span><span className="text-xs text-muted-foreground text-right">{carcassCombo
                  ? (n => `${n} ${n === 1 ? 'dekor' : 'dekora'} korpusa`)(new Set(project.elements.map(e => e.materials.carcass)).size) : `${matName(carcassNow)} · svi elementi`}</span></div>
                {!katCarcass.length ? KAT_LINE : <>
                <Tabs value={carcassMode} onValueChange={v => setCarcassMode(v as 'one' | 'combo')}>
                  <TabsList aria-label="Dekor korpusa" className="w-full"><TabsTrigger value="one">Jedan dekor</TabsTrigger><TabsTrigger value="combo">Po grupama</TabsTrigger></TabsList>
                </Tabs>
                {!carcassCombo
                  ? <Swatches opts={katCarcass.map((d): Swatch => ({ name: d.name, tip: d.tip, bg: decorBg(d), on: d.key === carcassNow, pick: () => pickCarcass(d) }))} added={[]}
                    more={{ open: () => { setCarcassTarget(undefined); setDecors('carcass'); } }} moreLabel={KAT_MORE} title="Korpus" prefix />
                  : <div className="flex flex-col overflow-hidden rounded-lg border">
                    {presentGroups.map(([g, label], i) => {
                      const id = groupCarcass(project, g) ?? '', open = carcassOpen === g, d = katCarcass.find(x => x.key === id);
                      return (
                        <div key={g} className={cn(i > 0 && 'border-t', open && 'bg-[#FAF8F4]')}>
                          <Button variant="ghost" aria-expanded={open} onClick={() => setCarcassOpen(open ? null : g)} className="h-auto min-h-9 w-full justify-start gap-2 rounded-none px-2.5 py-1.5 text-[12.5px] font-normal hover:bg-transparent">
                            <span className="size-[22px] flex-none rounded-[5px] border border-[#BDB6AA]" style={{ background: d ? decorBg(d) : undefined }} />
                            <span className="w-[52px] text-left font-semibold">{label}</span>
                            <span className="flex-1 truncate text-left text-muted-foreground">{matName(id)}{g === 'iznad' && ` · ${groupLabel(g, label).split(' · ')[1]}`}</span>
                            <ChevronRight className={cn('text-muted-foreground transition-transform', open && 'rotate-90')} />
                          </Button>
                          {open && <div className="pt-0.5 pr-2.5 pb-2.5 pl-10">
                            <Swatches opts={katCarcass.map((x): Swatch => ({ name: x.name, tip: x.tip, bg: decorBg(x), on: x.key === id, pick: () => pickCarcass(x, g) }))} added={[]}
                              more={{ open: () => { setCarcassTarget(g); setDecors('carcass'); } }} moreLabel={KAT_MORE} title={`Korpus ${label}`} prefix small />
                          </div>}
                        </div>
                      );
                    })}
                  </div>}
                </>}
                {ownCarcass > 0 && <span className="text-xs text-muted-foreground">{ownCarcass} {ownCarcass === 1 ? 'element ima' : ownCarcass < 5 ? 'elementa imaju' : 'elemenata ima'} svoj korpus (Element → Korpus)</span>}
              </div>
            )}
            {groups.map(g => (
              <div key={g.title} className="flex flex-col gap-[8px]">
                <div className="flex justify-between items-baseline gap-2"><span className="text-sm font-medium">{g.title}</span><span className="text-xs text-muted-foreground text-right">{g.cur}</span></div>
                {g.empty ? KAT_LINE : <div className="flex flex-wrap gap-[6px]">
                  {g.opts.map(o => <Tooltip key={o.name}><TooltipTrigger asChild><Button variant="ghost" size="none" aria-pressed={o.on} aria-label={o.name} onClick={o.pick} style={{ background: o.bg }}
                    className="size-9 rounded-lg border border-solid border-[#BDB6AA] shadow-xs hover:bg-transparent aria-pressed:border-primary aria-pressed:ring-[3px] aria-pressed:ring-primary/25" /></TooltipTrigger><TooltipContent sideOffset={8} className="pointer-events-none whitespace-pre-line">{o.tip ?? o.name}</TooltipContent></Tooltip>)}
                  {g.added?.map(o => <Tooltip key={o.name}><TooltipTrigger asChild><Button variant="ghost" size="none" aria-pressed={o.on} aria-label={o.name} onClick={o.pick} style={{ background: o.bg }}
                    className="size-9 rounded-lg border border-solid border-[#BDB6AA] shadow-xs hover:bg-transparent aria-pressed:border-primary aria-pressed:ring-[3px] aria-pressed:ring-primary/25" /></TooltipTrigger><TooltipContent sideOffset={8} className="pointer-events-none whitespace-pre-line">{o.tip ?? o.name}</TooltipContent></Tooltip>)}
                  {g.more && <Tooltip><TooltipTrigger asChild><Button variant="outline" size="icon" aria-label={`${g.moreLabel ?? MORE} — ${g.title}`} onClick={g.more.open}
                    className="rounded-lg border-dashed text-muted-foreground"><Plus /></Button></TooltipTrigger><TooltipContent sideOffset={8} className="pointer-events-none">{g.moreLabel ?? MORE}</TooltipContent></Tooltip>}
                </div>}
                {g.extra}
              </div>
            ))}
            <div className="flex flex-col gap-[8px]">
              <span className="text-sm font-medium">Ručke i otvaranje</span>
              <div role="group" aria-label="Ručke" className="grid grid-cols-2 gap-1.5">
                {OPENS.map(([k, t]) => <Toggle key={k} variant="outline" size="sm" className="font-normal" pressed={op === k} onPressedChange={() => change(p => ({ ...p, opening: { ...(p.opening ?? {}), kind: k } }))}>{t}</Toggle>)}
              </div>
              {op && op !== 'push' && (
                <div role="group" aria-label="Boja ručki" className="flex flex-wrap gap-1.5">
                  {HANDLE_COLORS.map(([k, t, c]) => {
                    const on = (project.opening?.color ?? 'black') === k;
                    return <Toggle key={k} variant="outline" size="sm" className="px-2.5 font-normal" pressed={on} onPressedChange={() => change(p => ({ ...p, opening: { ...p.opening!, color: k } }))}>
                      <span className="size-3 rounded-full border border-solid border-[#8A8378]" style={{ background: c }} />{t}</Toggle>;
                  })}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-[4px]">
              <span className="text-sm font-medium flex items-center">Slojevi<Tip k="scene.layers" align="left" /></span>
              <div className="flex flex-col gap-3 pt-1">
                {([['walls', 'Zidovi i otvori'], ['carcass', 'Korpusi'], ['fronts', 'Fronte'], ['tops', 'Radne ploče']] as const).map(([k, t]) => (
                  <Label key={k} className={SWITCH}><Switch checked={layers[k]} onCheckedChange={v => setLayers({ ...layers, [k]: v })} />{t}</Label>
                ))}
              </div>
            </div>
            <div className="border-t border-t-[#DDD8CE] pt-[12px] text-[12px] text-[#5F5A52] leading-[1.5]">Aparati, sudopera i slavina su generički modeli (bez brenda) samo za prikaz. U 2D i nacrtima ostaju simboli.</div>
          </aside></TooltipProvider>
        ) : (
          <aside aria-label="Slojevi i materijali" className={SIDE}>
            <h2 className={H2}>Slojevi<Tip k="scene.layers" align="left" /></h2>
            <div className="flex flex-col gap-3">
              {([['walls', 'Zidovi i otvori'], ['carcass', 'Korpusi'], ['fronts', 'Fronte'], ['tops', 'Radne ploče'], ['dims', 'Kote']] as const).map(([k, t]) => (
                <Label key={k} className={SWITCH}><Switch checked={layers[k]} onCheckedChange={v => setLayers({ ...layers, [k]: v })} />{t}</Label>
              ))}
            </div>
            <h2 className={H2}>Materijali na sceni<Tip k="scene.materials" align="left" /></h2>
            <div className="flex flex-col gap-2.5 text-sm">
              {([['#F4F4F2', 'Korpus', matName(mats?.carcass)], ['#BFC3C7', 'Fronte', matName(mats?.front)], ['#B79C76', 'Radna ploča', `${dims.worktopThickness} mm · hrast dekor`]] as const).map(([c, t, n]) => (
                <div key={t} className="flex items-center gap-3"><span className="size-8 flex-none rounded border border-solid border-border" style={{ background: c }} /><div><div>{t}</div><div className="text-[12px] text-muted-foreground">{n}</div></div></div>
              ))}
            </div>
            <div className="mt-auto border-0 border-t border-solid border-border pt-3.5 text-[13px] leading-normal text-muted-foreground">Scena se generiše iz istih podataka kao krojna lista — svaka promena mere u 2D odmah menja 3D i spisak delova.</div>
          </aside>
        )}
      </div>
      <Dialog open={shot !== null} onOpenChange={o => { if (!o) setShot(null); }}>
        {shot && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Slika za ponudu</DialogTitle>
              <DialogDescription>Snimak u realnom prikazu (materijali, svetlo, senke). Ide na prvu stranu ponude kupcu.</DialogDescription>
            </DialogHeader>
            {([['Kadar', 'cam', [['cur', 'Trenutni'], ['front', 'Spreda'], ['corner', 'Iz ugla']]], ['Veličina', 'size', [['fhd', '1920 × 1080'], ['big', '3000 × 2000']]]] as const).map(([label, key, opts]) => (
              <div key={key} className="flex flex-col gap-2 text-sm font-medium">{label}
                <Tabs value={shot[key] as string} onValueChange={v => { setShot({ ...shot, [key]: v }); setShotState(''); }}>
                  <TabsList aria-label={label}>{opts.map(([v, t]) => <TabsTrigger key={v} value={v} className="px-3 font-normal">{t}</TabsTrigger>)}</TabsList>
                </Tabs>
              </div>
            ))}
            <Label className={SWITCH}><Checkbox checked={shot.toOffer} onCheckedChange={() => setShot({ ...shot, toOffer: !shot.toOffer })} />Ubaci u ponudu (6 Ponuda)</Label>
            {shotState === 'busy' && <div role="status" className="text-sm text-muted-foreground">Renderujem…</div>}
            {shotState === 'done' && <Alert role="status" className="border-ok-strong bg-ok-soft"><AlertDescription className="text-ok"><p>Slika je napravljena{shot.toOffer ? ' i dodata u ponudu.' : ' i preuzeta.'} <Link to="/ponuda">Otvori ponudu →</Link></p></AlertDescription></Alert>}
            {shotState === 'error' && <Alert role="alert" className="border-warn-line bg-warn-soft"><AlertDescription className="text-warn-ink">Slika nije napravljena (pregledač nije dozvolio ili je memorija puna). Probaj „Snimak PNG“.</AlertDescription></Alert>}
            <DialogFooter>
              <Button variant="outline" onClick={() => setShot(null)}>Zatvori</Button>
              <Button onClick={makeShot} disabled={shotState === 'busy'}>Napravi sliku</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

export function Iso({ ref, project, solid, inst, sel, onSel, layers, worktopThickness, pal = TECH }: {
  ref?: React.Ref<SVGSVGElement>; project: Project; solid: boolean; inst: boolean; sel: string | null; onSel: (id: string | null) => void;
  layers: Layers; worktopThickness: number; pal?: Palette;
}) {
  const ink = pal.real ? pal.line : INK, sw = pal.real ? 0.5 : 0.8, wallLine = pal.real ? 'none' : '#BDB5A6';
  const room = project.room, geoms = wallGeoms(room), H = room.height;
  // Sloped walls A / B (attic): [height at the A/B corner (0, 0), height at the far end].
  const ends = (g?: WallGeom): [number, number] => {
    if (!g) return [H, H];
    const hs: [number, number] = [wallHeightAt(room, g, 0), wallHeightAt(room, g, g.inner)];
    return Math.hypot(g.ax, g.ay) <= Math.hypot(g.ax + g.ux * g.L, g.ay + g.uy * g.L) ? hs : [hs[1], hs[0]];
  };
  const hA = ends(geoms.A), hB = ends(geoms.B);
  const s = 0.14, c30 = s * Math.cos(Math.PI / 6), s30 = s * 0.5;
  const P = ([x, y, z]: P3) => `${(430 + c30 * (x - y)).toFixed(1)},${(150 + s30 * (x + y) - s * z).toFixed(1)}`;
  const poly = (pts: P3[]) => pts.map(P).join(' ');
  const xs = room.walls.flatMap(w => [w.a?.x ?? 0, w.b?.x ?? 0]), ys = room.walls.flatMap(w => [w.a?.y ?? 0, w.b?.y ?? 0]);
  const W = Math.max(...xs) - 60, D = Math.max(...ys) - 60; // inner extent (shortcut: 120 mm walls, corner A/B at 0,0)

  // Room: wall A (y = 0), wall B (x = 0), floor; windows on A and B.
  const roomEls = layers.walls && <>
    <polygon points={poly([[0, 0, 0], [W, 0, 0], [W, 0, hA[1]], [0, 0, hA[0]]])} fill={pal.wallA} stroke={wallLine} />
    {geoms.B && <polygon points={poly([[0, 0, 0], [0, D, 0], [0, D, hB[1]], [0, 0, hB[0]]])} fill={pal.wallB} stroke={wallLine} />}
    <polygon points={poly([[0, 0, 0], [W, 0, 0], [W, D, 0], [0, D, 0]])} fill={pal.floor} stroke={wallLine} />
    {room.openings.filter(o => o.kind === 'window').map(o => {
      const g = geoms[o.wallId];
      if (!g) return null;
      const a = wallPoint(g, o.offset, g.th / 2, sideOf(geoms, o)), b = wallPoint(g, o.offset + o.width, g.th / 2, sideOf(geoms, o));
      const m = wallPoint(g, o.offset + o.width / 2, g.th / 2, sideOf(geoms, o));
      return <g key={o.id}>
        <polygon points={poly([[a.x, a.y, o.sill], [b.x, b.y, o.sill], [b.x, b.y, o.sill + o.height], [a.x, a.y, o.sill + o.height]])} fill="#CFDCEF" stroke="#8A97AA" />
        <polyline points={poly([[m.x, m.y, o.sill], [m.x, m.y, o.sill + o.height]])} stroke="#8A97AA" />
      </g>;
    })}
  </>;

  // Elements: lower first, then tall, then wall units; nearer (larger x + y) later.
  // Ugaoni L: its arm B is drawn as the same unit on the other wall (arms and doors swapped, as Pogled na zid B)
  const lArms = project.elements.flatMap(e => {
    const c = e.kind === 'corner-l' ? lCorner(room, e) : null;
    return c ? [{ ...e, wallId: c.wallId, side: undefined, offset: c.from, width: armB(e), armB: e.width, sideDoor: (e.sideDoor ?? 'A') === 'A' ? 'B' as const : undefined }] : [];
  });
  /** Front span of a unit along its wall: an Ugaoni L's front starts past the corner square (the other arm stands there). */
  const span = (e: Element): [number, number] => (e.kind !== 'corner-l' ? [0, e.width] : lAtEnd(e) ? [0, e.width - e.depth] : [e.depth, e.width]);
  const els = [...project.elements, ...lArms].map(e => ({ e, box: elementBox(geoms, e), g: geoms[e.wallId] })).filter(x => x.box && x.g) as { e: Element; box: NonNullable<ReturnType<typeof elementBox>>; g: WallGeom }[];
  const rank = (e: Element) => (layerOf(e) === 'low' ? 0 : layerOf(e) === 'tall' ? 2 : 3);
  els.sort((a, b) => rank(a.e) - rank(b.e) || (a.box.x0 + a.box.y0 + a.box.x1 + a.box.y1) - (b.box.x0 + b.box.y0 + b.box.x1 + b.box.y1));
  const bottom = (e: Element) => (e.kind === 'wall' ? e.elevation ?? 0 : e.legs ?? els.find(x => x.e.wallId === e.wallId && x.e.legs)?.e.legs ?? 0);

  // Handles per opening (docs/OTVARANJE.md), drawn on the fronts in the realistic view only.
  const handles = (e: Element, fronts: ReturnType<typeof frontLayout>['fronts'], fp: (fx: number, fy: number) => P3) => {
    const k = openingOf(project, e)?.kind ?? 'bar';
    if (k === 'push') return null;
    const up = e.kind === 'wall', segs: [P3, P3][] = [];
    for (const f of fronts) {
      if (f.label && f.label !== 'frižider' && f.label !== 'MSP') continue;
      if (k === 'profile') { const y = up || f.hinge === 'T' ? f.y + f.h - 5 : f.y + 5; segs.push([fp(f.x, y), fp(f.x + f.w, y)]); continue; }
      const len = k === 'knob' ? 1 : 160;
      if (!f.hinge || f.hinge === 'T') { const cx = f.x + f.w / 2, cy = f.hinge === 'T' ? f.y + f.h - Math.min(50, f.h * 0.3) : f.y + Math.min(50, f.h * 0.3); segs.push([fp(cx - len / 2, cy), fp(cx + len / 2, cy)]); continue; } // kip: handle at the bottom
      const hx = f.hinge === 'L' ? f.x + f.w - 40 : f.x + 40;
      const cy = e.kind === 'tall' ? f.y + f.h / 2 : up ? f.y + f.h - 40 - len / 2 : f.y + 40 + len / 2;
      segs.push([fp(hx, cy - len / 2), fp(hx, cy + len / 2)]);
    }
    return <path d={segs.map(([a, b]) => `M${P(a)}L${P(b)}`).join('')} stroke={pal.handle} strokeWidth={k === 'knob' ? 5 : k === 'profile' ? 2.6 : 2.2} strokeLinecap="round" fill="none" />;
  };

  const faces = (part: 'low' | 'high') => els.filter(({ e }) => (part === 'low' ? rank(e) === 0 : rank(e) > 0)).map(({ e, g }) => {
    const sd = sideOf(geoms, e), face = g.th / 2;
    const at = (along: number, out: number): Point => wallPoint(g, e.offset + along, face + out, sd);
    const z0 = bottom(e), z1 = z0 + e.height;
    const p0 = at(span(e)[0], e.depth), p1 = at(span(e)[1], e.depth);
    const front: P3[] = [[p0.x, p0.y, z0], [p1.x, p1.y, z0], [p1.x, p1.y, z1], [p0.x, p0.y, z1]];
    const facingB = Math.abs(g.ux) < Math.abs(g.uy);
    // Visible end: the one towards the viewer (+x / +y), unless a neighbour of the same layer touches it.
    const endAtStart = g.ux + g.uy < 0;
    const endAlong = endAtStart ? 0 : e.width;
    const touching = project.elements.some(o => o !== e && o.wallId === e.wallId && layerOf(o) === layerOf(e)
      && (endAtStart ? o.offset + o.width === e.offset : o.offset === e.offset + e.width));
    const q0 = at(endAlong, 0), q1 = at(endAlong, e.depth);
    const side: P3[] = [[q0.x, q0.y, z0], [q1.x, q1.y, z0], [q1.x, q1.y, z1], [q0.x, q0.y, z1]];
    const t0 = at(0, 0), t1 = at(e.width, 0);
    const top: P3[] = [[t0.x, t0.y, z1], [t1.x, t1.y, z1], [p1.x, p1.y, z1], [p0.x, p0.y, z1]];
    const isSel = sel === e.id;
    // Fronts as outlines on the front face (front view: x from the wall start).
    const { fronts } = frontLayout(e, project.rules);
    const fp = (fx: number, fy: number): P3 => { const p = at(fx, e.depth); return [p.x, p.y, z1 - fy]; };
    return (
      <g key={e.id} className="cursor-pointer" onClick={ev => { ev.stopPropagation(); onSel(e.id); }}>
        {layers.carcass && !touching && <polygon points={poly(side)} fill={pal.side} stroke={ink} strokeWidth={sw} />}
        {layers.carcass && !UNDER_WORKTOP.has(e.kind) && <polygon points={poly(top)} fill={pal.top} stroke={ink} strokeWidth={sw} />}
        {layers.fronts && <polygon points={poly(front)} fill={facingB ? pal.frontB : pal.front} stroke={ink} strokeWidth={sw} />}
        {layers.fronts && fronts.map((f, i) => (
          <polygon key={i} points={poly([fp(f.x, f.y + f.h), fp(f.x + f.w, f.y + f.h), fp(f.x + f.w, f.y), fp(f.x, f.y)])}
            fill={isSel ? '#E9B394' : f.label === 'rerna' || f.label === 'MT' ? (pal.real ? pal.hob : 'none') : 'none'} stroke={isSel ? '#2E6B4E' : ink} strokeWidth={isSel ? 2 : sw} />
        ))}
        {/* Vitrina: glass pane inside the 20 mm aluminium frame (as model3d). */}
        {layers.fronts && fronts.filter(f => f.label === 'staklo').map((f, i) => (
          <polygon key={`g${i}`} points={poly([fp(f.x + 20, f.y + f.h - 20), fp(f.x + f.w - 20, f.y + f.h - 20), fp(f.x + f.w - 20, f.y + 20), fp(f.x + 20, f.y + 20)])}
            fill={isSel ? '#E9B394' : '#CFE0F2'} fillOpacity={0.75} stroke={isSel ? '#2E6B4E' : ink} strokeWidth={isSel ? 2 : sw} />
        ))}
        {pal.real && layers.fronts && handles(e, fronts, fp)}
      </g>
    );
  });

  // Plinths (recessed 50 mm) under lower runs.
  const plinths = els.filter(({ e }) => UNDER_WORKTOP.has(e.kind) || e.kind === 'tall').map(({ e, g }) => {
    const sd = sideOf(geoms, e), a = wallPoint(g, e.offset + span(e)[0], g.th / 2 + e.depth - 50, sd), b = wallPoint(g, e.offset + span(e)[1], g.th / 2 + e.depth - 50, sd);
    return <polygon key={`pl-${e.id}`} points={poly([[a.x, a.y, 0], [b.x, b.y, 0], [b.x, b.y, bottom(e)], [a.x, a.y, bottom(e)]])} fill={pal.plinth} />;
  });

  // Worktops: one slab per contiguous run of base units on a wall, 600 deep, with front edge and visible end.
  const slabs: React.ReactNode[] = [];
  // worktop up the wall (Project.worktopOnWall): its front face on the wall, behind the slabs
  for (const z of wallPanels(project, worktopThickness)) {
    const g = geoms[z.wallId], e = project.elements.find(x => x.wallId === z.wallId && UNDER_WORKTOP.has(x.kind));
    if (!g || !e) continue;
    const sd = sideOf(geoms, e), a = wallPoint(g, z.from, g.th / 2 + z.thickness, sd), b = wallPoint(g, z.to, g.th / 2 + z.thickness, sd);
    slabs.push(<polygon key={`zp-${z.id}`} points={poly([[a.x, a.y, z.z0], [b.x, b.y, z.z0], [b.x, b.y, z.z1], [a.x, a.y, z.z1]])} fill={pal.worktop} stroke={ink} strokeWidth={sw} />);
  }
  for (const g of Object.values(geoms)) {
    const run = withLGhosts(project).filter(e => e.wallId === g.wall.id && UNDER_WORKTOP.has(e.kind)).sort((a, b) => a.offset - b.offset);
    if (!run.length) continue;
    const span = worktopSpans(project).find(t => t.wallId === g.wall.id); // reaches the other worktop at a corner
    const sd = sideOf(geoms, run[0]), from = Math.min(run[0].offset, span?.s ?? Infinity), to = Math.max(...run.map(e => e.offset + e.width), span?.e ?? 0);
    const zTop = Math.max(...run.map(e => bottom(e) + e.height)) + worktopThickness, zb = zTop - worktopThickness;
    const at = (along: number, out: number) => wallPoint(g, along, g.th / 2 + out, sd);
    const [a0, a1, f0, f1] = [at(from, 0), at(to, 0), at(from, 600), at(to, 600)];
    slabs.push(<polygon key={`wt-${g.wall.id}`} points={poly([[a0.x, a0.y, zTop], [a1.x, a1.y, zTop], [f1.x, f1.y, zTop], [f0.x, f0.y, zTop]])} fill={pal.worktop} stroke={ink} strokeWidth={sw} />);
    const facingB = Math.abs(g.ux) < Math.abs(g.uy);
    slabs.push(<polygon key={`we-${g.wall.id}`} points={poly([[f0.x, f0.y, zb], [f1.x, f1.y, zb], [f1.x, f1.y, zTop], [f0.x, f0.y, zTop]])} fill={facingB ? pal.edgeB : pal.edge} stroke={ink} strokeWidth="0.6" />);
    const endAtStart = g.ux + g.uy < 0, e0 = at(endAtStart ? from : to, 0), e1 = at(endAtStart ? from : to, 600);
    slabs.push(<polygon key={`wx-${g.wall.id}`} points={poly([[e0.x, e0.y, zb], [e1.x, e1.y, zb], [e1.x, e1.y, zTop], [e0.x, e0.y, zTop]])} fill={pal.edgeB} stroke={ink} strokeWidth="0.6" />);
    // Sink bowl and hob on the slab (shortcut: typical sizes, centred on their units).
    for (const e of run.filter(x => x.kind === 'sink' || x.kind === 'oven' || x.hob)) {
      const sink = e.kind === 'sink', mid = e.offset + e.width / 2, half = sink ? 250 : 240;
      const [b0, b1] = sink ? [100, 480] : [60, 500];
      const pts = [at(mid - half, b0), at(mid + half, b0), at(mid + half, b1), at(mid - half, b1)];
      slabs.push(<polygon key={`ap-${e.id}`} points={poly(pts.map(p => [p.x, p.y, zTop] as P3))} fill={sink ? pal.sink : pal.hob} stroke={ink} strokeWidth={sw} />);
    }
  }

  const instMarks = room.installations.map(i => {
    const g = geoms[i.wallId];
    if (!g) return null;
    const p = wallPoint(g, i.offset, g.th / 2, sideOf(geoms, i));
    const [x, y] = P([p.x, p.y, i.height]).split(',').map(Number);
    const [letter, bg, fg] = INSTALLATION_MARK[i.kind];
    const pipe = fg === '#FFFFFF';
    const c = installationCard(i, project.unit);
    return <g key={i.id}><title>{[c.title, ...c.lines].join('\n')}</title><circle cx={x} cy={y} r="9" fill={bg} stroke={pipe ? '#FFFFFF' : INK} strokeWidth={pipe ? 1.5 : 1} /><text x={x} y={y + 4} textAnchor="middle" fontSize="10" fontWeight="700" fill={fg}>{letter}</text></g>;
  });

  const selected = els.find(x => x.e.id === sel);
  const tag = selected && (() => {
    const { e, g } = selected;
    const p = wallPoint(g, e.offset + e.width / 2, g.th / 2 + e.depth, sideOf(geoms, e));
    const [x, y] = P([p.x, p.y, bottom(e) + e.height / 3]).split(',').map(Number);
    const text = `${e.label}${ownName(e)} · ${e.width}×${e.height}×${e.depth}`;
    const w = text.length * 7.3 + 14;
    return <g pointerEvents="none"><line x1={x + 30} y1={y + 40} x2={x} y2={y} stroke={INK} /><rect x={x + 30} y={y + 40} width={w} height="26" rx="4" fill={INK} /><text x={x + 30 + w / 2} y={y + 57} textAnchor="middle" fontSize="12" fill="#FFFFFF">{text}</text></g>;
  })();

  return (
    <svg ref={ref} viewBox="110 -240 740 800" role="img" xmlns="http://www.w3.org/2000/svg" className="h-auto max-h-[calc(100vh-170px)] w-full max-w-[860px] font-mono"
      aria-label={`Izometrijski 3D prikaz: ${project.elements.map(e => e.label).join(', ')}`}>
      {pal.real && <defs>
        <pattern id="k-oak" width="14" height="8" patternUnits="userSpaceOnUse"><rect width="14" height="8" fill="#CBA273" /><rect x="6" width="1" height="8" fill="#C0956A" /></pattern>
        <pattern id="k-walnut" width="14" height="8" patternUnits="userSpaceOnUse"><rect width="14" height="8" fill="#714F37" /><rect x="6" width="1" height="8" fill="#664630" /></pattern>
        <pattern id="k-oakwt" width="14" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect width="14" height="10" fill="#C49A6C" /><rect y="5" width="14" height="1" fill="#B88E61" /></pattern>
        <pattern id="k-floor" width="24" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect width="24" height="16" fill={pal.floorSpec?.color ?? '#CDAA85'} /><rect y="15" width="24" height="1" fill={pal.floorSpec?.line ?? '#BC9873'} /></pattern>
        <pattern id="k-tiles" width="14" height={pal.floorSpec ? 14 * pal.floorSpec.w / pal.floorSpec.l : 14} patternUnits="userSpaceOnUse" patternTransform="rotate(30) skewX(-30)"><rect width="14" height="14" fill={pal.floorSpec?.color ?? '#C8C6C1'} /><path d="M0 0h14M0 0v14" stroke={pal.floorSpec?.line ?? '#F2F0EC'} strokeWidth="1" /></pattern>
      </defs>}
      {roomEls}
      <g fillOpacity={solid ? 1 : 0.35}>
        {layers.carcass && plinths}
        {faces('low')}
        {layers.tops && slabs}
        {faces('high')}
      </g>
      <g opacity={inst ? 1 : 0} pointerEvents={inst ? undefined : 'none'}>{instMarks}</g>
      {tag}
    </svg>
  );
}

const MORE = 'Više dekora (EGGER, Kronospan)', KAT_MORE = 'Sve ploče iz kataloga';
const KAT_LINE = <span className="text-[13px] text-muted-foreground">U katalogu još nema ploča — <Link to="/admin/katalog/ploce" className="font-semibold text-primary">Katalog i cene → Ploče</Link></span>;
const KAT_EMPTY = <p className="text-[14px] text-muted-foreground">U katalogu još nema ovih ploča. Dodaj ih od svojih dobavljača u <Link to="/admin/katalog/ploce">Katalog i cene → Ploče</Link> — samo one se nude ovde.</p>;
const decorBg = (d: Decor) => (d.img ? `url("${d.img}") center / cover` : d.color);
const KIND_TITLE: Record<Decor['kind'], string> = { uni: 'Jednobojni', wood: 'Drvo', stone: 'Kamen i beton' };

/** Decor catalog (decors.ts): EGGER and Kronospan boards or worktops sold in Serbia. */
function DecorPicker({ open, onOpenChange, current, onPick, list: all, title, text, note, empty }: { open: boolean; onOpenChange: (o: boolean) => void; current?: Decor; onPick: (d: Decor) => void; list: Decor[]; title: string; text: string; note?: string; empty?: React.ReactNode }) {
  const [q, setQ] = useState('');
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = all.filter(d => words.every(w => `${d.maker} ${d.code} ${d.name} ${KIND_TITLE[d.kind]}`.toLowerCase().includes(w)));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] w-[min(820px,calc(100vw-32px))] max-w-none flex-col gap-3">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{text}</DialogDescription>
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Traži: hrast, siva, K003, U708…" aria-label="Traži dekor" />
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {[...new Set(all.map(d => d.maker))].flatMap(maker => (['uni', 'wood', 'stone'] as const).map(kind => {
            const list = hits.filter(d => d.maker === maker && d.kind === kind);
            return list.length ? (
              <section key={maker + kind} className="mb-4">
                <h3 className="m-0 mb-2 text-[13px] font-semibold">{maker} · {KIND_TITLE[kind]}</h3>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2">
                  {list.map(d => (
                    <Button key={d.key ?? d.maker + d.code} variant="outline" size="none" aria-pressed={current === d} onClick={() => onPick(d)}
                      className="flex h-auto flex-col items-stretch gap-1 rounded-lg p-1.5 text-left font-normal whitespace-normal aria-pressed:border-primary aria-pressed:ring-[3px] aria-pressed:ring-primary/25">
                      <span className="block h-14 rounded border border-solid border-[#00000014]" style={{ background: decorBg(d) }} />
                      <span className="text-[12px] leading-tight font-semibold">{d.name}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">{d.code} {d.surface}</span>
                    </Button>
                  ))}
                </div>
              </section>
            ) : null;
          }))}
          {empty ?? (!hits.length && <p className="text-[14px] text-muted-foreground">Nema dekora za „{q}”.</p>)}
        </div>
        {note && <p className="m-0 text-[12px] text-muted-foreground">{note}</p>}
      </DialogContent>
    </Dialog>
  );
}

/** A row of front swatches ("+" opens the decor catalogue). */
function Swatches({ opts, added, more, moreLabel = MORE, title, small, prefix = small }: { opts: { name: string; bg: string; on: boolean; pick: () => void; tip?: string }[]; added: typeof opts; more: { open: () => void }; moreLabel?: string; title: string; small?: boolean; prefix?: boolean }) {
  const cls = cn('rounded-lg border border-solid border-[#BDB6AA] shadow-xs hover:bg-transparent aria-pressed:border-primary aria-pressed:ring-[3px] aria-pressed:ring-primary/25', small ? 'size-8' : 'size-9');
  return (
    <div className={cn('flex flex-wrap', small ? 'gap-[5px]' : 'gap-[6px]')}>
      {[...opts, ...added].map(o => <Tooltip key={o.name}><TooltipTrigger asChild><Button variant="ghost" size="none" aria-pressed={o.on} aria-label={prefix ? `${title}: ${o.name}` : o.name} onClick={o.pick} style={{ background: o.bg }} className={cls} /></TooltipTrigger><TooltipContent sideOffset={8} className="pointer-events-none whitespace-pre-line">{o.tip ?? o.name}</TooltipContent></Tooltip>)}
      <Tooltip><TooltipTrigger asChild><Button variant="outline" size="icon" aria-label={`${moreLabel} — ${title}`} onClick={more.open}
        className={cn('rounded-lg border-dashed text-muted-foreground', small && 'size-8')}><Plus /></Button></TooltipTrigger><TooltipContent sideOffset={8} className="pointer-events-none">{moreLabel}</TooltipContent></Tooltip>
    </div>
  );
}
