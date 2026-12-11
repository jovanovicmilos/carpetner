// Generic appliance models for the realistic 3D view (docs/3D.md "Generički aparati"): built-in oven, microwave, hood, glass hob, free-standing fridge,
// sink with tap. Own parametric models (user OK 2026-11-20 for free models; Poly Haven has no modern built-ins, so they are drawn
// here — no licence, always the niche's exact size). No brand. Plain three.js, so the live view and the PDF still share them.
import type { ApplianceSpot } from 'engine';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type Finish = 'inox' | 'black' | 'white';
const FINISH: Record<Finish, [string, number, number]> = { inox: ['#C9CED3', 0.3, 0.9], black: ['#141416', 0.12, 0.4], white: ['#F2F2F0', 0.2, 0] };

/** One group per appliance, placed at its spot (mm → m). `sink` = colour of the sink and tap. */
export function applianceObject(s: ApplianceSpot, finish: Finish, sink: string): THREE.Group {
  const m = (color: string, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const [fc, fr, fm] = FINISH[finish];
  const front = m(fc, fr, fm), glass = m('#0C0D0F', 0.06, 0.3), inner = m('#24272B', 0.25, 0.4), body = m('#2A2C30', 0.6, 0.3);
  const steel = m(sink, 0.3, 0.85), bowl = m(new THREE.Color(sink).multiplyScalar(0.72).getStyle(), 0.35, 0.85), dark = m('#1A1B1D', 0.5, 0.2);
  const g = new THREE.Group();
  const box = (mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh);
    return mesh;
  };
  const cyl = (mat: THREE.Material, r: number, len: number, x: number, y: number, z: number, axis: 'x' | 'y' | 'z') => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 24), mat);
    mesh.position.set(x, y, z);
    if (axis === 'x') mesh.rotation.z = Math.PI / 2; else if (axis === 'z') mesh.rotation.x = Math.PI / 2;
    mesh.castShadow = true; g.add(mesh);
    return mesh;
  };
  const W = s.w / 1000, H = s.h / 1000, D = s.d / 1000;

  if (s.kind === 'oven' || s.kind === 'microwave') {
    box(body, W - 0.004, H - 0.004, D - 0.02, 0, H / 2, -D / 2);
    const strip = Math.min(0.1, H * 0.18);
    box(front, W, H, 0.02, 0, H / 2, 0.01);                                  // frame
    if (s.kind === 'oven') {
      box(front, W, strip, 0.004, 0, H - strip / 2, 0.022);                   // control strip
      for (const sx of [-1, 1]) cyl(front, 0.018, 0.02, sx * (W / 2 - 0.08), H - strip / 2, 0.034, 'z');
      box(glass, 0.12, 0.03, 0.002, 0, H - strip / 2, 0.025);                 // display
      const dh = H - strip - 0.02;
      box(glass, W - 0.03, dh, 0.004, 0, dh / 2 + 0.01, 0.022);               // door glass
      box(inner, W * 0.62, dh * 0.5, 0.002, 0, dh * 0.45, 0.025);             // window
      cyl(front, 0.008, W - 0.14, 0, H - strip - 0.035, 0.06, 'x');           // handle bar
      for (const sx of [-1, 1]) box(front, 0.012, 0.012, 0.036, sx * (W / 2 - 0.09), H - strip - 0.035, 0.042);
    } else {
      const dw = W * 0.7;
      box(glass, dw - 0.02, H - 0.03, 0.004, -W / 2 + dw / 2, H / 2, 0.022);  // door
      box(inner, dw * 0.7, (H - 0.03) * 0.6, 0.002, -W / 2 + dw / 2, H / 2, 0.025);
      cyl(front, 0.02, 0.02, W / 2 - (W - dw) / 2, H * 0.62, 0.03, 'z');      // knob
      box(glass, (W - dw) * 0.6, 0.025, 0.002, W / 2 - (W - dw) / 2, H * 0.8, 0.022);
    }
  } else if (s.kind === 'hood') {
    box(body, W - 0.004, H - 0.004, D - 0.02, 0, H / 2, -D / 2);
    box(glass, W, H, 0.02, 0, H / 2, 0.01);
    box(front, W, 0.012, 0.022, 0, 0.006, 0.011);                            // bottom edge
  } else if (s.kind === 'hob') {
    box(glass, W, 0.006, D, 0, 0.003, 0);
    const ring = (r: number, x: number, z: number) => {
      const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0015, 6, 48), m('#5E6268', 0.4, 0.2));
      t.rotation.x = Math.PI / 2; t.position.set(x, 0.0065, z); g.add(t);
    };
    const cx = W * 0.24, cz = D * 0.22;
    ring(0.09, -cx, cz); ring(0.075, cx, cz); ring(0.075, -cx, -cz); ring(0.09, cx, -cz);
    box(m('#3A3D42', 0.3, 0.2), W * 0.4, 0.0005, 0.03, 0, 0.0063, D / 2 - 0.035); // touch strip
  } else if (s.kind === 'fridge') {
    // Free-standing fridge, own model (user 2026-12-11, instead of a bought one: no licence, always the plan's size). Combi
    // (≤ 800 wide): fridge door over a freezer door; side by side: freezer left (40 %), fridge right, water / ice dispenser.
    // Cabinet behind 60 mm rounded doors with dark gaps and seals, bar handles on standoffs, ventilation grille and feet below.
    const rbox = (mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.01) => {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), mat);
      mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh);
      return mesh;
    };
    const door = m(fc, finish === 'inox' ? 0.32 : fr + 0.1, Math.min(fm, 0.45)); // a big flat door: less metal than oven trims, else inox reads black
    const side = finish === 'inox' ? m('#A9AEB3', 0.45, 0.35) : door;            // inox fridges have painted grey sides
    const bar = finish === 'black' ? m('#2B2C2F', 0.35, 0.6) : m('#D3D7DB', 0.22, 0.9), seal = m('#3A3C40', 0.8, 0);
    const T = 0.06, foot = 0.012, base = 0.045, gap = 0.005, top = H;             // door thickness, feet, grille strip
    rbox(side, W - 0.004, H - foot, D - T, 0, foot + (H - foot) / 2, -T - (D - T) / 2, 0.012);   // cabinet
    box(dark, W - 0.03, H - foot - 0.01, 0.004, 0, foot + (H - foot) / 2, -T + 0.002);           // dark front behind the gaps
    box(dark, W - 0.06, base - 0.012, 0.01, 0, foot + (base - 0.012) / 2, -0.02);               // ventilation grille
    for (let i = 0; i < 5; i++) box(seal, W - 0.08, 0.002, 0.002, 0, foot + 0.006 + i * 0.006, -0.014);
    for (const x of [-W / 2 + 0.05, W / 2 - 0.05]) cyl(dark, 0.014, foot, x, foot / 2, -0.06, 'y'); // front feet
    /** One door with its seal: x0..x1 across, y0..y1 up; `hx` = handle x (at its free edge), handle over y range h0..h1. */
    const leaf = (x0: number, x1: number, y0: number, y1: number, hx: number, h0: number, h1: number) => {
      rbox(seal, x1 - x0 - 0.006, y1 - y0 - 0.006, 0.006, (x0 + x1) / 2, (y0 + y1) / 2, -T - 0.001, 0.004);
      rbox(door, x1 - x0, y1 - y0, T - 0.004, (x0 + x1) / 2, (y0 + y1) / 2, -T / 2 - 0.002, 0.014);
      cyl(bar, 0.009, h1 - h0, hx, (h0 + h1) / 2, 0.034, 'y');
      for (const y of [h0 + 0.02, h1 - 0.02]) cyl(bar, 0.006, 0.034, hx, y, 0.017, 'z');
    };
    const y0 = foot + base;
    if (W > 0.8) {
      const xm = -W / 2 + W * 0.4;
      leaf(-W / 2, xm - gap / 2, y0, top, xm - gap / 2 - 0.035, y0 + (top - y0) * 0.22, top - 0.12);   // freezer, handle by the gap
      leaf(xm + gap / 2, W / 2, y0, top, xm + gap / 2 + 0.035, y0 + (top - y0) * 0.22, top - 0.12);    // fridge
      const dx = -W / 2 + W * 0.2, dy = y0 + (top - y0) * 0.58;                                        // dispenser on the freezer door
      rbox(dark, 0.17, 0.27, 0.006, dx, dy, 0.001, 0.02);
      rbox(inner, 0.14, 0.2, 0.004, dx, dy - 0.02, 0.003, 0.015);
      box(glass, 0.12, 0.025, 0.002, dx, dy + 0.11, -0.001);                                            // display
    } else {
      const split = y0 + (top - y0) * 0.36;
      const hx = W / 2 - 0.045;                                                                         // hinges left, handles right
      leaf(-W / 2, W / 2, split + gap / 2, top, hx, split + 0.08, Math.min(top - 0.15, split + 0.08 + 0.45));
      leaf(-W / 2, W / 2, y0, split - gap / 2, hx, split - 0.06 - Math.min(0.3, (split - y0) * 0.5), split - 0.06);
      box(glass, 0.07, 0.022, 0.002, W / 2 - 0.12, top - 0.06, -0.003);                               // display at the top of the fridge door
    }
  } else if (s.kind === 'sink') {
    box(steel, W, 0.004, D, 0, 0.002, 0);                                    // rim
    box(bowl, W - 0.07, 0.002, D - 0.07, 0, 0.005, 0.01);                     // bowl (seen from above)
    cyl(dark, 0.035, 0.002, 0, 0.0065, 0.04, 'y');                            // drain
    const back = -D / 2 - 0.03;
    cyl(steel, 0.024, 0.04, 0, 0.02, back, 'y');                              // tap base
    cyl(steel, 0.013, 0.26, 0, 0.15, back, 'y');                              // riser
    const spout = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.011, 12, 32, Math.PI), steel);
    spout.rotation.y = -Math.PI / 2; spout.position.set(0, 0.28, back + 0.075); spout.castShadow = true; g.add(spout);
    cyl(steel, 0.011, 0.04, 0, 0.26, back + 0.15, 'y');                       // outlet
    box(steel, 0.012, 0.012, 0.08, 0.03, 0.2, back + 0.02);                   // lever
  }
  g.position.set(s.x / 1000, s.z / 1000, s.y / 1000);
  g.rotation.y = s.rot;
  return g;
}

export function disposeObject(o: THREE.Object3D) {
  o.traverse(c => { if (c instanceof THREE.Mesh) { c.geometry.dispose(); (c.material as THREE.Material).dispose(); } });
}
