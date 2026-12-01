// The account menu behind the avatar (user 2026-12-01: "takav menu želim svuda"): the site's stock shadcn DropdownMenu —
// name + e-mail, the account's pages, Odjava. Site header, workshop AppShell and the planner header all use it.
import { Link, useNavigate } from 'react-router';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { initials } from './live';
import { signOut, useSession } from './session';

/** Stock menu panel and row sizes shared by the app's dropdown menus. */
export const MENU = 'w-[296px] p-2';
export const MENU_ITEM = 'min-h-9 text-[14px] text-foreground no-underline';

export function AccountMenu({ size = 38, className }: { size?: number; className?: string }) {
  const session = useSession(s => s.session);
  const shop = useSession(s => s.session?.user.kind !== 'customer' && s.workshops.length > 0);
  const navigate = useNavigate();
  if (!session) return null;
  const { name, email } = session.user;
  const items = shop ? [['Projekti', '/projekti'], ['Profil radionice', '/podesavanja/profil'], ['Paket i dodaci', '/pretplata']] : [['Moje kuhinje', '/moje-kuhinje']];
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={`Nalog: ${name}`} style={{ width: size, height: size, background: shop ? '#6B4A33' : '#2E6B4E', fontSize: Math.round(size * 0.37) }}
          className={cn('inline-flex flex-none cursor-pointer items-center justify-center rounded-full border-0 font-sans font-bold text-white data-[state=open]:ring-[3px] data-[state=open]:ring-accent-on-dark', className)}>
          {initials(name)}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className={MENU} aria-label="Nalog">
        <div className="flex flex-col px-2.5 pt-1.5 pb-2.5"><strong className="text-[15px]">{name}</strong><span className="text-[12.5px] text-muted-foreground">{email}</span></div>
        <DropdownMenuSeparator />
        {items.map(([t, to]) => <DropdownMenuItem key={t} asChild><Link to={to} className={MENU_ITEM}>{t}</Link></DropdownMenuItem>)}
        {/* shortcut: account settings and payments for customers come with billing (CLAUDE.md); drawn, not wired. */}
        {!shop && ['Podešavanja naloga', 'Plaćanja i računi'].map(t => <DropdownMenuItem key={t} disabled className="min-h-9 text-[14px]">{t}<span className="ml-auto text-[12px]">uskoro</span></DropdownMenuItem>)}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => { signOut(); navigate(shop ? '/prijava' : '/'); }} className="min-h-9 text-[14px] text-muted-foreground">Odjava</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
