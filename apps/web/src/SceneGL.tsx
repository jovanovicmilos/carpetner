// Orbit 3D scene (R3F) built from engine `sceneBoxes`.
// Technical (default): one box per carcass, plan colours, edges — the same boxes the GLB/OBJ export writes.
// Realistic (`real`, branch realistic-3d): detailed boards, handles, sink / hob (sceneBoxes detail), PBR materials with
// procedural wood, environment light, soft shadows, ambient occlusion. In both views walls facing the camera are hidden (doll house).
// Textures: the material's look (Admin → Biblioteka → Materijali, materialLooks.ts) when it has a file, else a generated wood /
// flat colour. Light (2026-11-30): studio HDRI + sun, Neutral tone mapping (keeps decor colours true), soft shadows, edges
// rounded 1.5 mm, wood relief from its picture (bump), worktop clear coat, LED bloom at night.
// shortcut: no separate normal / roughness maps (the colour picture doubles as the bump).
import { ContactShadows, Edges, Environment, Html, OrbitControls, SoftShadows } from '@react-three/drei';
import { Canvas, invalidate, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Bloom, EffectComposer, N8AO } from '@react-three/postprocessing';
import { applianceSpots, ceilingOver, interiorSide, MAT_COLORS, sceneBoxes, verticalRange, sideOf, wallGeoms, wallPoint, worktops, type Box3, type Mat3, type Project, type Worktop } from 'engine';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { applianceObject, disposeObject } from './appliances3d';
import { fmt, installationCard, INSTALLATION_MARK, KIND_NAME, ownName } from './labels';
import { materialColor, realPalette, type FloorSpec, type Palette } from './look';
import { lookOf, ROUGHNESS, textureUrl, useLooks } from './materialLooks';
import { useWorkshopCatalog } from './catalogData';
import { useWorkshop } from './workshop';

export type Cam = 'front' | 'top' | 'iso';
type Layers = { walls: boolean; carcass: boolean; fronts: boolean; tops: boolean };
const LAYER: Record<Mat3, keyof Layers> = {
  zid: 'walls', pod: 'walls', staklo: 'walls', korpus: 'carcass', sokla: 'carcass', fronta: 'fronts', aparat: 'fronts', rerna: 'fronts', radna: 'tops', rucka: 'fronts', vodilica: 'carcass', prepreka: 'walls',
};
// Quads of a box by corner index (along·4 + out·2 + up).
const QUADS = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];

/** Box → geometry in meters (plan x, y, z up → three x, z, y), with per-face UVs in meters, u along the longer edge (grain). */
function geometry(b: Box3, sills: number[] = [], cutColour = WALL_CUT) {
  const v = b.corners.map(([x, y, z]) => new THREE.Vector3(x / 1000, z / 1000, y / 1000));
  const mid = v.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(v.length);
  const pos: number[] = [], uv: number[] = [];
  for (const [a, c, d, e] of QUADS) {
    const e1 = v[c].clone().sub(v[a]).length(), e2 = v[e].clone().sub(v[a]).length(), swap = e2 > e1;
    const q = [[0, 0], [e1, 0], [e1, e2], [0, e2]].map(([s, t]) => (swap ? [t, s] : [s, t]));
    // The plan → three axis swap mirrors some boxes: wind every face so it faces away from the box centre, otherwise the
    // front-side materials show the inside of the box (walls looked hollow, their tops missing).
    const n = v[c].clone().sub(v[a]).cross(v[d].clone().sub(v[a]));
    const out = n.dot(v[a].clone().add(v[d]).multiplyScalar(0.5).sub(mid)) >= 0;
    for (const i of out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { const p = v[[a, c, d, e][i]]; pos.push(p.x, p.y, p.z); uv.push(...q[i]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  // Walls: the top (cut) faces dark like a section, so a wall reads as solid with its thickness. Not the piece under a
  // window: its top is the sill, not a cut.
  if (b.mat === 'zid') {
    const n = g.getAttribute('normal'), top = Math.max(...b.corners.map(c => c[2])), cut = !sills.some(s => Math.abs(s - top) < 1);
    const col: number[] = [];
    for (let i = 0; i < n.count; i++) col.push(...(cut && n.getY(i) > 0.5 ? cutColour : [1, 1, 1]));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
  return g;
}
const WALL_CUT = new THREE.Color('#5A5650').toArray() as [number, number, number]; // linear already (colour management)
/** Realistic view: the cut is light, like a presentation model (user's example picture, 2026-11-30). */
const WALL_CUT_REAL = new THREE.Color('#ECE9E3').toArray() as [number, number, number];

/**
 * Realistic view: the room stands on a slab of its floor, 30 cm wider than the walls and 10 cm thick, like a presentation
 * model; under the engine's floor (top at -20 mm).
 */
function slabGeometry(walls: THREE.BufferGeometry[]) {
  const bb = new THREE.Box3();
  for (const g of walls) { g.computeBoundingBox(); bb.union(g.boundingBox!); }
  if (bb.isEmpty()) return null;
  const m = 0.3, w = bb.max.x - bb.min.x + 2 * m, d = bb.max.z - bb.min.z + 2 * m;
  const g = new RoundedBoxGeometry(w, 0.1, d, 2, 0.004);
  const uv = g.getAttribute('uv'), pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) + w / 2, pos.getZ(i) + d / 2); // meters, as the floor
  g.translate((bb.min.x + bb.max.x) / 2, -0.07, (bb.min.z + bb.max.z) / 2);
  return g;
}

/**
 * Realistic view: a board as a box with its edges rounded by 1.5 mm, so they catch the light like a real edge band (sharp
 * boxes look like plastic). Only right-angled boxes; the room shell, glass and very thin parts keep `geometry`. UVs as
 * there: meters, u along the longer edge of each face (grain).
 */
const BEVEL = 0.0015;
function rounded(b: Box3): THREE.BufferGeometry | null {
  if (b.mat === 'zid' || b.mat === 'pod' || b.mat === 'staklo' || b.mat === 'prepreka') return null;
  const v = b.corners.map(([x, y, z]) => new THREE.Vector3(x / 1000, z / 1000, y / 1000));
  const o = v[0], e = [v[4].clone().sub(o), v[2].clone().sub(o), v[1].clone().sub(o)]; // corner index = along·4 + out·2 + up
  for (let i = 0; i < 8; i++) {
    const p = o.clone().addScaledVector(e[0], (i >> 2) & 1).addScaledVector(e[1], (i >> 1) & 1).addScaledVector(e[2], i & 1);
    if (p.distanceTo(v[i]) > 0.0005) return null; // not a parallelepiped
  }
  const L = e.map(x => x.length()), u = e.map(x => x.clone().normalize());
  if (Math.min(...L) < 0.004 || Math.abs(u[0].dot(u[1])) > 0.01 || Math.abs(u[0].dot(u[2])) > 0.01 || Math.abs(u[1].dot(u[2])) > 0.01) return null;
  const g = new RoundedBoxGeometry(L[0], L[1], L[2], 2, Math.min(BEVEL, Math.min(...L) / 2 - 0.0005));
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)], n = [nor.getX(i), nor.getY(i), nor.getZ(i)].map(Math.abs);
    const axis = n.indexOf(Math.max(...n)), [k1, k2] = [0, 1, 2].filter(k => k !== axis);
    const s1 = p[k1] + L[k1] / 2, s2 = p[k2] + L[k2] / 2;
    if (L[k2] > L[k1]) uv.setXY(i, s2, s1); else uv.setXY(i, s1, s2);
  }
  // The plan → three axis swap can mirror a box: keep the basis right-handed (the box is symmetric about its centre).
  if (u[0].clone().cross(u[1]).dot(u[2]) < 0) u[2].negate();
  const centre = o.clone().addScaledVector(e[0], 0.5).addScaledVector(e[1], 0.5).addScaledVector(e[2], 0.5);
  g.applyMatrix4(new THREE.Matrix4().makeBasis(u[0], u[1], u[2]).setPosition(centre));
  return g;
}

/** Procedural wood (stripes with noise) or floor planks; `size` = meters one texture covers. */
function woodTexture(base: string, dark: string, planks = false) {
  const c = Object.assign(document.createElement('canvas'), { width: 512, height: 512 }), x = c.getContext('2d')!;
  x.fillStyle = base; x.fillRect(0, 0, 512, 512);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // Soft wide streaks plus a few fine lines: grain without stripes.
  for (let i = 0; i < 40; i++) { x.globalAlpha = 0.04 + rnd() * 0.06; x.fillStyle = rnd() > 0.5 ? dark : '#FFFFFF'; x.fillRect(0, rnd() * 512, 512, 6 + rnd() * 26); }
  for (let i = 0; i < 70; i++) { x.globalAlpha = 0.05 + rnd() * 0.08; x.fillStyle = dark; x.fillRect(0, rnd() * 512, 512, 0.7); }
  x.globalAlpha = 1;
  if (planks) {
    x.fillStyle = dark; x.globalAlpha = 0.5;
    for (let i = 0; i < 4; i++) { x.fillRect(0, i * 128, 512, 1.5); x.fillRect((i * 197 + 60) % 512, i * 128, 1.5, 128); }
    x.globalAlpha = 1;
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
/**
 * Floor from its spec (look.ts FLOOR_SPECS): boards in rows, herringbone or tiles with grout, each board / tile a little
 * lighter or darker. One texture covers 1.2 m (every board and tile size divides it), the floor's UVs are meters.
 */
function floorTexture(f: FloorSpec) {
  const S = 1024, P = 1200, k = S / P;
  const c = Object.assign(document.createElement('canvas'), { width: S, height: S }), x = c.getContext('2d')!;
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  x.fillStyle = f.color; x.fillRect(0, 0, S, S);
  // draws across the edges too, so the texture repeats without seams
  const wrap = (draw: (dx: number, dy: number) => void) => { for (const dx of [-P, 0, P]) for (const dy of [-P, 0, P]) draw(dx, dy); };
  const piece = (px: number, py: number, w: number, h: number, wood: boolean) => {
    if (px > P || py > P || px + w < 0 || py + h < 0) return;
    const tone = rnd(), lines = wood ? Array.from({ length: 6 }, () => [rnd(), 0.05 + rnd() * 0.08]) : [];
    wrap((dx, dy) => {
      const X = (px + dx) * k, Y = (py + dy) * k, W = w * k, H = h * k;
      x.globalAlpha = wood ? 0.05 + tone * 0.12 : 0.03 + tone * 0.04; x.fillStyle = tone > 0.5 ? '#FFFFFF' : '#000000'; x.fillRect(X, Y, W, H);
      x.fillStyle = f.line;
      for (const [at, a] of lines) { x.globalAlpha = a; if (w > h) x.fillRect(X, Y + at * H, W, 0.8); else x.fillRect(X + at * W, Y, 0.8, H); } // grain along the board
      x.globalAlpha = wood ? 0.55 : 1; x.strokeStyle = f.line; x.lineWidth = wood ? 1.2 : 5 * k; x.strokeRect(X, Y, W, H); // 5 mm grout: thinner fades out at room scale
    });
  };
  if (f.kind === 'tiles') for (let y = 0; y < P; y += f.w) for (let i = 0; i < P; i += f.l) piece(i, y, f.l, f.w, false);
  else if (f.kind === 'planks') for (let y = 0, r = 0; y < P; y += f.w, r++) { const o = ((r * 0.37) % 1) * f.l; for (let i = -f.l; i < P; i += f.l) piece(i + o, y, f.l, f.w, true); }
  // herringbone: steps of a long board along x and one along y; the strips repeat every (l, −l) (period 2l = 1.2 m when l = 600)
  else for (let t = -12; t <= 12; t++) for (let s = -4; s <= 4; s++) { const ox = t * f.w + s * f.l, oy = t * f.w - s * f.l; piece(ox, oy, f.l, f.w, true); piece(ox, oy + f.w, f.w, f.l, true); }
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.repeat.set(1000 / P, 1000 / P);
  return t;
}

const WOOD: Record<string, [string, string]> = { 'url(#k-oak)': ['#C99E6E', '#9C7144'], 'url(#k-walnut)': ['#6E4C34', '#43291A'], 'url(#k-oakwt)': ['#BF9466', '#8E6438'], 'url(#k-floor)': ['#BFA081', '#8A6D50'] };

// Built-in appliance bodies (oven, microwave) in the workshop's finish (Admin → Biblioteka → Aparati).
const APPLIANCE = { inox: ['#C9CED3', 0.3, 0.9], black: ['#141416', 0.12, 0.4], white: ['#F2F2F0', 0.2, 0] } as const;

/** Relief of wood grain from its picture (bump map): the grain catches the light a little. */
const BUMP = 0.6;

/**
 * Front boards per front decor (user 2026-12-02: fronts in more decors) by material id, and carcass boards per carcass board
 * (user 2026-12-03: korpus per group) by `korpus:<id>`.
 */
function frontMaterials(project: Project): Map<string, THREE.MeshStandardMaterial> {
  return new Map([
    ...[...new Set(project.elements.map(e => e.materials.front))].map(id => [id, realMaterials(realPalette(project, id), true).fronta] as const),
    ...[...new Set(project.elements.map(e => e.materials.carcass))].map(id => [`${KORPUS}${id}`, new THREE.MeshStandardMaterial({ color: materialColor(project.materials[id]), roughness: 0.75 })] as const),
  ]);
}
const KORPUS = 'korpus:';
/** A box's material: a unit's front / carcass in its own board, the rest by material group. */
function boxMaterial(b: { mat: Mat3; node: string }, project: Project, mats: Record<Mat3, THREE.MeshStandardMaterial>, fronts: Map<string, THREE.MeshStandardMaterial> | null) {
  const el = b.mat === 'fronta' || b.mat === 'korpus' ? project.elements.find(e => e.label === b.node) : undefined;
  return (el && fronts?.get(b.mat === 'fronta' ? el.materials.front : `${KORPUS}${el.materials.carcass}`)) || mats[b.mat];
}

function realMaterials(pal: Palette, frontOnly = false): Record<Mat3, THREE.MeshStandardMaterial> {
  const m = (color: string, roughness: number, metalness = 0, tex?: string, repeat = 1) => {
    const w = tex && WOOD[tex];
    const map = w ? woodTexture(w[0], w[1], tex === 'url(#k-floor)') : undefined;
    map?.repeat.set(repeat, repeat);
    return new THREE.MeshStandardMaterial({ color: map ? '#FFFFFF' : color, map, roughness, metalness, bumpMap: map, bumpScale: BUMP });
  };
  const app = APPLIANCE[useWorkshop.getState().applianceFinish];
  // Catalog wood decor without an image: generated grain in the decor's colour.
  const grained = (c: string) => {
    const dark = '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.7).toString(16).padStart(2, '0')).join('');
    const map = woodTexture(c, dark); map.repeat.set(1.4, 1.4);
    return new THREE.MeshStandardMaterial({ color: '#FFFFFF', map, roughness: 0.55, bumpMap: map, bumpScale: BUMP });
  };
  // Worktops: a thin clear coat (laminate / quartz) gives the soft sheen of the light along the top.
  const sheen = (m: THREE.MeshStandardMaterial) => new THREE.MeshPhysicalMaterial({ color: m.color, map: m.map, bumpMap: m.bumpMap, bumpScale: m.bumpScale, roughness: m.roughness, clearcoat: 0.35, clearcoatRoughness: 0.3 });
  const flat = (c: string, fb: string) => (c.startsWith('url') ? fb : c);
  const fronta = pal.frontWood ? grained(pal.frontWood) : m(flat(pal.front, '#C99E6E'), 0.55, 0, pal.front, 1.4);
  if (frontOnly) return { fronta } as Record<Mat3, THREE.MeshStandardMaterial>;
  return {
    korpus: m(pal.carcass, 0.75), fronta, radna: sheen(pal.worktopWood ? grained(pal.worktopWood) : m(flat(pal.worktop, '#BF9466'), 0.45, 0, pal.worktop, 1)),
    zid: Object.assign(m(pal.wallA, 0.95), { vertexColors: true }), pod: pal.floorSpec ? (map => new THREE.MeshStandardMaterial({ color: '#FFFFFF', map, roughness: 0.55, bumpMap: map, bumpScale: BUMP }))(floorTexture(pal.floorSpec)) : m(flat(pal.floor, '#C8C6C1'), 0.55, 0, pal.floor, 0.4), sokla: m(pal.plinth, 0.7),
    aparat: m(pal.sink, 0.3, 0.85), rerna: m(app[0], app[1], app[2]), rucka: m(pal.handle, 0.35, 0.8), vodilica: m('#D3D7DB', 0.4, 0.35), prepreka: m('#D6D1C7', 0.9), // obstacles: plastered / concrete; slides: zinc-plated steel (low metalness: without reflections a metal looks black)
    staklo: Object.assign(new THREE.MeshStandardMaterial({ color: '#CFE0F2', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.35, emissive: '#DDEBFA', emissiveIntensity: pal.night ? 0 : 0.6 })),
  };
}

/** Looks of the project's materials (finish → roughness, texture file → map with its real size); resolves when all are loaded. */
function applyLooks(mats: Record<Mat3, THREE.MeshStandardMaterial>, project: Project, looks: ReturnType<typeof useLooks.getState>['looks'], live = () => true, fronts?: Map<string, THREE.MeshStandardMaterial>) {
  const e0 = project.elements[0]?.materials;
  const keys: [THREE.MeshStandardMaterial, string | undefined][] = [[mats.fronta, e0?.front], [mats.korpus, e0?.carcass], [mats.radna, `wt:${project.look?.worktop ?? 'Hrast'}`], [mats.pod, `floor:${project.look?.floor ?? 'Hrast parket'}`],
    ...[...(fronts ?? [])].map(([id, m]): [THREE.MeshStandardMaterial, string] => [m, id.replace(KORPUS, '')])]; // one per front decor / carcass board
  return Promise.all(keys.map(([m, key]) => {
    if (!key) return null;
    const look = lookOf(looks, key);
    m.roughness = ROUGHNESS[look.finish];
    return textureUrl(key, look).then(url => (url ? new THREE.TextureLoader().loadAsync(url) : null)).then(t => {
      if (!t || !live()) return;
      const img = t.image as { width: number; height: number }, r = look.repeat ?? { w: 1000, h: 1000 };
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      // A portrait decor image has its grain vertical: turn it so the grain runs along the part length.
      const turn = look.grain === 'length' && img.height > img.width;
      t.repeat.set(1000 / (turn ? r.h : r.w), 1000 / (turn ? r.w : r.h));
      t.rotation = turn ? Math.PI / 2 : 0;
      m.map?.dispose(); m.map = t; m.bumpMap = t; m.bumpScale = BUMP; m.color.set('#FFFFFF'); m.needsUpdate = true;
    }).catch(() => { /* colour stays */ });
  }));
}

/** Camera offset of a preset view for a scene of size `r` (m). */
const camOffset = (cam: Cam, r: number) => (cam === 'top' ? [0, r * 1.3, 0.001] : cam === 'front' ? [0, r * 0.15, r * 1.1] : [r * 0.75, r * 0.6, r * 0.75]);

/**
 * Still picture of the realistic view (daylight, shadows, walls facing the camera hidden), drawn off screen —
 * for the PDF quote when no "Slika za ponudu" was taken. PNG data URL. `view`: a preset (default iso).
 * Same light as the view (studio HDRI, sun, Neutral tone mapping). shortcut: no ambient occlusion or soft shadows; close to the view, not identical.
 */
export async function renderStill(project: Project, pal: Palette, width = 1600, height = 1000, view: Cam = 'iso'): Promise<string> {
  const s = await stillScene(project, pal, width, height, view);
  s.renderer.render(s.scene, s.camera);
  const png = s.renderer.domElement.toDataURL('image/png');
  s.dispose();
  return png;
}

async function stillScene(project: Project, pal: Palette, width: number, height: number, view: Cam) {
  const { HDRLoader } = await import('three/examples/jsm/loaders/HDRLoader.js');
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
  scene.background = new THREE.Color('#FFFFFF');
  const hdr = await new HDRLoader().loadAsync(HDRI);
  scene.environment = pmrem.fromEquirectangular(hdr).texture; hdr.dispose();
  scene.environmentIntensity = 0.35;
  scene.add(new THREE.AmbientLight('#FFFFFF', 0.05));
  const sun = new THREE.DirectionalLight('#FFF6EA', 2.4);
  sun.position.set(-2.5, 7, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
  scene.add(sun);

  const mats = realMaterials(pal), fronts = frontMaterials(project);
  await applyLooks(mats, project, useLooks.getState().looks, undefined, fronts);
  const parts = sceneBoxes(project, 38, 600, true).map(b => {
    const mesh = new THREE.Mesh(rounded(b) ?? geometry(b, project.room.openings.map(o => o.sill), WALL_CUT_REAL), boxMaterial(b, project, mats, fronts));
    mesh.castShadow = b.mat !== 'zid' && b.mat !== 'pod' && b.mat !== 'staklo'; mesh.receiveShadow = b.mat !== 'staklo';
    scene.add(mesh);
    return { b, mesh };
  });
  const apps = applianceSpots(project).map(sp => applianceObject(sp, useWorkshop.getState().applianceFinish, pal.sink));
  apps.forEach(o => scene.add(o));
  const slab = slabGeometry(parts.filter(p => p.b.mat === 'zid').map(p => p.mesh.geometry));
  if (slab) { const m = new THREE.Mesh(slab, mats.pod); m.receiveShadow = true; scene.add(m); }
  const box = new THREE.Box3();
  for (const p of parts) if (p.b.mat !== 'zid' && p.b.mat !== 'pod' && p.b.mat !== 'prepreka') box.expandByObject(p.mesh);
  const camera = new THREE.PerspectiveCamera(35, width / height, 0.05, 200);
  const c = box.getCenter(new THREE.Vector3()), off = camOffset(view, box.getSize(new THREE.Vector3()).length() * 1.15);
  camera.position.set(c.x + off[0], c.y + off[1], c.z + off[2]); camera.lookAt(c);
  // Doll house: walls whose room side faces away from the camera are left out.
  const geoms = wallGeoms(project.room), v = new THREE.Vector3();
  for (const g of Object.values(geoms)) {
    const sd = interiorSide(geoms, g.wall.id), n = new THREE.Vector3(-g.uy * sd, 0, g.ux * sd);
    const wc = new THREE.Vector3((g.ax + (g.ux * g.L) / 2) / 1000, 1.3, (g.ay + (g.uy * g.L) / 2) / 1000);
    const show = v.copy(camera.position).sub(wc).dot(n) > 0;
    for (const p of parts) if (p.b.node === `Zid_${g.wall.id}`) p.mesh.visible = show;
  }
  const dispose = () => {
    parts.forEach(p => p.mesh.geometry.dispose()); slab?.dispose(); apps.forEach(disposeObject);
    [...Object.values(mats), ...fronts.values()].forEach(m => { m.map?.dispose(); m.dispose(); });
    scene.environment?.dispose(); pmrem.dispose(); renderer.dispose(); renderer.forceContextLoss();
  };
  return { renderer, scene, camera, dispose };
}

/** Puts the camera at the chosen view; only when the view (or the controls) change, so clicks and edits keep the user's orbit. */
function Rig({ cam, camKey, box, target, far = 1 }: { cam: Cam; camKey: number; box: THREE.Box3; target?: THREE.Vector3; far?: number }) {
  const { camera, controls } = useThree() as unknown as { camera: THREE.PerspectiveCamera; controls?: { target: THREE.Vector3; update(): void } };
  const boxRef = useRef(box), targetRef = useRef(target);
  boxRef.current = box; targetRef.current = target;
  useEffect(() => {
    const box = boxRef.current;
    // looks at `target` (the unit's own centre) when given, else at the middle of the box
    const c = (targetRef.current ?? box.getCenter(new THREE.Vector3())).clone(), off = camOffset(cam, box.getSize(new THREE.Vector3()).length() * far);
    camera.position.set(c.x + off[0], c.y + off[1], c.z + off[2]);
    camera.up.set(0, 1, 0);
    camera.lookAt(c);
    if (controls) { controls.target.copy(c); controls.update(); }
    invalidate(); // frameloop "demand": draw the new camera
  }, [cam, camKey, camera, controls, far]);
  return null;
}

/** Reports the placed camera once (after Rig's effect), in meters, three axes. */
function CamReport({ bounds, on }: { bounds: THREE.Box3; on: NonNullable<Parameters<typeof SceneGL>[0]['still']>['onCamera'] }) {
  const { camera } = useThree();
  useEffect(() => {
    const r = (v: THREE.Vector3) => v.toArray().map(n => Math.round(n * 1000) / 1000);
    on!({ position: r(camera.position), target: r(bounds.getCenter(new THREE.Vector3())), fov: (camera as THREE.PerspectiveCamera).fov });
  }, [camera, bounds, on]);
  return null;
}

/**
 * Exploded view, "inflated from the inside out" (user 2026-11-25: "kao da napumpaš loptu … iz centralne tačke, kao svetlost"):
 * every board moves straight away from its unit's centre, by its own distance from the centre × a factor (a uniform scale of the
 * board positions, sizes kept), so the unit opens evenly in every direction. Factor d / 140, but the farthest board moves at most
 * 4.5 d (a tall unit would grow off the screen). The unit is lifted 500 mm off the floor ("odigneš ga pola metra pa ga raširiš"),
 * and a worktop rises above the units under it. Walls and floor stay.
 */
const LIFT = 500;
function explodeBoxes(boxes: Box3[], d: number): Box3[] {
  if (!d) return boxes;
  const mid = (cs: Box3['corners']) => [0, 1, 2].map(i => cs.reduce((s, c) => s + c[i], 0) / cs.length);
  const units = new Map<string, Box3[]>();
  for (const b of boxes) if (b.mat !== 'zid' && b.mat !== 'pod' && b.mat !== 'radna') units.set(b.node, [...(units.get(b.node) ?? []), b]);
  const centre = new Map<string, number[]>(), lift = new Map<string, number>(), fac = new Map<string, number>();
  for (const [n, bs] of units) {
    const c = mid(bs.flatMap(b => b.corners)), z0 = Math.min(...bs.flatMap(b => b.corners.map(p => p[2])));
    const r = Math.max(1, ...bs.map(b => Math.hypot(...mid(b.corners).map((v, k) => v - c[k]))));
    const f = Math.min(d / 140, (4.5 * d) / r); // 80 → 57 % further from the centre, at most 360 mm (user: "skrati malo" → "još malo razdvoji")
    // lifted half a metre off the floor first (user 2026-11-25), then spread from that centre; never below the floor
    centre.set(n, c); fac.set(n, f); lift.set(n, Math.max(LIFT, (c[2] - z0) * f));
  }
  const shift = (b: Box3) => { const m = mid(b.corners), c = centre.get(b.node)!; return [0, 1, 2].map(k => (m[k] - c[k]) * fac.get(b.node)! + (k === 2 ? lift.get(b.node)! : 0)); };
  const move = (b: Box3, t: number[]) => ({ ...b, corners: b.corners.map(p => p.map((v, k) => v + t[k]) as [number, number, number]) });
  // worktop: above the highest exploded board under it
  const top = Math.max(0, ...boxes.filter(b => units.has(b.node) && Math.max(...b.corners.map(p => p[2])) < 1000).map(b => Math.max(...b.corners.map(p => p[2])) + shift(b)[2]));
  const moved = boxes.map(b => {
    if (b.mat === 'zid' || b.mat === 'pod') return b;
    if (b.mat === 'radna') return move(b, [0, 0, Math.max(0, top - Math.min(...b.corners.map(p => p[2]))) + d]);
    return move(b, shift(b));
  });
  // A handle never leaves its door / drawer front (user 2026-11-25): it takes the same shift as the front it sits on.
  const owner = handleOwners(boxes);
  return moved.map((b, i) => {
    const f = owner[i];
    if (f < 0) return b;
    const t = moved[f].corners[0].map((v, k) => v - boxes[f].corners[0][k]);
    return { ...b, corners: boxes[i].corners.map(p => p.map((v, k) => v + t[k]) as [number, number, number]) };
  });
}

/** For every handle the index of the front it sits on (nearest front of its unit), −1 for other boxes. */
function handleOwners(boxes: Box3[]): number[] {
  const mid = (cs: Box3['corners']) => [0, 1, 2].map(i => cs.reduce((s, c) => s + c[i], 0) / cs.length);
  const gap = (a: Box3, p: number[]) => Math.hypot(...[0, 1, 2].map(k => {
    const lo = Math.min(...a.corners.map(c => c[k])), hi = Math.max(...a.corners.map(c => c[k]));
    return Math.max(lo - p[k], 0, p[k] - hi);
  }));
  return boxes.map(b => {
    if (b.mat !== 'rucka') return -1;
    const m = mid(b.corners);
    let f = -1;
    boxes.forEach((x, j) => { if (x.mat === 'fronta' && x.node === b.node && (f < 0 || gap(x, m) < gap(boxes[f], m))) f = j; });
    return f;
  });
}

const OPEN_ANGLE = (100 * Math.PI) / 180; // doors swing to 100° (a usual cup hinge 95–110°)
const DRAWER_OUT = 0.9;                    // drawers come out by 90 % of their box length (full-extension slide, a bit held back)
const Y = new THREE.Vector3(0, 1, 0);
/** How a box moves (three coords, m): `off` full explode shift; `pivot` / `sign` door swing about its hinge edge; `pull` full drawer opening. */
type Motion = { off: THREE.Vector3; pivot?: THREE.Vector3; axis?: THREE.Vector3; sign?: number; angle?: number; pull?: THREE.Vector3;
  /** Ugaoni L bi-fold door: hinge edge + index of the side door it hangs on */
  fold?: { at: THREE.Vector3; door: number } };

/** Door swings and drawer pulls of the scene, for "Otvori" (user 2026-11-25). Handles follow their front. */
function motions(boxes: Box3[], off: THREE.Vector3[]): Motion[] {
  const v3 = (c: [number, number, number]) => new THREE.Vector3(c[0] / 1000, c[2] / 1000, c[1] / 1000);
  // outward direction of each unit (from any of its fronts) and the length of each drawer box along it
  const out = new Map<string, THREE.Vector3>();
  for (const b of boxes) if (b.mat === 'fronta' && !out.has(b.node)) out.set(b.node, v3(b.corners[2]).sub(v3(b.corners[0])).normalize());
  const len = new Map<string, number>();
  for (const b of boxes) {
    const o = out.get(b.node);
    if (b.drawer === undefined || b.mat !== 'korpus' || !o) continue;
    const k = `${b.node}#${b.drawer}`, l = Math.max(...[4, 2, 1].map(i => Math.abs(v3(b.corners[i]).sub(v3(b.corners[0])).dot(o))));
    len.set(k, Math.max(len.get(k) ?? 0, l));
  }
  const own: Motion[] = boxes.map((b, i) => {
    const m: Motion = { off: off[i] };
    if (b.swing) {
      // Ugaoni L side door: explicit hinge edge, free edge and outward normal (engine sceneBoxes)
      const p = v3([...b.swing.pivot, 0]), free = v3([...b.swing.free, 0]).sub(p), o = v3([...b.swing.out, 0]);
      m.pivot = p; m.axis = Y; m.sign = Math.sign(free.cross(o).dot(Y)) || 1; m.angle = (b.swing.angle * Math.PI) / 180;
    } else if (b.fold) m.fold = { at: v3([...b.fold, 0]), door: boxes.findIndex(d => d.node === b.node && d.swing) };
    else if (b.hinge) {
      // pivot = the hinge edge on the outer face (corner along·4 + out·2 + up); the front turns so its free edge goes outward.
      // Doors: vertical axis at the L / R edge; kip (T): horizontal axis along the top edge, the bottom edge goes out and up;
      // dishwasher (B): axis along the bottom edge, the top edge comes out and down to level (90°).
      const o = v3(b.corners[2]).sub(v3(b.corners[0]));
      const [pi, fi] = b.hinge === 'L' ? [2, 6] : b.hinge === 'R' ? [6, 2] : b.hinge === 'T' ? [3, 2] : [2, 3];
      const p = v3(b.corners[pi]), free = v3(b.corners[fi]).sub(p);
      const axis = b.hinge === 'T' || b.hinge === 'B' ? v3(b.corners[6]).sub(v3(b.corners[2])).normalize() : Y;
      m.pivot = p; m.axis = axis; m.sign = Math.sign(free.cross(o).dot(axis)) || 1; m.angle = b.hinge === 'B' ? Math.PI / 2 : OPEN_ANGLE;
    }
    const o = out.get(b.node), l = b.drawer !== undefined ? len.get(`${b.node}#${b.drawer}`) : undefined;
    if (o && l) m.pull = o.clone().multiplyScalar(l * DRAWER_OUT * (b.mat === 'vodilica' ? [0, 0.5, 1][b.rail ?? 2] : 1));
    return m;
  });
  const owner = handleOwners(boxes);
  return own.map((m, i) => (owner[i] < 0 ? m : { ...own[owner[i]], off: m.off })); // explode shift: explodeBoxes already moves it with the front
}

/**
 * Animates the boards (0.7 s, eased): exploded (`off` × e) and opened (doors turn about their hinge edge, drawers pull out) × o.
 * Geometry stays assembled; a door is turned about its pivot first, then shifted by the explode.
 */
function Motions({ explode, open, instant, parts, refs, focus }: {
  explode: boolean; open: boolean; instant: boolean; parts: Motion[]; refs: React.RefObject<(THREE.Object3D | null)[]>;
  /** unit centre shift assembled → exploded: the camera and its orbit target move along, so the unit stays centred */
  focus?: { a: THREE.Vector3; d: THREE.Vector3 };
}) {
  const { camera, controls } = useThree() as unknown as { camera: THREE.Camera; controls?: { target: THREE.Vector3; update(): void } };
  const followed = useRef(0); // explode amount the camera already follows
  // a fixed picture (site assets) starts in its final state; a live view animates from assembled / closed
  const te = useRef(instant && explode ? 1 : 0), to = useRef(instant && open ? 1 : 0), last = useRef('');
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, delta) => {
    // frameloop "demand": the first frame after a pause gets the whole idle time as its delta, so the first Rasklopi / Otvori
    // jumped to the end (user 2026-12-01: "ne radi animacija iz prvog puta") — one frame moves at most 1/30 s
    const dt = Math.min(delta, 1 / 30);
    const step = (t: number, on: boolean) => (on ? Math.min(1, t + dt / 0.7) : Math.max(0, t - dt / 0.7));
    te.current = step(te.current, explode); to.current = step(to.current, open);
    const ease = (t: number) => t * t * (3 - 2 * t); // smoothstep
    const e = ease(te.current), o = ease(to.current), key = `${e} ${o}`;
    if (key === last.current) return;
    last.current = key;
    invalidate(); // still moving: ask for the next frame (frameloop "demand")
    if (focus && e !== followed.current) {
      const step = focus.d.clone().multiplyScalar(e - followed.current);
      camera.position.add(step); controls?.target.add(step); controls?.update();
      followed.current = e;
    }
    parts.forEach((m, i) => {
      const g = refs.current[i];
      if (!g) return;
      g.position.copy(m.off).multiplyScalar(e);
      g.quaternion.identity();
      if (m.pivot && m.sign && m.axis) {
        const a = m.sign * (m.angle ?? OPEN_ANGLE) * o;
        g.quaternion.setFromAxisAngle(m.axis, a);
        g.position.add(m.pivot).sub(tmp.copy(m.pivot).applyAxisAngle(m.axis, a)); // turn about the pivot, not the origin
      }
      if (m.fold) {
        // turns with the side door (a about its hinges) and folds back-to-back onto it (-3a about the bi-fold edge: 90° → 360°):
        // world = R(a)(R(-3a)(x - f) + f - p) + p
        const d = parts[m.fold.door], a = (d.sign ?? 1) * (d.angle ?? OPEN_ANGLE) * o, p = d.pivot!, f = m.fold.at;
        g.quaternion.setFromAxisAngle(Y, -2 * a);
        g.position.add(p).sub(tmp.copy(p).applyAxisAngle(Y, a)).add(tmp.copy(f).applyAxisAngle(Y, a)).sub(tmp.copy(f).applyAxisAngle(Y, -2 * a));
      }
      if (m.pull) g.position.addScaledVector(m.pull, o);
    });
  });
  useEffect(() => { last.current = ''; invalidate(); }, [parts]); // new boards: place them on the next frame
  useEffect(() => { invalidate(); }, [explode, open]); // start the animation
  return null;
}

/** Hides walls whose room side faces away from the camera (you look into the room over them). */
function DollHouse({ walls }: { walls: { mesh: React.RefObject<THREE.Mesh | null>[]; n: THREE.Vector3; c: THREE.Vector3 }[] }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    for (const w of walls) { const show = v.copy(camera.position).sub(w.c).dot(w.n) > 0; for (const r of w.mesh) if (r.current) r.current.visible = show; }
  });
  return null;
}

RectAreaLightUniformsLib.init();
const HDRI = '/hdri/studio_small_09_1k.hdr';

/**
 * Quality of the realistic view: touch devices (iPad, phones) get no shadows, no ambient occlusion and a lower pixel ratio,
 * so the view stays smooth there; computers keep everything. Checked once per page load.
 */
const LOW = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

/** Under-cabinet LED (Veče): a glowing strip at the back of every wall unit, by the wall and a light shining down on the worktop. */
function Leds({ project }: { project: Project }) {
  const geoms = wallGeoms(project.room);
  return <>
    {/* not under a unit stacked on another wall unit (its bottom is the lower unit's top) */}
    {project.elements.filter(e => e.kind === 'wall' && geoms[e.wallId] && !project.elements.some(o => o !== e && o.kind === 'wall' && o.wallId === e.wallId
      && o.offset < e.offset + e.width && e.offset < o.offset + o.width && (o.elevation ?? 0) + o.height <= (e.elevation ?? 0))).map(e => {
      const g = geoms[e.wallId], side = sideOf(geoms, e);
      // pushed all the way in (user 2026-11-25): 40 mm from the wall, centred on the unit; plan (x, y) → three (x, z), mm → m.
      const c = wallPoint(g, e.offset + e.width / 2, g.th / 2 + 40, side);
      const len = (e.width - 40) / 1000, y = (e.elevation ?? 1450) / 1000 - 0.006, rotY = -Math.atan2(g.uy, g.ux);
      return (
        <group key={e.id} position={[c.x / 1000, y, c.y / 1000]} rotation-y={rotY}>
          {/* softer and sharper (user 2026-12-01: "mnogo jako bije i nekako neodređeno"): a thin strip just over the bloom
              threshold, warm white (~3000 K) instead of yellow, and less light — the wall under it no longer burns out */}
          <mesh><boxGeometry args={[len, 0.006, 0.01]} /><meshStandardMaterial color="#FFF4E4" emissive="#FFE6C4" emissiveIntensity={1.6} toneMapped={false} /></mesh>
          <rectAreaLight width={len} height={0.04} intensity={9} color="#FFE2BC" rotation-x={-Math.PI / 2} position={[0, -0.005, 0]} />
        </group>
      );
    })}
  </>;
}

const OVER = '#E5806F'; // red tint of a unit that does not fit under the ceiling
const PART_PICK = '#5FB07E'; // picked board (green, like its cut-list line)

export function SceneGL({ project, cam, camKey = 0, solid, sel, onSel, layers, real, night, noOpen, inst, still, explode = 0, explodable, open, far, noPlinth, selPart, onPart }: {
  project: Project; cam: Cam; camKey?: number; solid: boolean; sel: string | null; onSel: (id: string | null) => void; layers: Layers; real?: Palette; night?: boolean; noOpen?: boolean;
  /** Board picking (Element page, Konfigurator; user 2026-11-25): click a board → its cut-list pos; the picked pos is drawn green. */
  selPart?: string | null; onPart?: (pos: string | null) => void;
  /** Fixed picture (site assets, /dev/site-assets): no orbit, background colour or transparent (null), camera reported once placed. */
  still?: { bg: string | null; far?: number; onCamera?: (c: { position: number[]; target: number[]; fov: number }) => void };
  /** Exploded view: every board moved this many mm along its thickness, away from its unit's centre. */
  explode?: number;
  /** Frame the camera for the exploded view too (pages that offer Rasklopi on a unit). */
  explodable?: boolean;
  /** A unit's own view with a plinth shared by the whole run (project.plinth 'run'): the plinth board is not drawn, legs are. */
  noPlinth?: boolean;
  /** Camera distance × this (default 1; explodable 1.3) — e.g. the library hover preview of a tall narrow unit. */
  far?: number;
  /** "Otvori": doors swing open about their hinge edge, drawers pull out (animated, user 2026-11-25). */
  open?: boolean;
  /** Tehnički: installation marks on the walls (letters as in the plan); drawn over the scene like the isometric view. */
  inst?: boolean;
}) {
  const navigate = useNavigate();
  // Exploded / opened view is animated (user 2026-11-25): geometry stays assembled, each board knows its full explode shift (all
  // explode moves are translations), door swing and drawer pull, and <Motions> moves it there; plan (x, y, z) mm → three (x, z, y) m.
  const full = explode || 80;
  const { parts, moves } = useMemo(() => {
    const boxes = sceneBoxes(project, 38, 600, !!real, true).filter(b => !(noPlinth && b.plinth)), ex = explodeBoxes(boxes, full);
    const off = boxes.map((b, i) => { const [dx, dy, dz] = ex[i].corners[0].map((v, k) => v - b.corners[0][k]); return new THREE.Vector3(dx / 1000, dz / 1000, dy / 1000); });
    const moves = motions(boxes, off);
    return { moves, parts: boxes.map((b, i) => ({ b, g: (real && rounded(b)) || geometry(b, project.room.openings.map(o => o.sill), real ? WALL_CUT_REAL : WALL_CUT), el: project.elements.find(e => e.label === b.node), off: off[i] })) };
  }, [project, real, full, noPlinth]);
  const moving = useRef<(THREE.Object3D | null)[]>([]);
  const mats = useMemo(() => (real ? realMaterials(real) : null), [real]);
  const frontKey = project.elements.map(e => `${e.materials.front}/${e.materials.carcass}`).join('|');
  const fronts = useMemo(() => (real ? frontMaterials(project) : null), [real, frontKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const finish = useWorkshop(s => s.applianceFinish);
  const apps = useMemo(() => (real ? applianceSpots(project).map(sp => applianceObject(sp, finish, real.sink)) : []), [project, real, finish]);
  useEffect(() => () => apps.forEach(disposeObject), [apps]);
  // Units that stick through the ceiling / slope (attic): fronts shown red, like the check in Provera.
  const over = useMemo(() => new Set(project.elements.filter(e => verticalRange(e)[1] > (ceilingOver(project, e) ?? Infinity)).map(e => e.id)), [project]);
  // bounds: camera distance (an explodable view also fits the exploded unit); focus: the unit's own centre, assembled (a) and
  // exploded (b) — the camera looks at it and follows it while it lifts, so it stays centred and turns about its own axis
  const { bounds, focus } = useMemo(() => {
    const bb = new THREE.Box3(), a = new THREE.Box3(), b = new THREE.Box3();
    for (const p of parts) if (p.b.mat !== 'zid' && p.b.mat !== 'pod' && p.b.mat !== 'prepreka') { // the room's shell does not set the framing
      p.g.computeBoundingBox(); a.union(p.g.boundingBox!); b.union(p.g.boundingBox!.clone().translate(p.off));
    }
    bb.copy(explodable ? b : a); // the camera follows the unit, so the exploded size alone sets the distance
    const ca = a.getCenter(new THREE.Vector3());
    return { bounds: bb, focus: explodable ? { a: ca, d: b.getCenter(new THREE.Vector3()).sub(ca) } : undefined };
  }, [parts, explodable]);
  useEffect(() => () => parts.forEach(p => p.g.dispose()), [parts]);
  const slab = useMemo(() => (real ? slabGeometry(parts.filter(p => p.b.mat === 'zid').map(p => p.g)) : null), [parts, real]);
  useEffect(() => () => slab?.dispose(), [slab]);
  // The picked element's card sits over the middle of its top (user 2026-11-22: which unit it is, its size, front).
  const picked = sel ? project.elements.find(e => e.id === sel) : undefined;
  // A clicked wall shows its card too (user 2026-11-22: "Zid A ili Zid B"); local to the 3D view.
  const [wallSel, setWallSel] = useState<string | null>(null);
  const wallTop = useMemo(() => {
    const bb = new THREE.Box3();
    for (const p of parts) if (wallSel && p.b.node === `Zid_${wallSel}`) { p.g.computeBoundingBox(); bb.union(p.g.boundingBox!); }
    return bb.isEmpty() ? null : bb.getCenter(new THREE.Vector3()); // middle of the wall: its top is often at the edge of the view
  }, [parts, wallSel]);
  // A clicked worktop shows which cut-list worktop it is (user 2026-11-24: "kao za ostale elemente").
  const [topSel, setTopSel] = useState<string | null>(null);
  const topCard = useMemo(() => {
    const box = parts.find(p => p.b.node === topSel && p.b.mat === 'radna');
    if (!box) return null;
    const [c0, , , , c4] = box.b.corners, len = Math.hypot(c4[0] - c0[0], c4[1] - c0[1]);
    const wall = project.room.walls.find(w => topSel === `Radna_${w.id}` || new RegExp(`^Radna_${w.id}\\d+$`).test(topSel!));
    // the slab spans its run; the cut piece may be shorter (flush at a corner): closest length on that wall
    const top = worktops(project, 600, 38).filter(t => t.wallId === wall?.id).sort((a, b) => Math.abs(a.length - len) - Math.abs(b.length - len))[0];
    box.g.computeBoundingBox();
    const bb = box.g.boundingBox!;
    return top ? { top, at: new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.max.y, (bb.min.z + bb.max.z) / 2) } : null;
  }, [parts, topSel, project]);
  const pickedTop = useMemo(() => {
    const bb = new THREE.Box3();
    for (const p of parts) if (sel && p.el?.id === sel) { p.g.computeBoundingBox(); bb.union(p.g.boundingBox!); }
    return bb.isEmpty() ? null : new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.max.y, (bb.min.z + bb.max.z) / 2);
  }, [parts, sel]);
  useEffect(() => () => { if (mats) Object.values(mats).forEach(m => { m.map?.dispose(); m.dispose(); }); }, [mats]);
  useEffect(() => () => { fronts?.forEach(m => { m.map?.dispose(); m.dispose(); }); }, [fronts]);
  // Looks: finish → roughness, texture file → map with its real size; grain follows the part length (UV u = longer edge).
  const looks = useLooks(s => s.looks), catalog = useWorkshopCatalog(); // board looks can come from the catalogue (materialLooks.catalogLook)
  useEffect(() => {
    if (!mats) return;
    let live = true;
    applyLooks(mats, project, looks, () => live, fronts ?? undefined).then(() => invalidate()); // textures arrived: draw them
    return () => { live = false; };
  }, [mats, fronts, looks, catalog, project]);

  // Wall nodes: room-side normal and centre, for the doll-house view.
  const geoms = useMemo(() => wallGeoms(project.room), [project.room]);
  const wallRefs = useRef(new Map<number, React.RefObject<THREE.Mesh | null>>());
  const walls = useMemo(() => Object.values(geoms).map(g => {
    const sd = interiorSide(geoms, g.wall.id);
    const n = new THREE.Vector3(-g.uy * sd, 0, g.ux * sd); // plan (x, y) → three (x, z)
    const c = new THREE.Vector3((g.ax + (g.ux * g.L) / 2) / 1000, 1.3, (g.ay + (g.uy * g.L) / 2) / 1000);
    const mesh = parts.flatMap((p, i) => (p.b.node === `Zid_${g.wall.id}` ? [i] : [])).map(i => {
      if (!wallRefs.current.has(i)) wallRefs.current.set(i, { current: null });
      return wallRefs.current.get(i)!;
    });
    return { mesh, n, c };
  }), [geoms, parts]);

  // One unit without its room (Konfigurator, Element, library card): no shadows or AO — they look odd on a lone unit (user 2026-12-01).
  const solo = !layers.walls && project.elements.length <= 1;
  return (
    <Canvas className="absolute inset-0 touch-none" shadows={!!real && !LOW && !solo} gl={{ preserveDrawingBuffer: true, antialias: true, alpha: still?.bg === null, toneMapping: THREE.NeutralToneMapping }} dpr={[1, 1.5]} frameloop="demand" /* draws only when something changes (user 2026-12-01: "3D da bude normalan"); retina at 1.5× */
      camera={{ fov: real || still ? 35 : 40, near: 0.05, far: 200 }} onPointerMissed={() => { onSel(null); onPart?.(null); setWallSel(null); setTopSel(null); }}>
      {still?.bg !== null && <color attach="background" args={[still?.bg ?? (night ? '#2B2A30' : real ? '#F4F2EE' : '#E9E6DF')]} />}
      {real ? <>
        <ambientLight intensity={night ? 0.1 : 0.05} />
        <directionalLight position={[-2.5, 7, 4]} intensity={night ? 0.5 : 2.4} color={night ? '#FFD6A8' : '#FFF6EA'} castShadow
          shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}
          shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-top={6} shadow-camera-bottom={-6} />
        {night && <pointLight position={[bounds.getCenter(new THREE.Vector3()).x, 1.35, bounds.getCenter(new THREE.Vector3()).z]} intensity={1.2} color="#FFC98A" distance={6} />}
        {/* A photographed studio (Poly Haven, CC0) lights and reflects in everything: soft light from all sides, like the
            visualisation renders joiners show; the sun above adds the shadows. */}
        <Environment files={HDRI} environmentIntensity={night ? 0.15 : 0.35} />
        {!LOW && !solo && <SoftShadows size={22} samples={12} focus={0.4} />}
        {night && <Leds project={project} />}
        {!LOW && !solo && <ContactShadows position={[bounds.getCenter(new THREE.Vector3()).x, 0.001, bounds.getCenter(new THREE.Vector3()).z]} scale={10} opacity={0.35} blur={2.5} far={1.2} />}
      </> : <>
        <ambientLight intensity={1.6} />
        <directionalLight position={[4, 8, 6]} intensity={1.6} />
      </>}
      {/* Both views: walls are solid; the ones between the camera and the room hide while orbiting (doll house). */}
      <DollHouse walls={walls} />
      {slab && mats && layers.walls && <mesh geometry={slab} material={mats.pod} receiveShadow />}
      <Motions explode={!!explode} open={!!open} instant={!!still} parts={moves} refs={moving} focus={focus} />
      {parts.map((p, n) => ({ ...p, n })).filter(({ b, el }) => layers[el && b.mat === 'staklo' ? 'fronts' : LAYER[b.mat]]).map(({ b, g, el, n }, i) => {
        // Fronts tint when picked / over the ceiling; a vitrina's frame and glass ('aparat', 'staklo') with them.
        const face = b.mat === 'fronta' || (el?.front?.some(r => r.type === 'glass') && (b.mat === 'staklo' || b.mat === 'aparat'));
        const wall = b.mat === 'zid', picked = (el && el.id === sel && face) || (b.mat === 'radna' && b.node === topSel);
        const tint = selPart && b.part === selPart ? PART_PICK : picked ? '#E9B394' : el && over.has(el.id) && face ? OVER : null;
        const ref = b.node.startsWith('Zid_') ? wallRefs.current.get(parts.findIndex(p => p.g === g)) : undefined; // walls + obstacles on them
        // Walls hidden by the doll-house view let the click through to what is behind them.
        const pick = onPart ? (b.part ? (ev: ThreeEvent<MouseEvent>) => { ev.stopPropagation(); onPart(b.part === selPart ? null : b.part!); } : undefined)
          : el ? (ev: ThreeEvent<MouseEvent>) => { ev.stopPropagation(); onSel(el.id); setWallSel(null); setTopSel(null); }
          : wall ? (ev: ThreeEvent<MouseEvent>) => { if (!ev.object.visible) return; ev.stopPropagation(); onSel(null); setWallSel(b.node.slice(4)); setTopSel(null); }
          : b.mat === 'radna' ? (ev: ThreeEvent<MouseEvent>) => { ev.stopPropagation(); onSel(null); setWallSel(null); setTopSel(b.node); } : undefined;
        if (mats) {
          return (
            <group key={i} ref={o => { moving.current[n] = o; }}>
            <mesh ref={ref} geometry={g} castShadow={!wall && b.mat !== 'pod' && b.mat !== 'staklo'} receiveShadow={b.mat !== 'staklo'} material={tint ? undefined : boxMaterial(b, project, mats, fronts)}
              onClick={pick}
              onDoubleClick={el && !noOpen ? ev => { ev.stopPropagation(); navigate(`/element/${el.id}`); } : undefined}>
              {tint && <meshStandardMaterial color={tint} roughness={0.6} transparent={b.mat === 'staklo'} opacity={b.mat === 'staklo' ? 0.6 : 1} />}
            </mesh>
            </group>
          );
        }
        const opacity = b.mat === 'staklo' ? 0.35 : wall || solid ? 1 : 0.25;
        return (
          <group key={i} ref={o => { moving.current[n] = o; }}>
          <mesh ref={ref} geometry={g}
            onClick={pick}
            onDoubleClick={el && !noOpen ? ev => { ev.stopPropagation(); navigate(`/element/${el.id}`); } : undefined}>
            <meshStandardMaterial color={tint ?? new THREE.Color(...MAT_COLORS[b.mat])} roughness={0.8} vertexColors={wall}
              transparent={opacity < 1} opacity={opacity} depthWrite={opacity === 1} side={THREE.DoubleSide} />
            {b.mat !== 'pod' && <Edges color={wall ? '#A8A196' : picked ? '#2E6B4E' : '#1C1B19'} />}
          </mesh>
          </group>
        );
      })}
      {layers.fronts && !explode && apps.map((o, i) => <primitive key={i} object={o} />)}
      {inst && project.room.installations.map(i => {
        const g = geoms[i.wallId];
        if (!g) return null;
        const p = wallPoint(g, i.offset, g.th / 2, sideOf(geoms, i));
        const [letter, bg, fg] = INSTALLATION_MARK[i.kind], c = installationCard(i, project.unit);
        return (
          <Html key={i.id} position={[p.x / 1000, i.height / 1000, p.y / 1000]} center zIndexRange={[10, 0]}>
            {/* Hover: what it is and where (user 2026-11-22). */}
            <span className="group relative block font-sans">
              <span aria-hidden="true" className="flex size-[18px] cursor-default items-center justify-center rounded-full border-[1.5px] border-solid border-white text-[10px] font-bold" style={{ background: bg, color: fg }}>{letter}</span>
              <span role="tooltip" className="pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 hidden w-max max-w-[260px] -translate-x-1/2 rounded-md bg-dark px-2.5 py-2 text-[12.5px] leading-[1.45] text-white shadow-[0_6px_20px_rgba(0,0,0,0.25)] group-hover:block">
                <strong className="block">{c.title}</strong>{c.lines.map(l => <span key={l} className="block">{l}</span>)}
              </span>
            </span>
          </Html>
        );
      })}
      {wallSel && wallTop && geoms[wallSel] && (
        <Html position={wallTop} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div role="status" aria-label="Izabrani zid" style={{ transform: 'translateY(calc(-50% - 12px))' }}
            className="w-max max-w-[280px] rounded-lg bg-dark px-3 py-2 font-sans text-[13px] leading-snug text-white shadow-[0_6px_18px_rgba(0,0,0,0.3)]">
            <div className="font-semibold">Zid {wallSel}</div>
            <div className="font-mono">{fmt(geoms[wallSel].inner, project.unit)} {project.unit} · debljina {fmt(geoms[wallSel].th, project.unit)}</div>
            <div className="text-on-dark-muted">Elemenata na zidu: {project.elements.filter(e => e.wallId === wallSel).length}
              {project.room.openings.some(o => o.wallId === wallSel) && ` · ${project.room.openings.filter(o => o.wallId === wallSel).map(o => (o.kind === 'window' ? 'prozor' : 'vrata')).join(', ')}`}</div>
          </div>
        </Html>
      )}
      {topCard && <TopCard top={topCard.top} at={topCard.at} unit={project.unit} />}
      {picked && pickedTop && (
        <Html position={pickedTop} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div role="status" aria-label="Izabrani element" style={{ transform: 'translateY(calc(-50% - 12px))' }}
            className="w-max max-w-[280px] rounded-lg bg-dark px-3 py-2 font-sans text-[13px] leading-snug text-white shadow-[0_6px_18px_rgba(0,0,0,0.3)]">
            <div className="font-semibold">{picked.label} · {KIND_NAME[picked.kind].replace(/^./, c => c.toUpperCase())}{ownName(picked)}</div>
            <div className="font-mono">{fmt(picked.width, project.unit)} × {fmt(picked.height, project.unit)} × {fmt(picked.depth, project.unit)} {project.unit}</div>
            {project.materials[picked.materials.front] && <div className="text-on-dark-muted">Fronta: {project.materials[picked.materials.front].name}</div>}
            {picked.confirmedAt && <div className="text-accent-on-dark">✓ Konstrukcija potvrđena</div>}
            {!noOpen && <div className="text-on-dark-muted">Dvoklik: parametri elementa</div>}
          </div>
        </Html>
      )}
      {real && !LOW && !solo && <EffectComposer multisampling={4}>
        <N8AO aoRadius={0.35} intensity={2.2} distanceFalloff={0.6} quality="medium" />
        {/* Veče: the LED strips glow (only what is brighter than white blooms). */}
        <Bloom luminanceThreshold={1} mipmapBlur radius={0.4} intensity={night ? 0.35 : 0} />
      </EffectComposer>}
      {!still && <OrbitControls makeDefault />}
      <Rig cam={cam} camKey={camKey} box={bounds} target={focus?.a} far={still?.far ?? far ?? (explodable ? 1.3 : real ? 1.2 : 1)} /* realistic: the whole model with its slab */ />
      {still?.onCamera && <CamReport bounds={bounds} on={still.onCamera} />}
    </Canvas>
  );
}

const CUT_NAME = { sink: 'sudopera', hob: 'ploča za kuvanje' } as const;
/** Card over a clicked worktop: its cut-list id, size, corner joint and cut-outs. */
function TopCard({ top, at, unit }: { top: Worktop; at: THREE.Vector3; unit: Project['unit'] }) {
  return (
    <Html position={at} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
      <div role="status" aria-label="Izabrana radna ploča" style={{ transform: 'translateY(calc(-50% - 12px))' }}
        className="w-max max-w-[280px] rounded-lg bg-dark px-3 py-2 font-sans text-[13px] leading-snug text-white shadow-[0_6px_18px_rgba(0,0,0,0.3)]">
        <div className="font-semibold">{top.id} · Radna ploča · zid {top.wallId}</div>
        <div className="font-mono">{fmt(top.length, unit)} × {fmt(top.depth, unit)} × {fmt(top.thickness, unit)} {unit}</div>
        {top.note && <div className="text-on-dark-muted">{top.note.replace(/^./, c => c.toUpperCase())} (knap)</div>}
        {top.cutouts.length > 0 && <div className="text-on-dark-muted">Izrez: {top.cutouts.map(c => CUT_NAME[c.kind]).join(', ')}</div>}
      </div>
    </Html>
  );
}
