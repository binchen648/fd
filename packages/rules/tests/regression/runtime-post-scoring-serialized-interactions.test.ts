import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
import {initializeActionTurns} from '../../src/ability/round-ledgers';
import {projectCurrentPlayerPowers} from '../../src/core/combat-resolver';
import {finishOpening,humans,referenceSevenMasters,dispatch,playPair} from '../acceptance/seven-roster-test-helpers';
import {wheelCount} from '../../src/ability/musashi-wheels';
import {dispatchAbilityCommand,isCanonicalPostScoringCursorForRestore} from '../../src/ability/interpreter';
import {stepGameLoop} from '../../src/core/game-loop';
const auth={persistenceSecret:'post-scoring-serialized-native',persistenceScope:'post-scoring-serialized-native'};
type Session=ReturnType<typeof createMatchSession>;
function setup(servant:string,opponent:string,third=false){
 const m=createMatchSession({...auth,seed:20260907,preserveRosterOrder:true,humanPlayerIds:humans,
   startingMasterIds:referenceSevenMasters,startingServantIds:[servant,opponent,'servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 finishOpening(m);
 const s=m.state;s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const p of s.players){p.locationId=(third?['p1','p2','p3']:['p1','p2']).includes(p.id)?'shinto':'magic_workshop';p.vp=30;p.mana=25;}
 s.round.activePhase='battle';s.round.prioritySeat=1;
 return m;
}
function nativeBasics(m:Session,actor:string){
 return m.state.cards.filter(c=>c.ownerPlayerId===actor&&['hand','deck'].includes(c.zone)&&m.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&typeof m.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower==='number');
}
function activePhysical(m:Session,id:string,bonus=0){
 const c=m.state.cards.find(c=>c.instanceId===id)!;c.zone='attack_area';c.visibility={scope:'public'};
 m.state.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:m.state.round.roundNumber,permanentPowerBonus:bonus};
}
function nativeBattle(m:Session){
 (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 return m.battleHistory.find(b=>b.battlefieldId==='shinto')!;
}
function pending(m:Session,abilityId:string,playerId:string){
 if(!m.state.abilityRuntime!.pendingDecision)m.runUntilHumanInputOrStop();
 const d=m.state.abilityRuntime!.pendingDecision;
 expect(d?.context.abilityId).toBe(abilityId);expect(d?.controllerId).toBe(playerId);
 return d!;
}
function choose(m:Session,abilityId:string,playerId:string,id?:string){
 const d=pending(m,abilityId,playerId);
 dispatch(m,playerId,{type:'choose_target',decisionId:d.id,selectedIds:[id??d.candidates[0]!]});
 return d.id;
}
function chironBattleSetup(){
 const m=setup('servant.chiron','servant.musashi');
 const s=m.state;
 const a=nativeBasics(m,'p1').find(c=>nativeBasics(m,'p2').some(q=>getEffectiveCardAttributes(s,q.instanceId).some(attr=>getEffectiveCardAttributes(s,c.instanceId).includes(attr))))!;
 const b=nativeBasics(m,'p2').find(c=>getEffectiveCardAttributes(s,c.instanceId).some(attr=>getEffectiveCardAttributes(s,a.instanceId).includes(attr)))!;
 expect(a).toBeDefined();expect(b).toBeDefined();
 activePhysical(m,a.instanceId);activePhysical(m,b.instanceId,20);
 const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.chiron.skill.sc-chiron-2')!;
 dispatch(m,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-chiron-2.exchange'});
 expect(s.abilityRuntime!.usedAbilities[source.instanceId+':sc-chiron-2.exchange']).toBe(1);
 return {m,a,b};
}
it('preserves the native Chiron result exchange before the Musashi win choice, even across signed restore',()=>{
 let {m,a,b}=chironBattleSetup();
 expect(nativeBattle(m).winnerPlayerIds).toEqual(['p2']);
 pending(m,'sc-chiron-2.exchange.settle','p1');
 const q=m.state.abilityRuntime!.pendingPostScoringCursor!;
 expect(q).toBeDefined();
 expect(m.state.abilityRuntime!.pendingPostBattleEvents?.[0]?.id).toBe(q.rootId);
 expect(m.logs.some(log=>log.type==='battle_result_event_dispatched'&&log.message===q.rootId)).toBe(false);
 const original=m.serializeSession();
 for(const mutate of [
   (r:NonNullable<typeof m.state.abilityRuntime>)=>{delete r.pendingPostScoringCursor;},
   (r:NonNullable<typeof m.state.abilityRuntime>)=>{r.pendingPostScoringCursor!.frame=2;},
   (r:NonNullable<typeof m.state.abilityRuntime>)=>{r.pendingPostScoringCursor!.step++;},
   (r:NonNullable<typeof m.state.abilityRuntime>)=>{r.pendingPostScoringCursor!.groups=[];},
   (r:NonNullable<typeof m.state.abilityRuntime>)=>{r.pendingPostScoringCursor!.rootId='forged-root';},
   (r:NonNullable<typeof m.state.abilityRuntime>)=>{r.processedEvents=r.processedEvents.filter(key=>!key.includes(':trigger-cursor:'));},
 ]){
   const forged=structuredClone(original);mutate(forged.state.abilityRuntime!);
   expect(isCanonicalPostScoringCursorForRestore(forged.state)).toBe(false);
   expect(()=>restoreMatchSession(forged,auth)).toThrow();
 }
 m=restoreMatchSession(original,auth);
 choose(m,'sc-chiron-2.exchange.settle','p1',a.instanceId);
 m=restoreMatchSession(m.serializeSession(),auth);
 choose(m,'sc-chiron-2.exchange.settle','p1',b.instanceId);
 expect(m.state.cards.find(c=>c.instanceId===a.instanceId)?.ownerPlayerId).toBe('p2');
 expect(m.state.cards.find(c=>c.instanceId===b.instanceId)?.ownerPlayerId).toBe('p1');
 const d=pending(m,'sc-musashi-six-wheels.gain','p2');
 m=restoreMatchSession(m.serializeSession(),auth);
 const cmd={type:'choose_target' as const,decisionId:d.id,selectedIds:[d.candidates[0]!]};
 dispatch(m,'p2',cmd);
 expect(m.dispatchPlayerAction('p2',cmd).ok).toBe(false);
 expect(wheelCount(m.state,'p2')).toBe(1);
 m.runUntilHumanInputOrStop();
 expect(m.state.abilityRuntime!.pendingPostScoringCursor).toBeUndefined();
 expect(m.logs.filter(log=>log.type==='battle_result_event_dispatched'&&log.message===q.rootId)).toHaveLength(1);
});
it('serializes the two native tied-winner decisions: Avicebron paid S2 golem, then Musashi wheel',()=>{
 let m=setup('servant.avicebron','servant.musashi',true);
 const s=m.state;s.round.activePhase='action';initializeActionTurns(s);
 const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.avicebron.skill.sc-avicebron-2')!;
 dispatch(m,'p1',{type:'skip_normal_move'});playPair(m,'p1',source.instanceId);
 expect(s.abilityRuntime!.cardState[source.instanceId]!.paidManaOnPlay).toBe(10);
 const b=nativeBasics(m,'p2')[0]!;activePhysical(m,b.instanceId);
 s.round.activePhase='battle';s.round.prioritySeat=1;
 const powers=projectCurrentPlayerPowers(s,['p1','p2','p3']),max=Math.max(...Object.values(powers))+10;
 s.abilityRuntime!.cardState[source.instanceId]!.permanentPowerBonus=(s.abilityRuntime!.cardState[source.instanceId]!.permanentPowerBonus??0)+max-powers.p1!;
 s.abilityRuntime!.cardState[b.instanceId]!.permanentPowerBonus=max-powers.p2!;
 const tie=projectCurrentPlayerPowers(s,['p1','p2','p3']);expect(tie.p1).toBe(tie.p2);expect(tie.p1).toBeGreaterThan(tie.p3!);
 expect(nativeBattle(m).winnerPlayerIds).toEqual(['p1','p2']);
 const d=pending(m,'sc-avicebron-2.join-golem','p1');
 expect(d.candidates.length).toBeGreaterThan(1);
 m=restoreMatchSession(m.serializeSession(),auth);
 const golem=d.candidates[0]!;
 choose(m,'sc-avicebron-2.join-golem','p1',golem);
 expect(m.state.cards.find(c=>c.instanceId===golem)?.zone).toBe('attack_area');
 pending(m,'sc-musashi-six-wheels.gain','p2');
 m=restoreMatchSession(m.serializeSession(),auth);
 choose(m,'sc-musashi-six-wheels.gain','p2');
 expect(wheelCount(m.state,'p2')).toBe(1);
});

it('uses the same post-scoring cursor in the offline game loop without advancing while a native decision is pending',()=>{
 const {m,a,b}=chironBattleSetup();
 m.state.battleDeclarations=[{battlefieldId:'shinto'}] as typeof m.state.battleDeclarations;
 let state=stepGameLoop(m.state).nextState;
 const first=state.abilityRuntime!.pendingDecision!;
 expect(first.context.abilityId).toBe('sc-chiron-2.exchange.settle');
 expect(state.round.activePhase).toBe('battle');
 const q=state.abilityRuntime!.pendingPostScoringCursor!;
 expect(q).toBeDefined();
 expect(stepGameLoop(state).nextState).toBe(state);
 expect(dispatchAbilityCommand(state,'p1',{type:'choose_target',decisionId:first.id,selectedIds:[a.instanceId]}).ok).toBe(true);
 state=stepGameLoop(state).nextState;
 const second=state.abilityRuntime!.pendingDecision!;
 expect(second.context.abilityId).toBe('sc-chiron-2.exchange.settle');
 expect(dispatchAbilityCommand(state,'p1',{type:'choose_target',decisionId:second.id,selectedIds:[b.instanceId]}).ok).toBe(true);
 state=stepGameLoop(state).nextState;
 const wheel=state.abilityRuntime!.pendingDecision!;
 expect(wheel.context.abilityId).toBe('sc-musashi-six-wheels.gain');
 expect(dispatchAbilityCommand(state,'p2',{type:'choose_target',decisionId:wheel.id,selectedIds:[wheel.candidates[0]!]}).ok).toBe(true);
 state=stepGameLoop(state).nextState;
 expect(wheelCount(state,'p2')).toBe(1);
 expect(state.abilityRuntime!.pendingPostScoringCursor).toBeUndefined();
 expect(state.log.filter(log=>log.type==='battle_result_event_dispatched'&&log.message===q.rootId)).toHaveLength(1);
 expect(state.round.activePhase).toBe('cleanup');
});


// Synthetic hook solely tests the structural *negative* of the common close
// contract. The native Musashi result, wheel choice and physical source close
// are unchanged. No production content or historical fixture is altered.
it('defers an otherwise synchronous source close when it can open a nested source-closed response',()=>{
 const m=setup('servant.musashi','servant.drake');
 const s=m.state,r=s.abilityRuntime!;
 const np=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.musashi.skill.sc-musashi-original-noble-phantasm')!;
 const wheel=s.cards.find(c=>c.ownerPlayerId==='p1'&&r.pack.cards[c.definitionId]?.abilities.some(a=>a.id==='sc-musashi-six-wheels.gain'))!;
 // Preserve the intended same-event sequence: wheel trigger then source close.
 s.cards=[wheel,...s.cards.filter(c=>c.instanceId!==wheel.instanceId)];
 const other=nativeBasics(m,'p2')[0]!;
 activePhysical(m,np.instanceId,20);activePhysical(m,other.instanceId);
 r.pack=structuredClone(r.pack);
 const close=r.pack.cards[np.definitionId]!.abilities.find(a=>a.id.endsWith('.close-after-win'))!;
 r.pack.cards[np.definitionId]!.abilities.push({...structuredClone(close),
   id:'fixture.post-scoring.source-closed-response',kind:'optional_trigger',
   activation:{trigger:'on_source_card_closed'},
   responseWindow:{opens:'on_source_card_closed',order:'turn_order',passBehavior:'decline_this_window'},
   conditions:[],effects:[{type:'adjust_mana',amount:1}],
 });
 expect(nativeBattle(m).winnerPlayerIds).toEqual(['p1']);
 const d=pending(m,'sc-musashi-six-wheels.gain','p1');
 expect(m.state.cards.find(c=>c.instanceId===np.instanceId)?.zone).toBe('attack_area');
 expect(m.state.abilityRuntime!.responseWindows).toHaveLength(0);
 dispatch(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[d.candidates[0]!]});
 m.runUntilHumanInputOrStop();
 expect(m.state.cards.find(c=>c.instanceId===np.instanceId)?.zone).toBe('skill');
 const w=m.state.abilityRuntime!.responseWindows[0]!;
 expect(w.choices.some(c=>c.abilityId==='fixture.post-scoring.source-closed-response')).toBe(true);
 expect(m.state.abilityRuntime!.pendingPostScoringCursor).toBeDefined();
 dispatch(m,'p1',{type:'decline_this_window',windowId:w.id});
 m.runUntilHumanInputOrStop();
 expect(wheelCount(m.state,'p1')).toBe(1);
 expect(m.state.abilityRuntime!.pendingPostScoringCursor).toBeUndefined();
});

it.each([false,true])('keeps a real three-card unique response atomic alongside a simultaneous winner choice (accept=%s)',accept=>{
 let m=setup('servant.artoriac','servant.musashi',true);
 const s=m.state;
 const pilgrims=s.cards.filter(c=>c.ownerPlayerId==='p1'&&['servant.artoriac.skill.sc-artoriac-4','servant.artoriac.skill.sc-artoriac-5','servant.artoriac.skill.sc-artoriac-6'].includes(c.definitionId));
 expect(pilgrims).toHaveLength(3);
 for(const card of pilgrims){card.zone='hand';card.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 const a=nativeBasics(m,'p1')[0]!,b=nativeBasics(m,'p2')[0]!;
 activePhysical(m,a.instanceId);activePhysical(m,b.instanceId);
 const powers=projectCurrentPlayerPowers(s,['p1','p2','p3']),max=Math.max(...Object.values(powers))+10;
 s.abilityRuntime!.cardState[a.instanceId]!.permanentPowerBonus=max-powers.p1!;
 s.abilityRuntime!.cardState[b.instanceId]!.permanentPowerBonus=max-powers.p2!;
 expect(nativeBattle(m).winnerPlayerIds).toEqual(['p1','p2']);
 m.runUntilHumanInputOrStop();
 const w=m.state.abilityRuntime!.responseWindows[0]!;
 expect(w.group?.groupId).toBe('artoriac-pilgrim-unique-on-win');
 expect(w.choices.map(t=>t.cardInstanceId).sort()).toEqual(pilgrims.map(c=>c.instanceId).sort());
 expect(m.state.abilityRuntime!.responseWindows).toHaveLength(1);
 m=restoreMatchSession(m.serializeSession(),auth);
 const countLuck=()=>m.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.luck').length;
 const before=countLuck();
 const choice=w.choices[0]!;
 const cmd=accept?{type:'resolve_response' as const,windowId:w.id,cardInstanceId:choice.cardInstanceId,abilityId:choice.abilityId}:
   {type:'decline_this_window' as const,windowId:w.id};
 dispatch(m,'p1',cmd);
 expect(m.dispatchPlayerAction('p1',cmd).ok).toBe(false);
 m.runUntilHumanInputOrStop();
 expect(countLuck()-before).toBe(accept?1:0);
 expect(pilgrims.filter(p=>m.state.cards.find(c=>c.instanceId===p.instanceId)?.zone==='removed_from_game')).toHaveLength(accept?1:0);
 choose(m,'sc-musashi-six-wheels.gain','p2');
 m.runUntilHumanInputOrStop();
 expect(wheelCount(m.state,'p2')).toBe(1);
 expect(m.state.abilityRuntime!.pendingPostScoringCursor).toBeUndefined();
});
