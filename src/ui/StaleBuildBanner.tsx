// Asks the reader to reload when the site was deployed again after this page was opened and a part of the old
// build can no longer be loaded (see staleBuild.ts).

import { useSyncExternalStore } from 'react';
import { staleBuild } from './staleBuild';

export function StaleBuildBanner() {
  const stale = useSyncExternalStore(staleBuild.subscribe, staleBuild.get);
  if (!stale) return null;
  return (
    <div role="alert" className="card stale-build">
      <span>This site has been updated since you opened the page, and parts of it can't load until you reload.</span>
      <button className="btn" onClick={() => window.location.reload()}>Reload</button>
    </div>
  );
}
