// 2D room editor (docs/EDITOR_2D.md, design/Main.dc.html): draw walls, drag units and obstacles from the library,
// move them along or across walls, edit properties, see checks. Every change goes through the engine model.
import {
  asRows, hoodFit, firstFreeOffset, fitUnderCeiling, heightToCeiling, frontRows, verticalRange, type OpeningKind,
  autoLayout, snapToSegments, stackAbove, stackOnto, stackTarget, DEFAULT_ELEMENT_MATERIALS, hasHingedDoors, elementBox, fromDataModel, hingePatch, obstacleBox, type DataModelProject, DEFAULT_MATERIALS, DEFAULT_RULES, generateParts, hingeOf, labelPrefix, layerOf, layoutIssues,
  fitCorner, isL, L_ARM, lCorner, makeElement, wallUnitElevation, nextId, nextWallId, placeOnWall, placeUnit, PRESETS, quickStartRoom, roomWalls, setWallLength, sideOf, syncWalls, cornerAngle, moveCorner, setCornerAngle, splitWall,
  wallGeoms, wallPoint, worktops, wallFit, fitPlaces, fitMaterials, type Element, type ElementKind, type Installation, type Obstacle, type Opening, type Placement,
  type Hinge, type Point, type Project, type Room, type Unit,
} from 'engine';
import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import fixture from '../../../fixtures/kuhinja-petrovic.json';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { FIELD, FIELD_INPUT, FrontDecorField, HingeField, LenField, NameField } from './fields';
import { Header } from './Header';
import { nameOf, PlannerHeader } from './Planner';
import { usePartner } from './partner';
import { ChatDock, ChatHead, SessionPanel } from './SessionPanel';
import { editText, firstName, openChat, revert, SIDE_COLOR, useLive, type Side } from './live';
import { Avatar } from './Presence';
import { Tip, useHelp, type HelpKey } from './help';
import { fmt, installationCard, obstacleCard, ownName, INSTALLATION_MARK, INSTALLATION_NAME, kindName, OBSTACLE_NAME } from './labels';
import { CATALOG_GROUPS, ID_PREFIX, isLItem, LIBRARY, OBSTACLE_GROUPS, type LibItem } from './library';
import { fitView, Plan, type Selection, type ViewBox } from './Plan';
import { useProject } from './store';
import { FrontThumb, LIcon, ObstacleIcon, type ThumbEl } from './UnitIcon';

const SceneGL = lazy(() => import('./SceneGL').then(m => ({ default: m.SceneGL })));
import { ALERT, APP_FIXED, Choice, download, IconBtn, RailIcon, SegmentedControl } from './ui';
import { RI } from './railIcons';
import { Button, buttonVariants } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { groupCarcass, groupOf, realPalette } from './look';
import { setPref, usePref } from './prefs';
import { Splitter, useStoredSize } from './Splitter';
import { REAL_LEGEND } from './PlanArt';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { useTemplates } from './templates';
import { openingUsable, useWorkshop } from './workshop';
import { newProjectId, useResumed } from './projects';
import { calibrate, underlaySegments, useUnderlay } from './underlay';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Label } from '@/components/ui/label';
import { EllipsisVertical, Minus, Plus, Search } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { RoomImportDialog } from './RoomImportDialog';
import { FitCheck, FitOverlay, FitPanel } from './FitLayer';
import { fileSlug } from './orderPackage';

/** Grow a view box to the plan box's shape (`asp` = height / width) around its centre, so pan / zoom math stays 1:1.
 *  The plan fills all free space right of the library (design 0fdd3b7, user 2026-11-30), so its shape is measured. */
const fitAsp = (v: ViewBox, asp: number): ViewBox => {
  const w = Math.max(v.w, v.h / asp), h = w * asp;
  return { x: v.x - (w - v.w) / 2, y: v.y - (h - v.h) / 2, w, h };
};
// Tailwind classes of design/screens/Main.html (docs/UI_KOMPONENTE.md). z-index per DESIGN_SPEC §3: status 20 · panel 28 · hint 29 ·
// tools/project/checks/zoom 30 · legend 31 · action bar 35 · menu 50.
const FLOAT = 'absolute z-30 rounded-lg border bg-white shadow-md';
// Tool rail (design/EDITOR_LAYOUT.md): 56 px, full height on the left of the plan; 40 px icon buttons, tooltips to the right
const TSEP = 'my-1.5 h-px w-7 flex-none bg-border';
const RAIL = 'size-10 rounded-lg';
/** Closed library rail: tab, tooltip, icon (design/src/sidebar2d/gen.py). */
const LIB_RAIL: ['el' | 'obs', string, string][] = [['el', 'Donji elementi', 'M4 11h16v9H4zM4 15h16M12 11v9'], ['el', 'Gornji elementi', 'M4 4h16v8H4zM12 4v8M3 20h18'],
  ['el', 'Visoki elementi', 'M7 3h10v18H7zM7 12h10'], ['obs', 'Prepreke i instalacije', 'M5 4h6v16H5zM15 8h4M15 12h4M15 16h4']];
const BAR_SEP = 'mx-0.5 h-[22px] w-px bg-muted-foreground';
const TOG = 'aria-pressed:bg-accent-soft aria-pressed:text-accent-ink';
// menu item = shadcn DropdownMenuItem look (rounded-sm px-2 py-1.5 text-sm)
const MI = 'relative flex w-full cursor-default items-center justify-start gap-2 rounded-sm border-0 bg-transparent px-2 py-1.5 text-left text-sm font-normal text-foreground no-underline outline-hidden select-none hover:bg-accent focus-visible:bg-accent disabled:pointer-events-none disabled:opacity-50';
const KBD = 'ml-auto text-xs tracking-widest text-muted-foreground';
const MSEG = 'flex flex-col gap-1 px-2.5 pt-1 pb-1.5';
const MSEG_ROW = 'grid grid-cols-4 gap-[3px] rounded-[7px] bg-[#F3F1EC] p-[3px]';
const MSEG_BTN = 'min-h-[30px] border-0 rounded-[5px] bg-transparent text-[12px] font-normal text-foreground aria-checked:bg-white aria-checked:font-semibold aria-checked:text-accent-ink aria-checked:shadow-[0_1px_3px_rgba(0,0,0,0.14)]';
const PANEL = 'flex flex-col gap-3';
const NOTE = 'm-0 text-[13px] leading-normal text-muted-foreground';
const LINE = 'min-h-10 rounded-md text-[13px] font-normal';
const SEL = 'w-full font-normal';
const GROUP = 'flex flex-col gap-1.5';
const GROUP_L = 'inline-flex items-center text-[13px] text-muted-foreground';
const KIND_BTN = 'min-h-8 rounded-md border border-solid border-border bg-white px-[9px] py-1.5 font-sans text-[12px] text-foreground data-[state=on]:border-foreground data-[state=on]:bg-dark data-[state=on]:font-semibold data-[state=on]:text-white';
const UL_BTN = 'min-h-8 rounded-md px-2.5 text-[13px] font-normal';
const NONE = '-'; // Radix Select has no empty value: "no own choice" (project / existing kind)
const DEFAULT_VIEW: ViewBox = { x: -700, y: -700, w: 4800, h: 3600 };
const viewCenter = (v: ViewBox): Point => ({ x: v.x + v.w / 2, y: v.y + v.h / 2 });
const presetOf = (p: Project) => PRESETS[p.presetId === 'none' ? 'workshop' : p.presetId];
const emptyProject = (): Project => ({
  id: newProjectId(), name: 'Novi prostor', unit: 'mm', presetId: 'workshop',
  room: { height: 2600, walls: [], openings: [], installations: [], obstacles: [] },
  elements: [], rules: DEFAULT_RULES, materials: DEFAULT_MATERIALS, opening: { kind: useWorkshop.getState().opening },
});
/** "Učitaj primer": the shared example fixtures/kuhinja-petrovic.json (every reference screen shows it). */
const exampleProject = (): Project => fromDataModel(fixture.project as unknown as DataModelProject);

type Menu = { target: Selection | null; x: number; y: number; w: number; h: number; at: Point };
type Drag =
  | { kind: 'item'; sel: Selection; start: Point; off: Point; moved: boolean }
  | { kind: 'pan'; client: Point; view: ViewBox; moved: boolean; at: Point; click: boolean }
  | { kind: 'corner'; at: Point; moved: boolean };

/** Customer mode (step "Prostor" of the customer flow): everything visual — walls, slopes, openings, installations, obstacles,
 * units with their pictures, custom unit — without Konstrukcija / krojna lista; links stay in /kupac/… (user 2026-11-21). */
const Customer = createContext(false);
const zidLink = (customer: boolean, id: string) => `${customer ? '/kupac' : ''}/zid/${id}`;

export function Editor({ customer = false }: { customer?: boolean }) {
  // Before the open project arrives (reopened from the account after a reload) nothing is drawn: EditorScreen's hooks
  // run past its own `!project` guard, so mounting it without a project and then with one broke the hook order (blank page).
  const has = useProject(s => !!s.project);
  // Novi projekat → "Prazan plan" (user 2026-12-01: "nema nikakvu funkciju" — it opened /projekat with no project: blank page):
  // a new empty room, then the drawing of walls starts (the state is replaced, so a reload / back does not empty it again).
  const location = useLocation(), navigate = useNavigate();
  const fresh = !customer && (location.state as { newEmpty?: boolean } | null)?.newEmpty === true;
  useEffect(() => {
    if (!fresh) return;
    useProject.getState().setProject(emptyProject());
    navigate(location.pathname, { replace: true, state: { drawWalls: true } });
  }, [fresh]); // eslint-disable-line react-hooks/exhaustive-deps
  if (fresh) return null;
  if (!has) return customer ? <Navigate to="/kupac" replace /> : null;
  return <Customer.Provider value={customer}><EditorScreen /></Customer.Provider>;
}

function EditorScreen() {
  const customer = useContext(Customer);
  const navigate = useNavigate(); // workshop: double click on a unit opens its construction
  const { project, setProject, change, undo, redo, past, future } = useProject();
  const templates = useTemplates(s => s.list);
  const { hiddenCatalog, openingOff } = useWorkshop();
  const library: LibItem[] = [
    ...templates.map((t): LibItem => ({ key: t.key, group: 'Moji šabloni', name: t.name, type: 'el', kind: t.element.kind, width: t.element.width, hinge: t.element.hinge, template: t.element })),
    ...LIBRARY,
  ].filter(l => !hiddenCatalog.includes(l.key));
  const svgRef = useRef<SVGSVGElement>(null);
  const drawWalls = (useLocation().state as { drawWalls?: boolean } | null)?.drawWalls === true; // "Prazan plan" (see Editor)
  const [mode, setMode] = useState<'select' | 'wall'>(drawWalls ? 'wall' : 'select');
  const [armed, setArmed] = useState<LibItem | null>(null);
  const [sel, setSel] = useResumed<Selection | null>('editor.sel', null);
  const [draft, setDraft] = useState<{ from: Point; chainStart: Point } | null>(null);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [hover, setHover] = useState<Selection | null>(null);
  const [planW, setPlanW] = useState(0);
  const [planH, setPlanH] = useState(0);
  const asp = planW && planH ? planH / planW : 0.75;
  // Plan size in screen pixels: width for pixel-exact labels and strokes (px prop), height / width = the view's shape.
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { setPlanW(el.clientWidth); setPlanH(el.clientHeight); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [project === null]);
  const [help] = useHelp();
  const [notice, setNotice] = useState<string | null>(null);
  const { underlay, set: setUnderlay } = useUnderlay();
  // Underlay tool: pick 2 points + real length (calibrate), or a point on the image + where it goes (move).
  const [ulTool, setUlTool] = useState<{ kind: 'cal' | 'move'; pts: Point[] } | null>(null);
  const [snap, setSnap] = useState(true);
  const [ortho, setOrtho] = useState(true);
  const [showUp, setShowUp] = useState(true);
  const [showLow, setShowLow] = useState(true);
  // 2D plan Tehnički | Realni (default Realni) and the Kote layer (default on), remembered in the user's prefs (design/BRIEF_2D_PLAN.md).
  const real = usePref('kroj.plan2d') !== 'teh', kote = usePref('kroj.kote') !== 'off';
  const [view, setView] = useResumed<ViewBox | null>('editor.view', null);
  useEffect(() => { if (drawWalls) setView({ x: -1000, y: -1000, w: 8000, h: 6000 }); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- empty room: 8 m, as newEmpty
  // Floating UI (docs/EDITOR_2D.md): library shown, measurements panel open, right-click menu, popover (legend / project / checks).
  // Biblioteka on the right (design/EDITOR_LAYOUT.md): full, or narrow with one unit a row — never gone (user 2026-12-02); per project
  const [libOpen, setLibOpen] = useResumed('editor.lib', true);
  // open width: drag the left edge, up to half the screen (user 2026-12-02); the selection panel takes the same width
  const [libW, setLibW, libRange] = useStoredSize('kroj.editorLibW', 240, 200, Math.max(240, Math.round(window.innerWidth / 2)));
  const [libTab, setLibTab] = useState<'el' | 'obs'>('el');
  const [libQ, setLibQ] = useState('');
  const [armMsg, setArmMsg] = useState('');
  const lastWall = useRef<string | null>(null);
  const [inspOpen, setInspOpen] = useState(true);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [pop, setPop] = useState<'leg' | 'chk' | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const longPress = useRef<number | null>(null);
  const drag = useRef<Drag | null>(null);
  const libDrag = useRef<LibItem | null>(null);
  // Two-finger pinch zoom + pan on tablets (docs/EDITOR_2D.md): touch points by pointer id, and the gesture start.
  const touches = useRef(new Map<number, Point>());
  const pinch = useRef<{ dist: number; at: Point; view: ViewBox } | null>(null);
  const [dragOverPlacement, setDragOverPlacement] = useState<Placement | null>(null);
  // Where the dragged / armed item would land on a wall: units and wall items (window, door, radiator, chimney, installation); free obstacles follow the cursor (ghost below).
  const placementOf = (item: LibItem, p: Point) => item.type === 'el' ? elementPlacement(item, p).placement
    : item.type === 'obs' && item.free ? null : placeOnWall(room, p, item.type === 'inst' ? 0 : item.width, snap ? 50 : 1);

  // First visit: an empty room; older/Quick start rooms get wall points stored once.
  useEffect(() => {
    if (!project) { setProject(emptyProject()); setMode('wall'); }
    else if (project.room.walls.some(w => !w.a || !w.b)) change(p => ({ ...p, room: syncWalls(p.room) }), false);
  }, [project, setProject, change]);

  const issues = useMemo(() => (project ? layoutIssues(project) : []), [project]);
  // Uneven walls: numbered places for the fitter (FitLayer.tsx); the picked one opens its panel instead of the inspector.
  const fit = useMemo(() => (project ? wallFit(project) : null), [project]);
  const places = useMemo(() => (project && fit ? fitPlaces(project, fit) : []), [project, fit]);
  const fitMat = useMemo(() => (project && fit ? fitMaterials(project, fit) : []), [project, fit]);
  const [fitPick, setFitPick] = useState<number | null>(null);
  const [fitEx, setFitEx] = useState(false);
  const fitPlace = places.find(p => p.n === fitPick);
  useEffect(() => { if (sel) setFitPick(null); }, [sel]);
  const bad = useMemo(() => new Set(issues.flatMap(i => i.ids)), [issues]);
  // Fit into the free part of the plan (user 2026-12-02: "preveliki je zoom kad se otvori projekat"): clear of the tool rail on
  // the left (56 px), the X/Y line on top and the legend / zoom / Provera row at the bottom, plus a little air.
  const inFree = (v: ViewBox): ViewBox => {
    if (!planW || !planH) return v;
    const L = 56 + 24, R = 24, T = 48, B = 56, k = Math.max(planW / Math.max(1, planW - L - R), planH / Math.max(1, planH - T - B));
    const w = v.w * k, h = w * asp, cx = v.x + v.w / 2, cy = v.y + v.h / 2;
    return { x: cx - w / 2 - ((L - R) / 2 / planW) * w, y: cy - h / 2 - ((T - B) / 2 / planH) * h, w, h };
  };
  const fitted = project ? inFree(fitAsp(fitView(project, kote ? 950 : 700), asp)) : DEFAULT_VIEW; // Kote: room for two dimension rows
  // Opening a project always fits the room to the plan (user 2026-11-30: "prilikom učitavanja uvek uklopi"); empty = the default view.
  const startView = () => (project && roomWalls(project.room).length ? fitted : fitAsp(DEFAULT_VIEW, asp));
  // The view keeps x, y and width; its height always follows the plan box.
  const currentView = (({ x, y, w }) => ({ x, y, w, h: w * asp }))(view ?? startView());
  // Fit once, then keep the view still while the user draws or drags (no jumps between clicks); the first fit is redone
  // when the box gets its real size (until the user moves the view).
  const autoView = useRef<ViewBox | null>(null);
  useEffect(() => { if (project && (!view || view === autoView.current)) { const v = startView(); autoView.current = v; setView(v); } }, [project, view === null, asp]); // eslint-disable-line react-hooks/exhaustive-deps

  // Wheel zoom around the cursor (native listener: React's wheel listener is passive).
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const p = toWorld(ev.clientX, ev.clientY);
      if (p) zoomAt(p, ev.deltaY > 0 ? 1.12 : 1 / 1.12);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  });

  const partner = usePartner(project?.id); // shared session: the other side edits this kitchen too
  useEffect(() => { useLive.setState({ editorChat: true }); return () => useLive.setState({ editorChat: false }); }, []);
  const shownUnit = customer ? 'cm' : project?.unit === 'cm' ? 'cm' : 'mm';
  const fresh = useLive(s => s.fresh);
  const liveThread = useLive(s => (partner && s.requestId === partner.requestId ? s.thread : undefined));
  const offline = useLive(s => !!partner && s.offline);
  // The other side's edits light up for 8 s (old place dashed for 4 s); the latest one or a new message pops up as a toast.
  const [remote, setRemote] = useState<{ id: string; was: Element | null; who: string; side: Side; what: string; t: number }[]>([]);
  const [toast, setToast] = useState<{ who: string; side: Side; text: string; show?: string } | null>(null);
  useEffect(() => {
    if (!partner || !fresh.length) return;
    const now = Date.now(), edits = fresh.filter(m => m.kind === 'edit' && m.edit && m.edit.id !== 'room');
    if (edits.length) setRemote(r => [...r.filter(x => !edits.some(m => m.edit!.id === x.id)),
      ...edits.map(m => ({ id: m.edit!.id, was: m.edit!.before ?? null, who: firstName(m.by), side: m.side, what: editText(m.edit!, shownUnit).what, t: now }))]);
    // A new message only updates the chat's badge and preview (design: no pop-up); an edit shows a toast.
    const all = fresh.filter(m => m.kind === 'edit' && m.edit), last = all.at(-1);
    if (last) {
      const e = editText(last.edit!, shownUnit);
      setToast({ who: last.by, side: last.side, text: all.length > 1 ? `${firstName(last.by)}: ${all.length} izmene` : `${firstName(last.by)}: ${e.unit ? `${e.unit} — ` : ''}${e.what}`, show: last.edit?.after ? last.edit.id : undefined });
    }
  }, [fresh]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!remote.length) return;
    const t = window.setTimeout(() => setRemote(r => r.filter(x => Date.now() - x.t < 8000)), 1000);
    return () => clearTimeout(t);
  }, [remote]);
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(null), 12000); return () => clearTimeout(t); }, [toast]);
  if (!project) return customer ? <Navigate to="/kupac" replace /> : null;
  const room = project.room;
  const unit = project.unit;
  const dims = presetOf(project);
  const geoms = wallGeoms(room);
  const snapV = (v: number) => (snap ? Math.round(v / 50) * 50 : Math.round(v));

  function toWorld(clientX: number, clientY: number): Point | null {
    const m = svgRef.current?.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  }
  function zoomAt(p: Point, factor: number) {
    setView(v => {
      const cur = v ?? currentView;
      const w = Math.min(40000, Math.max(800, cur.w * factor)), k = w / cur.w;
      return { x: p.x - (p.x - cur.x) * k, y: p.y - (p.y - cur.y) * k, w, h: cur.h * k };
    });
  }
  const setRoom = (fn: (r: Room) => Room, record = true) => change(p => ({ ...p, room: fn(p.room) }), record);

  // ---------- items ----------
  const findEl = (id: string) => project.elements.find(e => e.id === id);
  function patchSel(s: Selection, patch: Record<string, unknown>, record = true) {
    change(p => {
      const upd = <T extends { id: string }>(list: T[]) => list.map(x => (x.id === s.id ? { ...x, ...patch } : x));
      switch (s.kind) {
        case 'el': return { ...p, elements: upd(p.elements) };
        case 'obs': return { ...p, room: { ...p.room, obstacles: upd(p.room.obstacles ?? []) } };
        case 'opening': return { ...p, room: { ...p.room, openings: upd(p.room.openings) } };
        case 'inst': return { ...p, room: { ...p.room, installations: upd(p.room.installations) } };
        case 'wall': return { ...p, room: syncWalls({ ...p.room, walls: upd(p.room.walls) }) };
      }
    }, record);
  }
  function deleteSel() {
    if (!sel) return;
    const s = sel;
    change(p => {
      const keep = <T extends { id: string }>(list: T[]) => list.filter(x => x.id !== s.id);
      if (s.kind === 'el') return { ...p, elements: keep(p.elements) };
      if (s.kind === 'obs') return { ...p, room: { ...p.room, obstacles: keep(p.room.obstacles ?? []) } };
      if (s.kind === 'opening') return { ...p, room: { ...p.room, openings: keep(p.room.openings) } };
      if (s.kind === 'inst') return { ...p, room: { ...p.room, installations: keep(p.room.installations) } };
      // A wall takes everything mounted on it.
      const off = (x: { wallId?: string }) => x.wallId !== s.id;
      return {
        ...p, elements: p.elements.filter(off),
        room: syncWalls({ ...p.room, walls: keep(p.room.walls), openings: p.room.openings.filter(off),
          installations: p.room.installations.filter(off), obstacles: (p.room.obstacles ?? []).filter(off) }),
      };
    });
    setSel(null);
  }
  function duplicateSel() {
    const e = sel?.kind === 'el' ? findEl(sel.id) : undefined;
    if (!e) return;
    const g = geoms[e.wallId];
    let offset = e.offset + e.width;
    if (g && offset + e.width > g.inner) offset = Math.max(0, e.offset - e.width);
    const id = nextId(project!.elements.map(x => x.id), labelPrefix(e.kind));
    change(p => ({ ...p, elements: [...p.elements, { ...e, id, label: id, offset }] }));
    setSel({ kind: 'el', id });
  }
  /** "Element iznad": a wall unit with a lift-up front on top of `e`, up to the ceiling (engine stackAbove). */
  function stackOn(e: Element) {
    const id = nextId(project!.elements.map(x => x.id), labelPrefix('wall')), top = stackAbove(project!, e, id);
    if (!top) return;
    change(p => ({ ...p, elements: [...p.elements, top] }));
    setSel({ kind: 'el', id });
  }
  // An empty room starts zoomed out to 8 m (design: view -1000,-1000, 8000 wide).
  const newEmpty = () => { change(() => emptyProject()); setSel(null); setView({ x: -1000, y: -1000, w: 8000, h: 6000 }); setMode('wall'); setPop(null); };
  // both replace the whole room and units: asked first (user 2026-11-26: "modal upozorenja … sve trenutno će biti izbrisano")
  const [confirmReplace, setConfirmReplace] = useState<null | 'new' | 'example'>(null);
  // Uvezi prostor (RoomImportDialog): units on walls that do not match would go, so that asks first.
  // Nacrti → "Napravi zidove iz crteža" comes here with the dialog open (docs/NERAVNI_ZIDOVI.md §5).
  const importAsked = (useLocation().state as { importRoom?: boolean } | null)?.importRoom === true;
  const [importOpen, setImportOpen] = useState(() => importAsked && !customer);
  // the project bar's slot for the Projekat menu (AppShell #project-menu); found after the bar mounted
  const [menuSlot, setMenuSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setMenuSlot(customer ? null : document.getElementById('project-menu')), [customer]);
  const [pendingImport, setPendingImport] = useState<null | { room: Room; elements: Element[] }>(null);
  const applyImport = (r: { room: Room; elements: Element[] }) => {
    change(p => ({ ...p, room: r.room, elements: r.elements })); setSel(null); setView(null); setMode('select'); setPop(null);
    setReplaced('import'); setImportOpen(false); setPendingImport(null);
  };
  // after replacing: a visible Poništi for 15 s (user 2026-11-26: "gde je dugme poništi"; the toolbar one is only an icon)
  const [replaced, setReplaced] = useState<null | 'new' | 'example' | 'import'>(null);
  useEffect(() => { if (!replaced) return; const t = setTimeout(() => setReplaced(null), 15000); return () => clearTimeout(t); }, [replaced]);
  const loadExample = () => { change(() => exampleProject()); setSel(null); setView(null); setMode('select'); setPop(null); };
  const select = (s: Selection | null) => { setSel(s); if (s) setInspOpen(true); };
  /** Shortcuts keep working after a bar / menu button removes itself (focus would fall back to the page). */
  const refocus = () => requestAnimationFrame(() => { if (!document.activeElement || document.activeElement === document.body) stageRef.current?.focus({ preventScroll: true }); });
  const cancelMode = () => { setMode('select'); setArmed(null); setDraft(null); setDragOverPlacement(null); };
  // Esc anywhere on the page cancels placing / wall drawing (user 2026-11-25: "Esc ne radi kad uzmem da dodam element"): after a
  // library click the focus stays on the library button, so the stage's own onKeyDown never sees the key.
  useEffect(() => {
    if (!armed && mode !== 'wall') return;
    const onEsc = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== 'Escape' || stageRef.current?.contains(t) || t?.closest?.('input, select, textarea, [role="dialog"], [role="menu"]')) return;
      e.preventDefault();
      if (mode === 'wall' && draft) setDraft(null); else { cancelMode(); setArmMsg(''); }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [armed, mode, draft]); // eslint-disable-line react-hooks/exhaustive-deps -- cancelMode only sets state
  /** Menu at a client point, positioned inside the plan box (design: flips left/up when it does not fit). */
  function openMenu(target: Selection | null, clientX: number, clientY: number) {
    const r = boxRef.current?.getBoundingClientRect(), at = toWorld(clientX, clientY);
    if (!r || !at) return;
    cancelLongPress();
    drag.current = null;
    if (target) setSel(target);
    setPop(null);
    setMenu({ target, x: clientX - r.left, y: clientY - r.top, w: r.width, h: r.height, at });
  }
  function startLongPress(ev: React.PointerEvent, target: Selection | null) {
    cancelLongPress();
    if (ev.pointerType !== 'touch' || mode !== 'select' || armed) return;
    const { clientX, clientY } = ev;
    longPress.current = window.setTimeout(() => { longPress.current = null; openMenu(target, clientX, clientY); }, 550);
  }
  function cancelLongPress() { if (longPress.current !== null) { clearTimeout(longPress.current); longPress.current = null; } }
  function onKey(ev: React.KeyboardEvent) {
    if ((ev.target as HTMLElement).closest('input, select, textarea')) return;
    const mod = ev.metaKey || ev.ctrlKey, k = ev.key;
    let done = true;
    if (k === 'Escape') {
      if (menu || pop) { setMenu(null); setPop(null); }
      else if (mode === 'wall' && draft) setDraft(null);
      else if (mode === 'wall' || armed) { cancelMode(); setArmMsg(''); }
      else { setSel(null); setNotice(null); }
    } else if (mod && k.toLowerCase() === 'z') { if (ev.shiftKey) redo(); else undo(); }
    else if (mod && k.toLowerCase() === 'd') duplicateSel();
    else if (mod) done = false;
    else if (k === 'Delete' || k === 'Backspace') { setMenu(null); deleteSel(); }
    else if (k === 'v' || k === 'V') { setMode('select'); setDraft(null); setArmed(null); }
    else if (k === 'w' || k === 'W') { setMode('wall'); setArmed(null); setSel(null); setMenu(null); }
    else if (k === 'Enter') { if (sel) setInspOpen(true); else done = false; }
    else {
      const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[k];
      if (d) nudge(d[0], d[1], ev.shiftKey ? 50 : 10); else done = false;
    }
    if (done) ev.preventDefault();
  }
  /** Arrow keys: along the wall when the arrow points along it (else nothing), free obstacles by x / y. */
  function nudge(dx: number, dy: number, step: number) {
    if (!sel || sel.kind === 'wall') return;
    const item = selected();
    if (!item) return;
    if ('x' in item && item.x !== undefined && item.y !== undefined) { patchSel(sel, { x: item.x + dx * step, y: item.y + dy * step }); return; }
    const g = geoms[(item as { wallId: string }).wallId];
    if (!g) return;
    const dot = dx * g.ux + dy * g.uy;
    if (Math.abs(dot) < 0.5) return;
    const width = 'width' in item ? item.width : 0;
    patchSel(sel, { offset: Math.max(0, Math.min(g.inner - width, (item as { offset: number }).offset + (dot > 0 ? step : -step))) });
  }
  function selected(): Element | Obstacle | Opening | Installation | undefined {
    if (!sel) return;
    if (sel.kind === 'el') return findEl(sel.id);
    if (sel.kind === 'obs') return room.obstacles?.find(o => o.id === sel.id);
    if (sel.kind === 'opening') return room.openings.find(o => o.id === sel.id);
    if (sel.kind === 'inst') return room.installations.find(o => o.id === sel.id);
  }

  // ---------- placing from the library ----------
  // a unit over a hood keeps the wall units' top line, its bottom goes up so the hood clears the hob (engine hoodFit, 2026-11-26)
  const newElement = (item: Extract<LibItem, { type: 'el' }>, wallId: string, offset: number, id: string): Element =>
    hoodFit({ ...makeElement(item.kind, wallId, offset, item.width, id, dims, groupMaterials(item.layer === 'up' ? 'gornji' : groupOf({ kind: item.kind }))), ...item.template, ...(item.hinge && { hinge: item.hinge }),
      // upper side mask / filler: hung like the wall units of the preset (depth = wall unit depth, as the lower ones take the base depth)
      ...(item.kind === 'filler' && item.layer === 'up' && { elevation: wallUnitElevation(dims), height: dims.wallUnitHeight, depth: dims.wallUnitDepth }) },
      dims.plinthHeight + dims.baseCarcassHeight + dims.worktopThickness);
  /** A new unit takes its group's front + carcass (user 2026-12-11: the wall corner's doors were the default decor, not the wall
   *  units'), else the project's, else the defaults. */
  const groupMaterials = (g: ReturnType<typeof groupOf>): Element['materials'] => {
    const els = project?.elements ?? [], like = els.find(e => groupOf(e) === g && !e.ownFront) ?? els.find(e => !e.ownFront);
    return like ? { ...like.materials, carcass: groupCarcass(project!, g) ?? like.materials.carcass } : DEFAULT_ELEMENT_MATERIALS;
  };
  /** Catalog click (docs/KATALOG.md quickAdd): selected wall → wall of the selected item → last wall used; first free spot. */
  const targetWall = () => sel?.kind === 'wall' ? sel.id
    : sel?.kind === 'el' ? findEl(sel.id)?.wallId
    : sel?.kind === 'obs' ? room.obstacles?.find(o => o.id === sel.id)?.wallId ?? lastWall.current
    : lastWall.current;
  /** Ugaoni L goes only into a corner of two walls (design UgaoniL): `near` = the drop's offset (the wall end within 600 mm of it),
   *  or every end of the wall for a click; first end with another wall meeting it and no lower unit there. Null = nowhere. */
  const lSpot = (item: Extract<LibItem, { type: 'el' }>, wallId: string, near?: number): number | null => {
    const inner = geoms[wallId]?.inner ?? 0, width = item.width, other = item.kind === 'wall' ? 'low' : 'up'; // a lower L is free under wall units, a wall L above lower ones
    const ends = near === undefined ? [0, inner - width] : near <= 600 ? [0] : near + width >= inner - 600 ? [inner - width] : [];
    return ends.find(o => lCorner(room, { wallId, offset: o, width, armB: item.template?.armB ?? L_ARM })
      && (near !== undefined || !project!.elements.some(e => e.wallId === wallId && layerOf(e) !== other && e.offset < o + width && o < e.offset + e.width))) ?? null;
  };
  const L_HINT = 'Ugaoni L ide u ugao dva zida — prevuci ga do ugla.'; // lower and wall L alike
  function quickAdd(item: Extract<LibItem, { type: 'el' }>) {
    setNotice(null);
    const wallId = targetWall();
    const arm = (msg: string) => { setArmed(item); setArmMsg(msg); setMode('select'); setDraft(null); };
    if (!wallId) { arm(`Klikni na zid na koji ide ${item.name.toLowerCase()}.`); return; }
    if (isLItem(item)) {
      const offset = lSpot(item, wallId);
      if (offset === null) { arm(`Na zidu ${wallId} nema slobodnog ugla — prevuci ugaoni L do ugla.`); return; }
      const id = nextId(project!.elements.map(e => e.id), labelPrefix(item.kind));
      change(pr => ({ ...pr, elements: [...pr.elements, newElement(item, wallId, offset, id)] }));
      lastWall.current = wallId;
      setArmed(null); setArmMsg(''); select({ kind: 'el', id });
      return;
    }
    const id = nextId(project!.elements.map(e => e.id), labelPrefix(item.kind));
    const probe = newElement(item, wallId, 0, id);
    const offset = firstFreeOffset(project!, wallId, item.width, verticalRange(probe));
    if (offset === null) { arm(`Na zidu ${wallId} nema ${item.width} mm slobodno — klikni na drugi zid ili smanji susedni element.`); return; }
    const same = project!.elements.find(e => e.wallId === wallId && layerOf(e) === layerOf(probe));
    change(pr => ({ ...pr, elements: [...pr.elements, fitCorner({ ...probe, offset, side: same ? sideOf(geoms, same) : sideOf(geoms, { wallId }) }, geoms[wallId].inner)] }));
    lastWall.current = wallId;
    setArmed(null); setArmMsg(''); select({ kind: 'el', id });
  }
  function elementPlacement(item: Extract<LibItem, { type: 'el' }>, p: Point) {
    const probe = makeElement(item.kind, '', 0, item.width, 'x', dims, DEFAULT_ELEMENT_MATERIALS);
    return { placement: placeUnit(room, project!.elements, p, item.width, item.layer === 'up' ? 'up' : layerOf(probe), null, snap ? 50 : 1), depth: probe.depth };
  }
  function place(item: LibItem, p: Point) {
    setNotice(null);
    if (item.type === 'el') {
      const { placement } = elementPlacement(item, p);
      if (!placement) { setNotice('Klikni bliže zidu.'); return; }
      const id = nextId(project!.elements.map(e => e.id), labelPrefix(item.kind));
      if (isLItem(item)) {
        const offset = lSpot(item, placement.wallId, placement.offset);
        if (offset === null) { setNotice(L_HINT); return; } // away from a corner: nothing is added
        change(pr => ({ ...pr, elements: [...pr.elements, newElement(item, placement.wallId, offset, id)] }));
        lastWall.current = placement.wallId;
        setSel({ kind: 'el', id });
        return;
      }
      const at = fitCorner({ ...newElement(item, placement.wallId, placement.offset, id), side: placement.side }, geoms[placement.wallId].inner); // blind corner: blind part into the nearer corner
      // a wall unit dropped where a wall unit already hangs goes on top of it, cut to the ceiling (engine stackOnto)
      const under = stackTarget(project!, at), el = (under && stackOnto(project!, under, at)) || at;
      change(pr => ({ ...pr, elements: [...pr.elements, el] }));
      lastWall.current = placement.wallId;
      setSel({ kind: 'el', id });
    } else if (item.type === 'obs' && item.free) {
      const id = nextId((room.obstacles ?? []).map(o => o.id), ID_PREFIX[item.kind]);
      const o: Obstacle = { id, kind: item.kind, x: snapV(p.x - item.width / 2), y: snapV(p.y - item.depth / 2), width: item.width, depth: item.depth, height: item.height, ...(item.label && { label: item.label }) };
      setRoom(r => ({ ...r, obstacles: [...(r.obstacles ?? []), o] }));
      setSel({ kind: 'obs', id });
    } else {
      const width = item.type === 'inst' ? 0 : item.width;
      const pl = placeOnWall(room, p, width, snap ? 50 : 1);
      if (!pl) { setNotice('Klikni bliže zidu.'); return; }
      if (item.type === 'opening') {
        const id = nextId(room.openings.map(o => o.id), ID_PREFIX[item.kind]);
        const o: Opening = { id, kind: item.kind, wallId: pl.wallId, offset: pl.offset, side: pl.side, width: item.width, height: item.height, sill: item.sill };
        setRoom(r => ({ ...r, openings: [...r.openings, o] }));
        setSel({ kind: 'opening', id });
      } else if (item.type === 'obs') {
        const id = nextId((room.obstacles ?? []).map(o => o.id), ID_PREFIX[item.kind]);
        const o: Obstacle = { id, kind: item.kind, wallId: pl.wallId, offset: pl.offset, side: pl.side, width: item.width, depth: item.depth, height: item.height, ...(item.label && { label: item.label }) };
        setRoom(r => ({ ...r, obstacles: [...(r.obstacles ?? []), o] }));
        setSel({ kind: 'obs', id });
      } else {
        const id = nextId(room.installations.map(o => o.id), ID_PREFIX[item.kind]);
        const i: Installation = { id, kind: item.kind, wallId: pl.wallId, offset: pl.offset, side: pl.side, height: item.height };
        setRoom(r => ({ ...r, installations: [...r.installations, i] }));
        setSel({ kind: 'inst', id });
      }
    }
    setArmed(null);
  }

  // ---------- drawing walls ----------
  const vertices = roomWalls(room).flatMap(w => [w.a, w.b]);
  const nearVertex = (q: Point) => {
    let best: Point | null = null, bd = 200;
    for (const v of vertices) { const d = Math.hypot(v.x - q.x, v.y - q.y); if (d < bd) { best = v; bd = d; } }
    return best;
  };
  const orthoPt = (from: Point, p: Point): Point => {
    const q = { x: snapV(p.x), y: snapV(p.y) };
    if (ortho) { if (Math.abs(q.x - from.x) >= Math.abs(q.y - from.y)) q.y = from.y; else q.x = from.x; }
    return q;
  };
  // Walls snap to the lines of a DXF underlay (docs/NACRTI_I_IZVOZ.md: "lepljenje za linije podloge"), within 150 mm.
  const ulSegs = underlay?.segs ? underlaySegments(underlay) : [];
  const ulSnap = (p: Point) => (ulSegs.length ? snapToSegments(ulSegs, p, 150) : null);
  /** Next wall corner: existing corner, else underlay line (kept on the right-angle axis), else grid + right angles. */
  const nextPt = (from: Point, p: Point): Point => {
    const v = nearVertex(p);
    if (v) return v;
    const u = ulSnap(p);
    if (!u) return orthoPt(from, p);
    if (!ortho) return { x: Math.round(u.x), y: Math.round(u.y) };
    return Math.abs(p.x - from.x) >= Math.abs(p.y - from.y) ? { x: Math.round(u.x), y: from.y } : { x: from.x, y: Math.round(u.y) };
  };
  function wallClick(p: Point) {
    if (!draft) {
      const u = ulSnap(p);
      const start = nearVertex(p) ?? (u ? { x: Math.round(u.x), y: Math.round(u.y) } : { x: snapV(p.x), y: snapV(p.y) });
      setDraft({ from: start, chainStart: start });
      return;
    }
    const closing = Math.hypot(p.x - draft.chainStart.x, p.y - draft.chainStart.y) < 200;
    const q = closing ? draft.chainStart : nextPt(draft.from, p);
    if (Math.hypot(q.x - draft.from.x, q.y - draft.from.y) < 100) return;
    const from = draft.from;
    setRoom(r => syncWalls({ ...r, walls: [...r.walls, { id: nextWallId(r), length: 0, thickness: 120, angleToPrev: 0, a: from, b: q }] }));
    setDraft(closing ? null : { from: q, chainStart: draft.chainStart });
    if (closing) setMode('select');
  }

  // ---------- pointer handling ----------
  function backgroundClick(p: Point) {
    if (mode === 'wall') wallClick(p);
    else if (armed) place(armed, p);
    else setSel(null);
  }
  /** Right click while drawing ends the wall (or leaves the mode); while placing it cancels. */
  function rightCancel() { if (mode === 'wall' && draft) setDraft(null); else cancelMode(); }
  /** Dragging on the plan must not select page text; focusing the plan commits an edited field and enables the shortcuts. */
  function claimPointer(ev: React.PointerEvent) {
    ev.preventDefault();
    stageRef.current?.focus({ preventScroll: true });
  }
  function onItemDown(s: Selection, ev: React.PointerEvent) {
    claimPointer(ev);
    const p = toWorld(ev.clientX, ev.clientY);
    if (!p) return;
    if (ev.button === 1) { startPan(ev, p, false); return; } // middle button: pan in any mode
    if (ev.button === 2) { if (mode === 'select' && !armed) openMenu(s, ev.clientX, ev.clientY); else rightCancel(); return; }
    setMenu(null); setPop(null);
    if (mode === 'wall' || armed) { startPan(ev, p); return; }
    select(s);
    startLongPress(ev, s);
    if (s.kind === 'wall') { startPan(ev, p, false); return; }
    let off: Point = { x: 0, y: 0 };
    if (s.kind === 'el') {
      const e = findEl(s.id)!, g = geoms[e.wallId];
      // Relative to the unit's centre (not the wall axis), so the side under the cursor stays unambiguous.
      if (g) { const c = wallPoint(g, e.offset + e.width / 2, g.th / 2 + e.depth / 2, sideOf(geoms, e)); off = { x: p.x - c.x, y: p.y - c.y }; }
    } else if (s.kind === 'obs') {
      const o = room.obstacles?.find(x => x.id === s.id);
      if (o?.x !== undefined && o.y !== undefined) off = { x: p.x - o.x, y: p.y - o.y };
    }
    drag.current = { kind: 'item', sel: s, start: p, off, moved: false };
    svgRef.current?.setPointerCapture(ev.pointerId);
  }
  /** Drag on empty plan pans; a plain click (`click`) acts on the background. */
  function startPan(ev: React.PointerEvent, p: Point, click = true) {
    drag.current = { kind: 'pan', client: { x: ev.clientX, y: ev.clientY }, view: currentView, moved: false, at: p, click };
    svgRef.current?.setPointerCapture(ev.pointerId);
  }
  function onMove(ev: React.PointerEvent) {
    const p = toWorld(ev.clientX, ev.clientY);
    if (!p) return;
    setCursor(p);
    const d = drag.current;
    if (d?.kind === 'pan') {
      const dx = ev.clientX - d.client.x, dy = ev.clientY - d.client.y;
      if (!d.moved && Math.hypot(dx, dy) < 4) return;
      d.moved = true;
      cancelLongPress();
      const k = d.view.w / (svgRef.current?.clientWidth || 1);
      setView({ ...d.view, x: d.view.x - dx * k, y: d.view.y - dy * k });
      return;
    }
    if (d?.kind === 'item') {
      if (!d.moved && Math.hypot(p.x - d.start.x, p.y - d.start.y) <= 40) return; // > 40 mm = drag, else select
      const first = !d.moved;
      d.moved = true;
      cancelLongPress();
      moveItem(d.sel, { x: p.x - d.off.x, y: p.y - d.off.y }, first);
      return;
    }
    if (d?.kind === 'corner') {
      // Lines up with the other corners (x or y within 150 mm) so walls stay straight, else the grid (docs/EDITOR_2D.md).
      const others = vertices.filter(v => v.x !== d.at.x || v.y !== d.at.y);
      const axis = (k: 'x' | 'y') => others.reduce<number | null>((b, v) => Math.abs(v[k] - p[k]) < 150 && (b === null || Math.abs(v[k] - p[k]) < Math.abs(b - p[k])) ? v[k] : b, null);
      const t = { x: axis('x') ?? snapV(p.x), y: axis('y') ?? snapV(p.y) };
      if (t.x === d.at.x && t.y === d.at.y) return;
      const from = d.at; // the updater may run later, after d.at moved on
      setRoom(r => moveCorner(r, from, t), !d.moved); // one undo step per drag
      d.at = t; d.moved = true;
      return;
    }
    if (armed) setDragOverPlacement(placementOf(armed, p));
  }
  function moveItem(s: Selection, p: Point, first: boolean) {
    if (s.kind === 'el') {
      const e = findEl(s.id)!;
      const pl = placeUnit(room, project!.elements, p, e.width, layerOf(e), e.id, snap ? 50 : 1);
      if (pl) patchSel(s, { ...pl }, first);
      return;
    }
    const item = selectedFor(s);
    if (!item) return;
    if ('x' in item && item.x !== undefined) { patchSel(s, { x: snapV(p.x), y: snapV(p.y) }, first); return; }
    const pl = placeOnWall(room, p, 'width' in item ? item.width : 0, snap ? 50 : 1);
    if (pl) patchSel(s, { ...pl }, first);
  }
  const selectedFor = (s: Selection) => {
    if (s.kind === 'obs') return room.obstacles?.find(o => o.id === s.id);
    if (s.kind === 'opening') return room.openings.find(o => o.id === s.id);
    if (s.kind === 'inst') return room.installations.find(o => o.id === s.id);
  };
  /** Capture-phase touch tracking: a second finger turns any gesture into pinch zoom around the fingers' midpoint. */
  const pinchState = () => { const [a, b] = [...touches.current.values()]; return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; };
  function pinchDown(ev: React.PointerEvent) {
    if (ev.pointerType !== 'touch') return;
    touches.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (touches.current.size !== 2) return;
    const { dist, mid } = pinchState(), at = toWorld(mid.x, mid.y);
    if (!at) return;
    ev.stopPropagation(); // the second finger must not select or start a drag
    drag.current = null; cancelLongPress();
    pinch.current = { dist, at, view: currentView };
  }
  function pinchMove(ev: React.PointerEvent) {
    if (!touches.current.has(ev.pointerId)) return;
    touches.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    const pc = pinch.current, r = svgRef.current?.getBoundingClientRect();
    if (!pc || touches.current.size < 2 || !r) return;
    ev.stopPropagation();
    const { dist, mid } = pinchState();
    const w = Math.min(40000, Math.max(800, pc.view.w * pc.dist / dist)), k = w / r.width;
    setView({ x: pc.at.x - (mid.x - r.left) * k, y: pc.at.y - (mid.y - r.top) * k, w, h: pc.view.h * w / pc.view.w });
  }
  function pinchUp(ev: React.PointerEvent) {
    touches.current.delete(ev.pointerId);
    if (pinch.current) { ev.stopPropagation(); drag.current = null; if (touches.current.size < 2) pinch.current = null; }
  }
  function onUp() {
    cancelLongPress();
    const d = drag.current;
    drag.current = null;
    if (d?.kind === 'pan' && !d.moved && d.click) backgroundClick(d.at);
  }

  // HTML5 drag and drop from the library.
  function onDragOver(ev: React.DragEvent) {
    const item = libDrag.current;
    if (!item) return;
    ev.preventDefault();
    const p = toWorld(ev.clientX, ev.clientY);
    if (p) { setDragOverPlacement(placementOf(item, p)); setCursor(p); }
  }
  function onDrop(ev: React.DragEvent) {
    ev.preventDefault();
    const item = libDrag.current ?? library.find(l => l.key === ev.dataTransfer.getData('text/plain'));
    libDrag.current = null;
    setDragOverPlacement(null);
    const p = toWorld(ev.clientX, ev.clientY);
    if (item && p) place(item, p);
  }

  /** Ugaoni L drop preview: the L outline where place() would put it (snapped into the corner), none away from a corner (L_HINT on drop). */
  const lGhost = (item: Extract<LibItem, { type: 'el' }>, pl: Placement) => {
    const offset = lSpot(item, pl.wallId, pl.offset);
    return offset === null ? null : { width: item.width, depth: 0, el: newElement(item, pl.wallId, offset, 'ghost') };
  };
  const ghostItem = libDrag.current ?? armed;
  const freeItem = ghostItem?.type === 'obs' && ghostItem.free ? ghostItem : null;
  const ghost = freeItem ? (cursor ? { at: { x: snapV(cursor.x - freeItem.width / 2), y: snapV(cursor.y - freeItem.depth / 2) }, width: freeItem.width, depth: freeItem.depth } : null) // as place()
    : !dragOverPlacement || !ghostItem ? null
    : ghostItem.type === 'el' && isLItem(ghostItem) ? lGhost(ghostItem, dragOverPlacement)
    : ghostItem.type === 'el' ? { placement: dragOverPlacement, width: ghostItem.width, depth: elementPlacement(ghostItem, { x: 0, y: 0 }).depth }
    : ghostItem.type === 'opening' ? { placement: dragOverPlacement, width: ghostItem.width, depth: 0, inWall: true }
    : ghostItem.type === 'inst' ? { placement: { ...dragOverPlacement, offset: dragOverPlacement.offset - 50 }, width: 100, depth: 0, inWall: true }
    : { placement: dragOverPlacement, width: ghostItem.width, depth: ghostItem.depth };

  const lowers = project.elements.filter(e => layerOf(e) === 'low');
  const tops = worktops(project, dims.worktopDepth, dims.worktopThickness);
  const pieces = generateParts(project).reduce((s, x) => s + x.qty, 0);
  const item = selected();
  // No card over the selected item: its action bar and panel are there (a tap on a tablet also counts as hover).
  const hoverSelected = hover && sel && hover.kind === sel.kind && hover.id === sel.id;
  // Installations and obstacles always explain themselves (user 2026-11-22); the other cards follow the help switch.
  const card = (help || hover?.kind === 'inst' || hover?.kind === 'obs') && hover && !hoverSelected && !drag.current && !ghost ? hoverCard(project, hover, bad, unit) : null;
  const isEmpty = room.walls.length === 0 && mode !== 'wall';

  const hint = mode === 'wall'
    ? { title: 'Crtanje zidova', text: draft ? 'Klikni sledeći ugao. Klik na prvi ugao zatvara prostoriju; dupli ili desni klik prekida.' : 'Klikni prvi ugao prostorije.' }
    : armed ? { title: `Postavljanje: ${armed.name}`, text: 'Klikni na zid (ili u prostor za stub, kanal, ostalo).' } : null;
  const dragging = !!drag.current?.moved;
  const title = selTitle(project, sel, unit);
  const hasDoors = sel?.kind === 'el' && item && 'kind' in item && hasHingedDoors(item as Element);
  const elSel = sel?.kind === 'el' ? (item as Element | undefined) : undefined;
  const nW = issues.length + places.length;
  const box = selBox(project, sel);
  const bar = sel && box && mode === 'select' && !armed && !menu && !dragging ? barPos(box, currentView) : null;
  const toggle = (k: 'leg' | 'chk') => { setPop(pop === k ? null : k); setMenu(null); };
  const mItem = (text: string, d: string, act: () => void, o: { kbd?: string; danger?: boolean; disabled?: boolean } = {}) => (
    <Button key={text} variant={null} size="none" role="menuitem" className={cn(MI, o.danger && 'text-[#A3261F]')} disabled={o.disabled} onClick={() => { act(); setMenu(null); }}>
      <Ico d={d} /><span className="min-w-0 flex-1">{text}</span><span className={KBD}>{o.kbd}</span>
    </Button>
  );
  const mLink = (text: string, d: string, to: string) => (
    <Link key={text} to={to} role="menuitem" className={MI}><Ico d={d} /><span className="min-w-0 flex-1">{text}</span><span className={KBD} /></Link>
  );
  const mSep = (k: string) => <div key={k} role="separator" className="-mx-1 my-1 h-px bg-border" />;
  const menuTarget = menu?.target ?? null;
  const menuEl = menuTarget?.kind === 'el' ? findEl(menuTarget.id) : undefined;
  const menuBody = !menu ? null : menuEl ? [
    hasHingedDoors(menuEl) && (
      <div key="seg" className={MSEG}>
        <span className="text-[12px] text-muted-foreground">Otvaranje (gledano spreda)</span>
        <div role="group" aria-label="Otvaranje (gledano spreda)" className={MSEG_ROW}>
          {([['L', 'Levo'], ['R', 'Desno'], ['LR', '2 krila'], ['none', 'Bez']] as const).filter(([h]) => menuEl.kind !== 'tall' || h === 'L' || h === 'R').map(([h, t]) => (
            <Button key={h} variant={null} size="none" role="menuitemradio" className={MSEG_BTN} aria-checked={hingeOf(menuEl) === h} onClick={() => patchSel(menuTarget!, hingePatch(menuEl, h))}>{t}</Button>
          ))}
        </div>
      </div>
    ),
    hasFronts(menuEl) && (
      <div key="open" className={MSEG}>
        <span className="text-[12px] text-muted-foreground">Ručke{menuEl.opening ? '' : ' (kao projekat)'}</span>
        <div role="group" aria-label="Ručke" className={MSEG_ROW}>
          {OPEN_NAME.filter(([k]) => openingUsable(openingOff, k, menuEl.opening?.kind ?? project.opening?.kind)).map(([k]) => (
            <Button key={k} variant={null} size="none" role="menuitemradio" className={MSEG_BTN} aria-checked={(menuEl.opening?.kind ?? project.opening?.kind) === k}
              onClick={() => patchSel(menuTarget!, { opening: k === project.opening?.kind ? undefined : { ...(menuEl.opening ?? {}), kind: k } })}>{OPEN_SHORT[k]}</Button>
          ))}
        </div>
      </div>
    ),
    mItem('Mere i vrsta', I.ruler, () => setInspOpen(true), { kbd: 'Enter' }),
    mItem('Dupliraj pored', I.dup, duplicateSel, { kbd: 'Ctrl+D' }),
    ...(stackAbove(project, menuEl, '_') ? [mItem('Dodaj element iznad (do plafona)', I.ceil, () => stackOn(menuEl))] : []),
    // any unit opens in the Konfigurator: rows, size, shelves (user 2026-11-25)
    ...(asRows(menuEl) ? [mLink('Uredi u konfiguratoru', I.edit, `${customer ? '/kupac' : ''}/prilagodjeni?element=${menuEl.id}&iz=prostor`)] : []),
    ...(customer ? [] : [mLink('Konstrukcija i krojna lista', I.cab, `/element/${menuEl.id}`)]),
    mSep('s'),
    mItem('Obriši element', I.trash, deleteSel, { kbd: 'Del', danger: true }),
  ] : menuTarget?.kind === 'wall' ? [
    mItem('Dužina i debljina', I.ruler, () => setInspOpen(true), { kbd: 'Enter' }),
    mLink('Pogled na zid i instalacije', I.wallv, zidLink(customer, menuTarget.id)),
    mItem('Nastavi zid od ovog ugla', I.wall, () => {
      const w = roomWalls(room).find(x => x.id === menuTarget.id);
      if (w) { setMode('wall'); setSel(null); setArmed(null); setDraft({ from: w.b, chainStart: w.b }); }
    }, { kbd: 'W' }),
    mSep('s'),
    mItem('Obriši zid i sve na njemu', I.trash, deleteSel, { kbd: 'Del', danger: true }),
  ] : menuTarget ? [
    mItem(menuTarget.kind === 'inst' ? 'Visina od poda' : 'Mere i položaj', I.ruler, () => setInspOpen(true), { kbd: 'Enter' }),
    ...(toCeiling(project, menuTarget) ? [mItem(`Do plafona (${room.height})`, I.ceil, () => patchSel(menuTarget, { height: room.height }))] : []),
    ...(menuTarget.kind !== 'inst' && wallOf(project, menuTarget) ? [mLink('Pogled na zid i instalacije', I.wallv, zidLink(customer, wallOf(project, menuTarget)!))] : []),
    mSep('s'),
    mItem('Obriši', I.trash, deleteSel, { kbd: 'Del', danger: true }),
  ] : [
    mItem('Crtaj zid odavde', I.wall, () => { const q = { x: snapV(menu.at.x), y: snapV(menu.at.y) }; setMode('wall'); setSel(null); setArmed(null); setDraft({ from: q, chainStart: q }); }, { kbd: 'W' }),
    mItem('Uklopi prikaz', I.fit, () => setView(fitted)),
    mItem('Poništi', I.undo, undo, { kbd: 'Ctrl+Z', disabled: !past.length }),
    mSep('s'),
    mItem(showLow ? 'Sakrij donje elemente' : 'Prikaži donje elemente', I.eye, () => setShowLow(!showLow)),
    mItem(showUp ? 'Sakrij gornje elemente' : 'Prikaži gornje elemente', I.eye, () => setShowUp(!showUp)),
    mItem('Legenda plana', I.leg, () => setPop('leg')),
  ];
  const menuTitle = !menu ? '' : menuTarget ? selTitle(project, menuTarget, unit) : 'Prostor';
  const menuH = 34 + (menuBody ?? []).reduce((a, x) => a + (!x ? 0 : x.key === 's' ? 9 : x.key === 'seg' ? 64 : 36), 0);
  const curH = elSel ? hingeOf(elSel) : 'none';
  const CYC: Record<string, Hinge> = elSel?.kind === 'tall' ? { L: 'R', R: 'L' } : { L: 'R', R: 'LR', LR: 'none', none: 'L', down: 'L' };

  const inspBody = sel && (<>
                  {sel.kind === 'wall' && geoms[sel.id] && (
                    <WallPanel id={sel.id} inner={geoms[sel.id].inner} thickness={geoms[sel.id].th} unit={unit}
                      heights={[geoms[sel.id].wall.heightStart ?? room.height, geoms[sel.id].wall.heightEnd ?? room.height]}
                      onHeight={(k, v) => patchSel(sel, { [k]: Math.max(300, Math.min(6000, v)) })}
                      onLength={v => setRoom(r => setWallLength(r, sel.id, v))}
                      angle={cornerAngle(room, sel.id)} onAngle={v => setRoom(r => setCornerAngle(r, sel.id, v))}
                      onSplit={() => change(p => splitWall(p, sel.id))}
                      onThickness={v => patchSel(sel, { thickness: Math.max(50, Math.min(500, v)) })} />
                  )}
                  {sel.kind === 'el' && elSel && (
                    <ElementPanel key={elSel.id} el={elSel} unit={unit} inner={geoms[elSel.wallId]?.inner ?? 0} fit={fitUnderCeiling(project, elSel)} toCeiling={heightToCeiling(project, elSel)}
                      installations={room.installations.filter(i => i.wallId === elSel.wallId && sideOf(geoms, i) === sideOf(geoms, elSel) && i.offset >= elSel.offset && i.offset <= elSel.offset + elSel.width)}
                      types={library.filter((l): l is Extract<LibItem, { type: 'el' }> => l.type === 'el')} projectOpening={project.opening?.kind}
                      onChange={patch => patchSel(sel, patch)}
                      onType={t => change(pr => ({ ...pr, elements: pr.elements.map(e => (e.id !== elSel.id ? e
                        // Same place and width, the catalog item's configuration; name, note, materials and handles stay (docs/KATALOG.md).
                        : { ...newElement(t, e.wallId, e.offset, e.id), width: e.width, label: e.label, materials: e.materials, ...(e.side && { side: e.side }), ...(e.name && { name: e.name }), ...(e.note && { note: e.note }), ...(e.opening && { opening: e.opening }) })) }))} />
                  )}
                  {sel.kind !== 'el' && sel.kind !== 'wall' && item && (
                    <ItemPanel key={`${sel.kind}-${item.id}`} kind={sel.kind} item={item as Obstacle | Opening | Installation} unit={unit} roomHeight={room.height} doorSide={sideOf(geoms, item as Opening)}
                      onChange={patch => patchSel(sel, patch)} />
                  )}
  </>);
  /** Plan point → % of the plan box (overlays: the other side's tag, comment bubbles). `end`: the unit's far end at the wall. */
  const pct = (e: Element, end = false) => {
    const g = geoms[e.wallId];
    if (!g) return null;
    const sd = sideOf(geoms, e), x = g.offA + e.offset + (end ? e.width : e.width / 2), y = end ? sd * (g.th / 2) : sd * (g.th / 2 + e.depth);
    return { left: `${((g.ax + g.ux * x - g.uy * y - currentView.x) / currentView.w) * 100}%`, top: `${((g.ay + g.uy * x + g.ux * y - currentView.y) / currentView.h) * 100}%` };
  };
  const pins = partner && liveThread ? Object.entries(liveThread.messages.filter(m => m.kind === 'msg' && m.pin && !m.kitchen).reduce<Record<string, number>>((a, m) => { const k = m.pin!.split(' ')[0]; a[k] = (a[k] ?? 0) + 1; return a; }, {})) : [];
  const showUnit = (x: string) => { const e = project.elements.find(el => el.id === x || el.label === x); if (e) { setMode('select'); setSel({ kind: 'el', id: e.id }); refocus(); } };

  return (
    <div className={APP_FIXED}>
      {customer ? <PlannerHeader project={project} role="kupac" step={1} /> : <Header units />}
      {offline && <div role="status" className="flex flex-none items-center gap-2.5 bg-[#FBE3D3] px-4 py-[7px] text-[13.5px] text-[#7C2D0A]">
        <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 2l7.5 13h-15z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /><path d="M9 7v4M9 13v.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        <strong>Veza je prekinuta.</strong> Ponovo se povezujem… Tvoje izmene se čuvaju i šalju čim se veza vrati.</div>}
      <div className="flex min-h-0 flex-1 max-[900px]:flex-col">
        {libOpen && <Splitter className="order-3" label="Širina biblioteke" size={libW} set={setLibW} range={libRange} step={-20}
          toSize={x => document.documentElement.clientWidth - x} />}
        {libOpen ? (
          <aside style={{ '--lw': `${libW}px` } as React.CSSProperties} className="order-3 box-border flex min-h-0 flex-[0_0_var(--lw)] flex-col gap-3.5 overflow-y-auto border-0 border-l border-solid border-border bg-white px-3 py-3.5 max-[900px]:max-h-[150px] max-[900px]:flex-[0_0_auto] max-[900px]:border-l-0 max-[900px]:border-t" aria-label="Biblioteka">
            {<div className="flex items-center justify-between gap-2"><h2 className="m-0 flex items-center text-[16px] font-semibold">Biblioteka<Tip k="editor.tools" align="left">{libTab === 'el'
                  ? (targetWall() ? `Klik dodaje element na Zid ${targetWall()} na prvo slobodno mesto. Prevuci za tačno mesto i stranu zida.` : 'Izaberi zid (klik na plan) pa klikni element — doda se na prvo slobodno mesto. Ili prevuci na zid.')
                  : 'Klikni stavku pa klikni na zid (ili u prostor za stub, kanal, ostalo). Može i prevlačenje.'}</Tip></h2>
                <IconBtn tip="Sklopi biblioteku" aria-label="Suzi biblioteku" className="size-8" onClick={() => setLibOpen(false)}><Ico d="M6 3l5 5-5 5" /></IconBtn></div>}
            {<>
            <Tabs value={libTab} onValueChange={k => { setLibTab(k as 'el' | 'obs'); setArmed(null); setArmMsg(''); }}>
              <TabsList aria-label="Biblioteka" className="w-full">
                {([['el', 'Elementi'], ['obs', 'Prepreke']] as const).map(([k, t]) => (
                  <TabsTrigger key={k} value={k}>{t}</TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <InputGroup>
              <InputGroupAddon><Search /></InputGroupAddon>
              <InputGroupInput type="search" aria-label="Traži u biblioteci" value={libQ} onChange={e => setLibQ(e.target.value)} placeholder="Traži (npr. fioke, frižider)" />
            </InputGroup>
            {libTab === 'el' ? <>
              <div className="flex flex-col gap-2"><Label className="flex items-center">Ručke u projektu<Tip k="editor.opening" align="right" /></Label>
                <Choice label="Ručke u projektu" value={project.opening?.kind ?? NONE} className="w-full"
                  onChange={v => { const k = v === NONE ? '' : v as OpeningKind; change(p => { const { opening: _, ...rest } = p; return k ? { ...rest, opening: { ...(p.opening ?? {}), kind: k } } : rest; }); }}
                  options={[[NONE, 'Ručka 128 mm (dosadašnja)'], ...OPEN_NAME.filter(([k]) => openingUsable(openingOff, k, project.opening?.kind))]} />
              </div>
            </> : null}
            </>}
            {armMsg && <p role="status" className="m-0 rounded-md bg-warn-soft px-2.5 py-1.5 text-[12px] leading-[1.45] text-warn-ink">{armMsg}</p>}
            {(libTab === 'el' ? CATALOG_GROUPS : OBSTACLE_GROUPS).map(group => {
              const items = library.filter(l => l.group === group && (!libQ.trim() || `${l.name} ${l.group}`.toLowerCase().includes(libQ.trim().toLowerCase())));
              return items.length ? (
                <section key={group} className="flex flex-col gap-[6px]">
                  <h2 className="m-0 flex items-center text-[12px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">{group}<span className="ml-[6px] font-medium text-[11px] leading-[normal] font-mono tracking-[0] text-[#8A8378]">{items.length}</span><Tip k={`editor.group.${group}` as HelpKey} align="right" /></h2>
                  <div className={cn('grid grid-cols-[repeat(auto-fill,minmax(100px,1fr))] gap-1.5 max-[900px]:w-full max-[900px]:grid-cols-[repeat(auto-fill,minmax(90px,1fr))]')}>
                    {items.map(l => {
                      const card = (
                        <Button variant={null} size="none" draggable aria-pressed={armed?.key === l.key}
                          className={cn('group flex min-h-[68px] cursor-grab active:cursor-grabbing flex-col items-center justify-center gap-1.5 rounded-lg border bg-white px-1 py-2 text-center text-xs font-normal whitespace-normal text-foreground shadow-xs aria-pressed:border-primary aria-pressed:ring-[3px] aria-pressed:ring-primary/25',
                            l.type === 'el' && 'min-h-24 cursor-pointer justify-end gap-1 pt-2 pb-[7px]')}
                          title={l.type === 'el' ? undefined : `${l.name} — klik pa klikni zid, ili prevuci`}
                          onDragStart={ev => { libDrag.current = l; ev.dataTransfer.setData('text/plain', l.key); ev.dataTransfer.effectAllowed = 'copy'; }}
                          onDragEnd={() => { libDrag.current = null; setDragOverPlacement(null); }}
                          onClick={() => {
                            if (armed?.key === l.key) { setArmed(null); setArmMsg(''); return; }
                            if (l.type === 'el') { quickAdd(l); return; }
                            setArmed(l); setArmMsg(''); setMode('select'); setDraft(null); setSel(null);
                          }}>
                          {l.type === 'el' ? isLItem(l) ? <LIcon /> : <FrontThumb el={thumbOf(l)} opening={project.opening?.kind} /> : <ObstacleIcon kind={l.type === 'obs' && l.label?.startsWith('Frižider') ? (l.width > 800 ? 'fridge2' : 'fridge') : l.kind} />}
                          <span className={l.type === 'el' ? undefined : 'leading-[1.2]'}>{l.name}</span>
                          {l.type === 'el' && <span className="text-[11px] leading-[normal] font-mono text-[#5F5A52]">{isLItem(l) ? `${l.width} × ${l.template?.armB ?? L_ARM}` : l.width}</span>}
                        </Button>
                      );
                      if (l.type !== 'el' || !project.room.walls.length) return <span key={l.key} className="contents">{card}</span>;
                      // hover: the unit in the realistic 3D, as it will be built (user 2026-11-26: "na hover da se pojavi element u realnom 3D")
                      return (
                        <HoverCard key={l.key} openDelay={350} closeDelay={50}>
                          <HoverCardTrigger asChild>{card}</HoverCardTrigger>
                          <HoverCardContent side="right" align="start" sideOffset={10} className="w-[280px] p-3">
                            <div className="relative h-[220px] overflow-hidden rounded-md bg-[#F7F4EE]">
                              <Suspense fallback={null}>
                                <SceneGL project={{ ...project, room: { ...project.room, openings: [], obstacles: [] }, elements: [newElement(l, project.room.walls[0].id, 0, 'P')] }}
                                  cam="iso" solid sel={null} onSel={() => {}} noOpen far={1.5} noPlinth={project.plinth !== 'unit'} layers={{ walls: false, carcass: true, fronts: true, tops: false }} real={realPalette(project)} />
                              </Suspense>
                            </div>
                            <div className="mt-2 text-sm font-semibold">{l.name} <span className="font-mono font-normal text-muted-foreground">{isLItem(l) ? `${l.width} × ${l.template?.armB ?? L_ARM}` : l.width}</span></div>
                            {isLItem(l) ? <p className="m-0 mt-0.5 text-xs leading-[1.45]">Ceo ugao, 2 krila krilo na krilo, 1 fah.<br /><span className="text-muted-foreground">Klik: u ugao izabranog zida · prevuci za tačan ugao</span></p>
                            : <p className="m-0 mt-0.5 text-xs text-muted-foreground">{targetWall() ? `Klik: dodaj na Zid ${targetWall()} (prvo slobodno mesto)` : 'Klik pa klikni zid'} · prevuci za tačno mesto</p>}
                          </HoverCardContent>
                        </HoverCard>
                      );
                    })}
                  </div>
                </section>
              ) : null;
            })}
            {libQ.trim() && !library.some(l => (libTab === 'el' ? CATALOG_GROUPS : OBSTACLE_GROUPS).includes(l.group) && `${l.name} ${l.group}`.toLowerCase().includes(libQ.trim().toLowerCase())) && (
              <p className="m-0 text-[13px] text-[#5F5A52]">Nema stavke za „{libQ}". Probaj drugu reč ili napravi <Link to={customer ? '/kupac/prilagodjeni' : '/prilagodjeni'}>prilagođeni element</Link>.</p>
            )}
          </aside>
        ) : (
          // closed = a 56 px rail like the left tool rail (design MainBibliotekaUska); a group button opens the library on its tab
          <aside aria-label="Biblioteka (sklopljena)" className="order-3 box-border flex flex-[0_0_56px] flex-col items-center gap-1 border-0 border-l border-solid border-border bg-white py-2.5 max-[900px]:flex-[0_0_auto] max-[900px]:flex-row max-[900px]:justify-center max-[900px]:border-l-0 max-[900px]:border-t max-[900px]:px-2">
            <IconBtn side="left" tip="Proširi biblioteku: pretraga, prepreke, ručke" aria-label="Proširi biblioteku" className={RAIL} onClick={() => setLibOpen(true)}><RailIcon d={RI.biblioteka} /></IconBtn>
            <span className={cn(TSEP, "max-[900px]:hidden")} />
            {LIB_RAIL.map(([tab, tip, d]) => <IconBtn key={tip} side="left" tip={tip} aria-label={`Biblioteka: ${tip.toLowerCase()}`} className={RAIL}
              onClick={() => { setLibTab(tab); setLibOpen(true); }}><RailIcon d={d} /></IconBtn>)}
          </aside>
        )}

        <main className="flex min-h-0 min-w-0 flex-auto flex-col">
          <div className="flex min-h-0 flex-1">
            <div className="relative flex min-w-0 flex-1 items-center justify-center outline-none @container-size" ref={stageRef} tabIndex={0} onKeyDown={onKey}
              aria-label="Plan prostora. Prečice: Delete briše izabrano, Ctrl+Z poništava, Ctrl+D duplira, strelice pomeraju, Esc otkazuje."
              onPointerDown={ev => {
                const t = ev.target as HTMLElement;
                // Radix menus / popovers render in a portal, but React still bubbles their events here.
                if (t.closest('[data-menu]') || !ev.currentTarget.contains(t)) return;
                if (menu) setMenu(null);
                if (pop === 'leg' && !t.closest('[data-pop="leg"]')) setPop(null);
                if (!t.closest('input, textarea, select, button, a, [data-pop]')) ev.currentTarget.focus({ preventScroll: true });
              }}>
              {/* The action bar and menu may stick out of the plan (near its edges); only the drawing is clipped. */}
              <div className="absolute inset-0 touch-none bg-[#FAF8F4] select-none" data-plan="1" ref={boxRef}>
                <Plan ref={svgRef} project={project} view={currentView} unit={unit} showWallUnits={showUp} showFloorUnits={showLow} selection={sel} bad={bad} real={real} kote={kote}
                  ghost={ghost} draft={mode === 'wall' && draft && cursor ? { from: draft.from, to: nextPt(draft.from, cursor) } : null}
                  onCornerDown={mode === 'select' && !armed ? (c, ev) => { claimPointer(ev); setView(currentView); /* auto-fit would follow the moving corner */ drag.current = { kind: 'corner', at: c, moved: false }; svgRef.current?.setPointerCapture(ev.pointerId); } : undefined}
                  remote={remote.length ? { ids: remote.map(r => r.id), color: SIDE_COLOR[remote[0].side], was: remote.filter(r => r.was && Date.now() - r.t < 4000).map(r => r.was!) } : null}
                  interactive onItemDown={onItemDown} onItemHover={setHover} px={currentView.w / (planW || 822)} underlay={underlay}
                  onPointerDown={ev => {
                    claimPointer(ev);
                    const p = toWorld(ev.clientX, ev.clientY);
                    if (!p) return;
                    if (ev.button === 2) { if (mode === 'select' && !armed) openMenu(null, ev.clientX, ev.clientY); else rightCancel(); return; }
                    startPan(ev, p, ev.button !== 1);
                    if (ev.button === 0) startLongPress(ev, null);
                  }}
                  onContextMenu={ev => ev.preventDefault()}
                  onMouseDown={ev => ev.preventDefault() /* Chrome starts text selection on mousedown */}
                  onPointerDownCapture={pinchDown} onPointerMoveCapture={pinchMove} onPointerUpCapture={pinchUp} onPointerCancelCapture={pinchUp}
                  onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; cancelLongPress(); }}
                  onPointerLeave={() => { if (!drag.current) { setCursor(null); setDragOverPlacement(null); } }}
                  onDoubleClick={() => {
                    // double click on a unit = edit it in the Konfigurator (user 2026-11-25); dishwasher front / filler: Element page (workshop) or the inspector
                    const de = sel?.kind === 'el' ? findEl(sel.id) : undefined;
                    if (mode === 'wall') setDraft(null);
                    else if (de && asRows(de)) navigate(`${customer ? '/kupac' : ''}/prilagodjeni?element=${de.id}&iz=prostor`);
                    else if (de && !customer) navigate(`/element/${de.id}`);
                    else if (sel) setInspOpen(true);
                  }}
                  onDragOver={onDragOver} onDrop={onDrop} onDragLeave={() => { setDragOverPlacement(null); setCursor(null); }}
                  style={{ cursor: mode === 'wall' || armed ? 'crosshair' : 'default' }} />
                <FitOverlay project={project} places={places} view={currentView} px={currentView.w / (planW || 822)} ex={fitEx} picked={fitPick}
                  onPick={n => { setSel(null); setFitPick(n); }} />
                {underlay && ulTool && ulTool.pts.length < 2 && (
                  <div className="absolute inset-0 cursor-crosshair touch-none" onPointerDown={ev => {
                    ev.preventDefault();
                    const p = toWorld(ev.clientX, ev.clientY);
                    if (!p) return;
                    const pts = [...ulTool.pts, p];
                    if (ulTool.kind === 'move' && pts.length === 2) {
                      setUnderlay({ ...underlay, x: Math.round(underlay.x + pts[1].x - pts[0].x), y: Math.round(underlay.y + pts[1].y - pts[0].y) });
                      setUlTool(null);
                    } else setUlTool({ ...ulTool, pts });
                  }}>
                    {ulTool.pts.map((p, i) => <span key={i} className="absolute -mt-[5px] -ml-[5px] size-2.5 rounded-full border-2 border-solid border-white bg-primary" style={{ left: `${((p.x - currentView.x) / currentView.w) * 100}%`, top: `${((p.y - currentView.y) / currentView.h) * 100}%` }} />)}
                  </div>
                )}
                {card && cursor && !menu && (
                  <div className="pointer-events-none absolute z-20 max-w-[260px] rounded-md bg-dark px-2.5 py-2 text-[12.5px] leading-[1.45] text-white shadow-[0_6px_20px_rgba(0,0,0,0.18)]" role="tooltip" style={{
                    left: `${((cursor.x - currentView.x) / currentView.w) * 100}%`, top: `${((cursor.y - currentView.y) / currentView.h) * 100}%`,
                    transform: `translate(${cursor.x > currentView.x + currentView.w * 0.6 ? 'calc(-100% - 14px)' : '14px'}, ${cursor.y > currentView.y + currentView.h * 0.6 ? 'calc(-100% - 14px)' : '14px'})`,
                  }}>
                    <strong className="block text-[13px]">{card.title}</strong>{card.lines.map(l => <div key={l}>{l}</div>)}
                  </div>
                )}
                {remote.map(r => { const e = project.elements.find(x => x.id === r.id), at = e && pct(e); return at && (
                  <div key={r.id} aria-hidden="true" className="pointer-events-none absolute z-[21] flex -translate-x-1/2 translate-y-1.5 items-center gap-1.5 rounded-[14px] py-[3px] pr-2.5 pl-[3px] text-[12.5px] font-semibold whitespace-nowrap text-white shadow-[0_4px_12px_rgba(28,27,25,0.2)]" style={{ ...at, background: SIDE_COLOR[r.side] }}>
                    <Avatar name={r.who} side={r.side} size={20} className="border border-solid border-white/70" />{r.who} · {r.what}</div>); })}
                {pins.map(([label, n]) => { const e = project.elements.find(x => x.label === label), at = e && pct(e, true); return at && (
                  <button key={label} type="button" aria-label={`${n} ${n === 1 ? 'komentar' : 'komentara'} na ${label} — otvori poruke`} onPointerDown={ev => ev.stopPropagation()}
                    onClick={() => openChat()} style={at}
                    className="absolute z-[22] inline-flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-1 rounded-xl border-2 border-solid border-white bg-primary px-2 py-0.5 font-sans text-[12px] font-semibold text-white shadow-[0_2px_8px_rgba(28,27,25,0.25)]">
                    <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3h12v8H7l-3 3v-3H2z" fill="#FFFFFF" /></svg>{n}</button>); })}
                {isEmpty && (
                  <div className="absolute inset-0 m-auto box-border flex h-fit w-[min(420px,90%)] flex-col gap-3 rounded-xl border border-solid border-border bg-white p-6 shadow-[0_8px_30px_rgba(28,27,25,0.08)]">
                    <h2 className="m-0 text-[20px]">Prazan prostor</h2>
                    <ol className="m-0 pl-5 text-[14px] leading-[1.55] text-ink-2">
                      <li>Crtaj zidove: klikni uglove prostorije redom. Klik na prvi ugao zatvara prostoriju, dupli klik završava.</li>
                      <li>Dodaj prozore, vrata, stubove, kanale i instalacije iz biblioteke.</li>
                      <li>Prevuci elemente kuhinje na zidove.</li>
                    </ol>
                    <div className="flex flex-wrap gap-2">
                      <Button size="none" className="min-h-11 rounded-md px-3.5 py-2.5 text-[14px]" onClick={() => setMode('wall')}>Počni crtanje zidova</Button>
                      <Button variant="outline" size="none" className="min-h-11 rounded-md px-3.5 py-2.5 text-[14px] font-normal" onClick={loadExample}>Učitaj primer</Button>
                    </div>
                  </div>
                )}
                {bar && sel && (
                  <div data-menu="1" role="toolbar" aria-label="Akcije za izabrano" style={bar}
                    className="absolute z-[35] flex cursor-default items-center gap-0.5 rounded-[10px] bg-dark p-1 whitespace-nowrap shadow-[0_8px_24px_rgba(0,0,0,0.25)]"
                    onPointerDown={ev => ev.stopPropagation()} onClick={ev => { ev.stopPropagation(); refocus(); }} onDoubleClick={ev => ev.stopPropagation()}
                    onContextMenu={ev => { ev.preventDefault(); ev.stopPropagation(); }}>
                    <span className="pr-2 pl-1.5 font-mono text-[12px] font-semibold whitespace-nowrap text-[#F3F1EC]">{title}</span>
                    {sel.kind === 'el' && elSel && <>
                      {hasDoors && <DkBtn tip={`Otvaranje: ${HINGE_NAME[curH]} — klik menja`} d={I.hinge} text={HINGE_SHORT[curH]} onClick={() => patchSel(sel, hingePatch(elSel, CYC[curH] ?? 'L'))} />}
                      <DkBtn tip="Dupliraj pored (Ctrl+D)" d={I.dup} onClick={duplicateSel} />
                      {stackAbove(project, elSel, '_') && <DkBtn tip="Dodaj element iznad (do plafona, klapna)" d={I.ceil} onClick={() => stackOn(elSel)} />}
                      <span className={BAR_SEP} />
                      <DkBtn tip="Mere i vrsta (Enter)" d={I.ruler} active={inspOpen} onClick={() => setInspOpen(!inspOpen)} />
                      {asRows(elSel) && <DkBtn tip="Uredi u konfiguratoru (redovi, mere, fahovi)" d={I.edit} to={`${customer ? '/kupac' : ''}/prilagodjeni?element=${elSel.id}&iz=prostor`} />}
                      {!customer && <DkBtn tip="Konstrukcija i krojna lista" d={I.cab} to={`/element/${elSel.id}`} />}
                    </>}
                    {sel.kind === 'wall' && <>
                      <DkBtn tip="Dužina i debljina (Enter)" d={I.ruler} active={inspOpen} onClick={() => setInspOpen(!inspOpen)} />
                      <DkBtn tip="Pogled na zid i instalacije" d={I.wallv} to={zidLink(customer, sel.id)} />
                    </>}
                    {sel.kind !== 'el' && sel.kind !== 'wall' && <>
                      <DkBtn tip="Mere i položaj (Enter)" d={I.ruler} active={inspOpen} onClick={() => setInspOpen(!inspOpen)} />
                      {toCeiling(project, sel) && <DkBtn tip={`Do plafona (${room.height})`} d={I.ceil} active={(item as Obstacle | undefined)?.height === room.height} onClick={() => patchSel(sel, { height: room.height })} />}
                    </>}
                    <DkBtn tip="Još opcija" d={I.more} onClick={ev => { const r = ev.currentTarget.getBoundingClientRect(); openMenu(sel, r.left, r.bottom + 4); }} />
                    <span className={BAR_SEP} />
                    <DkBtn tip={sel.kind === 'wall' ? 'Obriši zid i sve na njemu (Del)' : 'Obriši (Del)'} d={I.trash} danger onClick={deleteSel} />
                  </div>
                )}
                {/* Own menu, not Radix ContextMenu: it also opens from "⋯" in the action bar and on a long press, at a plan point. */}
                {menu && menuBody && (
                  <div data-menu="1" role="menu" aria-label={menuTitle}
                    className="absolute z-50 flex w-64 cursor-default flex-col rounded-md border bg-popover p-1 font-sans text-popover-foreground shadow-md"
                    style={{ left: Math.round(menu.x + 256 > menu.w - 6 ? Math.max(6, menu.x - 256) : menu.x), top: Math.round(menu.y + menuH > menu.h - 6 ? Math.max(6, menu.y - menuH) : menu.y) }}
                    onPointerDown={ev => ev.stopPropagation()} onClick={ev => { ev.stopPropagation(); refocus(); }} onDoubleClick={ev => ev.stopPropagation()}
                    onContextMenu={ev => { ev.preventDefault(); ev.stopPropagation(); }} onWheel={ev => ev.stopPropagation()}>
                    <div className="px-2 py-1.5 text-sm font-medium">{menuTitle}</div>
                    {menuBody}
                  </div>
                )}
              </div>

              <div data-pop="tb" role="toolbar" aria-label="Alati za crtanje" aria-orientation="vertical"
                className="absolute inset-y-0 left-0 z-30 box-border flex w-14 flex-col items-center gap-1 border-0 border-r border-solid border-border bg-white py-2.5">
                <IconBtn side="right" tip="Izaberi i pomeri (V)" aria-label="Izaberi i pomeri" className={RAIL} aria-pressed={mode === 'select'} onClick={() => { setMode('select'); setDraft(null); }}><RailIcon d={RI.izaberi} /></IconBtn>
                <IconBtn side="right" tip="Crtaj zidove (W)" aria-label="Crtaj zidove" className={RAIL} aria-pressed={mode === 'wall'} onClick={() => { setMode('wall'); setArmed(null); setSel(null); }}><RailIcon d={RI.zid} /></IconBtn>
                {/* Prilagođeni element left the library for the rail (design 2026-12-02) */}
                <IconBtn side="right" tip="Prilagođeni element — napravi svoj" aria-label="Prilagođeni element" className={cn(RAIL, 'bg-accent-soft text-accent-ink hover:bg-accent-soft/80')}
                  to={`${customer ? '/kupac' : ''}/prilagodjeni${targetWall() ? `?zid=${targetWall()}` : ''}`}><RailIcon d={RI.prilagodjen} /></IconBtn>
                <span className={TSEP} />
                <IconBtn side="right" tip="Poništi (Ctrl+Z)" aria-label="Poništi" className={RAIL} onClick={undo} disabled={!past.length}><RailIcon d={RI.ponisti} /></IconBtn>
                <span className={TSEP} />
                <IconBtn side="right" tip="Mreža 50 mm" aria-label="Lepljenje na mrežu od 5 cm" className={cn(RAIL, TOG)} aria-pressed={snap} onClick={() => setSnap(!snap)}><RailIcon d={RI.mreza} /></IconBtn>
                <IconBtn side="right" tip="Pravi uglovi (0° / 90°)" aria-label="Pravi uglovi" className={cn(RAIL, TOG)} aria-pressed={ortho} onClick={() => setOrtho(!ortho)}><RailIcon d={RI.uglovi} /></IconBtn>
                <IconBtn side="right" tip="Donji elementi: prikaži / sakrij" aria-label="Prikaži donje elemente" className={cn(RAIL, TOG)} aria-pressed={showLow} onClick={() => setShowLow(!showLow)}>
                  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" className="size-5"><path d="M3 8l9-5 9 5" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="2 2.5" /><path d="M3 13l9-5 9 5-9 5z" fill="currentColor" fillOpacity={0.18} stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" /></svg></IconBtn>
                <IconBtn side="right" tip="Gornji elementi: prikaži / sakrij" aria-label="Prikaži gornje elemente" className={cn(RAIL, TOG)} aria-pressed={showUp} onClick={() => setShowUp(!showUp)}><RailIcon d={RI.gornji} /></IconBtn>
                <IconBtn side="right" tip="Legenda plana" aria-label="Legenda plana" className={cn(RAIL, TOG)} data-pop="leg" aria-pressed={pop === 'leg'} onClick={() => toggle('leg')}><RailIcon d={RI.legenda} /></IconBtn>
                <span className={TSEP} />
                <div role="radiogroup" aria-label="Prikaz plana" className="flex flex-col gap-1">
                  <IconBtn side="right" role="radio" aria-checked={!real} tip="Tehnički prikaz — linije, za crtanje i proveru" aria-label="Tehnički prikaz" className={cn(RAIL, 'aria-checked:bg-dark aria-checked:text-white aria-checked:hover:bg-dark/90')}
                    onClick={() => setPref('kroj.plan2d', 'teh')}><RailIcon d={RI.tehnicki} /></IconBtn>
                  <IconBtn side="right" role="radio" aria-checked={real} tip="Realni prikaz — materijali, aparati, pod" aria-label="Realni prikaz" className={cn(RAIL, 'aria-checked:bg-dark aria-checked:text-white aria-checked:hover:bg-dark/90')}
                    onClick={() => setPref('kroj.plan2d', 'real')}>
                    <RailIcon d={RI.realni} /></IconBtn>
                </div>
                <IconBtn side="right" tip="Kote i prolazi" aria-label="Kote i prolazi" className={cn(RAIL, TOG)} aria-pressed={kote} onClick={() => setPref('kroj.kote', kote ? 'off' : null)}>
                  <RailIcon d={RI.kote} /></IconBtn>
                {room.walls.some(w => w.profile?.length) && <IconBtn side="right" tip="Odstupanja zidova ×20" aria-label="Prikaži odstupanja zidova uvećano 20 puta" className={cn(RAIL, TOG)}
                  aria-pressed={fitEx} onClick={() => setFitEx(!fitEx)}><RailIcon d={RI.odstupanja} /></IconBtn>}
                <span className="flex-1" />
                <Tip k="editor.tools" align="right"><ToolsHelp /></Tip>
              </div>
              {pop === 'leg' && <Legend real={real} onClose={() => setPop(null)} />}
              {real && (
                <div aria-label="Legenda plana" className="pointer-events-none absolute bottom-2 left-1/2 z-20 box-border flex h-[26px] -translate-x-1/2 items-center gap-2.5 rounded-md border bg-white/95 px-2.5 shadow-sm text-[10px] font-medium tracking-[0.04em] whitespace-nowrap text-[#3D3A35]">
                  {REAL_STRIP.map(([st, t]) => <span key={t} className="inline-flex items-center gap-1">{st ? <span style={{ ...st, ...SW_SM }} /> : <b>←→</b>}{t}</span>)}
                </div>
              )}
              {hint && (
                <div role="status" className="absolute top-2 left-1/2 z-[29] box-border flex max-w-[min(560px,calc(100%-660px))] min-w-[260px] -translate-x-1/2 items-center gap-2.5 rounded-[10px] border border-solid border-[#8CC5A2] bg-[#E2EFE6] py-1.5 pr-1.5 pl-3.5 text-[13px] leading-[1.35] text-accent-ink shadow-[0_4px_14px_rgba(28,27,25,0.10)]">
                  <span className="min-w-0 flex-1"><strong>{hint.title}</strong> · {hint.text}</span>
                  {mode === 'wall' && draft && <Button variant="dark" size="sm" onClick={() => setDraft(null)}>Završi zid</Button>}
                  <Button variant="outline" size="sm" onClick={cancelMode}>{mode === 'wall' ? 'Gotovo' : 'Otkaži'} <Kbd>Esc</Kbd></Button>
                </div>
              )}
              {notice && <div className={cn(ALERT, 'absolute top-[60px] left-1/2 z-[29] -translate-x-1/2')} role="status">{notice}</div>}
              {underlay && <UnderlayBar unit={unit} tool={ulTool} setTool={setUlTool} opacity={underlay.opacity}
                onOpacity={opacity => setUnderlay({ ...underlay, opacity })} onRemove={() => { setUnderlay(null); setUlTool(null); }}
                onLength={mm => { const [a, b] = ulTool!.pts; setUnderlay(calibrate(underlay, a, b, mm)); setUlTool(null); }} />}
              <div className="absolute top-2 right-2 z-30 flex gap-2">
                {/* "Projekat" menu: an icon in the project bar next to mm/cm (user 2026-12-02); the customer has no project bar, it stays here */}
                {(() => {
                  const menu = (
                    <DropdownMenu modal={false}>
                      <Tooltip><TooltipTrigger asChild><DropdownMenuTrigger asChild>
                        {menuSlot
                          ? <Button variant="outline" size="icon-sm" aria-label="Projekat" className="data-[state=open]:bg-accent"><EllipsisVertical /></Button>
                          : <Button variant="outline" className="bg-white shadow-md data-[state=open]:bg-accent"><Ico d={I.more} w={2.6} /><span>Projekat</span></Button>}
                      </DropdownMenuTrigger></TooltipTrigger><TooltipContent side="bottom">Projekat: primer, uvoz, novi prostor</TooltipContent></Tooltip>
                      <DropdownMenuContent align="end" sideOffset={6} className="w-60" aria-label="Projekat">
                        <DropdownMenuItem onSelect={() => setView(fitted)}><Ico d={I.fit} /><span className="min-w-0 flex-1">Uklopi prikaz</span></DropdownMenuItem>
                        {customer && <DropdownMenuItem asChild><Link to="/kupac/posalji"><Ico d="M2 8l12-5-5 12-2-5z" /><span className="min-w-0 flex-1">Pošalji stolaru</span></Link></DropdownMenuItem>}
                        {customer && <DropdownMenuItem asChild><Link to="/kupac/vodic"><Ico d="M9 1.5L3.5 9h4L6.5 14.5 12.5 7h-4z" /><span className="min-w-0 flex-1">Složi ponovo iz vodiča</span></Link></DropdownMenuItem>}
                        {!customer && <DropdownMenuItem onSelect={() => setConfirmReplace('example')}><Ico d="M3.5 2h6l3 3v9h-9zM9.5 2v3h3" /><span className="min-w-0 flex-1">Učitaj primer</span></DropdownMenuItem>}
                        {!customer && <DropdownMenuItem onSelect={() => setImportOpen(true)}><Ico d="M8 10V2M5 5l3-3 3 3M2.5 13.5h11" /><span className="min-w-0 flex-1">Uvezi prostor (DXF, skener)</span></DropdownMenuItem>}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={() => setConfirmReplace('new')}><Ico d={I.plus} /><span className="min-w-0 flex-1">Novi prazan prostor</span></DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  );
                  return menuSlot ? createPortal(menu, menuSlot) : menu;
                })()}
                <AlertDialog open={!!confirmReplace} onOpenChange={o => { if (!o) setConfirmReplace(null); }}>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>{confirmReplace === 'example' ? 'Učitati primer?' : 'Novi prazan prostor?'}</AlertDialogTitle>
                      <AlertDialogDescription>
                        {confirmReplace === 'example' ? 'Primer „Kuhinja Petrović“ zameniće trenutni prostor.' : 'Počinješ od praznog prostora.'} Svi zidovi, otvori, instalacije i elementi koje sada imaš biće izbrisani. Možeš da vratiš sa Poništi (Ctrl+Z).
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Otkaži</AlertDialogCancel>
                      <AlertDialogAction variant="destructive" onClick={() => { if (confirmReplace === 'example') loadExample(); else newEmpty(); setReplaced(confirmReplace); setConfirmReplace(null); }}>
                        {confirmReplace === 'example' ? 'Da, učitaj primer' : 'Da, izbriši i počni ispočetka'}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                {importOpen && <RoomImportDialog open onOpenChange={setImportOpen} project={project}
                  onLoad={r => (project.elements.length > r.elements.length ? setPendingImport(r) : applyImport(r))} />}
                <AlertDialog open={!!pendingImport} onOpenChange={o => { if (!o) setPendingImport(null); }}>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Zameniti prostor uvezenim?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Zidovi, otvori i prepreke dolaze iz crteža. {pendingImport && project.elements.length - pendingImport.elements.length} elemenata stoji na zidovima koji se ne poklapaju po dužini i biće uklonjeni. Možeš da vratiš sa Poništi (Ctrl+Z).
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Otkaži</AlertDialogCancel>
                      <AlertDialogAction variant="destructive" onClick={() => pendingImport && applyImport(pendingImport)}>Da, učitaj u prostor</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
              {replaced && (
                <div role="status" className="absolute bottom-[44px] left-1/2 z-[30] flex -translate-x-1/2 items-center gap-3 rounded-lg border bg-card px-4 py-2 text-sm shadow-md">
                  <span>{replaced === 'example' ? 'Učitan je primer.' : replaced === 'import' ? 'Prostor je uvezen iz crteža.' : 'Prostor je ispražnjen.'}</span>
                  <Button size="sm" variant="outline" onClick={() => { undo(); setReplaced(null); }}><Ico d={I.undo} />Poništi</Button>
                  <Button size="icon-xs" variant="ghost" aria-label="Zatvori" className="text-muted-foreground" onClick={() => setReplaced(null)}>×</Button>
                </div>
              )}
              {fitPlace && fit && <FitPanel project={project} fit={fit} pl={fitPlace} onClose={() => setFitPick(null)}
                onChoose={(key, s) => change(p => ({ ...p, fit: { ...p.fit, [key]: s } }))} />}
              {sel && inspOpen && mode === 'select' && !partner && (
                // floating card in the selection colour, apart from the Biblioteka column (design MainIzabrano, user 2026-12-04)
                <aside aria-label="Svojstva izabranog" data-pop="insp"
                  className="absolute top-[60px] right-2 z-[40] box-border flex max-h-[calc(100%-112px)] w-[300px] flex-col gap-4 overflow-y-auto rounded-xl border border-t-[3px] border-solid border-[#B9D8BF] border-t-primary bg-card px-4 pb-4 text-card-foreground shadow-[0_12px_28px_-6px_rgba(28,27,25,0.22),0_2px_6px_rgba(28,27,25,0.08)] max-[900px]:top-auto max-[900px]:bottom-[60px] max-[900px]:left-2 max-[900px]:max-h-[48%] max-[900px]:w-auto">
                  <div className="sticky top-0 z-[1] -mx-4 flex items-start gap-2 rounded-t-[11px] border-0 border-b border-solid border-[#B9D8BF] bg-[#E2EFE6] px-4 py-3">
                    <div className="min-w-0 flex-1"><div className="flex items-center gap-1.5 text-[12px] font-semibold tracking-[0.06em] text-[#1D4632] uppercase"><span aria-hidden="true" className="size-2 rounded-[2px] bg-primary" />{inspKind(project, sel)}</div><h2 className="mt-0.5 mb-0 text-[18px] text-foreground">{inspTitle(project, sel)}</h2></div>
                    <IconBtn tip="Sakrij panel (Enter ga vraća)" aria-label="Sakrij panel sa merama" className="size-8" onClick={() => setInspOpen(false)}><Ico d="M4 4l8 8M12 4l-8 8" /></IconBtn>
                  </div>
                  {inspBody}
                </aside>
              )}
              <div className="absolute bottom-2 left-16 z-30">
                <Popover open={pop === 'chk'} onOpenChange={o => { setPop(o ? 'chk' : null); if (o) setMenu(null); }}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="xs" className={cn('h-[26px] text-[12px] shadow-sm', nW ? 'border-warn-line bg-warn-soft text-warn-ink hover:bg-warn-soft hover:text-warn-ink' : 'border-[#B9D8BF] bg-white text-ok hover:text-ok')}>
                      <span className={cn('inline-flex size-4 items-center justify-center rounded-full text-[10px] font-bold text-white', nW ? 'bg-warn' : 'bg-[#2F7A3E]')}>{nW ? '!' : '✓'}</span><span>{nW ? `${nW} ${nW === 1 ? 'upozorenje' : 'upozorenja'}` : 'Sve je u redu'}</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent side="top" align="start" sideOffset={6} className="flex max-h-[420px] w-80 flex-col gap-2.5 overflow-y-auto" onOpenAutoFocus={ev => ev.preventDefault()}>
                    <h3 className="m-0 flex items-center text-[14px]">Provera ({nW})<Tip k="editor.checks" align="right" /></h3>
                    {(nW ? issues : [{ text: 'Sve je u redu.', ids: [] as string[] }]).map(i => (
                      <Button key={i.text} variant={null} size="none" className={cn('justify-start rounded-md border-0 px-2.5 py-2 text-left text-[13px] leading-[1.45] font-normal whitespace-normal', nW ? 'bg-warn-soft text-warn-ink' : 'cursor-default bg-ok-soft text-ok')} onClick={() => {
                        const id = i.ids[0];
                        if (id) { setSel({ kind: project.elements.some(e => e.id === id) ? 'el' : 'obs', id }); setInspOpen(true); setPop(null); }
                      }}>{i.text}</Button>
                    ))}
                    <FitCheck places={places} materials={fitMat} picked={fitPick} onPick={n => { setSel(null); setFitPick(n); setPop(null); }}
                      onPdf={async () => { const { montazniListPdf } = await import('./montazniListPdf'); download(`montazni-list-${fileSlug(project.name) || 'projekat'}.pdf`, await montazniListPdf(project, new Date()) as BlobPart, 'application/pdf'); }} />
                    <div className="grid grid-cols-4 gap-1.5">
                      {([['Zidova', String(room.walls.length)], ['Donjih', String(lowers.length)],
                        ['Gornjih', String(project.elements.filter(e => e.kind === 'wall').length)],
                        ['Radna ploča', fmt(tops.reduce((t, w) => t + w.length, 0), unit)]] as const).map(([l, v]) => (
                        <div key={l} className="rounded-md bg-[#F3F1EC] px-2 py-1.5 text-[11px] text-muted-foreground"><div>{l}</div><div className="font-mono text-[14px] font-semibold text-foreground">{v}</div></div>
                      ))}
                    </div>
                    <div className="text-[12px] text-muted-foreground">{room.walls.length} zidova · {project.elements.length} elemenata · {(room.obstacles?.length ?? 0) + room.openings.length + room.installations.length} prepreka/instalacija</div>
                  </PopoverContent>
                </Popover>
              </div>
              {/* cursor position and the shortcut line top-right (user 2026-12-01: the bottom row is the legend's); at the very top since the
                  Projekat menu moved to the project bar (user 2026-12-02), under the menu where it stays (customer) */}
              {(cursor || (help && mode === 'select' && !armed)) && (
                <div aria-hidden="true" className={cn('pointer-events-none absolute z-20 flex flex-col items-end gap-1 text-[12px] whitespace-nowrap text-muted-foreground', 'right-2', menuSlot ? 'top-2' : 'top-[52px]')}>
                  {cursor && <span className="rounded-md bg-[rgba(250,248,244,0.92)] px-2.5 py-1 font-mono">{`X ${fmt(cursor.x, unit)} · Y ${fmt(cursor.y, unit)} ${unit}`}</span>}
                  {help && mode === 'select' && !armed && <span className="rounded-md bg-[rgba(250,248,244,0.92)] px-2.5 py-1">Desni klik: opcije · Del: obriši · Ctrl+Z: poništi · Esc: otkaži</span>}
                </div>
              )}
              <div className="absolute right-2 bottom-2 z-30 flex h-[26px] items-center gap-0.5 rounded-md border bg-white px-0.5 shadow-sm" role="group" aria-label="Zum">
                <Button variant="ghost" size="icon-xs" aria-label="Umanji" onClick={() => zoomAt(viewCenter(currentView), 1.25)}><Minus /></Button>
                <span className="min-w-9 text-center font-mono text-[11px] text-foreground" aria-live="polite">{Math.round((DEFAULT_VIEW.w / currentView.w) * 100)}%</span>
                <Button variant="ghost" size="icon-xs" aria-label="Uvećaj" onClick={() => zoomAt(viewCenter(currentView), 1 / 1.25)}><Plus /></Button>
                <Button variant="secondary" size="xs" className="h-5 bg-muted text-[11px] hover:bg-muted/80" onClick={() => setView(fitted)}>Uklopi</Button>
                <Tip k="editor.zoom" align="up" />
              </div>
              {toast && (
                <div role="status" className="absolute bottom-[42px] left-1/2 z-[31] box-border flex w-max max-w-[min(460px,calc(100%-24px))] -translate-x-1/2 items-center gap-2.5 rounded-[10px] bg-dark py-[9px] pr-1.5 pl-3 text-[13.5px] text-background shadow-[0_8px_22px_rgba(28,27,25,0.25)]">
                  <Avatar name={toast.who} side={toast.side} />
                  <span className="min-w-0 flex-1 truncate">{toast.text}</span>
                  {toast.show && <Button variant={null} size="none" className="min-h-[30px] px-1.5 text-[13px] font-semibold text-accent-on-dark"
                    onClick={() => { showUnit(toast.show!); setToast(null); }}>Prikaži</Button>}
                  <Button variant={null} size="none" aria-label="Zatvori obaveštenje" className="size-7 text-[16px] text-[#D8D3C9]" onClick={() => setToast(null)}>×</Button>
                </div>
              )}
            </div>
          </div>
        </main>
        {partner && <>
          <SessionPanel open={!!sel} className="max-[900px]:max-h-[45vh] max-[900px]:flex-[0_0_auto] max-[900px]:border-t max-[900px]:border-l-0"
            selected={elSel ? { id: elSel.id, name: `${elSel.label} ${nameOf(elSel)}` } : undefined}
            head={sel ? <>
              <div><div className="text-[12px] font-semibold tracking-[0.06em] text-primary uppercase">{inspKind(project, sel)}</div><h2 className="mt-0.5 mb-0 text-[18px]">{inspTitle(project, sel)}</h2></div>
              {remote.some(r => r.id === sel.id) && <div className="rounded-lg bg-[#F6EEE2] px-2.5 py-2 text-[13px] text-[#3A2A1F]">{(() => { const r = remote.find(x => x.id === sel.id)!; return `Upravo izmenjeno (${r.who}): ${r.what}.`; })()}</div>}
            </> : null}
            body={sel && inspBody} />
          <ChatDock partner={partner} customer={customer} unit={shownUnit} onShow={showUnit} onUndo={e => change(p => revert(p, e))} />
          <ChatHead partner={partner} unit={shownUnit} onShow={showUnit} onUndo={e => change(p => revert(p, e))} />
        </>}
      </div>
    </div>
  );
}

// Icon paths from design/screens/Main.html (floatVals).
const I = {
  hinge: 'M3 14V2M3 14l9-7', dup: 'M5.5 5.5h8v8h-8zM2.5 10.5v-8h8',
  ruler: 'M2.5 10.5l8-8 3 3-8 8zM5 8l1.5 1.5M7 6l1.5 1.5M9 4l1.5 1.5', cab: 'M3 2h10v12H3zM3 6.5h10M8 6.5V14',
  more: 'M3 8h.01M8 8h.01M13 8h.01', trash: 'M2.5 4.5h11M6.5 4.5V2.5h3v2M4 4.5l.8 9.5h6.4l.8-9.5', wallv: 'M2 3h12v10H2zM5.5 13V9.5h3V13',
  ceil: 'M2 2.5h12M8 14V5M5 8l3-3 3 3', edit: 'M10.5 2.5l3 3-8 8h-3v-3zM9 4l3 3', wall: 'M2 13V3h12', fit: 'M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4', undo: 'M5.5 3.5l-3 3 3 3M2.5 6.5H10a3.5 3.5 0 0 1 0 7H7',
  eye: 'M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8zM8 6.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z', leg: 'M2 4h1.5M6 4h8M2 8h1.5M6 8h8M2 12h1.5M6 12h8', plus: 'M8 3v10M3 8h10',
};
function Ico({ d, w = 1.6 }: { d: string; w?: number }) {
  return <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
/** The toolbar's ⓘ (user 2026-11-25: "lepše, sa ikonicama"): each tool with its toolbar icon and key, then the menus. */
function ToolsHelp() {
  const row = (d: string, name: string, what: string, key?: string) => (
    <li key={name} className="contents">
      <span className="inline-flex size-7 items-center justify-center rounded-md bg-accent-soft text-accent-ink"><Ico d={d} /></span>
      <span><span className="font-medium">{name}</span>{key && <Kbd className="ml-1.5">{key}</Kbd>}<span className="block text-xs text-muted-foreground">{what}</span></span>
    </li>
  );
  const GRID = 'grid list-none grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 p-0 m-0';
  return <div className="flex flex-col gap-3">
    <strong className="text-sm font-semibold">Alati na planu</strong>
    <ul className={GRID}>
      {row('M3 2l9 5-4 1.2L6.5 13z', 'Izaberi i pomeri', 'klik na zid ili element, prevlačenje', 'V')}
      {row(I.wall, 'Crtaj zidove', 'klik za svaki ugao, Esc završava', 'W')}
      {row(I.undo, 'Poništi', 'vraća poslednju izmenu', 'Ctrl+Z')}
      {row('M2 2h12v12H2zM6 2v12M10 2v12M2 6h12M2 10h12', 'Mreža 50 mm', 'pomeranje u koracima od 5 cm; isključena = 1 mm')}
      {row('M3 2.5V13h10.5M3 9.5h3.5V13', 'Pravi uglovi', 'zidovi samo pod 0° i 90°')}
      {row('M2 10l6-3 6 3-6 3z', 'Donji elementi', 'prikaži ili sakrij; sakriveni = kote gornjih')}
      {row('M2 6l6-3 6 3-6 3zM2 10l6 3 6-3', 'Gornji elementi', 'prikaži ili sakrij na planu')}
      {row(I.leg, 'Legenda', 'šta znače boje i oznake')}
    </ul>
    <div className="h-px bg-border" />
    <ul className={GRID}>
      {row(I.more, 'Desni klik ili dug dodir', 'na zid, element ili prepreku: meni sa svim opcijama')}
      {row(I.cab, 'Izabrani element', 'iznad njega je traka sa akcijama')}
      {row(I.edit, 'Dvoklik na element', 'otvara ga u konfiguratoru: redovi, mere, fahovi')}
    </ul>
  </div>;
}

/** Dark icon button of the action bar: a button, or a link when `to` is given. */
function DkBtn({ tip, d, text, onClick, to, active, danger }: {
  tip: string; d: string; text?: string; onClick?: (ev: React.MouseEvent<HTMLButtonElement>) => void; to?: string; active?: boolean; danger?: boolean;
}) {
  const cls = cn('text-[#F3F1EC] hover:not-aria-pressed:bg-ink-2', text && 'w-auto pr-[9px] pl-[7px]', active && 'bg-ink-2', danger && 'text-[#FF9B85]');
  return <IconBtn tip={tip} light to={to} className={cls} onClick={onClick}><Ico d={d} />{text}</IconBtn>;
}

const HINGE_SHORT = { L: 'L', R: 'D', LR: '2', down: '↓', none: '–' } as const;

/** "D2 · Sudopera 800", "Zid A · 3200", obstacle name — the action bar label and menu title. */
function selTitle(p: Project, s: Selection | null, unit: Unit): string {
  if (!s) return '';
  if (s.kind === 'el') { const e = p.elements.find(x => x.id === s.id); return e ? `${e.label} · ${cap(kindName(e))} ${fmt(e.width, unit)}${ownName(e)}` : ''; }
  if (s.kind === 'wall') { const g = wallGeoms(p.room)[s.id]; return g ? `Zid ${s.id} · ${fmt(g.inner, unit)}` : ''; }
  return inspTitle(p, s);
}
function inspTitle(p: Project, s: Selection): string {
  if (s.kind === 'el') { const e = p.elements.find(x => x.id === s.id); return e ? `${e.label} · ${cap(kindName(e))}${ownName(e)}` : ''; }
  if (s.kind === 'wall') return `Zid ${s.id}`;
  if (s.kind === 'inst') { const i = p.room.installations.find(x => x.id === s.id); return i ? INSTALLATION_NAME[i.kind] : ''; }
  if (s.kind === 'opening') { const o = p.room.openings.find(x => x.id === s.id); return o?.kind === 'window' ? 'Prozor' : 'Vrata'; }
  const o = (p.room.obstacles ?? []).find(x => x.id === s.id);
  return o ? o.label || OBSTACLE_NAME[o.kind] : '';
}
function inspKind(p: Project, s: Selection): string {
  if (s.kind === 'el') { const e = p.elements.find(x => x.id === s.id); const l = e && layerOf(e); return `Izabrano · ${l === 'up' ? 'gornji element' : l === 'tall' ? 'visoki element' : 'donji element'}`; }
  return `Izabrano · ${s.kind === 'wall' ? 'zid' : s.kind === 'inst' ? 'instalacija' : s.kind === 'opening' ? 'otvor' : 'prepreka'}`;
}
/** Obstacles that can go up to the ceiling (chimney, column, duct, other). */
function toCeiling(p: Project, s: Selection): boolean {
  if (s.kind !== 'obs') return false;
  const o = (p.room.obstacles ?? []).find(x => x.id === s.id);
  return !!o && o.kind !== 'radiator';
}
function wallOf(p: Project, s: Selection): string | undefined {
  const list: { id: string; wallId?: string }[] = s.kind === 'opening' ? p.room.openings : s.kind === 'inst' ? p.room.installations : p.room.obstacles ?? [];
  return list.find(x => x.id === s.id)?.wallId;
}
/** Plan box of the selection (mm), for placing the action bar. */
function selBox(p: Project, s: Selection | null): { x0: number; y0: number; x1: number; y1: number } | null {
  if (!s) return null;
  const geoms = wallGeoms(p.room);
  if (s.kind === 'el') { const e = p.elements.find(x => x.id === s.id); return e ? elementBox(geoms, e) : null; }
  if (s.kind === 'wall') {
    const w = roomWalls(p.room).find(x => x.id === s.id), g = geoms[s.id];
    return w && g ? { x0: Math.min(w.a.x, w.b.x), x1: Math.max(w.a.x, w.b.x), y0: Math.min(w.a.y, w.b.y) - g.th / 2, y1: Math.max(w.a.y, w.b.y) + g.th / 2 } : null;
  }
  if (s.kind === 'obs') { const o = (p.room.obstacles ?? []).find(x => x.id === s.id); return o ? obstacleBox(geoms, o) : null; }
  const it = s.kind === 'inst' ? p.room.installations.find(x => x.id === s.id) : p.room.openings.find(x => x.id === s.id);
  const g = it && geoms[it.wallId];
  if (!it || !g) return null;
  const sd = sideOf(geoms, it);
  const pts = 'width' in it
    ? [wallPoint(g, it.offset, -g.th / 2, sd), wallPoint(g, it.offset + it.width, g.th / 2, sd)]
    : [wallPoint(g, it.offset, g.th / 2 + 90, sd)].flatMap(c => [{ x: c.x - 120, y: c.y - 120 }, { x: c.x + 120, y: c.y + 120 }]);
  return { x0: Math.min(...pts.map(q => q.x)), x1: Math.max(...pts.map(q => q.x)), y0: Math.min(...pts.map(q => q.y)), y1: Math.max(...pts.map(q => q.y)) };
}
/** Action bar above the selection (below it when it touches the top edge), in % of the plan box (design floatVals). */
function barPos(b: { x0: number; y0: number; x1: number; y1: number }, v: ViewBox): React.CSSProperties {
  const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
  const cx = clamp(((b.x0 + b.x1) / 2 - v.x) / v.w * 100, 14, 86);
  let top = (b.y0 - v.y) / v.h * 100;
  const bot = (b.y1 - v.y) / v.h * 100;
  let below = top < 11;
  if (below && bot > 88) { below = false; top = 11; }
  return { left: `${cx.toFixed(2)}%`, top: `${(below ? clamp(bot, 0, 90) : clamp(top, 9, 100)).toFixed(2)}%`, transform: `translate(-50%, ${below ? '10px' : 'calc(-100% - 10px)'})` };
}

const HINGE_NAME = { L: 'levo', R: 'desno', LR: '2 krila', down: 'nadole', none: 'bez vrata' } as const;

/** Help card over the plan (docs/UI_PRAVILA.md): sizes, layer, opening, installations behind, warnings. */
function hoverCard(p: Project, s: Selection, bad: Set<string>, unit: Unit): { title: string; lines: string[] } | null {
  const geoms = wallGeoms(p.room), f = (mm: number) => fmt(mm, unit);
  if (s.kind === 'el') {
    const e = p.elements.find(x => x.id === s.id);
    if (!e) return null;
    const layer = layerOf(e);
    const behind = p.room.installations.filter(i => i.wallId === e.wallId && sideOf(geoms, i) === sideOf(geoms, e) && i.offset >= e.offset && i.offset <= e.offset + e.width);
    return { title: `${e.label} · ${kindName(e)}${ownName(e)}`, lines: [
      `Širina ${f(e.width)} · dubina ${f(e.depth)} ${unit}`,
      `${layer === 'up' ? 'Gornji' : layer === 'tall' ? 'Visoki' : 'Donji'} element · otvaranje: ${HINGE_NAME[hingeOf(e)]}`,
      `Zid ${e.wallId}, ${f(e.offset)}–${f(e.offset + e.width)} od početka`,
      ...(behind.length ? [`Iza: ${behind.map(i => INSTALLATION_NAME[i.kind]).join(', ')}`] : []),
      ...(bad.has(e.id) ? ['Upozorenje: vidi Proveru desno'] : []),
      'Prevuci da pomeriš · klik za mere'] };
  }
  if (s.kind === 'wall') {
    const g = geoms[s.id];
    return g ? { title: `Zid ${s.id}`, lines: [`Unutrašnja dužina ${f(g.inner)} · debljina ${f(g.th)} ${unit}`,
      `Elemenata na zidu: ${p.elements.filter(e => e.wallId === s.id).length}`, 'Klik za izmenu dužine'] } : null;
  }
  if (s.kind === 'inst') {
    const i = p.room.installations.find(x => x.id === s.id);
    if (!i) return null;
    const c = installationCard(i, unit);
    return { ...c, lines: [...c.lines, 'Prevuci da pomeriš'] };
  }
  if (s.kind === 'opening') {
    const o = p.room.openings.find(x => x.id === s.id);
    return o ? { title: o.kind === 'window' ? 'Prozor' : 'Vrata', lines: [`Širina ${f(o.width)} · visina ${f(o.height)}${o.kind === 'window' ? ` · parapet ${f(o.sill)}` : ''} ${unit}`, 'Prevuci da pomeriš'] } : null;
  }
  const o = (p.room.obstacles ?? []).find(x => x.id === s.id);
  if (!o) return null;
  const c = obstacleCard(o, unit);
  return { ...c, lines: [...c.lines, 'Prevuci da pomeriš'] };
}

const LEGEND: [React.CSSProperties, string, string?][] = [
  [{ background: '#1F2B24' }, 'Zid (kota = unutrašnja mera)'],
  [{ background: '#EADBC4', border: '1.2px solid #1C1B19' }, 'Donji element'],
  [{ background: '#C9DAF2', border: '1.2px solid #1C1B19' }, 'Sudopera'],
  [{ background: '#3A3936', border: '1.2px solid #1C1B19' }, 'Rerna'],
  [{ background: '#D6BE98', border: '1.2px solid #1C1B19' }, 'Visoki element'],
  [{ background: 'rgba(46,107,78,0.10)', border: '1.5px dashed #2E6B4E' }, 'Gornji element (iznad donjih)'],
  [{ background: '#E0CCAD', border: '1.2px solid #1C1B19' }, 'Filer'],
  [{ background: '#F6D5D3', border: '2px solid #C0262D' }, 'Problem — vidi Proveru'],
  [{ borderTop: '1.5px solid #1C1B19', height: 0, transform: 'rotate(-35deg)' }, 'Otvoreno krilo, počinje od šarki'],
  [{ background: '#DCE7F7', border: '1.5px solid #1C1B19' }, 'Prozor u zidu'],
  [{ background: 'repeating-linear-gradient(45deg, #CFC8BB 0 4px, #EDE9E1 4px 8px)', border: '1.5px solid #1C1B19' }, 'Stub ili kanal'],
  [{ background: 'repeating-linear-gradient(135deg, #B8AFA0 0 4px, #E4DED2 4px 8px)', border: '1.5px solid #1C1B19' }, 'Dimnjak (uz zid)'],
  [{ background: '#F3F1EC', border: '1.5px dashed #1C1B19' }, 'Ostalo — prepreka sa nazivom'],
  [{ background: '#1E50C8', color: '#FFFFFF', borderRadius: '50%', width: 20, height: 20 }, 'Voda · O odvod · S struja · G gas', 'V'],
  [{ background: '#A15C00', color: '#FFFFFF', borderRadius: '50%', width: 20, height: 20 }, 'Trofazna 400 V (rerna, ploča)', 'T'],
];

// Realni plan (design Main "realLegend"): legend card entries and the strip at the bottom of the plan.
const SW = { width: 18, height: 12, borderRadius: 2 };
const SW_SM = { transform: 'scale(0.75)', transformOrigin: 'center' }; // the bottom strip's swatches, smaller (user 2026-12-02)
const REAL_STRIP: [React.CSSProperties | null, string][] = [
  [{ ...SW, background: '#B8874F', border: '1px solid #8A6034' }, 'VISOKI'], [{ ...SW, background: '#F5F1EA', border: '1px solid #D8CFC0' }, 'RADNA PLOČA'],
  [{ ...SW, background: '#9DA3A8', border: '1px solid #6F757A' }, 'SUDOPERA'], [{ ...SW, background: '#1C1D1F' }, 'PLOČA'],
  [{ width: 18, height: 0, borderTop: '1.5px dashed #7A5A3A' }, 'GORNJI'], [null, 'PROLAZ'],
];

function Legend({ real, onClose }: { real: boolean; onClose: () => void }) {
  return (
    <div data-pop="leg" className="absolute top-2 left-16 z-[31] flex max-h-[calc(100%-130px)] w-[280px] flex-col gap-2 overflow-y-auto rounded-md border bg-popover p-4 text-popover-foreground shadow-md">
      <div className="flex items-center justify-between"><h3 className="m-0 text-[14px]">Legenda plana</h3>
        <IconBtn tip="Zatvori" aria-label="Zatvori legendu" className="size-7" onClick={onClose}><Ico d="M4 4l8 8M12 4l-8 8" /></IconBtn></div>
      {(real ? REAL_LEGEND : LEGEND).map(([st, text, t]) => <div key={text} className="flex items-center gap-2.5 text-[13px] leading-[1.4]"><span className="box-border inline-flex h-[18px] w-[30px] flex-none items-center justify-center font-mono text-[10px] font-bold" style={st}>{t}</span><span>{text}</span></div>)}
    </div>
  );
}

/** Catalog card picture: the unit icon in a 3/4 view (UnitIcon.tsx, design unitIcon 2026-11-26). */
export const thumbOf = (l: Extract<LibItem, { type: 'el' }>): ThumbEl => ({ ...l.template, kind: l.kind, width: l.width, height: l.template?.height ?? (l.kind === 'tall' ? 2100 : 720), ...(l.hinge && { hinge: l.hinge }) });

/** Length field in the project unit; commits on Enter or blur (one undo step per edit). */
function WallPanel({ id, inner, thickness, unit, angle, heights, onLength, onThickness, onAngle, onHeight, onSplit }: {
  id: string; inner: number; thickness: number; unit: Unit; angle: number | null; heights: [number, number];
  onLength: (v: number) => void; onThickness: (v: number) => void; onAngle: (deg: number) => void; onSplit: () => void;
  onHeight: (k: 'heightStart' | 'heightEnd', v: number) => void;
}) {
  return (
    <div className={PANEL}>
      <LenField label={`Dužina (${unit})`} value={inner} unit={unit} onCommit={onLength} tip="editor.wallLength" primary />
      <LenField label={`Debljina (${unit})`} value={thickness} unit={unit} onCommit={onThickness} tip="editor.wallThickness" />
      {angle !== null && (
        <label className={FIELD}>Ugao na početku zida (°)
          <Input key={angle} type="text" className={FIELD_INPUT} inputMode="decimal" defaultValue={String(angle).replace('.', ',')}
            onBlur={e => { const v = Number(e.target.value.replace(',', '.')); if (v >= 30 && v <= 180 && v !== angle) onAngle(v); }}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        </label>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <LenField label={`Visina početak (${unit})`} value={heights[0]} unit={unit} onCommit={v => onHeight('heightStart', v)} />
        <LenField label={`Visina kraj (${unit})`} value={heights[1]} unit={unit} onCommit={v => onHeight('heightEnd', v)} />
      </div>
      {heights[0] !== heights[1] && <p className={NOTE}>Kosina (potkrovlje): plafon ide pravo od {fmt(heights[0], unit)} do {fmt(heights[1], unit)}. Elementi koji ne staju ispod kosine dobijaju upozorenje.</p>}
      <p className={NOTE}>Promena dužine pomera susedni zid paralelno — uglovi ostaju pravi. Ugao (90 = prav) okreće ovaj zid oko početka. Ugao zida se pomera prevlačenjem kružića.</p>
      <Button variant="outline" size="none" className={LINE} onClick={onSplit} disabled={inner < 300}>Podeli zid na pola</Button>
      <Button asChild variant="outline" size="none" className={cn(LINE, 'gap-2 border-foreground font-semibold')}><Link to={zidLink(useContext(Customer), id)}>Pogled na zid i instalacije<span aria-hidden="true">→</span></Link></Button>
    </div>
  );
}

const WIDTH_CHIPS = [300, 400, 450, 500, 600, 800, 900, 1000], FILLER_CHIPS = [50, 100, 150, 200];
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

// Kind buttons in the element panel (design/screens/Main.html FAM): lower units can switch kind; wall and tall only show their own.

const OPEN_SHORT: Record<OpeningKind, string> = { bar: 'Šipka', knob: 'Dugme', profile: 'Profil', push: 'Pritisak' };
const OPEN_NAME: [OpeningKind, string][] = [['bar', 'Ručka – šipka'], ['knob', 'Ručka – dugme'], ['profile', 'Profil na vrhu fronte'], ['push', 'Na pritisak (bez ručke)']];
const hasFronts = (el: Element) => el.kind !== 'filler' && !(el.front?.length && el.front.every(r => r.type === 'open'));

function ElementPanel({ el, unit, inner, fit, toCeiling, installations, types, projectOpening, onChange, onType }: {
  el: Element; unit: Unit; inner: number; fit: Partial<Element> | null; toCeiling: number | null; installations: Installation[]; types: Extract<LibItem, { type: 'el' }>[]; projectOpening?: OpeningKind;
  onChange: (p: Partial<Element>) => void; onType: (item: Extract<LibItem, { type: 'el' }>) => void;
}) {
  const layer = layerOf(el);
  const project = useProject(s => s.project)!;
  const setWidth = (w: number) => onChange({ width: Math.max(50, Math.min(1200, w)) });
  return (
    <div className={PANEL}>
      <div className="grid grid-cols-2 gap-2.5 max-[520px]:grid-cols-1">
        <LenField label={`Širina (${unit})`} value={el.width} unit={unit} onCommit={setWidth} tip="editor.width" primary />
        <LenField label="Od početka zida" value={el.offset} unit={unit} onCommit={v => onChange({ offset: Math.max(0, Math.min(inner - el.width, v)) })} tip="editor.offset" />
        {/* wall units: depth and height from the floor here too — a unit stacked on another may stand out in front (user 2026-12-01) */}
        {layer === 'up' && <>
          <LenField label={`Dubina (${unit})`} value={el.depth} unit={unit} onCommit={v => onChange({ depth: Math.max(100, Math.min(900, v)) })} />
          {!el.on && <LenField label="Od poda (donja ivica)" value={el.elevation} unit={unit} onCommit={v => onChange({ elevation: Math.max(0, v) })} />}
        </>}
      </div>
      {fit?.height && (
        <div className={cn(ALERT, 'flex flex-col items-start gap-2')} role="status">Ne staje ispod kosine / plafona.
          <Button size="sm" onClick={() => onChange(fit)}>Smanji visinu na {fmt(fit.height, unit)}</Button>
        </div>
      )}
      {!fit?.height && toCeiling !== null && toCeiling > el.height && (
        // Room up to the ceiling / slope (user 2026-11-22): how tall the unit can be, one click to take it there.
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-background px-3 py-2 text-[13px]" role="status">
          <span>Do plafona: visina do <strong className="font-mono">{fmt(toCeiling, unit)} {unit}</strong> (sada {fmt(el.height, unit)})</span>
          <Button variant="outline" size="sm" onClick={() => onChange({ height: toCeiling })}>Podigni do plafona</Button>
        </div>
      )}
      {isL(el) ? <div className="flex justify-center"><LIcon size={110} /></div> : <FrontThumb el={el} opening={el.opening?.kind ?? projectOpening} big />}
      <label className={FIELD}><span className="inline-flex items-center">Vrsta<Tip k="editor.kind" align="right" /></span>
        <Choice label="Vrsta" className={SEL} value={types.some(t => t.key === el.catalogKey) ? el.catalogKey! : NONE} onChange={k => { const t = types.find(x => x.key === k); if (t) onType(t); }}
          options={[...(types.some(t => t.key === el.catalogKey) ? [] : [[NONE, `${kindName(el)} (postojeći)`] as const]),
            ...types.filter(t => (t.kind === 'wall' ? 'up' : t.kind === 'tall' ? 'tall' : 'low') === layer).map(t => [t.key, `${t.name}${t.group === 'Moji šabloni' ? ' (šablon)' : ''}`] as const)]} />
      </label>
      {hasFronts(el) && (
        <label className={FIELD}><span className="inline-flex items-center">Ručke i otvaranje<Tip k="editor.elOpening" align="right" /></span>
          <Choice label="Ručke i otvaranje" className={SEL} value={el.opening?.kind ?? NONE}
            onChange={v => { const k = v === NONE ? '' : v as OpeningKind; onChange({ opening: k && k !== projectOpening ? { ...(el.opening ?? {}), kind: k } : undefined }); }}
            options={[[NONE, `Kao projekat (${projectOpening ? OPEN_SHORT[projectOpening] : 'ručka 128'})`], ...OPEN_NAME.filter(([k]) => openingUsable(useWorkshop.getState().openingOff, k, el.opening?.kind))]} />
        </label>
      )}
      {hasFronts(el) && <FrontDecorField project={project} el={el} onChange={onChange} className={SEL} />}
      <SegmentedControl label="Brzi izbor širine" variant="outline" size="sm" spacing={1} className="flex-wrap"
        itemClass="font-mono font-normal" value={el.width} onChange={setWidth}
        options={(el.kind === 'filler' ? FILLER_CHIPS : WIDTH_CHIPS).map(w => [w, fmt(w, unit)] as const)} />
      <HingeField el={el} onChange={onChange} />
      <div className={NOTE}>{el.on && `Stoji na ${el.on} (od njegovog vrha do plafona) · `}Dubina {fmt(el.depth, unit)} · Zid {el.wallId} · {fmt(el.offset, unit)}–{fmt(el.offset + el.width, unit)} od početka zida</div>
      {installations.map(i => (
        <div key={i.id} className="flex items-center gap-2 text-[13px]"><span className="size-3 flex-none rounded-full" style={{ background: INSTALLATION_MARK[i.kind][1] }} />{INSTALLATION_NAME[i.kind]} iza elementa · h {fmt(i.height, unit)}</div>
      ))}
      <NameField el={el} onChange={onChange} />
      {!useContext(Customer) && <Button asChild><Link to={`/element/${el.id}`} className="no-underline hover:text-primary-foreground">Konstrukcija i krojna lista</Link></Button>}
    </div>
  );
}

function ItemPanel({ kind, item, unit, roomHeight, doorSide = 1, onChange }: {
  kind: 'obs' | 'opening' | 'inst'; item: Obstacle | Opening | Installation; unit: Unit; roomHeight: number; doorSide?: 1 | -1;
  onChange: (p: Record<string, unknown>) => void;
}) {
  const obs = kind === 'obs' ? (item as Obstacle) : null;
  const free = obs !== null && obs.x !== undefined;
  const title = kind === 'inst' ? INSTALLATION_NAME[(item as Installation).kind]
    : kind === 'opening' ? ((item as Opening).kind === 'window' ? 'Prozor' : 'Vrata')
    : obs!.label || OBSTACLE_NAME[obs!.kind];
  const onWall = 'wallId' in item && item.wallId !== undefined;
  // design/screens/Main.html: one height field per kind (window = sill, installation / chimney / other = height from floor).
  const isWindow = kind === 'opening' && (item as Opening).kind === 'window';
  const fromFloor = kind === 'inst' || obs?.kind === 'chimney' || obs?.kind === 'other';
  const h = isWindow ? { label: 'Parapet', key: 'sill', v: (item as Opening).sill }
    : { label: fromFloor ? 'Visina od poda' : 'Visina', key: 'height', v: (item as Opening | Obstacle | Installation).height };
  return (
    <div className={PANEL}>
      {onWall && <LenField label={`Od početka zida (${unit})`} value={(item as { offset?: number }).offset ?? 0} unit={unit} onCommit={v => onChange({ offset: Math.max(0, v) })} primary />}
      {'width' in item && <LenField label={`Širina (${unit})`} value={item.width} unit={unit} onCommit={v => onChange({ width: Math.max(50, Math.min(4000, v)) })} />}
      {obs && (free || obs.kind === 'chimney' || obs.kind === 'radiator') &&
        <LenField label={`Dubina (${unit})`} value={obs.depth} unit={unit} onCommit={v => onChange({ depth: Math.max(20, Math.min(3000, v)) })} />}
      {obs?.kind === 'other' && (
        <label className={FIELD}>Naziv
          <Input type="text" className={FIELD_INPUT} defaultValue={obs.label ?? 'Ostalo'} onBlur={e => onChange({ label: e.target.value.trim() || undefined })}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        </label>
      )}
      {obs && (free || obs.kind === 'chimney') && <Button variant="outline" size="none" className={LINE} onClick={() => onChange({ height: roomHeight })}>Do plafona ({roomHeight})</Button>}
      <LenField label={`${h.label} (${unit})`} value={h.v} unit={unit} placeholder="do plafona" onCommit={v => onChange({ [h.key]: v || undefined })} />
      {kind === 'opening' && !isWindow && <>
        {/* Room door (docs/EDITOR_2D.md): hinge side seen from the room, and the swing direction. */}
        <div role="group" aria-label="Šarke vrata" className={GROUP}><span className={GROUP_L}>Šarke (gledano iz prostorije)</span>
          <SegmentedControl className="flex flex-wrap gap-1" itemClass={KIND_BTN} options={[['L', 'Levo'], ['R', 'Desno']] as const} value={(item as Opening).hinge ?? (doorSide > 0 ? 'L' : 'R')} onChange={v => onChange({ hinge: v })} />
        </div>
        <div role="group" aria-label="Otvaranje vrata" className={GROUP}><span className={GROUP_L}>Otvara se</span>
          <SegmentedControl className="flex flex-wrap gap-1" itemClass={KIND_BTN} options={[['into-room', 'U prostoriju'], ['out', 'Napolje']] as const} value={(item as Opening).swing ?? 'into-room'} onChange={v => onChange({ swing: v })} />
        </div>
      </>}
    </div>
  );
}

const UL_STEP = {
  cal: ['Klikni prvu tačku poznate mere na podlozi (npr. kraj zida).', 'Klikni drugu tačku iste mere.'],
  move: ['Klikni tačku na podlozi (npr. ugao zida).', 'Klikni gde ta tačka treba da bude na planu.'],
};

function UnderlayBar({ unit, tool, setTool, opacity, onOpacity, onRemove, onLength }: {
  unit: Project['unit']; tool: { kind: 'cal' | 'move'; pts: Point[] } | null; setTool: (t: { kind: 'cal' | 'move'; pts: Point[] } | null) => void;
  opacity: number; onOpacity: (o: number) => void; onRemove: () => void; onLength: (mm: number) => void;
}) {
  return (
    <div className="absolute top-[60px] left-16 z-[31] flex max-w-[calc(100%-72px)] flex-wrap items-center gap-2 rounded-lg border border-solid border-border bg-white px-2.5 py-1.5 text-[13px] shadow-[0_2px_8px_rgba(28,27,25,0.08)]" role="group" aria-label="Podloga">
      <strong>Podloga</strong>
      {tool ? <>
        {tool.pts.length < 2 ? <span>{UL_STEP[tool.kind][tool.pts.length]}</span>
          : <LenField label={`Stvarna mera (${unit})`} value={undefined} unit={unit} onCommit={mm => mm > 0 && onLength(mm)} primary className="flex-row items-center gap-1.5" inputClass="w-[90px]" />}
        <Button variant="outline" size="none" className={UL_BTN} onClick={() => setTool(null)}>Otkaži</Button>
      </> : <>
        <Button variant="outline" size="none" className={UL_BTN} onClick={() => setTool({ kind: 'cal', pts: [] })}>Kalibriši merom</Button>
        <Button variant="outline" size="none" className={UL_BTN} onClick={() => setTool({ kind: 'move', pts: [] })}>Pomeri podlogu</Button>
        <label className="flex items-center gap-1.5">Providnost <Slider aria-label="Providnost podloge" min={0.1} max={1} step={0.1} value={[opacity]} onValueChange={([v]) => onOpacity(v)} /></label>
        <Button variant="outline" size="none" className={UL_BTN} onClick={onRemove}>Ukloni</Button>
      </>}
    </div>
  );
}

