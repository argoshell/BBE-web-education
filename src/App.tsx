import { lazy, Suspense, useEffect, useState } from 'react';

// Each agent page is loaded on demand so the first page loads quickly
const WalkerPage = lazy(() => import('./ui/agents/legged/WalkerPage').then((m) => ({ default: m.WalkerPage })));
const VisualPage = lazy(() => import('./ui/agents/visual/VisualPage').then((m) => ({ default: m.VisualPage })));
const GuidedPage = lazy(() => import('./ui/agents/visual/GuidedPage').then((m) => ({ default: m.GuidedPage })));
const OscillatorPage = lazy(() => import('./ui/agents/oscillator/OscillatorPage').then((m) => ({ default: m.OscillatorPage })));
const PcePage = lazy(() => import('./ui/agents/pce/PcePage').then((m) => ({ default: m.PcePage })));
const RelcatPage = lazy(() => import('./ui/agents/relcat/RelcatPage').then((m) => ({ default: m.RelcatPage })));
const OrientationPage = lazy(() => import('./ui/agents/minimal/OrientationPage').then((m) => ({ default: m.OrientationPage })));
const MemoryPage = lazy(() => import('./ui/agents/minimal/MemoryPage').then((m) => ({ default: m.MemoryPage })));
const AttentionPage = lazy(() => import('./ui/agents/minimal/AttentionPage').then((m) => ({ default: m.AttentionPage })));
const LearningPage = lazy(() => import('./ui/agents/learning/LearningPage').then((m) => ({ default: m.LearningPage })));
const ChemotaxisPage = lazy(() => import('./ui/agents/chemotaxis/ChemotaxisPage').then((m) => ({ default: m.ChemotaxisPage })));
const ExploreHome = lazy(() => import('./ui/explore/ExploreHome').then((m) => ({ default: m.ExploreHome })));
const MapsExplorable = lazy(() => import('./ui/explore/ctrnn2/MapsExplorable').then((m) => ({ default: m.MapsExplorable })));
const GuidedExplorable = lazy(() => import('./ui/explore/guided/GuidedExplorable').then((m) => ({ default: m.GuidedExplorable })));
const RelcatExplorable = lazy(() => import('./ui/explore/relcat/RelcatExplorable').then((m) => ({ default: m.RelcatExplorable })));
const MinimalExplorable = lazy(() => import('./ui/explore/minimal/MinimalExplorable').then((m) => ({ default: m.MinimalExplorable })));
const LearningExplorable = lazy(() => import('./ui/explore/learning/LearningExplorable').then((m) => ({ default: m.LearningExplorable })));
const PceExplorable = lazy(() => import('./ui/explore/pce/PceExplorable').then((m) => ({ default: m.PceExplorable })));
const NeuromodExplorable = lazy(() => import('./ui/explore/neuromod/NeuromodExplorable').then((m) => ({ default: m.NeuromodExplorable })));
const RlctrnnExplorable = lazy(() => import('./ui/explore/rlctrnn/RlctrnnExplorable').then((m) => ({ default: m.RlctrnnExplorable })));
const WalkerExplorable = lazy(() => import('./ui/explore/walker/WalkerExplorable').then((m) => ({ default: m.WalkerExplorable })));
const ScentExplorable = lazy(() => import('./ui/explore/scent/ScentExplorable').then((m) => ({ default: m.ScentExplorable })));
const CatchExplorable = lazy(() => import('./ui/explore/catch/CatchExplorable').then((m) => ({ default: m.CatchExplorable })));
const CtrnnExplorable = lazy(() => import('./ui/explore/ctrnn/CtrnnExplorable').then((m) => ({ default: m.CtrnnExplorable })));
import { AboutPage } from './ui/AboutPage';
import { parseHash } from './ui/urlState';

const pages = [
  { id: 'oscillator', label: 'Oscillator', ready: true },
  { id: 'walker', label: 'One-legged walker', ready: true },
  { id: 'visual', label: 'Visual categorizer', ready: true },
  { id: 'guided', label: 'Visually guided tasks', ready: true },
  { id: 'relcat', label: 'Relational categorization', ready: true },
  { id: 'pce', label: 'Perceptual crossing', ready: true },
  { id: 'chemotaxis', label: 'Klinotaxis (C. elegans)', ready: true },
  { id: 'orientation', label: 'Orientation', ready: true },
  { id: 'memory', label: 'Delayed response', ready: true },
  { id: 'attention', label: 'Selective attention', ready: true },
  { id: 'learning', label: 'Associative learning', ready: true },
  { id: 'about', label: 'About', ready: true },
];

export default function App() {
  const [page, setPage] = useState(() => parseHash().page);
  const explore = page === 'explore' || page.startsWith('explore/');
  useEffect(() => {
    const onHash = () => {
      const next = parseHash().page;
      setPage((prev) => { if (prev !== next) window.scrollTo(0, 0); return next; });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return (
    <>
      <header className="app-header">
        <h1><a href="#/explore" className="app-home">Evolutionary Agents</a></h1>
        <nav aria-label="Explorables">
          <a className="tab tab-explore" href="#/explore" aria-current={explore ? 'page' : undefined}>Explorable explanations</a>
        </nav>
        <nav aria-label="Lab pages" className="lab-nav">
          <span className="lab-label">Lab</span>
          {pages.map((p) => (
            <button key={p.id} className="tab" aria-current={page === p.id ? 'page' : undefined} disabled={!p.ready}
              title={p.ready ? undefined : 'Coming soon'} onClick={() => { window.location.hash = `#/${p.id}`; }}>
              {p.label}{!p.ready && ' (soon)'}
            </button>
          ))}
        </nav>
        <div className="spacer" />
        <span className="muted small app-tagline">Web port of Randall Beer's EvolutionaryAgents</span>
      </header>
      <Suspense fallback={<p className="muted" style={{ padding: 16 }}>Loading…</p>}>
        {page === 'explore' ? <ExploreHome /> : page === 'explore/ctrnn' ? <CtrnnExplorable key="xp-ctrnn" /> : page === 'explore/ctrnn-maps' ? <MapsExplorable key="xp-ctrnn-maps" /> : page === 'explore/walker' ? <WalkerExplorable key="xp-walker" /> : page === 'explore/chemotaxis' ? <ScentExplorable key="xp-scent" /> : page === 'explore/visual' ? <CatchExplorable key="xp-catch" /> : page === 'explore/guided' ? <GuidedExplorable key="xp-guided" /> : page === 'explore/relcat' ? <RelcatExplorable key="xp-relcat" /> : page === 'explore/minimal' ? <MinimalExplorable key="xp-minimal" /> : page === 'explore/learning' ? <LearningExplorable key="xp-learning" /> : page === 'explore/pce' ? <PceExplorable key="xp-pce" /> : page === 'explore/neuromod' ? <NeuromodExplorable key="xp-neuromod" /> : page === 'explore/rlctrnn' ? <RlctrnnExplorable key="xp-rlctrnn" /> : explore ? <ExploreHome /> : page === 'about' ? <AboutPage /> : page === 'visual' ? <VisualPage key="visual" /> : page === 'guided' ? <GuidedPage key="guided" /> : page === 'relcat' ? <RelcatPage key="relcat" /> : page === 'pce' ? <PcePage key="pce" /> : page === 'orientation' ? <OrientationPage key="orientation" /> : page === 'memory' ? <MemoryPage key="memory" /> : page === 'attention' ? <AttentionPage key="attention" /> : page === 'learning' ? <LearningPage key="learning" /> : page === 'chemotaxis' ? <ChemotaxisPage key="chemotaxis" /> : page === 'oscillator' ? <OscillatorPage key="oscillator" /> : <WalkerPage key="walker" />}
      </Suspense>
    </>
  );
}
