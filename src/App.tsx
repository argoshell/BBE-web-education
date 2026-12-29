import { lazy, Suspense, useEffect, useState, type ComponentType, type LazyExoticComponent } from 'react';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { FeedbackFooter, FeedbackLink } from './ui/Feedback';
import { StaleBuildBanner } from './ui/StaleBuildBanner';
import { labs } from './ui/labs/catalog';
import { loadFresh } from './ui/staleBuild';
import { parseHash } from './ui/urlState';

type Page = LazyExoticComponent<ComponentType>;

/** Each page is loaded on demand so the first page loads quickly (and reloads the site if it was deployed again since). */
function page<M>(load: () => Promise<M>, pick: (m: M) => ComponentType): Page {
  return lazy(() => loadFresh(load).then((m) => ({ default: pick(m) })));
}

/** A lab page, loaded with the head that names the work it reproduces (`src/ui/labs/catalog.ts`). */
function labPage<M>(id: string, load: () => Promise<M>, pick: (m: M) => ComponentType, compact = false): Page {
  return lazy(() => loadFresh(() => Promise.all([load(), import('./ui/labs/LabHeader')])).then(([m, h]) => {
    const Body = pick(m), Head = h.LabHeader, lab = labs.find((l) => l.id === id)!;
    return { default: () => <><Head lab={lab} compact={compact} /><Body /></> };
  }));
}

/** Pages by the route in the URL hash (`#/<route>`). */
const routes: Record<string, Page> = {
  explore: page(() => import('./ui/explore/ExploreHome'), (m) => m.ExploreHome),
  'explore/ctrnn': page(() => import('./ui/explore/ctrnn/CtrnnExplorable'), (m) => m.CtrnnExplorable),
  'explore/ctrnn-maps': page(() => import('./ui/explore/ctrnn2/MapsExplorable'), (m) => m.MapsExplorable),
  'explore/walker': page(() => import('./ui/explore/walker/WalkerExplorable'), (m) => m.WalkerExplorable),
  'explore/chemotaxis': page(() => import('./ui/explore/scent/ScentExplorable'), (m) => m.ScentExplorable),
  'explore/visual': page(() => import('./ui/explore/catch/CatchExplorable'), (m) => m.CatchExplorable),
  'explore/guided': page(() => import('./ui/explore/guided/GuidedExplorable'), (m) => m.GuidedExplorable),
  'explore/relcat': page(() => import('./ui/explore/relcat/RelcatExplorable'), (m) => m.RelcatExplorable),
  'explore/infodyn': page(() => import('./ui/explore/infodyn/InfodynExplorable'), (m) => m.InfodynExplorable),
  'explore/minimal': page(() => import('./ui/explore/minimal/MinimalExplorable'), (m) => m.MinimalExplorable),
  'explore/learning': page(() => import('./ui/explore/learning/LearningExplorable'), (m) => m.LearningExplorable),
  'explore/pce': page(() => import('./ui/explore/pce/PceExplorable'), (m) => m.PceExplorable),
  'explore/neuromod': page(() => import('./ui/explore/neuromod/NeuromodExplorable'), (m) => m.NeuromodExplorable),
  'explore/rlctrnn': page(() => import('./ui/explore/rlctrnn/RlctrnnExplorable'), (m) => m.RlctrnnExplorable),
  'explore/ashby1': page(() => import('./ui/explore/ashby/part1/AshbyPart1'), (m) => m.AshbyPart1),
  'explore/ashby2': page(() => import('./ui/explore/ashby/part2/AshbyPart2'), (m) => m.AshbyPart2),
  'explore/ashby3': page(() => import('./ui/explore/ashby/part3/AshbyPart3'), (m) => m.AshbyPart3),
  'explore/homeostatic': page(() => import('./ui/explore/homeostatic/HomeostaticExplorable'), (m) => m.HomeostaticExplorable),
  'explore/ultrastable': page(() => import('./ui/explore/ultrastable/UltrastableExplorable'), (m) => m.UltrastableExplorable),
  'explore/factory': page(() => import('./ui/explore/factory/FactoryExplorable'), (m) => m.FactoryExplorable),
  'explore/glider': page(() => import('./ui/explore/glider/GliderExplorable'), (m) => m.GliderExplorable),
  'explore/viability': page(() => import('./ui/explore/viability/ViabilityExplorable'), (m) => m.ViabilityExplorable),
  'explore/pid': page(() => import('./ui/explore/pid/PidExplorable'), (m) => m.PidExplorable),
  'explore/computer': page(() => import('./ui/explore/computer/ComputerExplorable'), (m) => m.ComputerExplorable),
  'explore/laws': page(() => import('./ui/explore/laws/LawsExplorable'), (m) => m.LawsExplorable),
  'explore/metabolism': page(() => import('./ui/explore/metabolism/MetabolismExplorable'), (m) => m.MetabolismExplorable),
  'explore/rhythm': page(() => import('./ui/explore/rhythm/RhythmExplorable'), (m) => m.RhythmExplorable),
  'explore/evolution': page(() => import('./ui/explore/evolution/EvolutionExplorable'), (m) => m.EvolutionExplorable),
  'explore/anotb': page(() => import('./ui/explore/anotb/AnotbExplorable'), (m) => m.AnotbExplorable),
  'explore/braking': page(() => import('./ui/explore/braking/BrakingExplorable'), (m) => m.BrakingExplorable),
  'explore/body': page(() => import('./ui/explore/body/BodyExplorable'), (m) => m.BodyExplorable),
  'explore/limits': page(() => import('./ui/explore/limits/LimitsExplorable'), (m) => m.LimitsExplorable),
  'explore/reactive': page(() => import('./ui/explore/reactive/ReactiveExplorable'), (m) => m.ReactiveExplorable),
  'explore/pointing': page(() => import('./ui/explore/pointing/PointingExplorable'), (m) => m.PointingExplorable),
  'explore/selfnonself': page(() => import('./ui/explore/selfnonself/SelfNonselfExplorable'), (m) => m.SelfNonselfExplorable),
  'explore/sequence': page(() => import('./ui/explore/sequence/SequenceExplorable'), (m) => m.SequenceExplorable),
  'explore/onecircuit': page(() => import('./ui/explore/onecircuit/OneCircuitExplorable'), (m) => m.OneCircuitExplorable),
  'explore/reuse': page(() => import('./ui/explore/reuse/ReuseExplorable'), (m) => m.ReuseExplorable),
  'explore/timescale': page(() => import('./ui/explore/timescale/TimescaleExplorable'), (m) => m.TimescaleExplorable),
  'explore/referential': page(() => import('./ui/explore/referential/ReferentialExplorable'), (m) => m.ReferentialExplorable),
  'explore/extended': page(() => import('./ui/explore/extended/ExtendedExplorable'), (m) => m.ExtendedExplorable),
  oscillator: labPage('oscillator', () => import('./ui/agents/oscillator/OscillatorPage'), (m) => m.OscillatorPage),
  // (the walker lab is the pilot of the stage-and-workbench frame, with its head folded to one line)
  walker: labPage('walker', () => import('./ui/agents/legged/WalkerPage'), (m) => m.WalkerPage, true),
  visual: labPage('visual', () => import('./ui/agents/visual/VisualPage'), (m) => m.VisualPage),
  guided: labPage('guided', () => import('./ui/agents/visual/GuidedPage'), (m) => m.GuidedPage),
  relcat: labPage('relcat', () => import('./ui/agents/relcat/RelcatPage'), (m) => m.RelcatPage),
  infodyn: labPage('infodyn', () => import('./ui/agents/infodyn/InfodynPage'), (m) => m.InfodynPage),
  pce: labPage('pce', () => import('./ui/agents/pce/PcePage'), (m) => m.PcePage),
  chemotaxis: labPage('chemotaxis', () => import('./ui/agents/chemotaxis/ChemotaxisPage'), (m) => m.ChemotaxisPage),
  orientation: labPage('orientation', () => import('./ui/agents/minimal/OrientationPage'), (m) => m.OrientationPage),
  memory: labPage('memory', () => import('./ui/agents/minimal/MemoryPage'), (m) => m.MemoryPage),
  attention: labPage('attention', () => import('./ui/agents/minimal/AttentionPage'), (m) => m.AttentionPage),
  learning: labPage('learning', () => import('./ui/agents/learning/LearningPage'), (m) => m.LearningPage),
  sandbox: page(() => import('./ui/sandbox/SandboxPage'), (m) => m.SandboxPage),
  labs: page(() => import('./ui/labs/LabsPage'), (m) => m.LabsPage),
  about: page(() => import('./ui/AboutPage'), (m) => m.AboutPage),
};

export default function App() {
  // `visit` changes when the reader opens a link to the page they are already on with other settings in it
  // (a shared configuration), so the page starts again from that link
  const [{ page, visit }, setRoute] = useState(() => ({ page: parseHash().page, visit: 0 }));
  const explore = page === 'explore' || page.startsWith('explore/');
  const lab = page === 'labs' || page === 'sandbox' || labs.some((l) => l.id === page);
  useEffect(() => {
    // (Pages rewrite their own address with history.replaceState, which doesn't fire this event)
    const onHash = () => {
      const next = parseHash();
      setRoute((prev) => (prev.page !== next.page ? { page: next.page, visit: 0 }
        : next.state !== null ? { page: prev.page, visit: prev.visit + 1 } : prev));
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  // A new page starts at its top
  useEffect(() => { window.scrollTo(0, 0); }, [page]);

  // An address that names no page shows the home page
  const Current = routes[page] ?? routes.explore;
  return (
    <>
      <header className="app-header">
        <h1><a href="#/explore" className="app-home">Evolutionary Agents</a></h1>
        <nav aria-label="Sections" className="main-nav">
          <a className="tab" href="#/explore" aria-current={explore ? 'page' : undefined}>Explorables</a>
          <a className="tab" href="#/labs" aria-current={lab ? 'page' : undefined}>Labs</a>
          <a className="tab" href="#/about" aria-current={page === 'about' ? 'page' : undefined}>About</a>
        </nav>
        <span className="header-spacer" />
        <FeedbackLink className="tab app-feedback">Feedback</FeedbackLink>
        <span className="muted small app-tagline">Web port of Randall Beer's EvolutionaryAgents</span>
      </header>
      <main>
        <ErrorBoundary resetKey={`${page}:${visit}`}>
          <Suspense fallback={<p className="muted" style={{ padding: 16 }}>Loading…</p>}>
            <Current key={`${page}:${visit}`} />
          </Suspense>
        </ErrorBoundary>
      </main>
      <FeedbackFooter />
      <StaleBuildBanner />
    </>
  );
}
