import { useLayoutEffect, useRef, useState } from 'react';
import type { InspectableCard } from '../../state/playtest-fixture-loader';
import { interactionFace } from './target-choice-display';
import type { Terminal } from './table-visual-stream';
import { viewportRectToStageRect, type RectLike } from './vfx/stage-coords';

export const visibleEffectFace = (card?:InspectableCard, viewer?:string) => card && interactionFace(card, viewer) &&
  card.name !== '暗置卡' && card.name !== card.definitionId && card.name !== card.instanceId ? card : undefined;

export function confirmedEffect(event: Terminal) {
  if (event.resolutionStatus === 'cancelled' || event.resolutionStatus === 'declined') return undefined;
  if (event.effectOutcome === 'blocked') return event.resolutionStatus === 'negated' ? 'blocked' : undefined;
  return event.resolutionStatus === 'resolved' ? event.effectOutcome : undefined;
}

export function exactEffectHits(outcomes: readonly Terminal[], cards: ReadonlyMap<string,InspectableCard>,
  previousPublicAnchors?: Pick<ReadonlyMap<string,unknown>,'has'>, viewerPlayerId?:string) {
  const seen = new Set<string>();
  return outcomes.flatMap(event => {
    const outcome = confirmedEffect(event);
    if (!outcome || outcome === 'no_change') return [];
    const source = visibleEffectFace(cards.get((event.responseCardInstanceId ?? event.cardInstanceId) ?? ''), viewerPlayerId);
    const tone = source ? event.abilityCategory ?? 'skill' : 'skill';
    const authorized = [
      ...(event.targetCardInstanceIds ?? []).filter(id => visibleEffectFace(cards.get(id), viewerPlayerId) || previousPublicAnchors?.has(id)).map(id=>({kind:'card' as const,id})),
      ...(event.targetPlayerIds ?? []).map(id=>({kind:'player' as const,id})),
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

export function TableEffectCues({outcomes,cards,speed,viewerPlayerId}: {
  viewerPlayerId?:string;
  outcomes:readonly Terminal[];
  cards:ReadonlyMap<string,InspectableCard>;
  speed:number;
}) {
  const [hits,setHits] = useState<Array<ReturnType<typeof exactEffectHits>[number] & {rect:RectLike}>>([]);
  const previous = useRef(new Map<string,RectLike>());
  const departed = useRef(new Map<string,{rect:RectLike;until:number}>());
  useLayoutEffect(()=>{
    if (!speed) {
      previous.current.clear();
      departed.current.clear();
      setHits([]);
      return;
    }
    const table=document.querySelector('.v3-table-root');
    if (!table) return;
    const visible = (node:Element) => {
      const r=node.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.bottom>0 && r.right>0 && r.left<window.innerWidth && r.top<window.innerHeight;
    };
    // Capture only public physical cards. A committed close can remove or turn
    // the target face down in the same paint; show the cue at its last visible spot,
    // not at an opaque substitute or an identifier that was never visible.
    const publicRects = new Map<string,RectLike>();
    for (const el of table.querySelectorAll('[data-card-id]')) {
      const id=el.getAttribute('data-card-id');
      if(id && cards.get(id)?.visibility==='公开' && visibleEffectFace(cards.get(id), viewerPlayerId) && visible(el))
        publicRects.set(id,viewportRectToStageRect(el.getBoundingClientRect()));
    }
    const now=performance.now();
    for (const [id,position] of departed.current) if (position.until < now || publicRects.has(id)) departed.current.delete(id);
    for (const [id,rect] of previous.current) if (!publicRects.has(id)) departed.current.set(id,{rect,until:now+1200});
    const measureHits = () => exactEffectHits(outcomes,cards,departed.current,viewerPlayerId).flatMap(hit=>{
      const attr = hit.kind === 'card' ? 'data-card-id' : hit.kind === 'player' ? 'data-vfx-anchor' : 'data-location-id';
      const value = hit.kind === 'player' ? 'player:' + hit.id : hit.id;
      const mayResolveMountedFace = hit.kind !== 'card' || visibleEffectFace(cards.get(hit.id), viewerPlayerId);
      const el = mayResolveMountedFace
        ? [...table.querySelectorAll('['+attr+']')].find(n=>n.getAttribute(attr)===value&&visible(n))
        : undefined;
      const rect = el ? viewportRectToStageRect(el.getBoundingClientRect()) : hit.kind === 'card' ? departed.current.get(hit.id)?.rect : undefined;
      return rect ? [{...hit,rect}] : [];
    });
    previous.current = publicRects;
    setHits(measureHits());
    const refreshAnchors = () => {
      // Cached positions of departed cards are not valid after geometry changes.
      // Mounted anchors can be measured again without cancelling the live receipt.
      previous.current.clear();
      departed.current.clear();
      if (outcomes.length) setHits(measureHits());
    };
    window.addEventListener('resize',refreshAnchors);
    window.addEventListener('scroll',refreshAnchors,true);
    return ()=>{window.removeEventListener('resize',refreshAnchors);window.removeEventListener('scroll',refreshAnchors,true);};
  },[outcomes,cards,speed,viewerPlayerId]);
  return <div className="chain-exact-cues" aria-hidden="true">{hits.map(({key,kind,tone,outcome,rect})=>
    <i key={outcomes[0]?.eventId+key} className="chain-exact-hit" data-hit-kind={kind} data-hit-tone={tone} data-hit-outcome={outcome}
      style={{left:rect.left,top:rect.top,width:rect.width,height:rect.height}} />)}</div>;
}
