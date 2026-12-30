import { isCurrentNativeRoundAttemptEvent } from './round-attempt-event';
import { doHasProcessedEvent } from '../do-incremental-capture';
import type { GameState } from '../schema/game';
import type { AbilityEvent } from './types';
import { battleLossWaiverEventId, BATTLE_LOSS_WAIVER_RECEIPT } from './battle-loss-waiver';

export const VAJRA_CLOSE='sc-musashi-original-noble-phantasm.close-after-win';

// A personal win must never change scoring winners or grant unrelated win rewards.
export function vajraWinners(s: GameState, event: AbilityEvent): string[] {
 const r=s.abilityRuntime, field=event.battlefieldId, round=s.round.roundNumber;
 if (!r || !field || event.type!=='after_battle_result_determined' || event.id!==event.resultId ||
     event.battlePhaseResolutionId!=='battle-phase:'+round) return [];
 // The scoring queue may already have cleared battleResults. Only a signed
 // highest-power loss response from this battlefield and round qualifies.
 return s.players.filter(({id:p})=>{
   const trigger=battleLossWaiverEventId(round,field,p);
   return doHasProcessedEvent(r.processedEvents,trigger) &&
     !event.battleResult?.winners.includes(p) && !event.battleResult?.loserIds.includes(p) &&
     r.events.some(e=>e.type===BATTLE_LOSS_WAIVER_RECEIPT && e.playerId===p &&
       e.abilityId==='sc-musashi-original-noble-phantasm.vajra' && e.triggerEventId===trigger &&
       e.resultId==='battle-result:'+round+':'+field && e.battlefieldId===field);
 }).map(player=>player.id);
}

export function vajraWinKey(resultId:string,p:string){return 'musashi-vajra:'+resultId+':'+p;}

export function musashiContestWin(s:GameState,p:string,e?:AbilityEvent):boolean {
 const r=s.abilityRuntime,id=e?.resultId;
 if(!r||!e||!id||!doHasProcessedEvent(r.processedEvents,id))return false;
 const fact=r.trustedBattleResultSnapshots?.[id];
 if(!fact||fact.battlePhaseResolutionId!=='battle-phase:'+s.round.roundNumber||fact.battleId!==e.battleId)return false;
 const personal=doHasProcessedEvent(r.processedEvents,vajraWinKey(id,p));
 if(e.type==='after_battle_result_determined')return e.id===id && personal;
 if(e.type!=='after_controller_wins_battle'||e.playerId!==p||e.id!==id+':win:'+p||
    !doHasProcessedEvent(r.processedEvents,e.id)||!fact.winners.includes(p)||!fact.battleParticipantIds.includes(p))return false;
 // Suppressed losers are excluded from the scoring event but still took part.
 return fact.battleParticipantIds.some(other=>other!==p) ||
   s.players.some(other=>other.id!==p && doHasProcessedEvent(r.processedEvents,vajraWinKey(id,other.id)));
}

export const WHEEL_CARD='servant.musashi.skill.sc-musashi-six-wheels';
export const WHEEL_ABILITY='sc-musashi-six-wheels.gain';
export const WHEEL_TARGET='unowned_wheel';
export const WHEEL_EFFECT='claim_unowned_wheel';
export const WHEELS=['earth','wind','water','fire','void'] as const;
type Wheel=typeof WHEELS[number];

function mask(s:GameState,p:string):number {
 const v=s.abilityRuntime?.structuredPlayerFlagsByPlayer?.[p]?.musashiWheelMask??0;
 return Number.isInteger(v)&&v>=0&&v<=31?v:-1;
}
export function hasWheel(s:GameState,p:string,id:Wheel):boolean {
 const n=mask(s,p);return n>=0&&(n&(1<<WHEELS.indexOf(id)))!==0;
}
export function wheelCount(s:GameState,p:string):number {return WHEELS.filter(w=>hasWheel(s,p,w)).length;}
export function effectiveTengenFaces(s:GameState,p:string):readonly ('yin'|'yang')[] {
 if(mask(s,p)===31)return ['yin','yang'];
 const n=s.abilityRuntime?.structuredPlayerFlagsByPlayer?.[p]?.tengenFace;
 return n===1?['yin']:n===2?['yang']:[];
}
export function wheelOptions(s:GameState,sourceId:string,e?:AbilityEvent):Wheel[] {
 const c=s.cards.find(k=>k.instanceId===sourceId),p=c?.controllerPlayerId,r=s.abilityRuntime,id=e?.resultId;
 if(!r||!c||!p||!id||c.ownerPlayerId!==p||c.zone!=='skill'||c.definitionId!==WHEEL_CARD||
    s.players.find(x=>x.id===p)?.servantCardId!=='servant.musashi'|| mask(s,p)<0||
    !musashiContestWin(s,p,e)||r.abilityUsage['wheel-claimed:'+id+':'+p]) return [];
 return WHEELS.filter(w=>!hasWheel(s,p,w));
}
export function claimWheel(s:GameState,sourceId:string,e:AbilityEvent|undefined,chosen:readonly string[]):boolean {
 const options=wheelOptions(s,sourceId,e);
 if(chosen.length!==1||!options.includes(chosen[0] as Wheel))return false;
 const p=s.cards.find(c=>c.instanceId===sourceId)!.controllerPlayerId,r=s.abilityRuntime!, flags=r.structuredPlayerFlagsByPlayer??={};
 (flags[p]??={}).musashiWheelMask=mask(s,p)|(1<<WHEELS.indexOf(chosen[0] as Wheel));
 r.abilityUsage['wheel-claimed:'+e!.resultId+':'+p]=1;
 return true;
}

export const WATER_ABILITY='sc-musashi-six-wheels.water';
export const FIRST_NORMAL_MOVE='after_controller_first_normal_move';
export function firstNormalMoveEvent(s:GameState,playerId:string):AbilityEvent|undefined {
 const r=s.abilityRuntime;
 if(!r || s.players.find(p=>p.id===playerId)?.servantCardId!=='servant.musashi' ||
    !r.pack.cards[WHEEL_CARD]?.abilities.some(a=>a.activation.trigger===FIRST_NORMAL_MOVE))return;
 const id='first-normal-move:'+s.round.roundNumber+':'+playerId;
 if(doHasProcessedEvent(r.processedEvents, id))return;
 return {id,type:FIRST_NORMAL_MOVE,playerId};
}
export function wheelWaterAmount(s:GameState,playerId:string):number{
 return hasWheel(s,playerId,'water')?wheelCount(s,playerId):0;
}

export const VOID_ABILITY='sc-musashi-six-wheels.void';
/** A-line emits one signed action-turn-start per active seat, not per individual command. */
export function voidWheelStart(s:GameState,sourceId:string,event:AbilityEvent):boolean {
 const r=s.abilityRuntime, c=s.cards.find(k=>k.instanceId===sourceId), owner=c?.controllerPlayerId;
 const actor=s.players.find(k=>k.id===event.playerId);
 return !!(r&&owner&&c?.definitionId===WHEEL_CARD&&c.ownerPlayerId===owner&&c.zone==='skill'&&
   s.players.some(p=>p.id===owner&&p.servantCardId==='servant.musashi'&&p.status==='active')&&hasWheel(s,owner,'void')&&
   s.round.activePhase==='action'&&actor?.status==='active'&&actor.seat===s.round.prioritySeat&&
   event.type==='on_controller_action_turn_start'&&isCurrentNativeRoundAttemptEvent(s,event.id,'action-turn-start',actor.id)&&
   doHasProcessedEvent(r.processedEvents, event.id));
}

export const FIRE_RULE='musashi.regular_attack_power';
export const FIRE_ABILITY='sc-musashi-six-wheels.fire';
function fireSource(s:GameState,p:string):boolean {
 const r=s.abilityRuntime;
 return !!r&&s.players.some(x=>x.id===p&&x.status==='active'&&x.servantCardId==='servant.musashi')&&
    s.cards.some(c=>c.definitionId===WHEEL_CARD&&c.controllerPlayerId===p&&c.ownerPlayerId===p&&c.zone==='skill'&&
    r.pack.cards[c.definitionId]?.abilities.some(a=>a.id===FIRE_ABILITY&&a.kind==='passive'&&a.ruleModifiers.some(m=>m.rule===FIRE_RULE)));
}
function stamp(p:string,id:string){return JSON.stringify([FIRE_RULE,p,id]);}
export function recordWheelRegularAttack(s:GameState,p:string,ids:readonly string[]):void {
 const r=s.abilityRuntime;
 if(!r||!fireSource(s,p))return;
 for(const id of ids){const n=r.cardState[id]?.playedAtSequence;if(typeof n==='number'&&Number.isSafeInteger(n))r.abilityUsage[stamp(p,id)]=n;}
}
export function wheelFireBonus(s:GameState,id:string):number {
 const r=s.abilityRuntime,c=s.cards.find(x=>x.instanceId===id),st=r?.cardState[id];
 if(!r||!st||!c||c.zone!=='attack_area'||!st.active||st.faceDown||!Number.isSafeInteger(st.playedAtSequence)||
    !hasWheel(s,c.controllerPlayerId,'fire')||r.abilityUsage[stamp(c.controllerPlayerId,id)]!==st.playedAtSequence||
    !fireSource(s,c.controllerPlayerId))return 0;
 return wheelCount(s,c.controllerPlayerId);
}

export function canFlipTengen(s:GameState,sourceId:string,abilityId:string|undefined,p:string):boolean {
 const r=s.abilityRuntime,c=s.cards.find(c=>c.instanceId===sourceId),n=s.round.roundNumber;
 return !!r && n>1 && s.round.activePhase==='advance' && abilityId==='sc-musashi-tengen.flip' &&
   c?.zone==='skill' && c.definitionId==='servant.musashi.skill.sc-musashi-tengen' && c.ownerPlayerId===p && c.controllerPlayerId===p &&
   s.players.some(k=>k.id===p && k.status==='active' && k.servantCardId==='servant.musashi') &&
   effectiveTengenFaces(s,p).length===1 && r.abilityUsage['tengen-flipped:'+p]!==n &&
   Object.values(r.trustedBattleResultSnapshots??{}).some(f=>f.battlePhaseResolutionId==='battle-phase:'+(n-1) &&
      doHasProcessedEvent(r.processedEvents, f.resultId) && ((f.battleParticipantIds.includes(p) && f.winners.includes(p)) ||
        doHasProcessedEvent(r.processedEvents,vajraWinKey(f.resultId,p))));
}

export const WIND_ABILITY='sc-musashi-six-wheels.wind';
export function windUsesKey(round:number,p:string):string{return 'wind-wheel:'+round+':'+p;}
export function canUseWind(s:GameState,sourceId:string,abilityId:string|undefined,p:string):boolean {
 const c=s.cards.find(c=>c.instanceId===sourceId),r=s.abilityRuntime;
 return !!r && abilityId===WIND_ABILITY && c?.definitionId===WHEEL_CARD && c.zone==='skill' && c.controllerPlayerId===p && c.ownerPlayerId===p &&
  s.players.some(x=>x.id===p && x.status==='active' && x.servantCardId==='servant.musashi') && s.round.activePhase==='action' &&
  hasWheel(s,p,'wind') && (r.abilityUsage[windUsesKey(s.round.roundNumber,p)]??0)<wheelCount(s,p);
}
