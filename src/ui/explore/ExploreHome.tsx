// Home page: an intro that follows the opening of Beer's (2023) essay, then the explorables as chapters in the essay's
// order (docs/framing-review.md, F1 and F2). The lab pages hold the full all-in-one tools.

import { ChapterMap } from './tree/ChapterMap';
import './explore.css';

export function ExploreHome() {
  return (
    <div className="xh">
      <header className="xh-hero">
        <div className="xp-kicker">Explorable explanations</div>
        <h1>Brain, body and world, one idea at a time</h1>
        <p>
          Dynamical ideas about brains and behaviour go back at least to W. Ross Ashby&apos;s <i>Design for a Brain</i>, and
          returned in force in the late 1980s and 1990s across psychology, neuroscience, robotics and philosophy. Randall
          Beer has spent the decades since building them into a framework for understanding behaviour, cognitive or
          otherwise.
        </p>
        <p>
          In outline: a living thing has to keep itself going, and behaviour is how it does so. Behaviour belongs to the
          coupled system of nervous system, body and environment, not to the brain alone. Internal state, deep and spread
          over many timescales, lets an agent use the regularities of its world; memory, decisions and learning come from
          there. And the most sophisticated abilities are elaborations of simpler ones, so start with the simplest.
        </p>
        <p>
          The framework joins dynamical systems theory with situated and embodied cognition, ecological psychology,
          enaction, neuroethology, artificial life and biogenic approaches. Its method is the one these pages follow:
          build small brain–body–environment models one behaviour at a time, evolve them, then take them apart with the
          mathematics of dynamics and, where it helps, information theory. The chapters below follow his argument in the
          order of his essay{' '}
          <a href="https://doi.org/10.1111/tops.12686" target="_blank" rel="noreferrer">
            &ldquo;On the proper treatment of dynamics in cognitive science&rdquo;
          </a>. One chapter is added: adaptivity, following Di Paolo (2005), after the chapter on brain, body and world.
          Tap an explorable to see what it is about.
        </p>
      </header>
      <ChapterMap />
      <h2 className="xh-section-title">The lab</h2>
      <p className="secondary" style={{ maxWidth: 720, fontSize: 15, lineHeight: 1.6 }}>
        The lab pages along the top hold the complete tools for each system: every parameter, analysis, information
        measure and in-browser evolution, all on one page. They are best once you know what you&apos;re looking at.
      </p>
    </div>
  );
}
