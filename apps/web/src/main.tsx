import { lazy, StrictMode, Suspense, type ReactNode } from 'react';
import { OfferNotice } from './OfferNotice';
import { createRoot } from 'react-dom/client';
import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { Drawings } from './Drawings';
import { Scene3D } from './Scene3D';
import { Ponude } from './Ponude';
import { MojeKuhinje } from './MojeKuhinje';
import { RadionicaPage, RadionicePage } from './Radionice';
import { SharedKitchen } from './SharedKitchen';
import { ProfilRadionice } from './ProfilRadionice';
import { Saradnja } from './Saradnja';
import { SaradnjaLive } from './SaradnjaLive';
import { Upiti } from './Upiti';
import { QuotePage } from './QuotePage';
import { Compare } from './Compare';
import { CatalogPage } from './CatalogPage';
import { StandardsPage } from './StandardsPage';
import { KorisniciPage } from './KorisniciPage';
import { AiSettingsPage } from './AiSettingsPage';
import { LoginPage } from './LoginPage';
import { CutList } from './CutList';
import { Editor } from './Editor';
import { Configurator } from './Configurator';
import { ElementPage } from './ElementPage';
import { LibraryPage } from './LibraryPage';
import { QuickStart } from './QuickStart';
import { WallView } from './WallView';
import { ProjectsPage } from './ProjectsPage';
import { SubscriptionPage } from './SubscriptionPage';
import { CustomerStart } from './CustomerStart';
import { AdminShellDemo, AppShellDemo } from './ShellDemo';
import { Posalji } from './Posalji';
import { Pregled } from './Pregled';
import { GalleryPage, KitchenPage, WorkshopsPage } from './Site';
import { HomePage } from './SiteHome';
import { isProjectPath, PROJECT_PARAM, saveResume, useProjects } from './projects';
import { useProject } from './store';
import { startSync, useProjectsReady } from './sync';
import { startRemote } from './remote';
import { restoreSession } from './session';

// Signed in again from the refresh cookie first (session.ts), then the data layers start and the app draws.
void restoreSession().then(() => {
  startSync();
  startRemote();
  render();
});
// Dev only: site pictures from the real app (design/BRIEF_SITE_ASSETS.md); left out of the build.
const SiteAssets = import.meta.env.DEV ? lazy(() => import('./SiteAssets')) : null;
import { TooltipProvider } from '@/components/ui/tooltip';
import './index.css'; // Tailwind v4 + shadcn theme (docs/UI_KOMPONENTE.md), the only CSS of the app

/** "Nastavi gde si stao": every project screen the user opens is remembered for the open project (projects.ts). */
function ResumeTracker() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const id = useProject(s => s.project?.id);
  const serverId = useProjects(s => (id ? s.list[id]?.serverId : undefined));
  useEffect(() => {
    const q = new URLSearchParams(search), shown = q.get(PROJECT_PARAM);
    // Project screens carry the open project's server id (docs/BACKEND_MIGRATION.md step 4): a reload or a copied link opens it.
    if (serverId && isProjectPath(pathname) && shown !== serverId) { q.set(PROJECT_PARAM, serverId); navigate({ pathname, search: `?${q}` }, { replace: true }); return; }
    q.delete(PROJECT_PARAM);
    saveResume(pathname + (q.size ? `?${q}` : ''));
  }, [pathname, search, serverId, navigate]);
  return null;
}

/** Signed in, the account's projects arrive first (docs/BACKEND_MIGRATION.md step 4): no screen redirects before they are here. */
function ProjectsGate({ children }: { children: ReactNode }) {
  const ready = useProjectsReady(s => s.ready);
  return ready ? children : <p role="status" className="m-0 grid h-dvh place-items-center text-muted-foreground">Učitavam projekte…</p>;
}

const render = () => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TooltipProvider>
    <BrowserRouter>
      <ResumeTracker />
      <ProjectsGate>
      <Routes>
        <Route path="/projekti" element={<ProjectsPage />} />
        <Route path="/brzi-start" element={<QuickStart />} />
        <Route path="/projekat" element={<Editor />} />
        <Route path="/element/:id" element={<ElementPage />} />
        <Route path="/prilagodjeni" element={<Configurator />} />
        <Route path="/zid/:id?" element={<WallView />} />
        <Route path="/krojna-lista" element={<CutList />} />
        <Route path="/nacrti" element={<Drawings />} />
        <Route path="/3d" element={<Scene3D />} />
        <Route path="/ponuda" element={<QuotePage />} />
        <Route path="/poredjenje" element={<Compare />} />
        <Route path="/admin/cenovnik" element={<Navigate to="/admin/katalog/ploce" replace />} /> {/* Cenovnik moved into Katalog i cene (docs/ADMIN_KATALOG.md step 5) */}
        <Route path="/admin/katalog" element={<Navigate to="/admin/katalog/okov" replace />} />
        <Route path="/admin/katalog/:section" element={<CatalogPage />} />
        <Route path="/admin/biblioteka" element={<LibraryPage />} />
        <Route path="/admin/standardi" element={<StandardsPage />} />
        <Route path="/admin/ai" element={<AiSettingsPage />} />
        <Route path="/podesavanja/korisnici" element={<KorisniciPage />} />
        <Route path="/kupac" element={<CustomerStart />} />
        <Route path="/kupac/kuhinja" element={<Navigate to="/kupac/prostor" replace />} /> {/* old Raspored links */}
        <Route path="/planer" element={<Navigate to="/projekat" replace />} />
        <Route path="/dizajn/glavni-meni" element={<AppShellDemo />} />
        <Route path="/dizajn/radionica" element={<AdminShellDemo />} />
        <Route path="/kupac/prostor" element={<Editor customer />} />
        <Route path="/kupac/vodic" element={<CustomerStart edit />} />
        <Route path="/kupac/prilagodjeni" element={<Configurator customer />} />
        <Route path="/kupac/zid/:id?" element={<WallView customer />} />
        <Route path="/kupac/izgled" element={<Scene3D customer />} />
        <Route path="/kupac/pregled" element={<Pregled />} />
        <Route path="/kupac/posalji" element={<Posalji />} />
        <Route path="/kupac/ponude" element={<Ponude />} />
        <Route path="/moje-kuhinje" element={<MojeKuhinje />} />
        <Route path="/radionice" element={<RadionicePage />} />
        <Route path="/radionice/:id" element={<RadionicaPage />} />
        <Route path="/k/:token" element={<SharedKitchen />} />
        <Route path="/podesavanja/profil" element={<ProfilRadionice />} />
        <Route path="/saradnja" element={<Saradnja />} />
        <Route path="/saradnja/:id" element={<SaradnjaLive />} />
        <Route path="/upiti" element={<Upiti />} />
        <Route path="/" element={<HomePage />} />
        <Route path="/inspiracija" element={<GalleryPage />} />
        <Route path="/kuhinja/:id" element={<KitchenPage />} />
        <Route path="/za-stolare" element={<WorkshopsPage />} />
        <Route path="/pretplata" element={<SubscriptionPage />} />
        <Route path="/prijava" element={<LoginPage />} />
        {/* AI from a photo is out for now (user 2026-12-01: the page was the design's mock); AiProposalPage stays for docs/AI.md */}
        <Route path="/ai-predlog" element={<Navigate to="/brzi-start" replace />} />
        {SiteAssets && <Route path="/dev/site-assets" element={<Suspense><SiteAssets /></Suspense>} />}
      </Routes>
      </ProjectsGate>
      <OfferNotice />
    </BrowserRouter>
    </TooltipProvider>
  </StrictMode>,
);
