// A small animated sketch of each explorable's system, for the home page's tree and its cards (drawings in
// iconArt.tsx, animations in tree.css). They pause off screen and stay still for readers who ask for reduced motion.

import { ICONS } from './iconArt';

export function ExplorableIcon({ id, size = 44 }: { id: string; size?: number }) {
  const Icon = ICONS[id];
  return (
    <svg className="xt-icon" viewBox="0 0 48 48" width={size} height={size} aria-hidden focusable="false">
      {Icon ? <Icon /> : <circle className="st" cx="24" cy="24" r="12" />}
    </svg>
  );
}
