import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,battleDrawnPhaseWindow,cardManaCost,initializeActionTurns,isDeferredAbilityRuntimeProvenanceValidForRestore} from '../../src/ability/interpreter';
import {INTIMIDATION} from '../../src/ability/event-movement-effects';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {jinakoConversionGrant,jinakoConversionForPlay} from '../../src/ability/jinako-basic-conversion';
import {basicAttackConversionTarget} from '../../src/ability/basic-attack-conversion';
import {AMAKUSA_MANA_TARGET,AMAKUSA_MANA_CANCEL,quoteAmakusaMana} from '../../src/ability/amakusa-mana-payment';
import {effectiveCardDefinition} from '../../src/ability/temporary-attacks';
import {rejectAtomically} from '../acceptance/seven-roster-test-helpers';
import {createAiPublicMemory,HeuristicPolicy} from '../../src/ai';
import {finishOpeningSession} from '../../../../e2e/support/fixed-roster-fixture';
const auth={persistenceSecret:'stheno-drawn-native-conversion',persistenceScope:'stheno-drawn-native-conversion'};
type Room=ReturnType<typeof createMatchSession>;
const pending=(room:Room)=>room.state.abilityRuntime!.pendingDecision!;
const choose=(room:Room,pid:string,selectedIds:string[])=>room.dispatchPlayerAction(pid,{type:'choose_target',decisionId:pending(room).id,selectedIds});
function setup(blockOriginal:boolean,lender=false){
 const room=!lender?createMatchSession({persistenceSecret:'stheno-drawn-native-conversion',persistenceScope:'stheno-drawn-native-conversion',seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
  humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
  startingMasterIds:['master.jinako','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.sieg'],
  startingServantIds:['servant.suzuka','servant.stheno','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']}):createMatchSession({persistenceSecret:'stheno-drawn-native-conversion',persistenceScope:'stheno-drawn-native-conversion',seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
  humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
  startingMasterIds:['master.jinako','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
  startingServantIds:['servant.suzuka','servant.stheno','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
 finishOpeningSession(room);const s=room.state;
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
 for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';p.mana=12;}
 // Bound only inventory ordering/placement using genuine physical production cards; no forged play or draw evidence.
 const own=(pid:string,def:string)=>s.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId===def)!;
 const top=own('p1','card.cardb1'),close=own('p1','card.cardq2'),dark=own('p1','card.cardq3');
 const rival=own('p2','servant.stheno.skill.sc-stheno-3'),luck=own('p2','basic.luck'),rivalDark=own('p2','card.cardq1');
 const put=(c:typeof top,zone:'hand'|'deck')=>{c.zone=zone;c.visibility={scope:'owner_only',ownerPlayerId:c.ownerPlayerId};};
 put(top,'deck');put(close,'hand');put(dark,'hand');put(luck,'hand');put(rivalDark,'hand');
 s.cards=[top,...s.cards.filter(c=>c.instanceId!==top.instanceId)];
 const attr=s.abilityRuntime!.pack.cards[top.definitionId]!.cardFace.attributes![0]!;
 expect(basicAttackConversionTarget(s.abilityRuntime!.pack.cards[top.definitionId])).toBe('basic.preparation');
 if(blockOriginal){s.eventPlacements=[{eventCardId:INTIMIDATION,ruleInstanceId:'event:stheno-native-drawn-ban',locationId:'miyama_town',visibility:{scope:'public'},colorTokenAttribute:attr}];refreshDerivedCardPlayForbids(s);}
 const send=(pid:string,cmd:Parameters<Room['dispatchPlayerAction']>[1])=>{const out=room.dispatchPlayerAction(pid,cmd);expect(out.ok,JSON.stringify([pid,cmd,out.rejection])).toBe(true);};
 advanceAbilityPhase(s,'action',1);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
 send('p1',{type:'skip_normal_move'});
 send('p1',{type:'activate_ability',cardInstanceId:own('p1','master.jinako.skill.s2').instanceId,abilityId:'jinako.basic-conversion'});
 expect(jinakoConversionGrant(s,'p1')).toBeDefined();
 send('p1',{type:'stage_attack_card',cardInstanceId:close.instanceId});send('p1',{type:'stage_attack_card',cardInstanceId:dark.instanceId,faceDown:true});send('p1',{type:'confirm_staged_attack'});
 s.round.prioritySeat=s.players[1]!.seat;
 send('p2',{type:'skip_normal_move'});send('p2',{type:'stage_attack_card',cardInstanceId:rival.instanceId});send('p2',{type:'stage_attack_card',cardInstanceId:rivalDark.instanceId,faceDown:true});send('p2',{type:'confirm_staged_attack'});
 advanceAbilityPhase(s,'battle',1);s.round.prioritySeat=s.players[1]!.seat;
 if(lender){s.players[0]!.mana=0;s.players[6]!.locationId='shinto';s.players[6]!.mana=4;expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe('p7');}
 send('p2',{type:'activate_ability',cardInstanceId:rival.instanceId,abilityId:'sc-stheno-3.goddess-conceit'});
 if(pending(room).candidates.includes(luck.instanceId))expect(choose(room,'p2',[luck.instanceId]).ok).toBe(true);
 expect(pending(room).candidates).toContain(close.instanceId);
 expect(choose(room,'p2',[close.instanceId]).ok).toBe(true);
 expect(s.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('hand');
 expect(s.abilityRuntime!.cardState[close.instanceId]?.active).toBe(false);
 expect(jinakoConversionForPlay(s,'p1',{type:'play_card',cardInstanceId:top.instanceId,basicAttackConversion:'basic.preparation'})).toBeDefined();
 return {room,top:top.instanceId,close:close.instanceId};
}
it.each([false,true])('offers the actual drawn physical card when Jinako has a legal conversion (original color blocked=%s)',blocked=>{
 const f=setup(blocked);let {room}=f;const {top}=f;
 const d=room.getPlayerView('p1').pendingDecision;
 expect(d?.candidates??[]).toContain(top);
 expect(d?.playBudget?.costs[top]).toBe(blocked?1:0);
 expect(room.projectToClientState('p1').view.pendingDecision?.playBudget).toEqual(d?.playBudget);
 for(const who of ['p2','spectator:stheno-drawn'])expect(room.getPlayerView(who).pendingDecision).toBeUndefined();
 const view=room.projectToClientState('p1');
 const ai=new HeuristicPolicy().decide({playerId:'p1',seat:1,seed:20261231,view:view.view,matchView:view,memory:createAiPublicMemory(),config:{difficulty:'advanced',archetype:'balanced'}}).command;
 expect(ai?.type).toBe('choose_target');
 if(ai?.type==='choose_target')expect(ai.selectedIds.every(id=>id===top)).toBe(true);
 const beforeMana=room.state.players[0]!.mana, beforeSpend=room.state.abilityRuntime!.manaSpentThisRound?.p1??0;
 const original=pending(room).id;
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(choose(room,'p1',[top]).ok).toBe(true);
 expect(pending(room).target.id).toBe('effect-play-basic-conversion');
 expect(pending(room).candidates).toContain('basic.preparation');
 if(blocked){expect(pending(room).candidates).not.toContain('original');rejectAtomically(room,'p1',{type:'choose_target',decisionId:pending(room).id,selectedIds:['original']});}
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(choose(room,'p1',['cancel-effect-play']).ok).toBe(true);expect(pending(room).id).toBe(original);
 expect(room.state.players[0]!.mana).toBe(beforeMana);
 expect(room.state.abilityRuntime!.attackPlayFacts?.filter(x=>x.instanceId===top)??[]).toEqual([]);
 expect(choose(room,'p1',[top]).ok).toBe(true);const conversionId=pending(room).id;
 expect(choose(room,'p1',['basic.preparation']).ok).toBe(true);
 expect(room.state.players[0]!.mana).toBe(beforeMana-1);
 expect(room.state.abilityRuntime!.manaSpentThisRound?.p1).toBe(beforeSpend+1);
 expect(room.state.abilityRuntime!.cardState[top]).toMatchObject({active:true,paidManaOnPlay:1});
 expect(effectiveCardDefinition(room.state,top)?.id).toBe('basic.preparation');
 expect(room.state.abilityRuntime!.attackPlayFacts?.filter(x=>x.instanceId===top)).toEqual([expect.objectContaining({effectiveDefinitionId:'basic.preparation',playerId:'p1',faceDown:false})]);
 expect(room.state.abilityRuntime!.battleCloseDrawImmediatePlayHistory?.filter(x=>x.cardInstanceId===top)).toHaveLength(1);
 expect(battleDrawnPhaseWindow(room.state)).toMatchObject({playerId:'p1',cardInstanceId:top});
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:conversionId,selectedIds:['basic.preparation']});
 room=restoreMatchSession(room.serializeSession(),auth);
 for(const abilityId of ['basic.preparation.ranged-operation','basic.preparation.win-bonus']){
   const cmd={type:'activate_ability' as const,cardInstanceId:top,abilityId};
   expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(cmd));
   const result=room.dispatchPlayerAction('p1',cmd);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
   rejectAtomically(room,'p1',cmd);room=restoreMatchSession(room.serializeSession(),auth);
 }
 const pass=room.getPlayerView('p1').legalActions.find(x=>x.type==='decline_this_window');expect(pass).toBeDefined();
 expect(room.dispatchPlayerAction('p1',pass!).ok).toBe(true);expect(battleDrawnPhaseWindow(room.state)).toBeUndefined();
 expect(room.state.abilityRuntime!.battleCloseDrawImmediatePlayHistory?.filter(x=>x.cardInstanceId===top)).toHaveLength(1);
},20000);
it('allows declining the real drawn card with no repeated draw or payment',()=>{
 let {room,top}=setup(true);const before=room.state.players[0]!.mana;
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(choose(room,'p1',[]).ok).toBe(true);
 expect(room.state.cards.find(c=>c.instanceId===top)?.zone).toBe('hand');
 expect(room.state.players[0]!.mana).toBe(before);
 expect(room.state.abilityRuntime!.attackPlayFacts?.filter(x=>x.instanceId===top)??[]).toEqual([]);
 expect(room.state.abilityRuntime!.pendingBattleCloseDrawPlayTransaction).toBeUndefined();
},20000);
it('requires the original authenticated draw continuation when restoring a nested conversion',()=>{
 let {room,top}=setup(true);
 expect(choose(room,'p1',[top]).ok).toBe(true);room=restoreMatchSession(room.serializeSession(),auth);
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(room.state)).toBe(true);
 const runtime=room.state.abilityRuntime!,original=structuredClone(pending(room));
 const alternate=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&c.instanceId!==top)!;
 for(const mutate of [
   (p:typeof original)=>{p.sharedAttackPayment!.previousDecision!.controllerId='p2';},
   (p:typeof original)=>{p.sharedAttackPayment!.previousDecision!.candidates=[alternate.instanceId];},
   (p:typeof original)=>{const meta=p.sharedAttackPayment!.previousDecision!.interaction!;if(meta.kind==='battle_drawn_card_optional_play_v1')meta.drawnCardId=alternate.instanceId;},
 ]){
   const altered=structuredClone(original);mutate(altered);runtime.pendingDecision=altered;
   expect(isDeferredAbilityRuntimeProvenanceValidForRestore(room.state)).toBe(false);
   expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
 }
 runtime.pendingDecision=original;expect(isDeferredAbilityRuntimeProvenanceValidForRestore(room.state)).toBe(true);
 expect(choose(room,'p1',['basic.preparation']).ok).toBe(true);
 expect(room.state.abilityRuntime!.battleCloseDrawImmediatePlayHistory?.filter(x=>x.cardInstanceId===top)).toHaveLength(1);
},20000);
it('filters a stale unpayable current mode while preserving the original authenticated optional draw choice',()=>{
 let {room,top}=setup(true);room=restoreMatchSession(room.serializeSession(),auth);
 // Bounded resource change after recovery of a genuine pending choice, not concurrent live commands.
 room.state.players[0]!.mana=0;
 expect(room.getPlayerView('p1').pendingDecision).toMatchObject({candidates:[],max:0});
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:pending(room).id,selectedIds:[top]});
 expect(choose(room,'p1',[]).ok).toBe(true);
 expect(room.state.cards.find(c=>c.instanceId===top)?.zone).toBe('hand');
 expect(room.state.abilityRuntime!.battleCloseDrawImmediatePlayHistory?.filter(x=>x.cardInstanceId===top)??[]).toEqual([]);
},20000);
it('preserves an actual zero-own drawn conversion with an authenticated Amakusa payment continuation',()=>{
 let {room,top}=setup(true,true);expect(room.state.players[0]!.mana).toBe(0);
 const original=pending(room).id;expect(room.getPlayerView('p1').pendingDecision?.playBudget).toMatchObject({mana:1,costs:{[top]:1}});
 expect(choose(room,'p1',[top]).ok).toBe(true);
 expect(choose(room,'p1',['basic.preparation']).ok).toBe(true);
 expect(pending(room).target.id).toBe(AMAKUSA_MANA_TARGET);expect(room.state.players[6]!.mana).toBe(4);
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(choose(room,'p1',[AMAKUSA_MANA_CANCEL]).ok).toBe(true);
 expect(pending(room).id).toBe(original);expect(room.state.players[6]!.mana).toBe(4);
 expect(room.state.abilityRuntime!.attackPlayFacts?.filter(x=>x.instanceId===top)??[]).toEqual([]);
 expect(choose(room,'p1',[top]).ok).toBe(true);expect(choose(room,'p1',['basic.preparation']).ok).toBe(true);
 room=restoreMatchSession(room.serializeSession(),auth);const payment=pending(room).id;
 expect(choose(room,'p1',['p7']).ok).toBe(true);
 expect(room.state.players[0]!.mana).toBe(0);expect(room.state.players[6]!.mana).toBe(3);
 expect(room.state.abilityRuntime!.events.filter(x=>x.type==='amakusa_mana_contributed')).toHaveLength(1);
 expect(room.state.abilityRuntime!.cardState[top]?.paidManaOnPlay).toBe(0);
 expect(room.state.abilityRuntime!.battleCloseDrawImmediatePlayHistory?.filter(x=>x.cardInstanceId===top)).toHaveLength(1);
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:payment,selectedIds:['p7']});
 room=restoreMatchSession(room.serializeSession(),auth);expect(battleDrawnPhaseWindow(room.state)).toMatchObject({playerId:'p1',cardInstanceId:top});
},20000);
