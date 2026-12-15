// The live arena for "Two lenses on one agent": the agent, its seven rays (bold where they meet the object), and the
// falling cue or probe.

import { MaxRayLength, VisualAngle } from '../../../sim/agents/visual/body';
import { AGENT_TOP } from '../../../sim/agents/infodyn/model';
import { useCanvas } from '../../hooks/useCanvas';
import { useTheme, withAlpha } from '../../theme';
import type { LiveInfo } from './useLiveInfo';

export function World({ g, height = 250 }: { g: LiveInfo; height?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const R = AGENT_TOP, top = R + MaxRayLength + 100 + 8, bottom = -R - 8, H = top - bottom;
    const s = Math.min(w / 300, h / H), X = (x: number) => w / 2 + x * s, Y = (y: number) => h - (y - bottom) * s;
    ctx.fillStyle = theme.surface2;
    ctx.fillRect(0, 0, w, h);
    for (let j = 0; j < 7; j++) {
      const th = -VisualAngle / 2 + (j * VisualAngle) / 6, act = g.sensors[j], len = MaxRayLength * (1 - act);
      const x1 = g.x + R * Math.sin(th), y1 = R * Math.cos(th);
      ctx.strokeStyle = act > 0 ? theme.text : withAlpha(theme.muted, 0.4);
      ctx.lineWidth = act > 0 ? 1.4 : 0.8;
      ctx.beginPath(); ctx.moveTo(X(x1), Y(y1)); ctx.lineTo(X(x1 + len * Math.sin(th)), Y(y1 + len * Math.cos(th))); ctx.stroke();
    }
    ctx.fillStyle = g.stage === 0 ? theme.text2 : theme.text;
    ctx.beginPath(); ctx.arc(X(0), Y(g.objLow + g.objR), g.objR * s, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = theme.accent;
    ctx.beginPath(); ctx.arc(X(g.x), Y(0), R * s, 0, 2 * Math.PI); ctx.fill();
    ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = theme.text2;
    ctx.fillText(g.stage === 0 ? `cue: radius ${g.pair.cue}` : `probe: radius ${g.pair.probe} (cue was ${g.pair.cue})`, 8, 8);
    if (g.stage === 1) ctx.fillText(g.pair.probe < g.pair.cue ? 'smaller: catch it' : 'larger: avoid it', 8, 26);
  }, [g.x, g.objLow, g.stage, g.pair, g.sensors, theme]);
  return <div ref={boxRef} className="canvas-box" style={{ borderRadius: 6, overflow: 'hidden' }}><canvas ref={canvasRef} role="img" aria-label={`The agent, its seven rays and the falling ${g.stage === 0 ? 'cue' : 'probe'}`} /></div>;
}
