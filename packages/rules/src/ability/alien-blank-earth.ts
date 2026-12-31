import type { ResponseWindow } from './types';
import { EVENT_PLACEMENT_REVEALED } from './event-challenge';
import type { EventPlacementState, GameState } from '../schema/game';
import { ALIEN_CLIMAX_IDS, ALIEN_GOD_MASTER, registeredAlienGod } from './olga-olive-branch';

export function blankEarthIsCurrent(state: GameState): boolean {
  return ((state.round.roundNumber === 9 && state.currentSituationCardId === ALIEN_CLIMAX_IDS[0]) ||
    (state.round.roundNumber > 9 && state.extraActiveSituationCardIds?.includes(ALIEN_CLIMAX_IDS[0])===true)) &&
    !!registeredAlienGod(state);
}

/** Only event abilities consult this gate. Printed scoring and ordinary locality do not. */
export function eventAffectsPlayer(state: GameState, placement: Pick<EventPlacementState,'ruleInstanceId'>, playerId: string): boolean {
  if (!blankEarthIsCurrent(state)) return true;
  return state.players.some(player => player.id === playerId && player.status === 'active' &&
    player.masterCardId === ALIEN_GOD_MASTER &&
    state.abilityRuntime?.abilityUsage[whiteoutKey(placement.ruleInstanceId,'avoid')] !== state.round.roundNumber);
}
export const WHITEOUT_RESPONSE = 'whiteout.avoid_event';
const whiteoutKey=(instance:string|undefined, choice:'avoid'|'done')=>'whiteout.event.'+choice+':'+(instance??'');
const owner=(state:GameState)=>state.players.find(player=>player.status==='active'&&player.masterCardId===ALIEN_GOD_MASTER);

/** Carries only the actual already-public physical placement and the existing room pool ID for its follow-up. */
export function offerWhiteoutResponse(state:GameState,source:EventPlacementState,ordinaryPoolId?:string):boolean {
  const r=state.abilityRuntime, actor=owner(state);
  if(!r||!actor||!blankEarthIsCurrent(state)||source.visibility.scope!=='public'||!source.ruleInstanceId||!source.publicRevealId)return false;
  if(r.abilityUsage[whiteoutKey(source.ruleInstanceId,'done')]===state.round.roundNumber)return false;
  if(r.responseWindows.some(w=>w.opens===WHITEOUT_RESPONSE&&w.event.id===source.publicRevealId))return true;
  r.responseWindows.push({
    id:source.publicRevealId+':whiteout:'+r.events.length,kind:'response',opens:WHITEOUT_RESPONSE,controllerId:actor.id,
    choices:[{cardInstanceId:source.ruleInstanceId,abilityId:WHITEOUT_RESPONSE,controllerId:actor.id}],
    event:{id:source.publicRevealId,type:EVENT_PLACEMENT_REVEALED,revealedKind:'event',revealedId:source.eventCardId,
      sourceCardId:source.ruleInstanceId,locationId:source.locationId},
    passBehavior:'decline_this_window',order:'turn_order',
  });
  r.events.push({type:'whiteout_event_offered',playerId:actor.id,visibility:actor.id,sourceCardId:source.ruleInstanceId,
    triggerEventId:source.publicRevealId,...(ordinaryPoolId?{details:{ordinaryPoolId}}:{})});
  return true;
}

export function whiteoutWindowSource(state:GameState,w:ResponseWindow) {
  const r=state.abilityRuntime;
  const controller=owner(state);
  if(!r||!controller||!blankEarthIsCurrent(state)||w.kind!=='response'||w.opens!==WHITEOUT_RESPONSE||
    w.controllerId!==controller.id||w.event.type!==EVENT_PLACEMENT_REVEALED||w.event.revealedKind!=='event'||
    !w.event.id.startsWith('public-event-reveal:'+state.round.roundNumber+'-')||
    w.passBehavior!=='decline_this_window'||w.order!=='turn_order'||w.choices.length!==1)return;
  const prefix=w.event.id+':whiteout:';
  const ordinal=w.id.startsWith(prefix)?w.id.slice(prefix.length):'';
  if(!/^(0|[1-9][0-9]*)$/.test(ordinal)||!Number.isSafeInteger(Number(ordinal)))return;
  const choice=w.choices[0]!;
  const placements=state.eventPlacements.filter(p=>p.visibility.scope==='public'&&p.ruleInstanceId===choice.cardInstanceId&&
    p.publicRevealId===w.event.id&&p.eventCardId===w.event.revealedId&&p.locationId===w.event.locationId);
  const placement=placements.length===1?placements[0]:undefined;
  if(!placement||!placement.ruleInstanceId||choice.abilityId!==WHITEOUT_RESPONSE||choice.controllerId!==controller.id||
    choice.cardInstanceId!==w.event.sourceCardId||r.abilityUsage[whiteoutKey(placement.ruleInstanceId,'done')]===state.round.roundNumber)return;
  const fact=r.events[Number(ordinal)];
  if(!fact||fact.type!=='whiteout_event_offered'||fact.triggerEventId!==w.event.id||fact.sourceCardId!==placement.ruleInstanceId||
    fact.playerId!==controller.id||fact.visibility!==controller.id)return;
  const ordinaryPoolId=fact.details?.ordinaryPoolId;
  return {placement,ordinaryPoolId:typeof ordinaryPoolId==='string'?ordinaryPoolId:undefined};
}

export function commitWhiteoutResponse(state:GameState,w:ResponseWindow,avoid:boolean) {
  const source=whiteoutWindowSource(state,w);
  if(!source)return;
  const usage=state.abilityRuntime!.abilityUsage, instance=source.placement.ruleInstanceId;
  usage[whiteoutKey(instance,'done')]=state.round.roundNumber;
  if(avoid)usage[whiteoutKey(instance,'avoid')]=state.round.roundNumber;
  return source;
}