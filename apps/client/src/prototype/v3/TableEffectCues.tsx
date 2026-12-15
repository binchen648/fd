import { useLayoutEffect, useState } from 'react';
import type { InspectableCard } from '../../state/playtest-fixture-loader';
import type { Terminal } from './table-visual-stream';

export const visibleEffectFace = (card?:InspectableCard) => card && card.visibility !== '暗置' &&
  card.name !== '暗置卡' && card.name !== card.definitionId && card.name !== card.instanceId ? card : undefined;

export function confirmedEffect(event: Terminal) {
  if (event.resolutionStatus === 'cancelled' || event.resolutionStatus === 'declined') return undefined;
  if (event.effectOutcome === 'blocked') return event.resolutionStatus === 'negated' ? 'blocked' : undefined;
  return event.effectOutcome;
}

export function exactEffectHits(outcomes: readonly Terminal[], cards: ReadonlyMap<string,InspectableCard>) {
  const seen = new Set<string>();
  return outcomes.flatMap(event => {
    const outcome = confirmedEffect(event);
    if (!outcome || outcome === 'no_change') return [];
    const source = visibleEffectFace(cards.get((event.responseCardInstanceId ?? event.cardInstanceId) ?? ''));
    const tone = source ? event.abilityCategory ?? 'skill' : 'skill';
    const authorized = [
      ...(event.targetCardInstanceIds ?? []).filter(id => visibleEffectFace(cards.get(id))).map(id=>({kind:'card' as const,id})),
      ...(event.affectedLocationIds ?? []).map(id=>({kind:'location' as const,id})),
    ];
    return authorized.flatMap(hit => {
      const key = hit.kind + ':' + hit.id;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{...hit,key,tone,outcome}];
    });
  }).slice(0,7);
}

export function TableEffectCues({outcomes,cards,speed}: {
  outcomes:readonly Terminal[];
  cards:ReadonlyMap<string,InspectableCard>;
  speed:number;
}) {
  const [hits,setHits] = useState<Array<ReturnType<typeof exactEffectHits>[number] & {rect:DOMRect}>>([]);
  useLayoutEffect(()=>{
    if (!speed || !outcomes.length || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setHits([]);
      return;
    }
    const table=document.querySelector('.v3-table-root');
    if (!table) return;
    const visible = (node:Element) => {
      const r=node.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.bottom>0 && r.right>0 && r.left<window.innerWidth && r.top<window.innerHeight;
    };
    const targets = exactEffectHits(outcomes,cards).flatMap(hit=>{
      const attr = hit.kind === 'card' ? 'data-card-id' : 'data-location-id';
      const el = [...table.querySelectorAll('['+attr+']')].find(n=>n.getAttribute(attr)===hit.id&&visible(n));
      return el ? [{...hit,rect:el.getBoundingClientRect()}] : [];
    });
    setHits(targets);
    // Do not leave a highlight floating over the wrong card after a layout or scroll change.
    const clear = ()=>setHits([]);
    window.addEventListener('resize',clear);
    window.addEventListener('scroll',clear,true);
    return ()=>{window.removeEventListener('resize',clear);window.removeEventListener('scroll',clear,true);};
  },[outcomes,cards,speed]);
  return <div className="chain-exact-cues" aria-hidden="true">{hits.map(({key,kind,tone,outcome,rect})=>
    <i key={outcomes[0]?.eventId+key} className="chain-exact-hit" data-hit-kind={kind} data-hit-tone={tone} data-hit-outcome={outcome}
      style={{left:rect.left,top:rect.top,width:rect.width,height:rect.height}} />)}</div>;
}
