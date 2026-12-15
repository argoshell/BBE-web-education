// Home page: the explorables as a map, numbered steps to start on and then branches in any order, each explorable after
// the ones it builds on. The lab pages hold the full all-in-one tools.

import { ExploreMap } from './tree/ExploreTree';
import './explore.css';

export function ExploreHome() {
  return (
    <div className="xh">
      <header className="xh-hero">
        <div className="xp-kicker">Explorable explanations</div>
        <h1>Behaviour and learning, one idea at a time</h1>
        <p>
          In <i>Design for a Brain</i>, W. Ross Ashby asked how a machine could learn to behave well when nothing inside
          it knows what behaving well means. Decades later, Randall Beer began evolving tiny neural circuits for
          simulated bodies, to ask what behaviour is when brain, body and world act as one system.
        </p>
        <p>
          Between them they make a long argument about what behaviour and learning are. These explorables follow it,
          one model system at a time: you read a little, change something, predict what will happen, and see whether
          you were right. Start with the steps below; after them, take the branches in any order. Tap one to see what
          it is about.
        </p>
      </header>
      <ExploreMap />
      <h2 className="xh-section-title">The lab</h2>
      <p className="secondary" style={{ maxWidth: 720, fontSize: 15, lineHeight: 1.6 }}>
        The lab pages along the top hold the complete tools for each system: every parameter, analysis, information
        measure and in-browser evolution, all on one page. They are best once you know what you&apos;re looking at.
      </p>
    </div>
  );
}
