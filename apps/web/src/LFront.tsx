// Ugaoni L front drawing (design UgaoniL, element page): both doors unfolded side by side as seen from the front — for the side
// door on arm A: krilo na krilo left, krilo uz bok right — green dashed „pregib“ with two white circles (bi-fold hinges), black
// dots = 170° hinges on the side door's outer edge, the handle on the bi-fold door, sizes under each. Sizes from the cut list.
import type { Element, OpeningKind, Part } from 'engine';

/** `opening` = the unit's handle kind (engine openingOf); a wall L has the handle at the bottom of the door, as the other wall units. */
export function LFrontDrawing({ el, parts, opening = 'bar' }: { el: Element; parts: Part[]; opening?: OpeningKind }) {
  const side = el.sideDoor ?? 'A', H = el.height;
  const door = (n: string) => parts.find(p => p.name === n);
  const s = door('Krilo uz bok'), f = door('Krilo na krilo');
  const len = s?.length ?? H - 4, ws = s?.width ?? 0, wf = f?.width ?? 0;
  const sc = 180 / Math.max(H, 1), hh = len * sc;
  const one = (w: number, n: string) => ({ w: w * sc * 1.2, l: `${len} × ${w}`, n });
  const [left, right] = side === 'A' ? [one(wf, 'krilo na krilo'), one(ws, 'krilo uz bok')] : [one(ws, 'krilo uz bok'), one(wf, 'krilo na krilo')];
  const x0 = 280 - (left.w + right.w + 6) / 2, x2 = x0 + left.w + 6, fold = x0 + left.w + 3, yb = 30 + hh, k1 = 50, k2 = 20 + hh - 30;
  const hx = side === 'A' ? x2 + right.w - 8 : x0 + 8, hdx = side === 'A' ? x0 + 12 : x2 + right.w - 12;
  const ty = 20 + hh + 16, ty2 = ty + 13, up = el.kind === 'wall', fx = side === 'A' ? x0 : x2, fw = side === 'A' ? left.w : right.w;
  const hy = up ? 20 + hh - 10 : 30; // the handle's end at the door's edge: bottom for a wall L, top for a lower one
  return (
    <svg viewBox="0 0 560 230" width="100%" role="img" aria-label="Fronte razvijene: krilo na krilo i krilo uz bok" className="block font-mono">
      <rect x={x0} y={20} width={left.w} height={hh} fill="#D1CDCA" stroke="#1C1B19" />
      <rect x={x2} y={20} width={right.w} height={hh} fill="#D1CDCA" stroke="#1C1B19" />
      <line x1={fold} y1={10} x2={fold} y2={yb} stroke="#2E6B4E" strokeWidth={1.5} strokeDasharray="6 4" />
      <circle cx={fold} cy={k1} r={4} fill="#FFFFFF" stroke="#2E6B4E" strokeWidth={1.6} /><circle cx={fold} cy={k2} r={4} fill="#FFFFFF" stroke="#2E6B4E" strokeWidth={1.6} />
      <circle cx={hx} cy={k1} r={4} fill="#1C1B19" /><circle cx={hx} cy={k2} r={4} fill="#1C1B19" />
      {opening === 'profile' ? <line x1={fx} y1={up ? 20 + hh - 2 : 22} x2={fx + fw} y2={up ? 20 + hh - 2 : 22} stroke="#1C1B19" strokeWidth={3} />
        : opening === 'knob' ? <circle cx={hdx} cy={up ? hy - 2 : hy + 2} r={3.5} fill="#1C1B19" />
        : opening === 'bar' && <line x1={hdx} y1={hy} x2={hdx} y2={up ? hy - 30 : hy + 30} stroke="#1C1B19" strokeWidth={3} strokeLinecap="round" />}
      <text x={x0 + left.w / 2} y={ty} fontSize={12} fontWeight={600} textAnchor="middle">{left.l}</text>
      <text x={x2 + right.w / 2} y={ty} fontSize={12} fontWeight={600} textAnchor="middle">{right.l}</text>
      <text x={x0 + left.w / 2} y={ty2} fontSize={10} fill="#5F5A52" textAnchor="middle">{left.n}</text>
      <text x={x2 + right.w / 2} y={ty2} fontSize={10} fill="#5F5A52" textAnchor="middle">{right.n}</text>
      <text x={fold} y={8} fontSize={9.5} fill="#2E6B4E" textAnchor="middle">pregib</text>
    </svg>
  );
}
