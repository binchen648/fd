import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,dispatchAbilityCommand,getLegalActions,projectAbilityState,processAbilityEvent,
 isDeferredAbilityRuntimeProvenanceValidForRestore} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import type {AbilityEvent} from '../packages/rules/src/ability/types';
const mark={type:'activate_ability' as const,cardInstanceId:'secret-skill',abilityId:'sc-corday-2.choose-target'};
const defeat={type:'activate_ability' as const,cardInstanceId:'corday-np',abilityId:'sc-corday-3.defeat-target'};
const {cards}=JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.corday.playtest.json',import.meta.url),'utf8'));
function setup(){
 const raw=JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.corday.playtest.json',import.meta.url),'utf8'));
 const pack=loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2,3]});
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='advance';s.round.prioritySeat=1;
 s.players[0]!.locationId='magic_workshop';
 s.players[0]!.servantCardId='servant.corday';
 for(const p of s.players.slice(1,3)) p.locationId='shinto';
 initializeAbilityRuntime(s,pack);
 s.cards=[
   {instanceId:mark.cardInstanceId,definitionId:cards[1].id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
   {instanceId:defeat.cardInstanceId,definitionId:cards[2].id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}},
 ];
 s.abilityRuntime!.cardState[defeat.cardInstanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 return s;
}
type State=ReturnType<typeof setup>;
function choose(s:State,ids:string[]){
 return dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:ids});
}
function combat(s:State){
 s.round.activePhase='battle';s.players[0]!.locationId='shinto';
}
function result(s:State,participants:string[],winners:string[],ordinal=1){
 const battlePhaseResolutionId='battle-phase:'+s.round.roundNumber;
 const battleId=battlePhaseResolutionId+':battle:shinto:'+ordinal;
 const resultId=battleId+':result', battlefieldId='shinto';
 const fields={battlePhaseResolutionId,battleId,resultId,battlefieldId,battleParticipantIds:participants};
 processAbilityEvent(s,{type:'after_battle_result_determined',id:resultId,...fields,
   battleResult:{winners,loserIds:participants.filter(id=>!winners.includes(id))}});
 const win={type:'after_controller_wins_battle',id:resultId+':win:p1',playerId:'p1',...fields} as AbilityEvent;
 processAbilityEvent(s,win);
 return win;
}
it('allows private selection only at the Workshop in Advance, rejects the wrong viewer and self, and does not expose the binding',()=>{
 const s=setup();
 s.players[0]!.locationId='shinto';
 expect(getLegalActions(s,'p1')).not.toContainEqual(mark);
 s.players[0]!.locationId='magic_workshop';
 expect(getLegalActions(s,'p1')).toContainEqual(mark);
 expect(dispatchAbilityCommand(s,'p1',mark).ok).toBe(true);
 expect(projectAbilityState(s,'p1').pendingDecision?.candidates).toEqual(['p2','p3']);
 for(const viewer of ['p2','p3','spectator']) expect(projectAbilityState(s,viewer).pendingDecision).toBeUndefined();
 const id=s.abilityRuntime!.pendingDecision!.id;
 expect(dispatchAbilityCommand(s,'p2',{type:'choose_target',decisionId:id,selectedIds:['p3']}).ok).toBe(false);
 expect(choose(s,['p1']).ok).toBe(false);
 expect(choose(s,['p2']).ok).toBe(true);
 expect(getLegalActions(s,'p1')).not.toContainEqual(mark);
 const alternative=setup();
 expect(dispatchAbilityCommand(alternative,'p1',mark).ok).toBe(true);
 expect(choose(alternative,['p3']).ok).toBe(true);
 for(const viewer of ['p2','p3','spectator']) expect(projectAbilityState(s,viewer)).toEqual(projectAbilityState(alternative,viewer));
});
it('adds exactly 2 for a proved win involving the chosen player, including tied wins, never for a different fight or replay',()=>{
 const s=setup();
 expect(dispatchAbilityCommand(s,'p1',mark).ok).toBe(true);
 expect(choose(s,['p2']).ok).toBe(true);
 combat(s);
 const before=s.players[0]!.vp;
 result(s,['p1','p3'],['p1']);
 expect(s.players[0]!.vp).toBe(before);
 const win=result(s,['p1','p2','p3'],['p1','p2'],2);
 expect(s.players[0]!.vp).toBe(before+2);
 const restored=JSON.parse(JSON.stringify(s)) as State;
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(restored)).toBe(true);
 processAbilityEvent(restored,win);
 processAbilityEvent(restored,{...win,id:'arbitrary'});
 expect(restored.players[0]!.vp).toBe(before+2);
});
it('does not award for a loss or for a declined mark, and expires the bound target at round end',()=>{
 const lost=setup();
 expect(dispatchAbilityCommand(lost,'p1',mark).ok).toBe(true);
 expect(choose(lost,['p2']).ok).toBe(true);
 combat(lost);
 const initial=lost.players[0]!.vp;
 result(lost,['p1','p2'],['p2']);
 expect(lost.players[0]!.vp).toBe(initial);
 lost.round.activePhase='round_end';
 processAbilityEvent(lost,{type:'round_end',id:'corday-round-end'});
 expect(lost.abilityRuntime!.roundPrivatePlayerBindings).toBeUndefined();

 const declined=setup();
 expect(dispatchAbilityCommand(declined,'p1',mark).ok).toBe(true);
 expect(choose(declined,[]).ok).toBe(true);
 combat(declined);
 expect(getLegalActions(declined,'p1')).not.toContainEqual(defeat);
 result(declined,['p1','p2'],['p1']);
 expect(declined.players[0]!.vp).toBe(initial);
});
it('NP targets only the bound, engaged player and uses automatic native defeat',()=>{
 const s=setup();
 expect(dispatchAbilityCommand(s,'p1',mark).ok).toBe(true);
 expect(choose(s,['p2']).ok).toBe(true);
 combat(s);
 s.players[1]!.locationId='miyama_town';
 expect(getLegalActions(s,'p1')).not.toContainEqual(defeat);
 s.players[1]!.locationId='shinto';
 expect(getLegalActions(s,'p1')).toContainEqual(defeat);
 const out=dispatchAbilityCommand(s,'p1',defeat);
 expect(out.ok).toBe(true);
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(JSON.stringify(s.abilityRuntime!.effectDefeats)).toContain('p2');
 expect(JSON.stringify(s.abilityRuntime!.effectDefeats)).not.toContain('p3');
});
it('keeps the target out of MatchSession logs and opponent projection, including after signed restore',()=>{
 const config={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'corday-round-fixture',
   humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3']} as const;
 let session=new MatchSession({...config,humanPlayerIds:[...config.humanPlayerIds]},false);
 session.state=setup();
 session.state.players[0]!.locationId=null;
 expect(session.dispatchPlayerAction('p1',{type:'deploy_player',locationId:'magic_workshop'}).ok).toBe(true);
 expect(session.dispatchPlayerAction('p1',mark).ok).toBe(true);
 const pending=session.getPlayerView('p1').pendingDecision!;
 expect(session.getClientProjection('p2').interactionWindows.some(w=>w.id===pending.id)).toBe(false);
 session=restoreMatchSession(session.serializeSession(),config);
 expect(session.getPlayerView('p1').pendingDecision?.candidates).toEqual(['p2','p3']);
 expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:['p2']}).ok).toBe(true);
 const choiceLog=session.logs.find(e=>e.message==='p1:choose_target');
 expect(JSON.stringify(choiceLog)).toContain('redacted');
 expect(JSON.stringify(choiceLog)).not.toContain('selectedIds');
 session=restoreMatchSession(session.serializeSession(),config);
 expect(session.state.abilityRuntime!.roundPrivatePlayerBindings?.[0]?.targetId).toBe('p2');
 expect(JSON.stringify(session.getClientProjection('p2'))).not.toContain('roundPrivatePlayerBindings');
 combat(session.state);
 expect(session.getPlayerView('p1').legalActions).toContainEqual(defeat);
});

it('awards two extra VP from actual MatchSession scoring after a workshop deployment',()=>{
 function match(selection:string[]){
   const session=new MatchSession({restorePackKind:'trusted_authoring_fixture',persistenceSecret:'actual-corday-battle',
     humanPlayerIds:['p1','p2','p3']},false);
   session.state=setup();
   expect(session.dispatchPlayerAction('p1',mark).ok).toBe(true);
   expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:session.getPlayerView('p1').pendingDecision!.id,selectedIds:selection}).ok).toBe(true);
   combat(session.state);
   session.state.round.prioritySeat=3;
   session.advanceToNextDecision();
   expect(session.battleHistory[0]?.winnerPlayerIds).toEqual(['p1']);
   return session;
 }
 const chosen=match(['p2']), declined=match([]);
 expect(chosen.state.players[0]!.vp).toBe(declined.state.players[0]!.vp+2);
});
