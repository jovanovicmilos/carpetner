// An offer that reached the customer shows on every screen (user 2026-12-01: "kad stigne ponuda … treba da bude svuda vidno,
// gde god se ode, kao neka notifikacija, da možeš od svuda da otvoriš"): a card at the bottom left with the workshop, version
// and amount, "Otvori ponudu" → Ponude (where it is accepted / declined). Anyone signed in who sent a kitchen (/me/requests:
// customers, also a workshop account that sent one); polled every 30 s, so it
// also pops up while the customer is elsewhere. Hidden on Ponude itself; × hides it for this tab until a newer offer comes
// (a reload shows it again while it still waits for an answer). No reference in design/ — to Claude Design.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePoll } from './partner';
import { api, useSession } from './session';

type Waiting = { id: string; workshop: string; offer: { id: string; version: number; status: string; total: number } };
const rsd = (para: number) => Math.round(para / 100).toLocaleString('sr-Latn').replace(/,/g, '.');

export function OfferNotice() {
  const customer = useSession(s => !!s.session); // whoever sent a kitchen gets its offers (/me/requests)
  const { pathname } = useLocation();
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const load = () => api<(Omit<Waiting, 'offer'> & { offer?: Waiting['offer'] | null })[]>('GET', '/me/requests')
    .then(l => setWaiting(l.filter((r): r is Waiting => r.offer?.status === 'sent')));
  useEffect(() => { setWaiting([]); }, [customer]); // another account: nothing of the previous one
  useEffect(() => { if (customer) void load().catch(() => {}); }, [customer, pathname]); // eslint-disable-line react-hooks/exhaustive-deps -- fresh on every screen
  usePoll(load, customer, 30_000);

  const show = waiting.filter(r => !hidden.includes(r.offer.id));
  if (!customer || !show.length || pathname.startsWith('/kupac/ponude')) return null;
  const r = show[0], more = show.length - 1;
  return (
    <aside role="status" aria-label="Stigla ponuda"
      className="fixed bottom-4 left-4 z-50 flex w-[320px] max-w-[calc(100vw-32px)] flex-col gap-2.5 rounded-xl border border-solid border-primary bg-white p-4 shadow-[0_12px_32px_rgba(0,0,0,0.18)]">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-semibold tracking-[0.04em] text-primary uppercase">Stigla ponuda v{r.offer.version}</div>
          <div className="truncate text-[15px] font-semibold">{r.workshop}</div>
          <div className="font-mono text-[18px] font-bold">{rsd(r.offer.total)} RSD</div>
          {more > 0 && <div className="text-[12.5px] text-muted-foreground">i još {more} {more === 1 ? 'ponuda čeka' : 'ponude čekaju'} odgovor</div>}
        </div>
        <Button variant="ghost" size="icon" aria-label="Sakrij obaveštenje" onClick={() => setHidden(h => [...h, ...show.map(x => x.offer.id)])}><X /></Button>
      </div>
      <Button asChild><Link to="/kupac/ponude" className="no-underline hover:text-primary-foreground">Otvori ponudu</Link></Button>
    </aside>
  );
}
