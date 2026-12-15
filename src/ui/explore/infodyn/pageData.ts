// The agents and analyses behind "Two lenses on one agent": the lab's passive and active presets, analysed once per
// page in the analysis worker and shared with every figure.

import { createContext, useMemo } from 'react';
import { infoPresets, presetNet } from '../../../sim/agents/infodyn';
import type { CueAnalysis, ProbeAnalysis } from '../../../sim/agents/infodyn/analysis';
import { decode, type InfoNet } from '../../../sim/agents/infodyn/model';
import { useJob } from '../../hooks/useJob';
import type { InfoPair } from './useLiveInfo';

/** The agent the page follows: the lab's passive preset. */
export function pageNet(): InfoNet {
  return infoPresets.some((p) => p.id === 'passive') ? presetNet('passive') : decode(new Array(46).fill(0));
}

const SIZES = [20, 25, 30, 35, 40, 45, 50];
export const randomPair = (): InfoPair => {
  const cue = SIZES[Math.floor(Math.random() * SIZES.length)];
  let probe = cue;
  while (probe === cue) probe = SIZES[Math.floor(Math.random() * SIZES.length)];
  return { cue, probe };
};

export interface PageData {
  passive: { net: InfoNet; cue?: CueAnalysis; probe?: ProbeAnalysis };
  active: { net: InfoNet; cue?: CueAnalysis; probe?: ProbeAnalysis };
}

export const DataContext = createContext<PageData | null>(null);

/** Runs the lab's analyses for the page's two agents in the analysis worker. */
export function usePageData(): PageData {
  const passiveNet = useMemo(() => presetNet('passive'), []), activeNet = useMemo(() => presetNet('active'), []);
  const pc = useJob('infodyn.cue', passiveNet), pp = useJob('infodyn.probe', passiveNet);
  const ac = useJob('infodyn.cue', activeNet), ap = useJob('infodyn.probe', activeNet);
  return useMemo(() => ({
    passive: { net: passiveNet, cue: pc.value, probe: pp.value },
    active: { net: activeNet, cue: ac.value, probe: ap.value },
  }), [passiveNet, activeNet, pc.value, pp.value, ac.value, ap.value]);
}

