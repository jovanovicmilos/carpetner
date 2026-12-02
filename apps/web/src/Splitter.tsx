// Draggable divider between two columns (user 2026-11-26: Element page, Konfigurator left and right). Drag, ← / → step,
// double click = default; the size is a preference (prefs.ts). Hidden under 900 px, where columns stack.
import { setPref, usePref } from './prefs';

/** A size clamped to [min, max], remembered as the preference `key` (prefs.ts). */
export function useStoredSize(key: string, def: number, min: number, max: number) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const size = clamp(Number(usePref(key)) || def);
  const set = (v: number) => setPref(key, String(Math.round(clamp(v))));
  return [size, set, { min, max, def }] as const;
}

/**
 * `toSize(clientX)` turns the pointer position into the new size; `step` is what one arrow key press adds (→ positive).
 */
export function Splitter({ label, size, set, range, toSize, step, className }: {
  label: string; size: number; set: (v: number) => void; range: { min: number; max: number; def: number };
  toSize: (clientX: number) => number; step: number; className?: string;
}) {
  return (
    <div role="separator" aria-orientation="vertical" aria-label={label} aria-valuemin={range.min} aria-valuemax={range.max} aria-valuenow={Math.round(size)} tabIndex={0}
      className={`group relative z-10 -mx-1.5 w-3 flex-none cursor-col-resize touch-none outline-none max-[900px]:hidden print:hidden ${className ?? ''}`}
      onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) set(toSize(e.clientX)); }}
      onDoubleClick={() => set(range.def)}
      onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); set(size + (e.key === 'ArrowRight' ? step : -step)); } }}>
      <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border transition-colors group-hover:w-[3px] group-hover:bg-primary/50 group-focus-visible:w-[3px] group-focus-visible:bg-primary" />
    </div>
  );
}
