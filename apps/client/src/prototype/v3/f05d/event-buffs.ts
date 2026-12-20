import type { MatchClientState } from '@fd/rules/match-session';

type View = MatchClientState['view'];
type Board = NonNullable<NonNullable<View['boardLocations']>['shinto']>;
type Source = NonNullable<Board['eventSources']>[number];
interface EventBuff { key: string; name: string; field: string; details: string[] }

function samePlacement(a: Source, b: Source) {
  return a.definitionId===b.definitionId && a.placementLocationId===b.placementLocationId &&
    a.battlefieldId===b.battlefieldId && a.publicRevealId===b.publicRevealId;
}
function locationEffect(effect: Board['effects'][number]) {
  switch (effect.kind) {
    case 'terrain_disabled': return '基础地利无效';
    case 'terrain_omitted': return '地利不计入战斗威力';
    case 'terrain_add': return Number.isSafeInteger(effect.value) ? '地利 '+(effect.value!>0?'+':'')+effect.value : undefined;
    case 'blocks_entry': return '限制进入';
    case 'blocks_exit': return '限制离开';
    case 'entry_fee': return '进入需支付费用';
    default: return undefined; // A printed event VP pool is not a buff or a payment.
  }
}

/** Neither history nor printed card text establishes a current event modifier. */
export function currentEventBuffs(view: View | undefined, player: string | undefined, labels?: ReadonlyMap<string,string>) {
  const result=new Map<string,EventBuff>();
  if (!view?.boardLocations || !player || !labels) return [];
  const fields=new Set<string | null | undefined>([view.players?.find(p=>p.id===player)?.locationId,
    ...(view.extraPlayerPresences??[]).filter(p=>p.playerId===player).map(p=>p.locationId)]);
  for (const [id, board] of Object.entries(view.boardLocations)) {
    if (!fields.has(id)) continue;
    if (!board || board.closed) continue;
    const sources=board.eventSources??[];
    for (const source of sources) {
      const field=labels.get(id);
      if (!source.name || !field || sources.filter(s=>samePlacement(s,source)).length!==1) continue;
      const details:string[]=[];
      if (sources.filter(s=>s.definitionId===source.definitionId).length===1) {
        for (const effect of board.effects??[]) {
          const text=effect.sourceId===source.definitionId && locationEffect(effect);
          if (text && !details.includes(text)) details.push(text);
        }
      }
      for (const card of view.cards??[]) {
        if (card.zone!=='attack_area' || (card.controllerPlayerId??card.ownerPlayerId)!==player ||
          !card.publiclyVisible || card.faceDown || !card.definitionId) continue;
        for (const step of card.powerBreakdown??[]) {
          if (step.stage==='event' && step.eventSource && samePlacement(step.eventSource,source) &&
              Number.isSafeInteger(step.before) && Number.isSafeInteger(step.after) && step.before!==step.after) {
            details.push((card.effectiveName || '攻击牌')+'：'+step.before+' → '+step.after);
          }
        }
      }
      if (details.length) {
        const key=JSON.stringify([id,source.definitionId,source.placementLocationId,source.publicRevealId]);
        result.set(key,{key,field,name:source.name,details});
      }
    }
  }
  return [...result.values()];
}
