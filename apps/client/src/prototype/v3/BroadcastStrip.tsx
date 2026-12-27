import { useEffect, useState } from 'react';
import type { MatchSessionLogEntry } from '@fd/rules/match-session';
import { facedownActivationNotice } from './facedown-activation-notice';

type Receipt = Pick<MatchSessionLogEntry, 'type' | 'payload' | 'round'>;

// Log messages can be engine identifiers. Only use projected labels and typed fields.
export function settlementText(logs: readonly Receipt[], locations: ReadonlyMap<string, string>, viewerPlayerId?: string) {
  const lines = new Set<string>();
  for (const log of logs) {
    const id = log.payload?.battlefieldId;
    const place = typeof id === 'string' ? locations.get(id) : undefined;
    if (log.type==='dispatch_ok' && Array.isArray(log.payload?.tableJournal)) {
      for (const fact of log.payload.tableJournal) {
        const notice = facedownActivationNotice(fact, viewerPlayerId);
        if (notice) lines.add(notice);
      }
    }
    switch (log.type) {
      case 'battle_resolved': lines.add((place ?? '') + '战斗结算完成'); break;
      case 'standard_round_end_resolved': lines.add('第 ' + log.round + ' 回合结算完成'); break;
      case 'final_scoring': lines.add('最终计分完成'); break;
      case 'recon_vp': lines.add('侦察战果已结算'); break;
      case 'location_vp': lines.add((place ?? '地点') + '战果已结算'); break;
      case 'effect_vp': lines.add('效果战果已结算'); break;
    }
  }
  return [...lines].join(' · ');
}

type Tone = 'shield' | 'defeat' | 'vp' | 'settlement';
type Clear = (value: null) => void;
type Props = Record<Tone, string | null> & Record<`clear${Capitalize<Tone>}`, Clear>;
const labels = {shield:'护盾提示', defeat:'败北提示', vp:'战果提示', settlement:'结算播报'};

function Notice({text, tone, clear, paused}: {text:string; tone:Tone; clear:Clear; paused:boolean}) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (paused) { setLeaving(false); return; }
    const fade = window.setTimeout(() => setLeaving(true), 5800);
    const hide = window.setTimeout(() => clear(null), 6100);
    return () => { window.clearTimeout(fade); window.clearTimeout(hide); };
  }, [paused, clear]);
  return <div className={'v3-broadcast-pill is-' + tone} data-leaving={leaving}>
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d={tone === 'vp' ? 'M6 3h12v5q0 7-6 7T6 8ZM6 5H2q0 7 6 7M18 5h4q0 7-6 7M12 15v5M7 21h10'
        : tone === 'shield' ? 'M12 2 3 6v5q0 7 9 11 9-4 9-11V6Z'
        : 'M12 1 22 12 12 23 2 12ZM8 12l3 3 5-6'}/>
    </svg>
    <span title={text}>{text}</span>
    <button type="button" className="v3-broadcast-close" aria-label={'关闭' + labels[tone]} onClick={() => clear(null)}>×</button>
  </div>;
}

export function BroadcastStrip(props: Props) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const items: [Tone, Clear][] = [['shield', props.clearShield], ['defeat', props.clearDefeat],
    ['vp', props.clearVp], ['settlement', props.clearSettlement]];
  if (!items.some(([tone])=>props[tone])) return null;
  return <div className="v3-broadcast-strip" role="status" aria-label="战果、护盾与结算播报条"
    onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)}
    onFocus={()=>setFocus(true)} onBlur={()=>setFocus(false)}>
    {items.map(([tone, clear]) => {
      const text = props[tone];
      return text && <Notice key={tone + text} tone={tone} text={text} clear={clear} paused={hover || focus}/>;
    })}
  </div>;
}
