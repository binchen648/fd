import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,isCanonicalGenericPendingDecisionForRestore} from '../../src/ability/interpreter';
import {INTIMIDATION} from '../../src/ability/event-movement-effects';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {jinakoConversionGrant,jinakoConversionForPlay} from '../../src/ability/jinako-basic-conversion';
import {basicAttackConversionTarget} from '../../src/ability/basic-attack-conversion';
import {AMAKUSA_MANA_TARGET,AMAKUSA_MANA_CANCEL,quoteAmakusaMana} from '../../src/ability/amakusa-mana-payment';
import {nativeRoundAttempt} from '../../src/ability/round-attempt-event';
import {effectiveCardDefinition} from '../../src/ability/temporary-attacks';
import {rejectAtomically} from '../acceptance/seven-roster-test-helpers';
import {createAiPublicMemory,HeuristicPolicy} from '../../src/ai';
import {finishOpeningSession} from '../../../../e2e/support/fixed-roster-fixture';
const auth={persistenceSecret:'gareth-wolf-drawn-conversion',persistenceScope:'gareth-wolf-drawn-conversion'};
type Room=ReturnType<typeof createMatchSession>;
const pending=(room:Room)=>room.state.abilityRuntime!.pendingDecision!;
const choose=(room:Room,selectedIds:string[])=>room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending(room).id,selectedIds});
function setup(blockOriginal:boolean,multiple=false,lender=false){
 const room=!lender?createMatchSession({persistenceSecret:'gareth-wolf-drawn-conversion',persistenceScope:'gareth-wolf-drawn-conversion',seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
  humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
  startingMasterIds:['master.jinako','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.sieg'],
  startingServantIds:['servant.gareth','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']}):createMatchSession({persistenceSecret:'gareth-wolf-drawn-conversion',persistenceScope:'gareth-wolf-drawn-conversion',seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
  humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
  startingMasterIds:['master.jinako','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
  startingServantIds:['servant.gareth','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
 finishOpeningSession(room);const s=room.state;
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
 for(const p of s.players){p.locationId=(['p1','p2','p3'].includes(p.id)||multiple&&p.id==='p4')?'miyama_town':'recon';p.mana=12;}
 const own=(def:string)=>s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===def)!;
 const top=own('card.carda1'),wolf=own('servant.gareth.skill.sc-gareth-2'),dark=own('card.cardb1');
 // The actual physical native card remains in deck until Wolf draws it.
 top.zone='deck';top.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 dark.zone='hand';dark.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 const second=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.carda1'&&c.instanceId!==top.instanceId)!;
 second.zone=multiple?'deck':'hand';second.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 s.cards=[top,second,...s.cards.filter(c=>c.instanceId!==top.instanceId&&c.instanceId!==second.instanceId)];
 const attr=s.abilityRuntime!.pack.cards[top.definitionId]!.cardFace.attributes![0]!;
 expect(basicAttackConversionTarget(s.abilityRuntime!.pack.cards[top.definitionId])).toBe('basic.preparation');
 if(blockOriginal){s.eventPlacements=[{eventCardId:INTIMIDATION,ruleInstanceId:'event:gareth-native-drawn-ban',locationId:'miyama_town',visibility:{scope:'public'},colorTokenAttribute:attr}];refreshDerivedCardPlayForbids(s);}
 const send=(cmd:Parameters<Room['dispatchPlayerAction']>[1])=>{const out=room.dispatchPlayerAction('p1',cmd);expect(out.ok,JSON.stringify([cmd,out.rejection])).toBe(true);};
 advanceAbilityPhase(s,'action',1);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
 send({type:'skip_normal_move'});send({type:'activate_ability',cardInstanceId:own('master.jinako.skill.s2').instanceId,abilityId:'jinako.basic-conversion'});
 expect(jinakoConversionGrant(s,'p1')).toBeDefined();
 send({type:'stage_attack_card',cardInstanceId:wolf.instanceId});send({type:'stage_attack_card',cardInstanceId:dark.instanceId,faceDown:true});send({type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.attackPlayFacts?.filter(x=>x.instanceId===wolf.instanceId)).toHaveLength(1);
 advanceAbilityPhase(s,'battle',1);s.round.prioritySeat=s.players[0]!.seat;
 if(lender){s.players[0]!.mana=0;s.players[6]!.locationId='shinto';s.players[6]!.mana=4;expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe('p7');}
 send({type:'activate_ability',cardInstanceId:wolf.instanceId,abilityId:'sc-gareth-2.wolf-sleepless'});
 expect(s.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('hand');
 expect(jinakoConversionForPlay(s,'p1',{type:'play_card',cardInstanceId:top.instanceId,basicAttackConversion:'basic.preparation'})).toBeDefined();
 expect(pending(room).target.id).toBe('gareth-wolf-play');
 return {room,top:top.instanceId,wolf:wolf.instanceId,second:second.instanceId};
}
it.each([false,true])('exposes face-up conversion of the actual Wolf draw (original color is forbidden=%s)',blocked=>{
 let {room,top,wolf}=setup(blocked);
 const mana=room.state.players[0]!.mana,original=pending(room).id;
 const draws=()=>room.state.abilityRuntime!.events.filter(e=>e.type==='visual_deck_draw_committed'&&e.sourceCardId===wolf&&e.abilityId==='sc-gareth-2.wolf-sleepless');
 expect(draws()).toHaveLength(1);expect(draws()[0]?.cardInstanceId).toBe(top);
 const occurrences=()=>room.state.abilityRuntime!.events.filter(e=>e.type==='gareth_wolf_draw_choice_opened'&&e.sourceCardId===wolf);
 expect(occurrences()).toEqual([expect.objectContaining({playerId:'p1',visibility:'p1',cardInstanceId:top,details:expect.objectContaining({decisionId:original,round:'1',attempt:String(nativeRoundAttempt(room.state)),step:'0'})})]);
 const receipt=structuredClone(occurrences());
 expect(pending(room).candidates).toContain('face_down');
 expect(pending(room).candidates).toContain('face_up');
 for(const other of ['p2','spectator:gareth']){
   expect(room.getPlayerView(other).pendingDecision).toBeUndefined();
   const client=JSON.stringify(room.projectToClientState(other));
   expect(client).not.toContain('gareth_wolf_draw_choice_opened');expect(client).not.toContain(original);
 }
 const view=room.projectToClientState('p1');const ai=new HeuristicPolicy().decide({playerId:'p1',seat:1,seed:20261231,view:view.view,matchView:view,memory:createAiPublicMemory(),config:{difficulty:'advanced',archetype:'balanced'}}).command;
 expect(ai?.type).toBe('choose_target');if(ai?.type==='choose_target')expect(ai.selectedIds.every(id=>pending(room).candidates.includes(id))).toBe(true);
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(choose(room,['face_up']).ok).toBe(true);
 expect(pending(room)?.target.id).toBe('effect-play-basic-conversion');
 expect(pending(room).candidates).toContain('basic.preparation');
 if(blocked){expect(pending(room).candidates).not.toContain('original');rejectAtomically(room,'p1',{type:'choose_target',decisionId:pending(room).id,selectedIds:['original']});}
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(choose(room,['cancel-effect-play']).ok).toBe(true);
 expect(pending(room).id).toBe(original);expect(room.state.players[0]!.mana).toBe(mana);expect(draws()).toHaveLength(1);expect(occurrences()).toEqual(receipt);
 expect(choose(room,['face_up']).ok).toBe(true);const conversion=pending(room).id;
 expect(choose(room,['basic.preparation']).ok).toBe(true);
 expect(room.state.players[0]!.mana).toBe(mana-1);
 expect(effectiveCardDefinition(room.state,top)?.id).toBe('basic.preparation');
 expect(room.state.abilityRuntime!.cardState[top]).toMatchObject({paidManaOnPlay:1,active:true,faceDown:false});
 expect(room.state.abilityRuntime!.attackPlayFacts?.filter(F=>F.instanceId===top)).toEqual([expect.objectContaining({effectiveDefinitionId:'basic.preparation',faceDown:false})]);
 expect(draws()).toHaveLength(1);
 expect(room.state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.gareth_wolf_next_extra??0).toBe(0);
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:conversion,selectedIds:['basic.preparation']});
 room=restoreMatchSession(room.serializeSession(),auth);expect(draws()).toHaveLength(1);expect(occurrences()).toEqual(receipt);
 expect(effectiveCardDefinition(room.state,top)?.id).toBe('basic.preparation');
},20000);
it('still plays the actual drawn card face down for zero and records the original once-only dark penalties',()=>{
 let {room,top}=setup(true);const mana=room.state.players[0]!.mana;
 room=restoreMatchSession(room.serializeSession(),auth);expect(choose(room,['face_down']).ok).toBe(true);
 expect(room.state.players[0]!.mana).toBe(mana);
 expect(room.state.abilityRuntime!.cardState[top]).toMatchObject({faceDown:true,paidManaOnPlay:0});
 expect(room.state.abilityRuntime!.attackPlayFacts?.filter(F=>F.instanceId===top)).toEqual([expect.objectContaining({faceDown:true})]);
 expect(room.state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.gareth_wolf_next_extra).toBe(1);
 expect((room.state.modeState as {garethWolfContestVpReductionByBattlefield?:Record<string,{round:number;amount:number}>}).garethWolfContestVpReductionByBattlefield?.miyama_town?.amount).toBe(1);
},20000);
it('authenticates the exact old dark-only menu without offering a newly enabled face-up choice',()=>{
 let {room,top}=setup(true);const d=pending(room);
 // Exact historical old shape from the unmodified native test: only face_down, its original label unchanged.
 d.candidates=['face_down'];d.target.options=(d.target.options as Array<{id:string}>).filter(option=>option.id==='face_down');
 delete d.context.selections['gareth-wolf-draw-occurrence'];
 room.state.abilityRuntime!.events=room.state.abilityRuntime!.events.filter(e=>e.type!=='gareth_wolf_draw_choice_opened');
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(room.getPlayerView('p1').pendingDecision?.candidates).toEqual(['face_down']);
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:pending(room).id,selectedIds:['face_up']});
 expect(choose(room,['face_down']).ok).toBe(true);expect(room.state.abilityRuntime!.cardState[top]?.faceDown).toBe(true);
},20000);
it('rejects a same-name hand card substituted for the authenticated drawn instance in the nested conversion',()=>{
 let {room,top,second}=setup(false);expect(choose(room,['face_up']).ok).toBe(true);
 room=restoreMatchSession(room.serializeSession(),auth);
 const r=room.state.abilityRuntime!,original=structuredClone(pending(room));
 const tampered=structuredClone(original);tampered.sharedAttackPayment!.previousDecision!.context.selections['gareth-wolf-card']=[second];
 tampered.target.cardInstanceId=second;
 r.pendingDecision=tampered;
 expect(isCanonicalGenericPendingDecisionForRestore(room.state,tampered)).toBe(false);
 expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
 r.pendingDecision=original;expect(choose(room,['basic.preparation']).ok).toBe(true);
 expect(room.state.cards.find(c=>c.instanceId===second)?.zone).toBe('hand');
 expect(effectiveCardDefinition(room.state,top)?.id).toBe('basic.preparation');
},20000);
it('retains each actual additional opponent draw after a converted first play, then chooses dark on the second',()=>{
 let {room,top,second,wolf}=setup(true,true);
 expect(choose(room,['face_up']).ok).toBe(true);expect(choose(room,['basic.preparation']).ok).toBe(true);
 expect(pending(room).target.id).toBe('gareth-wolf-play');expect(pending(room).context.selections['gareth-wolf-card']).toEqual([second]);
 room=restoreMatchSession(room.serializeSession(),auth);expect(choose(room,['face_down']).ok).toBe(true);
 expect(room.state.abilityRuntime!.events.filter(e=>e.type==='visual_deck_draw_committed'&&e.sourceCardId===wolf).map(e=>e.cardInstanceId)).toEqual([top,second]);
 const receipts=room.state.abilityRuntime!.events.filter(e=>e.type==='gareth_wolf_draw_choice_opened'&&e.sourceCardId===wolf);
 expect(receipts.map(e=>e.cardInstanceId)).toEqual([top,second]);expect(receipts.map(e=>e.details?.step)).toEqual(['1','0']);
 expect(new Set(receipts.map(e=>e.details?.decisionId)).size).toBe(2);
 expect(receipts.every(e=>e.details?.round==='1'&&e.details?.attempt===String(nativeRoundAttempt(room.state)))).toBe(true);
 expect(room.state.abilityRuntime!.attackPlayFacts?.filter(F=>[top,second].includes(F.instanceId))).toHaveLength(2);
 expect(room.state.abilityRuntime!.cardState[second]?.faceDown).toBe(true);
 expect(room.state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.gareth_wolf_next_extra).toBe(1);
},20000);
it('keeps the actual drawn face and conversion receipt across a real Amakusa payment cancellation and recovery',()=>{
 let {room,top,wolf}=setup(true,false,true);expect(room.state.players[0]!.mana).toBe(0);
 const original=pending(room).id;expect(pending(room).candidates).toContain('face_up');
 expect(choose(room,['face_up']).ok).toBe(true);expect(choose(room,['basic.preparation']).ok).toBe(true);
 expect(pending(room).target.id).toBe(AMAKUSA_MANA_TARGET);expect(room.state.players[6]!.mana).toBe(4);
 room=restoreMatchSession(room.serializeSession(),auth);expect(choose(room,[AMAKUSA_MANA_CANCEL]).ok).toBe(true);
 expect(pending(room).id).toBe(original);expect(room.state.players[6]!.mana).toBe(4);
 expect(room.state.abilityRuntime!.events.filter(e=>e.type==='visual_deck_draw_committed'&&e.sourceCardId===wolf)).toHaveLength(1);
 expect(choose(room,['face_up']).ok).toBe(true);expect(choose(room,['basic.preparation']).ok).toBe(true);
 room=restoreMatchSession(room.serializeSession(),auth);const payment=pending(room).id;
 expect(choose(room,['p7']).ok).toBe(true);expect(room.state.players[0]!.mana).toBe(0);expect(room.state.players[6]!.mana).toBe(3);
 expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);
 expect(room.state.abilityRuntime!.cardState[top]?.paidManaOnPlay).toBe(0);expect(effectiveCardDefinition(room.state,top)?.id).toBe('basic.preparation');
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:payment,selectedIds:['p7']});
 room=restoreMatchSession(room.serializeSession(),auth);expect(room.state.abilityRuntime!.events.filter(e=>e.type==='visual_deck_draw_committed'&&e.sourceCardId===wolf)).toHaveLength(1);
},20000);
it('does not add conversion permission to an authentic old ordinary face menu without a draw occurrence receipt',()=>{
 let {room,top}=setup(false);const d=pending(room);
 delete d.context.selections['gareth-wolf-draw-occurrence'];
 room.state.abilityRuntime!.events=room.state.abilityRuntime!.events.filter(e=>e.type!=='gareth_wolf_draw_choice_opened');
 room=restoreMatchSession(room.serializeSession(),auth);
 expect(room.getPlayerView('p1').pendingDecision?.candidates).toEqual(['face_up','face_down']);
 expect(choose(room,['face_up']).ok).toBe(true);expect(pending(room)).toBeUndefined();
 expect(effectiveCardDefinition(room.state,top)?.id).toBe('card.carda1');
},20000);
it('rejects a previous genuine Wolf-step drawn instance even if it is back in hand at a later identical draw menu',()=>{
 const {room,top,second,wolf}=setup(false,true);
 expect(choose(room,['face_down']).ok).toBe(true);
 expect(pending(room).context.selections['gareth-wolf-card']).toEqual([second]);
 const r=room.state.abilityRuntime!,original=structuredClone(pending(room));
 expect(r.events.filter(e=>e.type==='visual_deck_draw_committed'&&e.sourceCardId===wolf).map(e=>e.cardInstanceId)).toEqual([top,second]);
 // Bounded returned-inventory state: both draw facts are real. This does not assert a natural concurrent return command in Wolf's window.
 const old=room.state.cards.find(c=>c.instanceId===top)!;old.zone='hand';old.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 const forged=structuredClone(original);forged.context.selections['gareth-wolf-card']=[top];r.pendingDecision=forged;
 expect(isCanonicalGenericPendingDecisionForRestore(room.state,forged)).toBe(false);
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:forged.id,selectedIds:['face_up']});
 const prior=r.events.find(e=>e.type==='gareth_wolf_draw_choice_opened'&&e.cardInstanceId===top)!;
 expect(prior.details?.decisionId).toBeDefined();
 const fullOldOccurrence=structuredClone(forged);fullOldOccurrence.id=prior.details!.decisionId!;
 fullOldOccurrence.context.selections['gareth-wolf-draw-occurrence']=[fullOldOccurrence.id];
 fullOldOccurrence.context.variables.remaining=Number(prior.details!.step);
 r.pendingDecision=fullOldOccurrence;
 expect(isCanonicalGenericPendingDecisionForRestore(room.state,fullOldOccurrence)).toBe(false);
 rejectAtomically(room,'p1',{type:'choose_target',decisionId:fullOldOccurrence.id,selectedIds:['face_up']});
 r.pendingDecision=original;expect(isCanonicalGenericPendingDecisionForRestore(room.state,original)).toBe(true);
},20000);
it('rejects a genuine current occurrence with a mismatched round, attempt, or step on nested restoration',()=>{
 let {room,wolf}=setup(true);expect(choose(room,['face_up']).ok).toBe(true);
 room=restoreMatchSession(room.serializeSession(),auth);
 const r=room.state.abilityRuntime!,d=pending(room),receipt=r.events.find(e=>e.type==='gareth_wolf_draw_choice_opened'&&e.sourceCardId===wolf)!;
 expect(isCanonicalGenericPendingDecisionForRestore(room.state,d)).toBe(true);
 for(const key of ['round','attempt','step'] as const){
   const old=receipt.details![key];receipt.details![key]=String(Number(old)+1);
   expect(isCanonicalGenericPendingDecisionForRestore(room.state,d)).toBe(false);
   expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
   receipt.details![key]=old!;
 }
 expect(isCanonicalGenericPendingDecisionForRestore(room.state,d)).toBe(true);
 expect(choose(room,['basic.preparation']).ok).toBe(true);
},20000);
it('rejects downgrade of a real current occurrence to a legacy menu, including a same-label different physical card',()=>{
 let {room,second}=setup(false);room=restoreMatchSession(room.serializeSession(),auth);
 const r=room.state.abilityRuntime!,original=structuredClone(pending(room));
 for(const replace of [false,true]){
   const d=structuredClone(original);delete d.context.selections['gareth-wolf-draw-occurrence'];
   if(replace)d.context.selections['gareth-wolf-card']=[second];
   r.pendingDecision=d;
   expect(isCanonicalGenericPendingDecisionForRestore(room.state,d)).toBe(false);
   expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
   rejectAtomically(room,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['face_up']});
 }
 r.pendingDecision=original;expect(isCanonicalGenericPendingDecisionForRestore(room.state,original)).toBe(true);
 expect(choose(room,['face_up']).ok).toBe(true);expect(pending(room).target.id).toBe('effect-play-basic-conversion');
},20000);
