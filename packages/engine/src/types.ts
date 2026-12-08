// Types from docs/DATA_MODEL.md. All dimensions are integer mm.
export type Mm = number;
export type Unit = 'mm' | 'cm';

export interface Project {
  id: string; name: string; customer?: string; organizationId?: string;
  /** Person or company the kitchen is made for (Projekti shows the customer as the title); missing = guessed from the name. */
  customerKind?: 'person' | 'company';
  unit: Unit;
  presetId: 'en1116' | 'iso3055' | 'workshop' | 'none';
  room: Room;
  elements: Element[];
  rules: ConstructionRules;
  materials: Record<string, Material>;
  /** Plinth from board: one piece per run of units (default) or one under every unit (docs/KONSTRUKCIJA.md "Sokla"). */
  plinth?: 'run' | 'unit';
  opening?: OpeningSpec;              // handles for the whole project (docs/OTVARANJE.md); missing = plain 128 mm handle as before
  /** Realistic 3D look for the customer (docs/3D.md "Izgled za kupca"); fronts are the elements' front material. Names from the palettes. */
  look?: {
    worktop?: string; wall?: string; floor?: string; applianceFinish?: 'inox' | 'black' | 'white'; light?: 'day' | 'night';
    /** decors added with "Više dekora" (user 2026-11-26: they stay as swatches next to "+"): front = decor codes, top = worktop keys, newest first */
    decors?: { front?: string[]; top?: string[] };
    /** Izgled za kupca → Fronte (user 2026-12-02): one decor for all fronts, or a combination per group (donji / gornji / visoki).
     *  Only the picker's mode: the decor itself is each element's `materials.front`. */
    frontMode?: 'one' | 'combo';
    /** Izgled za kupca → Korpus (user 2026-12-03): one board for all, or per group. Only the picker's mode: the board is each element's `materials.carcass`. */
    carcassMode?: 'one' | 'combo';
  };
  /** What the user marked on the way (docs/TOK_PROJEKTA.md); everything else of the step status is computed from the data. */
  marks?: ProjectMarks;
  /** The customer guide's answers (apps/web CustomerStart), so "Prostor" reopens it filled in; opaque to the engine. */
  guide?: Record<string, unknown>;
  /** Fitter's choice per uneven-wall warning (wallFit `key` → solution); missing = the suggestion. */
  fit?: Record<string, FitSolution>;
  /** Parts added by hand in the project cut list (user 2026-12-02), e.g. a spare shelf or a panel; cut, priced and exported like the rest. */
  extraParts?: ExtraPart[];
  /** Walls whose worktop also goes up the wall, worktop to the wall units (user 2026-12-02); ordered and priced as worktop pieces (totals wallPanels). */
  worktopOnWall?: string[];
  /** Krojna lista → Podešavanje izvoza (user 2026-12-04): what goes into the saw-shop files; missing = EXPORT_DEFAULT. */
  exportSettings?: ExportSettings;
}

/** Sections of the order package, boards (material ids) left out of parts / CSV / edging / labels, part-table columns hidden in PDF and Excel. */
/** `byElement` (user 2026-12-08): part lines per element (the same part of two units stays two lines), in element order; default merged per board. */
export interface ExportSettings { parts: boolean; edge: boolean; tops: boolean; hw: boolean; labels: boolean; skipBoards: string[]; hideCols: string[]; byElement?: boolean }

/** A cut-list line added by hand: no element, edges are band thicknesses (0 = none) like Part.edges. */
export interface ExtraPart { name: string; materialId: string; qty: number; length: Mm; width: Mm; edges: { L1: number; L2: number; W1: number; W2: number }; note?: string }
export type FitSolution = 'silikon' | 'lajsna' | 'maska' | 'skrojiti' | 'proveri' | 'nista';
export interface ProjectMarks {
  noInstallations?: boolean;      // Prostor: "nema instalacija"
  drawingsSeen?: ('front' | 'top')[]; drawingsReviewed?: boolean;   // Nacrti: views opened + "Pregledano"
  cutListChecked?: boolean; cutListSent?: boolean;                   // Krojna lista: opened without errors, sent / exported
  priced?: boolean; offerSent?: boolean; offerAccepted?: boolean;    // Ponuda
}

export interface Room {
  height: Mm; walls: Wall[]; openings: Opening[]; installations: Installation[]; obstacles?: Obstacle[];
  /** Floor level along a wall: height at the wall's start and end, > 0 = higher (docs/NERAVNI_ZIDOVI.md). */
  floor?: { wallId: string; start: Mm; end: Mm }[];
}
/**
 * Fixed block units must avoid. Either on a wall (`wallId` + `offset`, sticks out `depth` from the face)
 * or free in the room (`x`, `y` = top-left corner in plan coordinates). Rectangle in plan.
 */
export interface Obstacle {
  id: string;
  kind: 'chimney' | 'column' | 'duct' | 'radiator' | 'other';
  wallId?: string; offset?: Mm; side?: 1 | -1;
  x?: number; y?: number;
  width: Mm;       // along the wall (or x size when free)
  depth: Mm;       // out of the wall (or y size when free)
  elevation?: Mm;  // bottom from the floor, default 0
  height?: Mm;     // default: up to the ceiling
  label?: string;  // free name for 'other' (e.g. bojler)
}
export interface Point { x: number; y: number }
/**
 * `length` is the inner length. `a`/`b` = wall axis in plan coordinates (2D editor); derived for A/B/C rooms when missing.
 * `heightStart` / `heightEnd`: wall height at the inner start / end, for a sloped ceiling (attic); missing = room height.
 * `island`: not a wall but the base line of a kitchen island (thickness 0): units stand on it, nothing is drawn or built for it.
 */
export interface Wall {
  id: string; length: Mm; thickness: Mm; angleToPrev: number; a?: Point; b?: Point; heightStart?: Mm; heightEnd?: Mm; island?: boolean;
  /** Measured face (docs/NERAVNI_ZIDOVI.md): deviation from the straight wall at `at` along the inner face, > 0 = into the
   *  room (0.1 mm allowed: measured values); missing = straight. */
  profile?: { at: Mm; dev: number }[];
  /** Top of the wall vs its bottom at room height, > 0 = leans into the room. */
  plumb?: Mm;
}
export interface Opening { id: string; wallId: string; kind: 'window' | 'door'; offset: Mm; width: Mm; height: Mm; sill: Mm; side?: 1 | -1; swing?: 'into-room' | 'out'; hinge?: 'L' | 'R' }
export interface Installation {
  id: string; wallId: string;
  kind: 'water' | 'drain' | 'power' | 'power400' | 'gas';
  offset: Mm; height: Mm; diameter?: Mm;
  side?: 1 | -1;
}

export type ElementKind = 'base' | 'sink' | 'drawer' | 'oven' | 'corner-blind' | 'corner-l' | 'appliance-front' | 'filler' | 'wall' | 'tall';

export interface Element {
  id: string; label: string; kind: ElementKind;
  /** When the user confirmed this element's construction (step Elementi); cleared when the element changes. */
  confirmedAt?: string;
  wallId: string; offset: Mm;
  width: Mm; height: Mm; depth: Mm;
  legs?: Mm;
  elevation?: Mm;
  /** Wall unit stacked on another wall unit ("element iznad", edit.ts stackAbove): its id. The engine keeps it on that unit's top,
   *  within its width and following it along the wall (followStacks); unset when it is moved off or the unit is gone. */
  on?: string;
  shelves?: number;
  doors?: 0 | 1 | 2;
  drawerFronts?: Mm[];
  blindWidth?: Mm;
  /** Ugaoni L (`corner-l`, docs/KONSTRUKCIJA.md „Ugaoni L element“): `width` = arm A along `wallId` from the corner, `armB` = arm B
   *  along the other wall of that corner (default 900); `sideDoor` = the arm whose door is hinged to the side (170°), default 'A'. */
  armB?: Mm;
  sideDoor?: 'A' | 'B';
  /** The user's own name, shown after the label and kind ("D2 · Sudopera · Kod prozora"). */
  name?: string;
  note?: string;
  side?: 1 | -1;                      // wall side (2D editor); default = side facing the room
  hinge?: Hinge;                      // door opening seen from the front (docs/NACRTI_I_IZVOZ.md); default per kind, see hingeOf
  materials: { carcass: string; front: string; back?: string; drawerBottom?: string };
  /** The front decor was picked for this element alone (◆ sopstveni dekor): a group pick in Izgled za kupca leaves it. */
  ownFront?: true;
  overrides?: PartOverride[];
  catalogKey?: string;                // fixtures/katalog.json item it came from
  /** A hob on the worktop over this unit when the oven is not under it (oven in a tall unit, or no oven): cut-out, 3D hob. */
  hob?: boolean;
  /** Front rows top → bottom (docs/KATALOG.md). When set it replaces doors / drawerFronts for the fronts. */
  front?: FrontRow[];
  interior?: { shelves: number; innerDrawers: number };
  opening?: OpeningSpec;              // missing = Project.opening
}

export type OpeningKind = 'bar' | 'knob' | 'profile' | 'push';
export interface OpeningSpec { kind: OpeningKind; spacing?: 96 | 128 | 160 | 192 | 320; color?: 'inox' | 'black' | 'brass' | 'gold' | 'front'; profileHeight?: Mm }
export type FrontRowType = 'door' | 'door2' | 'drawer' | 'app' | 'glass' | 'open' | 'lift' | 'hood' | 'panel' | 'doorBlind';
/** `height` is the row's share of the carcass height; null rows split what is left. */
export interface FrontRow { type: FrontRowType; height: Mm | null; appliance?: string; blindWidth?: Mm; mechanism?: string }

/** Door hinge side seen from the front: left, right, two leaves, appliance front opening down, no doors. */
export type Hinge = 'L' | 'R' | 'LR' | 'down' | 'none';

/**
 * Manual change of one part line (user 2026-11-26: change how many pieces a line has, or delete the line; e.g. a door already
 * on hand from an earlier job).
 * `pos`: the line's number in its element ("5", or "D4-5" — only the number after the last "-" counts, so a relabelled unit keeps
 * it); `name` guards it (ignored when the line at that number is now a different part). `qty` = the pieces of the line now
 * (0 = line deleted, more than the rule gives is allowed, max 99), `Part.planned` keeps the count the rules gave; `note` replaces
 * the line's note. shortcut: length / width are not applied yet.
 */
export interface PartOverride { pos: string; name?: string; length?: Mm; width?: Mm; qty?: number; note?: string }

export interface ConstructionRules {
  carcassThickness: Mm;
  backMode: 'nailed' | 'groove' | 'inset18';
  backReduction: Mm;
  frontGap: Mm;
  bottomMode: 'between' | 'under';
  joint: 'dowel+confirmat' | 'minifix' | 'confirmat' | 'screw'; // screw = holšraf (holes.ts)
  carcassEdge: EdgeSpec;
  frontEdge: EdgeSpec;
  deductEdgeFromCutMinThickness: Mm;
  wasteFactor: number;
  sheetRounding?: 'sheet' | 'half' | 'm2'; // sheets to buy: whole (default), halves, or exact (price per m²)
  edgeExtra: number;
  followGrain: boolean;                 // grain materials: length = grain direction; otherwise length = longer side
  backCutout: { margin: Mm; round: Mm; minWidth: Mm; minHeight: Mm; edgeClearance: Mm };
  staplePitch: Mm;                      // nailed back: floor(perimeter / pitch) staples
  drawerSlide?: string;                 // slide id from SLIDES (engine/slides.ts); default GTV Modern slide 3D
  screw?: Partial<ScrewSpec>;           // holšraf; default 4 × 50, head Ø 18 sunk (holes.ts DEFAULT_SCREW)
  drawerDepthReserve?: Mm;              // carcass depth left behind the slide; default 60 (560 → 500)
}

/** Holšraf joint: screw Ø d × length, head Ø (countersink), through hole Ø, pilot Ø, first hole from the edge, max pitch. */
export interface ScrewSpec { d: Mm; length: Mm; head: Mm; through: Mm; pilot: Mm; edge: Mm; pitch: Mm }

export interface EdgeSpec { material: string; thickness: number }
export interface Material { id: string; name: string; thickness: Mm; kind: 'chipboard' | 'mdf' | 'hdf' | 'worktop'; sheet?: { l: Mm; w: Mm }; grain: boolean }

export interface Part {
  elementId: string; pos: string;
  name: string; materialId: string;
  qty: number; length: Mm; width: Mm;
  edges: { L1: number; L2: number; W1: number; W2: number };
  cutLength: Mm; cutWidth: Mm;
  note?: string;
  /** L piece (Ugaoni L bottom / shelf): the rectangle length × width less a corner cutout a (along length) × b; the two cutout edges
   *  carry the carcass band (edges L1…W2 stay 0). */
  lCut?: { a: Mm; b: Mm };
  /** set when the count was changed by hand (Element.overrides): the count the rules gave; qty is what is cut and priced */
  planned?: number;
}

export interface HardwareLine { sku: string; name: string; qty: number; unit: 'kom' | 'kpl' | 'par' | 'm'; elementIds: string[] }
