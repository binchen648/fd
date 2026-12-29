import {HAORI_DRAW_STARTED,nextScheduledDraw} from '../../src/ability/scheduled-battle-entry-draw';
import {ordinaryDisputeParent} from '../../src/ability/ordinary-draw-parent';
import {readMeltCopyOrigin} from '../../src/ability/meltryllis-copy-origin';
import {it, expect, vi} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,dispatchAbilityCommand} from '../../src/ability/interpreter';
import {stepGameLoop} from '../../src/core/game-loop';
import {finishOpening,humans,playPair,dispatch} from '../acceptance/seven-roster-test-helpers';
import {executeResolution} from '../../src/ability/resolution-dataflow';
import {DRAW_BONUS_FACT,bonusRefillActualCount,provenMasterDeckDrawBonus} from '../../src/ability/master-deck-draw-bonus';
import {auth,owner,id,cmd,cards,room,clean,entry,guide,next,top,signed,facts,stock,finishOrdinaryActionTurns,type Room} from "./roche-draw-test-helpers";

// Original provenance scenario, unchanged assertions; separate cases bound Vitest worker RPC occupancy.
export function runCasterReturn(heldBefore:1|2,choice:'decline'|'pay') {
 let r=room('servant.artoriac');const copies=stock(r,heldBefore+1);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);expect(normal).toHaveLength(8);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}
 top(r,copies[0]!.instanceId,...normal.map(c=>c.instanceId));entry(r);expect(cards(r,'hand').filter(c=>c.definitionId===id)).toHaveLength(1);r.state.players[0]!.mana=12;r.state.players[0]!.vp=10;const source='p1-servant.artoriac.skill.sc-artoriac-1',returned=copies[0]!.instanceId;
 dispatch(r,owner,{type:'skip_normal_move'});dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:source});dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:returned});dispatch(r,owner,{type:'confirm_staged_attack'});expect(r.state.cards.find(c=>c.instanceId===returned)?.zone).toBe('attack_area');
 top(r,...copies.slice(1).map(c=>c.instanceId),...cards(r,'deck').filter(c=>c.definitionId!==id).map(c=>c.instanceId));guide(r);expect(cards(r,'hand').filter(c=>c.definitionId===id)).toHaveLength(heldBefore);
 finishOrdinaryActionTurns(r);const oldDraws=facts(r).length,vpBeforeReturn=r.state.players[0]!.vp;dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:'sc-artoriac-1.return-current-round-attack'});const pick=r.state.abilityRuntime!.pendingDecision!;expect(pick.candidates).toContain(returned);dispatch(r,owner,{type:'choose_target',decisionId:pick.id,selectedIds:[returned]});
 if(heldBefore===1){expect(cards(r,'hand').filter(c=>c.definitionId===id)).toHaveLength(2);expect(facts(r)).toHaveLength(oldDraws);expect(signed(r).state.players[0]!.vp).toBe(vpBeforeReturn);return;}
 const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(r.state.players[0]!.vp).toBe(Math.max(0,vpBeforeReturn-6));
 const receipt=r.state.abilityRuntime!.events.find(e=>e.type==='participant_dispute_parent_move'&&e.cardInstanceId===returned)!;expect(receipt.fromZone).toBe('attack_area');expect(d.context).toEqual({sourceCardId:source,abilityId:'sc-artoriac-1.return-current-round-attack',controllerId:owner,variables:{},selections:{target_attack:[returned]},snapshotApplied:true});
 const previous=receipt.details!.playedRound;receipt.details!.playedRound='0';try{expect(()=>signed(r)).toThrow();}finally{receipt.details!.playedRound=previous;}
 receipt.details!.operation='restricted_pool';try{expect(()=>signed(r)).toThrow();}finally{delete receipt.details!.operation;}
 const rt=r.state.abilityRuntime!,oldFacts=rt.attackPlayFacts!;rt.attackPlayFacts=oldFacts.filter(f=>f.instanceId!==returned);try{expect(()=>signed(r)).toThrow();}finally{rt.attackPlayFacts=oldFacts;}
 const open=rt.events.find(e=>e.type==='participant_dispute_open'&&e.sourceCardId===returned)!;const oldContext=open.details!.context!;d.context.variables.X=1;open.details!.context=JSON.stringify(d.context);try{expect(()=>signed(r)).toThrow();}finally{delete d.context.variables.X;open.details!.context=oldContext;}
 r=signed(r);const seals=r.state.players[0]!.commandSpells;dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:[choice]});expect(facts(r)).toHaveLength(oldDraws);expect(cards(r,'hand').filter(c=>c.definitionId===id)).toHaveLength(0);
 if(choice==='pay')expect(r.state.players[0]!.commandSpells).toBe(seals-1);
 expect(signed(r).state.players[0]!.vp).toBe(Math.max(0,vpBeforeReturn-6));
 if(choice==='pay'){const priorRound=r.state.round.roundNumber,oldResultId=receipt.resultId;next(r);expect(r.state.round.roundNumber).toBe(priorRound+1);expect(r.state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===returned&&f.round===priorRound)).not.toBe(true);r=signed(r);expect(r.state.abilityRuntime!.events.filter(e=>e.type==='participant_dispute_done'&&e.resultId===oldResultId)).toHaveLength(1);}
}
