// Home page: the explorables as two trees, each explorable after the ones it builds on. The lab pages hold the full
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
          predict what will happen, and see whether you were right. They form two trees. Most come from Randall Beer&apos;s
          evolutionary robotics and start from the neural circuit the others use; the rest go back to W. Ross Ashby&apos;s{' '}
          <i>Design for a Brain</i> and the work that followed it. Each one comes after the explorables it builds on. Tap
          one to see what it is about.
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
