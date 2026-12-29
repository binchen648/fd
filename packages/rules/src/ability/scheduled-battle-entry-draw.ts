import type {GameState} from '../schema/game';
import type {EffectContext,AuthoringAbility} from './types';
import {doEventsOfType,doHasProcessedEvent} from '../do-incremental-capture';
import {sameOwnerDeckGrantValue as exact} from './owner-deck-grant';

export const HAORI_DRAW_STARTED='scheduled_battle_entry_draw_started';
/** A scheduled terminal draw is established during advance, not a second phase activation. */
export function isScheduledBattleEntryDraw(a:AuthoringAbility):boolean {
 const scheduled=a.effects[2];
 return a.kind==='passive'&&a.activation.phase==='advance'&&a.execution.mode==='automatic'&&a.effects.length===3&&a.targets.length===0&&a.cost.length===0&&a.creates.length===0&&
  exact(scheduled,{type:'schedule_at_phase',phase:'combat',edge:'before',then:[{type:'draw_cards',count:1}]});
}
export function provenScheduledBattleEntryDraw(s:GameState,ctx:EffectContext,a:AuthoringAbility,round:number,historical:boolean):boolean {
 const r=s.abilityRuntime,e=ctx.event,q=r?.pendingHaoriBattleEntry;
 if(!r||!e||e.type!=='controller_combat_action_window'||Object.keys(e).length!==2||!/^phase-[1-9][0-9]*$/.test(e.id)||!isScheduledBattleEntryDraw(a)||ctx.branchTrace||ctx.bindings||Object.keys(ctx.variables).length||Object.keys(ctx.selections).length)return false;
 const receipts=doEventsOfType(r.events,HAORI_DRAW_STARTED).filter(x=>x.type===HAORI_DRAW_STARTED&&x.triggerEventId===e.id&&x.sourceCardId===ctx.sourceCardId&&x.abilityId===ctx.abilityId&&x.playerId===ctx.controllerId);
 if(receipts.length!==1)return false;
 const proof=receipts[0]!;
 if(Object.keys(proof).length!==9||Object.keys(proof.details??{}).length!==1||typeof proof.details?.remaining!=='string'||proof.roundNumber!==round||proof.controllerId!==ctx.controllerId||proof.visibility!==ctx.controllerId)return false;
 let remaining:unknown;try{remaining=JSON.parse(proof.details.remaining);}catch{return false;}
 if(!remaining||typeof remaining!=='object'||Array.isArray(remaining)||Object.entries(remaining).some(([owner,row])=>!s.players.some(p=>p.id===owner)||!row||typeof row!=='object'||Object.keys(row).length!==2||row.round!==round||typeof row.sourceId!=='string'))return false;
 const queue=(s as unknown as {modeState?:{okitaHaoriDraw?:unknown}}).modeState?.okitaHaoriDraw??{};
 const pending=q?.round===round&&exact(q.event,e)&&exact(remaining,queue);
 return historical?(pending||doHasProcessedEvent(r.processedEvents,e.id)):pending===true&&s.round.activePhase==='battle'&&r.usedAbilities[ctx.sourceCardId+':'+ctx.abilityId]===round;
}
export type ScheduledDrawRow={sourceId:string;round:number};
/** Take only the next existing row; a suspended tail retains the untouched remainder. */
export function nextScheduledDraw(queue:Readonly<Record<string,ScheduledDrawRow>>):{owner:string;row:ScheduledDrawRow;remaining:Record<string,ScheduledDrawRow>}|undefined {
 const first=Object.entries(queue)[0];if(!first)return;
 const [owner,row]=first,remaining={...queue};delete remaining[owner];return {owner,row,remaining};
}