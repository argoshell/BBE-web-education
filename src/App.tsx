import { lazy, Suspense, useEffect, useState, type ComponentType, type LazyExoticComponent } from 'react';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { FeedbackFooter, FeedbackLink } from './ui/Feedback';
import { StaleBuildBanner } from './ui/StaleBuildBanner';
import { loadFresh } from './ui/staleBuild';
import { parseHash } from './ui/urlState';

type Page = LazyExoticComponent<ComponentType>;

/** Each page is loaded on demand so the first page loads quickly (and reloads the site if it was deployed again since). */
function page<M>(load: () => Promise<M>, pick: (m: M) => ComponentType): Page {
  return lazy(() => loadFresh(load).then((m) => ({ default: pick(m) })));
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
  'explore/extended': page(() => import('./ui/explore/extended/ExtendedExplorable'), (m) => m.ExtendedExplorable),
  oscillator: page(() => import('./ui/agents/oscillator/OscillatorPage'), (m) => m.OscillatorPage),
  walker: page(() => import('./ui/agents/legged/WalkerPage'), (m) => m.WalkerPage),
  visual: page(() => import('./ui/agents/visual/VisualPage'), (m) => m.VisualPage),
  guided: page(() => import('./ui/agents/visual/GuidedPage'), (m) => m.GuidedPage),
  relcat: page(() => import('./ui/agents/relcat/RelcatPage'), (m) => m.RelcatPage),
  pce: page(() => import('./ui/agents/pce/PcePage'), (m) => m.PcePage),
  chemotaxis: page(() => import('./ui/agents/chemotaxis/ChemotaxisPage'), (m) => m.ChemotaxisPage),
  orientation: page(() => import('./ui/agents/minimal/OrientationPage'), (m) => m.OrientationPage),
  memory: page(() => import('./ui/agents/minimal/MemoryPage'), (m) => m.MemoryPage),
  attention: page(() => import('./ui/agents/minimal/AttentionPage'), (m) => m.AttentionPage),
  learning: page(() => import('./ui/agents/learning/LearningPage'), (m) => m.LearningPage),
  about: page(() => import('./ui/AboutPage'), (m) => m.AboutPage),
};

/** The lab pages, in the order of their tabs. */
const labPages = [
  { id: 'oscillator', label: 'Oscillator' },
  { id: 'walker', label: 'One-legged walker' },
  { id: 'visual', label: 'Visual categorizer' },
  { id: 'guided', label: 'Visually guided tasks' },
  { id: 'relcat', label: 'Relational categorization' },
  { id: 'pce', label: 'Perceptual crossing' },
  { id: 'chemotaxis', label: 'Klinotaxis (C. elegans)' },
  { id: 'orientation', label: 'Orientation' },
  { id: 'memory', label: 'Delayed response' },
  { id: 'attention', label: 'Selective attention' },
  { id: 'learning', label: 'Associative learning' },
  { id: 'about', label: 'About' },
];

export default function App() {
  // `visit` changes when the reader opens a link to the page they are already on with other settings in it
  // (a shared configuration), so the page starts again from that link
  const [{ page, visit }, setRoute] = useState(() => ({ page: parseHash().page, visit: 0 }));
  const explore = page === 'explore' || page.startsWith('explore/');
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
        <nav aria-label="Explorables">
          <a className="tab tab-explore" href="#/explore" aria-current={explore ? 'page' : undefined}>Explorable explanations</a>
        </nav>
        <nav aria-label="Lab pages" className="lab-nav">
          <span className="lab-label">Lab</span>
          {labPages.map((p) => (
            <a key={p.id} className="tab" href={`#/${p.id}`} aria-current={page === p.id ? 'page' : undefined}>{p.label}</a>
          ))}
        </nav>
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
