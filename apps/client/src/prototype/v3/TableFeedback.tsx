import {FloatNote} from './BoardSlots';
import type { MatchClientState } from '@fd/rules/match-session';
import { useEffect, useRef, useState } from 'react';
import { animationManager } from './vfx/AnimationManager';
import { V3RollingNumber } from './vfx/V3RollingNumber';

export function TablePower({ value, detail, modifier }: { value: number; detail?: string; modifier?:number }) {
  const [anchor,setAnchor]=useState<HTMLElement>();
  const [pinned,pin]=useState(false);
  const clear=()=>{setAnchor(undefined);pin(false)};
  const last = useRef(value);
  const [delta, setDelta] = useState(0);
  useEffect(() => {
    const change = value - last.current;
    last.current = value;
    setDelta(change);
    const timer = window.setTimeout(() => setDelta(0), 850);
    return () => window.clearTimeout(timer);
  }, [value]);
  return <button type="button" className="v3-medallion-power" onMouseEnter={e=>{if(!pinned)setAnchor(e.currentTarget)}} onMouseLeave={()=>{if(!pinned)clear()}}
    onClick={e=>{e.stopPropagation();if(pinned)clear();else{pin(true);setAnchor(e.currentTarget)}}} aria-label={`合计威力 ${value}`}>
    {anchor&&<FloatNote anchor={anchor} close={clear} title={'合计威力 '+value}>
      {(detail?.split(' · ')??['暂无公开明细']).map((line,i)=><div key={i}>{line}</div>)}
    </FloatNote>}
    威 <V3RollingNumber value={value} />
    {modifier !== undefined && modifier !== 0 && <small className={modifier>0?'gain':'loss'}
      title="已计入合计威力">{modifier>0?'+':''}{modifier}</small>}
    {delta !== 0 && <i key={value} className={delta > 0 ? 'gain' : 'loss'}>{delta > 0 ? '+' : ''}{delta}</i>}
  </button>;
}

export function TableSound({ phase }: {phase:string}) {
  const audio = useRef<AudioContext | null>(null);
  const [volume, setVolume] = useState(0);
  const previous = useRef(phase);
  useEffect(() => () => { void audio.current?.close(); }, []);
  useEffect(() => {
    const play = (frequency:number, duration=.12, type:OscillatorType='sine') => {
      const ctx = audio.current;
      if (!ctx || !volume || ctx.state !== 'running') return;
      const start = ctx.currentTime;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency,start);
      oscillator.frequency.exponentialRampToValueAtTime(frequency*.72,start+duration);
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(volume*.0007,start+.006);
      gain.gain.exponentialRampToValueAtTime(.00001,start+duration);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start+duration);
    };
    if (previous.current !== phase) play(660,.3);
    previous.current = phase;
    const stop = [
      animationManager.onResourceFloater(f => play(f.totalDelta > 0 ? 880 : 330)),
      animationManager.onCardFlight(f => {
        play(f.kind === 'draw' ? 345 : 185,.09,'triangle');
        if (f.kind === 'shuffle' && !f.delayMs && animationManager.getSettings().speed && !animationManager.getSettings().reduceMotion) {
          document.querySelector<HTMLElement>('.v3-table-root [data-self-attack-route-zone="deck"]')?.animate?.(
            [{transform:'none'}, {transform:'translateX(-5px) rotate(-4deg)'}, {transform:'translateX(5px) rotate(3deg)'}, {transform:'none'}],
            {duration:310,delay:260,iterations:2,easing:'ease-in-out'});
        }
      }),
      animationManager.onSkillEffectFeedback(() => play(740,.24)),
      animationManager.onCommandSpellBurst(() => play(494,.32)),
      animationManager.onCausalLink(() => play(392,.16)),
    ];
    return () => stop.forEach(off => off());
  }, [volume,phase]);
  return <label className="table-sound">音效
    <input aria-label="音效音量（零为静音）" type="range" min="0" max="100" value={volume}
      onChange={e => {
        if (!window.AudioContext) return;
        audio.current ??= new AudioContext();
        void audio.current.resume();
        setVolume(Number(e.target.value));
      }}/>
  </label>;
}

type Battle = MatchClientState['battleBreakdowns'][number];

export function BattleCue({ battles, speed, players, locations }: {
  battles: readonly Battle[];
  speed: number;
  players: ReadonlyMap<string,string>;
  locations: ReadonlyMap<string,string>;
}) {
  const seen = useRef(battles.length);
  const [queue, setQueue] = useState<Battle[]>([]);
  const current = queue[0];
  useEffect(() => {
    const from = seen.current;
    seen.current = battles.length;
    if (!speed || from > battles.length) setQueue([]);
    else if (from < battles.length) setQueue(q => [...q, ...battles.slice(from)]);
  }, [battles, speed]);
  useEffect(() => {
    if (!current || !speed) return;
    const node = document.querySelector<HTMLElement>(`.v3-loc-card[data-location-id="${current.battlefieldId}"]`);
    node?.classList.add('is-scoring');
    const timer = window.setTimeout(() => setQueue(q => q.slice(1)), 1400 / speed);
    return () => {
      node?.classList.remove('is-scoring');
      window.clearTimeout(timer);
    };
  }, [current, speed]);
  if (!current || !speed) return null;
  return <aside className="table-score" aria-label="战场结算">
    <strong>{locations.get(current.battlefieldId) ?? current.battlefieldId}</strong>
    <div role="status" key={current.battlefieldId}>
      {current.participantBreakdowns.map((p,i) => <span key={p.playerId}
        style={{animationDelay: `${i * 65 / speed}ms`}}
        className={current.winnerPlayerIds.includes(p.playerId) ? 'winner' : ''}>
        {players.get(p.playerId) ?? p.playerId} {p.basePower}
        {p.totalModifier !== 0 && ` ${p.totalModifier > 0 ? '+' : ''}${p.totalModifier} → ${p.effectivePower}`}
        {current.winnerPlayerIds.includes(p.playerId) && ' · 胜'}
      </span>)}
    </div>
    <button type="button" onClick={() => setQueue([])}>跳过结算演出</button>
  </aside>;
}
