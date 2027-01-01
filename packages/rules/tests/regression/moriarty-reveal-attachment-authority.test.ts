import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase,initializeActionTurns,moriartyPenHasPrintedPower } from '../../src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { finishOpening,playPair } from '../acceptance/seven-roster-test-helpers';
import { DRAW_BONUS_FACT } from '../../src/ability/master-deck-draw-bonus';
import { MORIARTY_AMPLIFY_ABILITY,MORIARTY_AMPLIFY_CARD_TARGET,MORIARTY_AMPLIFY_SKILL_TARGET,MORIARTY_S1,buildMoriartyAmplifyCardDecision,getMoriartyAmplifyForSkill,validMoriartyModeStateForRestore } from '../../src/ability/moriarty-abilities';

it.each([false,true])('a real first reveal claims its actual draw (empty deck=%s) and cannot create a second attachment continuation',empty=>{
 const auth={persistenceSecret:'moriarty-reveal-draw-attachment',persistenceScope:'moriarty-reveal-draw-attachment'};
 let room=createMatchSession({...auth,seed:202707,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.drake','servant.oberon','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne']});
 finishOpening(room);let s=room.state;
 advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;s.round.prioritySeat=2;s.eventPlacements=[];s.currentSituationModifiers=[];
 s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.locationId='miyama_town';p.mana=12;p.vp=5;}initializeActionTurns(s);
 if(empty)for(const c of s.cards)if(c.ownerPlayerId==='p1'&&['deck','discard'].includes(c.zone)){
   // Physical inventory only; the reveal and draw remain actual game commands.
   c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 }
 const reveal=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.drake.skill.sc-drake-2')!;
 const target=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.drake.skill.sc-drake-3')!;
 const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===MORIARTY_S1)!;
 const send=(actor:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{
   const result=room.dispatchPlayerAction(actor,cmd);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 };
 send('p2',{type:'skip_normal_move'});playPair(room,'p2',reveal.instanceId);
 const draws=()=>s.abilityRuntime!.events.filter(e=>e.type==='visual_deck_draw_committed'&&e.sourceCardId===source.instanceId&&e.abilityId===MORIARTY_AMPLIFY_ABILITY);
 expect(draws()).toHaveLength(empty?0:1);
 expect(s.abilityRuntime!.pendingDecision?.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
 expect(restoreMatchSession(room.serializeSession(),auth).state.abilityRuntime!.pendingDecision?.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
 const mode=s.modeState!,old=mode.moriartyDeferredAmplifies;
 // An actual outstanding menu cannot authorize a second deferred copy of its continuation.
 const claimId=s.abilityRuntime!.pendingDecision!.context.selections.amplifyClaimId?.[0];expect(claimId).toBeDefined();
 mode.moriartyDeferredAmplifies=[{claimId,moriartyId:'p1',s1Id:source.instanceId,revealedPlayerId:'p2'}];
 try{
   expect(validMoriartyModeStateForRestore(s,moriartyPenHasPrintedPower)).toBe(false);
   expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
 }finally{mode.moriartyDeferredAmplifies=old;}
 // Controlled queue representation of the already genuine, completed draw.
 // This tests the queue contract, not a fabricated reveal or restart event.
 const queued=structuredClone(s);delete queued.abilityRuntime!.pendingDecision;
 queued.modeState!.moriartyDeferredAmplifies=[{claimId,moriartyId:'p1',s1Id:source.instanceId,revealedPlayerId:'p2'}];
 expect(validMoriartyModeStateForRestore(queued,moriartyPenHasPrintedPower)).toBe(true);
 expect(buildMoriartyAmplifyCardDecision(queued,'p1',source.instanceId,'p2','moriarty-amp-card-999',claimId!)?.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
 const stale=structuredClone(queued);stale.round.roundNumber++;
 expect(validMoriartyModeStateForRestore(stale,moriartyPenHasPrintedPower)).toBe(false);
 expect(buildMoriartyAmplifyCardDecision(stale,'p1',source.instanceId,'p2','moriarty-amp-card-999',claimId!)).toBeUndefined();
 // Existing after-play work still blocks this attempted round transition.
 // Do not fabricate an abandonment or bypass that real phase barrier.
 expect(()=>advanceAbilityPhase(queued,'action',queued.round.roundNumber+1)).toThrow('Resolve the current decision before advancing');
 expect(queued.modeState!.moriartyDeferredAmplifies).toHaveLength(1);
 expect(validMoriartyModeStateForRestore(queued,moriartyPenHasPrintedPower)).toBe(true);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 const cardChoice=s.abilityRuntime!.pendingDecision!;expect(cardChoice.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
 const chosen=cardChoice.candidates[0]!;send('p1',{type:'choose_target',decisionId:cardChoice.id,selectedIds:[chosen]});
 const skillChoice=s.abilityRuntime!.pendingDecision!;expect(skillChoice.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);
 const wrong=skillChoice.target.chosenBasicId;skillChoice.target.chosenBasicId=skillChoice.candidates[0];
 try{expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();}finally{skillChoice.target.chosenBasicId=wrong;}
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 expect(s.abilityRuntime!.pendingDecision?.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);
 send('p1',{type:'choose_target',decisionId:skillChoice.id,selectedIds:[target.instanceId]});
 expect(getMoriartyAmplifyForSkill(s,target.instanceId)?.amplifyCardId).toBe(chosen);
 expect(draws()).toHaveLength(empty?0:1);
 expect(restoreMatchSession(room.serializeSession(),auth).state.abilityRuntime!.pendingDecision).toBeUndefined();
 const liveMode=s.modeState!,savedAmps=liveMode.moriartyAmplifies;
 liveMode.moriartyAmplifies={};try{expect(validMoriartyModeStateForRestore(s,moriartyPenHasPrintedPower)).toBe(false);expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();}finally{liveMode.moriartyAmplifies=savedAmps;}
 const drawReceipt=s.abilityRuntime!.events.find(e=>e.type==='moriarty_amplify_authority'&&e.triggerEventId===claimId&&e.details?.stage==='drawn')!;
 const originalIds=drawReceipt.details!.drawIds;drawReceipt.details!.drawIds=empty?'["unwitnessed"]':'[]';
 try{expect(validMoriartyModeStateForRestore(s,moriartyPenHasPrintedPower)).toBe(false);}finally{drawReceipt.details!.drawIds=originalIds;}
},30000);

it('a real Roche grant top-deck draw adds its authenticated bonus to the single Moriarty reveal draw',()=>{
 const auth={persistenceSecret:'moriarty-roche-reveal',persistenceScope:'moriarty-roche-reveal'};
 const room=createMatchSession({...auth,seed:202708,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.roche','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.drake','servant.oberon','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne']});
 finishOpening(room);const s=room.state;
 // Follow the real action-entry barrier: Roche's ordinary opening refill is
 // deferred until this boundary, and must not be skipped by a round jump.
 Object.assign(s.round,{activePhase:'advance',startingSeat:1,prioritySeat:7});s.eventPlacements=[];s.currentSituationModifiers=[];
 delete s.currentSituationCardId;delete s.currentSituationColorToken;Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.locationId=p.id==='p1'?'miyama_town':'shinto';p.mana=12;p.vp=5;}
 room.advanceToNextDecision();expect(s.round.activePhase).toBe('action');
 for(let i=0;i<20;i++){
   const d=s.abilityRuntime!.pendingDecision,w=s.abilityRuntime!.responseWindows[0];
   if(d)expect(room.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}).ok).toBe(true);
   else if(w)expect(room.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
   else break;
 }
 const send=(actor:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>expect(room.dispatchPlayerAction(actor,cmd).ok).toBe(true);
 send('p1',{type:'skip_normal_move'});
 const guide='p1-master.roche.skill.s1a';send('p1',{type:'activate_ability',cardInstanceId:guide,abilityId:'roche.giant-guidance'});
 const bonus=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.roche.skill.s2'&&c.generatedBy===guide)!;
 expect(bonus.zone).toBe('deck');
 const ordinary=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='deck'&&c.instanceId!==bonus.instanceId)!;
 // Keep native card generation and draw; only control the two existing deck entities' ordering.
 s.cards=[bonus,ordinary,...s.cards.filter(c=>c.instanceId!==bonus.instanceId&&c.instanceId!==ordinary.instanceId)];
 s.round.prioritySeat=2;send('p2',{type:'skip_normal_move'});playPair(room,'p2','p2-servant.drake.skill.sc-drake-2');
 const source='p1-servant.moriarty.skill.sc-moriarty-1';
 const facts=s.abilityRuntime!.events.filter(e=>e.type===DRAW_BONUS_FACT&&e.sourceCardId===source&&e.abilityId===MORIARTY_AMPLIFY_ABILITY);
 expect(facts.map(e=>[e.cardInstanceId,e.details?.kind,e.details?.baseRequested])).toEqual([[bonus.instanceId,'base','1'],[ordinary.instanceId,'bonus','1']]);
 const d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
 const claimId=d.context.selections.amplifyClaimId![0]!;
 const receipt=s.abilityRuntime!.events.find(e=>e.type==='moriarty_amplify_authority'&&e.triggerEventId===claimId&&e.details?.stage==='drawn');
 expect(receipt?.details?.drawIds).toBe(JSON.stringify([bonus.instanceId,ordinary.instanceId]));
 const snapshot=room.serializeSession();
 const failed=snapshot.replaySnapshots.filter(row=>!validMoriartyModeStateForRestore(row.state,moriartyPenHasPrintedPower));
 expect(failed.map(row=>row.checkpointId)).toEqual([]);
 expect(validMoriartyModeStateForRestore(snapshot.state,moriartyPenHasPrintedPower)).toBe(true);
 expect(restoreMatchSession(snapshot,auth).state.abilityRuntime!.pendingDecision?.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
},30000);
