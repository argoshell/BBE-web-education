// Home page: the explorables as a tree, each explorable after the ones it builds on. The lab pages hold the full
// all-in-one tools.

import { ExploreTrees } from './tree/ExploreTree';
import './explore.css';

export function ExploreHome() {
  return (
    <div className="xh">
      <header className="xh-hero">
        <div className="xp-kicker">Explorable explanations</div>
        <h1>Evolved brains and bodies, one idea at a time</h1>
        <p>
          Each explorable takes one model system and builds it up piece by piece: you read a little, change something,
          predict what will happen, and see whether you were right. They start where Randall Beer&apos;s evolutionary
          robotics did, with W. Ross Ashby&apos;s <i>Design for a Brain</i>: a machine that adapts by staying stable. Then
          come Beer&apos;s neural circuits and the agents evolved to use them, and the robots that took up Ashby&apos;s idea.
          Each one comes after the explorables it builds on. Tap one to see what it is about.
        </p>
      </header>
      <ExploreTrees />
      <h2 className="xh-section-title">The lab</h2>
      <p className="secondary" style={{ maxWidth: 720, fontSize: 15, lineHeight: 1.6 }}>
        The lab pages along the top hold the complete tools for each system: every parameter, analysis, information
        measure and in-browser evolution, all on one page. They are best once you know what you&apos;re looking at.
      </p>
    </div>
  );
}
