// Realistic 3D look (design/Pogled3D.dc.html "Izgled za kupca", docs/3D.md): palettes and the colours the isometric view,
// the WebGL scene and the quote picture use. Fronts are real materials (changing them changes the cut list and price);
// worktop, wall, floor and appliance finish are only looks (Project.look).
import { isHung, type Element, type Material, type Project } from 'engine';
import { LAYER_NAME } from './labels';
import { decorOf, worktopDecor } from './decors';
import { boardId, useCatalog } from './catalogData';

/** [name, swatch (CSS), material it stands for]. Wood decors have grain. */
export const FRONTS: [string, string, Omit<Material, 'sheet'>][] = [
  ['Bela mat', '#F2F0EB', { id: 'mdf19-lak-bela', name: 'MDF 19 lak mat bela', thickness: 19, kind: 'mdf', grain: false }],
  ['Kašmir mat', '#D8CEC0', { id: 'iv18-u702', name: 'Iverica 18 kašmir U702', thickness: 18, kind: 'chipboard', grain: false }],
  ['Maslinasta mat', '#7D8166', { id: 'iv18-u633', name: 'Iverica 18 maslinasta U633', thickness: 18, kind: 'chipboard', grain: false }],
  ['Antracit mat', '#3A3C3F', { id: 'iv18-u961', name: 'Iverica 18 antracit U961', thickness: 18, kind: 'chipboard', grain: false }],
  ['Hrast prirodni', 'repeating-linear-gradient(90deg, #C99E6E 0 3px, #B98C5D 3px 4px, #D2A979 4px 8px)', { id: 'iv18-h1180', name: 'Iverica 18 hrast Halifax H1180', thickness: 18, kind: 'chipboard', grain: true }],
  ['Orah', 'repeating-linear-gradient(90deg, #6E4C34 0 3px, #553825 3px 4px, #7A5639 4px 8px)', { id: 'iv18-h3734', name: 'Iverica 18 orah H3734', thickness: 18, kind: 'chipboard', grain: true }],
];
export const WTOPS: [string, string, string][] = [
  ['Hrast', 'repeating-linear-gradient(0deg, #BF9466 0 3px, #A57A4D 3px 4px, #C99E70 4px 8px)', '38 mm hrast dekor'],
  ['Kvarc beli', 'radial-gradient(#BDB8AE 1px, transparent 1.5px) 0 0 / 6px 6px, #ECEAE5', '20 mm kvarc beli'],
  ['Crni granit', 'radial-gradient(#8D8D92 1px, transparent 1.5px) 0 0 / 5px 5px, #2A2A2C', '30 mm granit crni'],
  ['Beton', 'radial-gradient(#8F8B85 2px, transparent 3px) 0 0 / 10px 10px, #A9A59F', '38 mm beton dekor'],
];
// user 2026-12-04: plain white and shades of white first, more wall colours; names are stored in Project.look.wall (keep them)
export const WALLS: [string, string][] = [['Bela', '#F7F7F5'], ['Topla bela', '#EEE9E1'], ['Kredasto bela', '#F2EFE8'], ['Svetlo siva', '#E1E0DC'], ['Bež', '#E4D9C6'],
  ['Kadulja', '#C8D0BF'], ['Maslinasta', '#B5B596'], ['Plavosiva', '#C5CED4'], ['Terakota', '#D9B9A3'], ['Grafit', '#5B5E61']];
/** Default when a project has not picked one (unchanged, so older projects look the same). */
export const DEFAULT_WALL = WALLS[1];
/**
 * Floors (user 2026-12-02: parquet and tiles, to choose): how the 3D draws them. planks / herringbone: board `l` × `w` mm;
 * tiles: tile `l` × `w` mm with grout `line`. Names are stored in Project.look.floor (keep them: saved projects use them).
 */
export interface FloorSpec { kind: 'planks' | 'herringbone' | 'tiles'; color: string; line: string; l: number; w: number }
export const FLOOR_SPECS: [string, FloorSpec][] = [
  ['Beli pod', { kind: 'tiles', color: '#F4F3F0', line: '#E6E3DD', l: 1200, w: 1200 }], // user 2026-12-04: a plain white floor (large-format tiles, faint joints)
  ['Beli parket', { kind: 'planks', color: '#EDE6DA', line: '#CFC4B2', l: 1200, w: 200 }],
  ['Hrast parket', { kind: 'planks', color: '#BFA081', line: '#8A6D50', l: 1200, w: 150 }],
  ['Svetli hrast', { kind: 'planks', color: '#D8BF9A', line: '#A98D68', l: 1200, w: 200 }],
  ['Orah parket', { kind: 'planks', color: '#7A5A40', line: '#4E3624', l: 1200, w: 150 }],
  ['Riblja kost', { kind: 'herringbone', color: '#C49E74', line: '#8E6A47', l: 600, w: 150 }],
  ['Bele pločice', { kind: 'tiles', color: '#EEECE7', line: '#CFCBC3', l: 600, w: 600 }],
  ['Sive pločice', { kind: 'tiles', color: '#C8C6C1', line: '#F2F0EC', l: 600, w: 600 }],
  ['Bež pločice 30 × 60', { kind: 'tiles', color: '#D8CBB5', line: '#B7A990', l: 600, w: 300 }],
  ['Tamne pločice', { kind: 'tiles', color: '#4A4A4C', line: '#2E2E30', l: 600, w: 600 }],
];
export const DEFAULT_FLOOR = 'Hrast parket'; // unchanged default, so older projects look the same
export const floorSpec = (name?: string) => (FLOOR_SPECS.find(f => f[0] === (name ?? DEFAULT_FLOOR)) ?? FLOOR_SPECS.find(f => f[0] === DEFAULT_FLOOR)!)[1];
/** Swatches: wood floors as boards, tiles as a grid. */
export const FLOORS: [string, string][] = FLOOR_SPECS.map(([n, f]) => [n, f.kind === 'tiles'
  ? `linear-gradient(${f.line} 1px, transparent 1px) 0 0 / ${f.l / 60}px ${f.w / 60}px, linear-gradient(90deg, ${f.line} 1px, transparent 1px) 0 0 / ${f.l / 60}px ${f.w / 60}px, ${f.color}`
  : f.kind === 'herringbone' ? `repeating-linear-gradient(45deg, ${f.color} 0 6px, ${f.line} 6px 7px), ${f.color}`
  : `repeating-linear-gradient(0deg, ${f.color} 0 ${f.w / 20}px, ${f.line} ${f.w / 20}px ${f.w / 20 + 1}px)`]);
export const APPS: [NonNullable<NonNullable<Project['look']>['applianceFinish']>, string, string][] = [['inox', 'Inox', '#C9CED3'], ['black', 'Crno staklo', '#1E1F21'], ['white', 'Belo', '#F2F2F0']];
export const HANDLE_COLORS: ['inox' | 'black' | 'brass', string, string][] = [['inox', 'Inox', '#A7ADB3'], ['black', 'Crna', '#1E1E1E'], ['brass', 'Mesing', '#B08D57']];

// Flat colours per decor code (swatch / 3D); wood decors also get an SVG pattern in the isometric view.
const DECOR: Record<string, string> = { W980: '#F4F4F2', U708: '#BFC3C7', U702: '#D8CEC0', U633: '#7D8166', U961: '#3A3C3F', H1180: '#C99E6E', H3734: '#6E4C34' };
export const WOOD: Record<string, string> = { H1180: 'k-oak', H3734: 'k-walnut' };
const decor = (m?: Material) => m?.name.split(/\s+/).find(w => DECOR[w]);
/** The colour a catalogue board gives (boja_hex), by its boardId (material id or worktop key). */
const catalogColor = (id?: string) => {
  const c = id && useCatalog.getState().items.find(i => i.category === 'board' && !i.archived && boardId(i) === id)?.attrs.boja_hex;
  return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : undefined;
};
export const materialColor = (m?: Material) => catalogColor(m?.id) ?? (m?.kind === 'mdf' ? '#F2F0EB' : DECOR[decor(m) ?? ''] ?? decorOf(m?.name)?.color ?? '#E7E1D5');

/** Colours of one view. `pattern*` are SVG pattern ids defined by the isometric view. */
export interface Palette {
  real: boolean; wallA: string; wallB: string; floor: string; side: string; top: string; front: string; frontB: string; line: string;
  worktop: string; edge: string; edgeB: string; plinth: string; sink: string; hob: string; handle: string; night: boolean;
  carcass: string;                     // carcass board colour (WebGL; the SVG view shades the fronts' colour instead)
  frontWood?: string;                  // catalog wood decor without an image: generated grain in this colour (WebGL)
  worktopWood?: string;                // same for a catalog worktop decor
  floorSpec?: FloorSpec;               // realistic floor: boards / tiles drawn in the WebGL scene
}
export const TECH: Palette = {
  real: false, wallA: '#F6F3EE', wallB: '#ECE8E0', floor: '#D9D2C4', side: '#A9AEB3', top: '#D3D6D9', front: '#BFC3C7', frontB: '#B3B8BD', line: '#1C1B19',
  worktop: '#B79C76', edge: '#8A7354', edgeB: '#7A6548', plinth: '#5F5A52', sink: '#DADDE0', hob: '#2A2A2A', handle: '#1C1B19', night: false,
  carcass: '#F4F4F2',
};
const shade = (hex: string, k: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');

/** `frontId`: the palette of that front decor (fronts in more decors: one per decor); default the donji group's (sokla follows it). */
export function realPalette(p: Project, frontId?: string): Palette {
  const L = p.look ?? {}, frontMat = p.materials[frontId ?? groupFront(p, 'donji') ?? p.elements[0]?.materials.front ?? ''];
  const f = materialColor(frontMat), wood = WOOD[decor(frontMat) ?? ''];
  const wt = L.worktop ?? 'Hrast';
  const wd = worktopDecor(wt);
  const kc = catalogColor(wt), top = kc ? [kc, shade(kc, 0.8)] : wd ? [wd.color, shade(wd.color, 0.8)] : { Hrast: ['url(#k-oakwt)', '#9C744A'], 'Kvarc beli': ['#ECEAE5', '#CFCBC3'], 'Crni granit': ['#2A2A2C', '#1C1C1E'], Beton: ['#A9A59F', '#8E8A84'] }[wt] ?? ['url(#k-oakwt)', '#9C744A'];
  const app = APPS.find(a => a[0] === (L.applianceFinish ?? 'inox'))!;
  const wall = (WALLS.find(w => w[0] === L.wall) ?? DEFAULT_WALL)[1];
  const handle = HANDLE_COLORS.find(h => h[0] === (p.opening?.color ?? 'black'))?.[2] ?? '#1E1E1E';
  return {
    real: true, wallA: wall, wallB: shade(wall, 0.95), floor: floorSpec(L.floor).kind === 'tiles' ? 'url(#k-tiles)' : 'url(#k-floor)',
    side: shade(f, 0.86), top: shade(f, 0.95), front: wood ? `url(#${wood})` : f, frontB: wood ? `url(#${wood})` : shade(f, 0.93), line: f === '#3A3C3F' ? '#151515' : '#4A4744',
    worktop: top[0], edge: top[1], edgeB: shade(top[1], 0.88), plinth: wood ? '#2E2D2B' : shade(f, 0.8), sink: app[0] === 'black' ? '#2A2A2C' : '#C9CED3', hob: '#18181A', handle,
    floorSpec: floorSpec(L.floor), night: L.light === 'night', carcass: materialColor(p.materials[p.elements[0]?.materials.carcass ?? '']),
    ...(!wood && decorOf(frontMat?.name)?.kind === 'wood' && { frontWood: f }),
    ...(wd && !wd.img && wd.kind === 'wood' && { worktopWood: wd.color }),
  };
}
/** Colours for the WebGL scene by its material groups (engine Mat3). */
export function glColors(pal: Palette): Record<string, string> {
  const flat = (c: string, fb: string) => (c.startsWith('url') ? fb : c);
  return { zid: pal.wallA, pod: flat(pal.floor, '#B98F64'), korpus: pal.top, sokla: pal.plinth, fronta: flat(pal.front, '#C99E6E'), aparat: pal.sink, rerna: pal.hob, radna: flat(pal.worktop, '#B98C5D') };
}

/** Fronts of all elements → the chosen palette material (added to the project with the old front's sheet size). */
export const withFront = (p: Project, i: number): Project => withFrontMaterial(p, FRONTS[i][2]);

export type FrontGroup = 'donji' | 'gornji' | 'visoki' | 'iznad';
export const FRONT_GROUPS: [FrontGroup, string][] = [['donji', 'Donji'], ['visoki', 'Visoki'], ['gornji', 'Gornji'], ['iznad', 'Iznad']];
/** A unit's group: units stacked on a wall unit (`on`) are their own group „Iznad“ (user 2026-12-03, design Pogled3DIznad). */
/** Front group of a unit; an upper filler / side mask (hung filler) belongs to Gornji (user 2026-12-15). */
export const groupOf = (e: Pick<Element, 'kind' | 'on' | 'elevation'>): FrontGroup => (e.on ? 'iznad' : isHung(e) ? 'gornji' : LAYER_NAME[e.kind]);

/**
 * Fronts → material `m` (palette or decor catalog). Without `group`: every element (Jedan dekor; own decors go back to it).
 * With `group` (Kombinacija, user 2026-12-02): the group's elements, except those with their own decor (◆).
 */
export function withFrontMaterial(p: Project, m: Omit<Material, 'sheet'>, group?: FrontGroup): Project {
  const old = p.materials[p.elements[0]?.materials.front ?? ''];
  // One decor: the project's front band follows it ("ABS U708" → "ABS K003") when the decor has a code. More decors: each
  // decor's band comes from its own code (engine frontEdgeFor), the project's band stays.
  const code = m.name.split(' ').at(-1) ?? '', band = p.rules.frontEdge.material;
  const frontEdge = !group && /^[A-Z]?\d{3,4}$/.test(code) && band.startsWith('ABS') ? { ...p.rules.frontEdge, material: `ABS ${code}` } : p.rules.frontEdge;
  // Iznad follows Gornji while it has the same decor (design Pogled3DIznad: „prati Gornji“ until chosen otherwise)
  const upNow = group === 'gornji' && groupFront(p, 'gornji');
  const hit = (e: Element) => !group || (!e.ownFront && (groupOf(e) === group || (!!upNow && groupOf(e) === 'iznad' && e.materials.front === upNow)));
  return {
    ...p, materials: { ...p.materials, [m.id]: { ...m, ...(old?.sheet && { sheet: old.sheet }) } },
    rules: { ...p.rules, frontEdge },
    elements: p.elements.map(({ ownFront, ...e }) => (hit({ ...e, ownFront }) ? { ...e, materials: { ...e.materials, front: m.id } } : { ...e, ...(ownFront && { ownFront }) })),
  };
}

/** The decor of a group: what its elements without an own decor have (the first one's). */
export function groupFront(p: Project, g: FrontGroup): string | undefined {
  const inGroup = p.elements.filter(e => groupOf(e) === g);
  return (inGroup.find(e => !e.ownFront) ?? inGroup[0])?.materials.front;
}

/** One element's own front decor (◆), or back to its group's decor with `null`. */
export function withOwnFront(p: Project, id: string, materialId: string | null): Project {
  return { ...p, elements: p.elements.map(({ ownFront, ...e }) => {
    if (e.id !== id) return { ...e, ...(ownFront && { ownFront }) };
    const front = materialId ?? groupFront({ ...p, elements: p.elements.filter(x => x.id !== id) }, groupOf(e)) ?? e.materials.front;
    return { ...e, materials: { ...e.materials, front }, ...(materialId !== null && { ownFront: true as const }) };
  }) };
}

/**
 * Carcass per group (user 2026-12-03, design Pogled3DIznad „Korpus · Po grupama“): the board most units of the group (all
 * units without `g`) have. Units on another board have their own carcass (Element → Korpus).
 */
export function groupCarcass(p: Project, g?: FrontGroup): string | undefined {
  const n = new Map<string, number>();
  for (const e of p.elements) if (!g || groupOf(e) === g) n.set(e.materials.carcass, (n.get(e.materials.carcass) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
}
/** Carcass → board `m`: units on the group's (or the project's) carcass move to it, own carcasses stay. */
export function withCarcass(p: Project, m: Material, g?: FrontGroup): Project {
  const now = groupCarcass(p, g);
  return { ...p, materials: { ...p.materials, [m.id]: p.materials[m.id] ?? m },
    elements: p.elements.map(e => ((!g || groupOf(e) === g) && e.materials.carcass === now ? { ...e, materials: { ...e.materials, carcass: m.id } } : e)) };
}
/** Units whose carcass differs from their group's (Po grupama) or from the project's (Jedan dekor). */
export const ownCarcassCount = (p: Project, perGroup: boolean) => p.elements.filter(e => e.materials.carcass !== groupCarcass(p, perGroup ? groupOf(e) : undefined)).length;

/** Ready combinations (design Pogled3DDvaDekora): name, FRONTS index for donji, gornji, visoki (Iznad takes Gornji's). */
export const comboFront = (c: (typeof FRONT_COMBOS)[number], g: FrontGroup) => c[{ donji: 1, gornji: 2, visoki: 3, iznad: 2 }[g] as 1 | 2 | 3];
export const FRONT_COMBOS: [string, number, number, number][] = [
  ['Dvobojno: donji i visoki · gornji', 4, 0, 4], ['Tamno dole, svetlo gore', 3, 0, 3], ['Drvo dole, kašmir gore', 5, 1, 5], ['Tri dekora', 4, 0, 1],
];
