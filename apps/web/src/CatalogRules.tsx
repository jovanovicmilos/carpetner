// Katalog i cene → Pravila cene (design Katalog board, section "pravila"; docs/ADMIN_KATALOG.md §2): margin, VAT, sheet
// waste and how sheets are rounded in the quote. Stored with the workshop's price settings (prices.ts, on the server via
// remote.ts) — the same values Obračun and the old Cenovnik use. shortcut: moves to its own PriceRules record with the
// backend migration (docs/BACKEND_MIGRATION.md).
import { useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePrices, type PriceSettings } from './prices';

type Key = 'marginPct' | 'vatPct' | 'wastePct';
const FIELDS: [Key, string][] = [['marginPct', 'Marža'], ['vatPct', 'PDV'], ['wastePct', 'Otpad ploča']];
const ROUND: [PriceSettings['rounding'], string][] = [['sheet', 'Cela ploča'], ['half', 'Pola ploče'], ['m2', 'Po m²']];

export function PriceRules({ onSaved }: { onSaved: (text: string) => void }) {
  const s = usePrices();
  const [v, setV] = useState<Record<Key, string>>(() => Object.fromEntries(FIELDS.map(([k]) => [k, String(s[k]).replace('.', ',')])) as Record<Key, string>);
  const [rounding, setRounding] = useState(s.rounding), [err, setErr] = useState(''), [dirty, setDirty] = useState(false);
  // The settings arrive from the server after the page opens (remote.ts): an untouched form follows them.
  useEffect(() => {
    if (dirty) return;
    setV(Object.fromEntries(FIELDS.map(([k]) => [k, String(s[k]).replace('.', ',')])) as Record<Key, string>);
    setRounding(s.rounding);
  }, [s.marginPct, s.vatPct, s.wastePct, s.rounding]); // eslint-disable-line react-hooks/exhaustive-deps -- follow the stored values only
  const save = () => {
    const n = Object.fromEntries(FIELDS.map(([k]) => [k, Number(v[k].trim().replace(',', '.'))])) as Record<Key, number>;
    if (FIELDS.some(([k]) => !v[k].trim() || !Number.isFinite(n[k]) || n[k] < 0 || n[k] > 100)) return setErr('Upiši procente od 0 do 100.');
    setErr('');
    const { save: put, ...cur } = usePrices.getState();
    put({ ...cur, ...n, rounding });
    setDirty(false);
    onSaved('Sačuvana pravila cene');
  };
  return (
    <Card className="flex max-w-[640px] flex-col gap-4 p-5 shadow-none">
      <div className="grid grid-cols-3 gap-3">{FIELDS.map(([k, l]) => (
        <Label key={k} className="flex flex-col items-stretch gap-1.5 text-[13.5px] font-medium"><span>{l} (%)</span>
          <Input className="text-right font-mono" inputMode="decimal" value={v[k]} onChange={e => { setV({ ...v, [k]: e.target.value }); setDirty(true); }} /></Label>))}
      </div>
      <div className="flex flex-col gap-1.5"><span className="text-[13.5px] font-medium">Zaokruživanje ploča u obračunu</span>
        <Tabs value={rounding} onValueChange={x => { setRounding(x as PriceSettings['rounding']); setDirty(true); }}>
          <TabsList aria-label="Zaokruživanje" className="w-[360px]">{ROUND.map(([k, t]) => <TabsTrigger key={k} value={k}>{t}</TabsTrigger>)}</TabsList>
        </Tabs>
      </div>
      {err && <Alert variant="destructive" role="alert"><AlertDescription>{err}</AlertDescription></Alert>}
      <Alert role="note" className="border-0 bg-ok-soft text-ok"><AlertDescription className="text-ok">Kada se cena promeni: postojeće ponude zadržavaju cene iz trenutka slanja; novi obračuni koriste nove cene. Istorija promena je u svakom artiklu.</AlertDescription></Alert>
      <div><Button onClick={save}>Sačuvaj</Button></div>
    </Card>
  );
}
