import { expect,it } from 'vitest';
import { advanceAbilityPhase,initializeActionTurns } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import { createPostOpeningSession,dispatch,humans,playPair } from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'fb2-49-persistence-secret:'+'18'.repeat(32),persistenceScope:'fb2-49-persistence-scope:'+'29'.repeat(32)};
it('native Ruler-granted Avenger closes dark through an actual later terminal choice, then is discarded by ordinary cleanup',()=>{
 let m=createPostOpeningSession({...auth,seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.kiritsugu','master.araya','master.peperoncino','master.waver','master.maiya','master.irisviel','master.olga-marie'],
  startingServantIds:['servant.oberon','servant.boudica','servant.diarmuid','servant.anastasia','servant.angra','servant.enkidu','servant.gil']});
 const s=m.state,rt=()=>m.state.abilityRuntime!,round=s.round.roundNumber;
 expect(s.ruleOverrides?.viewOpponentDiscardPlayerIds).toContain('p3');
 s.eventPlacements=[];s.currentSituationModifiers=[];Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
 for(const p of s.players){p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':'magic_workshop';p.mana=20;}
 advanceAbilityPhase(s,'action',round);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
 const np=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.oberon.skill.sc-oberon-1')!;
 const ruler=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.oberon.skill.sc-oberon-3')!;
 dispatch(m,'p1',{type:'skip_normal_move'});
 dispatch(m,'p1',{type:'stage_attack_card',cardInstanceId:np.instanceId});
 dispatch(m,'p1',{type:'stage_attack_card',cardInstanceId:ruler.instanceId});
 dispatch(m,'p1',{type:'confirm_staged_attack'});
 expect(rt().revealedServants).toContain('p1');
 dispatch(m,'p1',{type:'activate_ability',cardInstanceId:ruler.instanceId,abilityId:'sc-oberon-3.ruler-binding'});
 dispatch(m,'p1',{type:'choose_target',decisionId:rt().pendingDecision!.id,selectedIds:['p2','p3']});
 const seal=rt().rulerSealBindings.find(b=>b.issuerPlayerId==='p1'&&b.boundPlayerId==='p2'&&!b.spent)!;
 dispatch(m,'p1',{type:'use_ruler_seal_binding',bindingId:seal.id});
 dispatch(m,'p1',{type:'choose_target',decisionId:rt().pendingDecision!.id,selectedIds:['move']});
 const avenger=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.x-avenger'&&c.zone==='attack_area')!;
 expect(avenger).toBeDefined();expect(rt().cardState[avenger.instanceId]).toMatchObject({active:true,faceDown:false});
 s.round.prioritySeat=s.players[1]!.seat;
 const basic=s.cards.find(c=>c.ownerPlayerId==='p2'&&['hand','deck'].includes(c.zone)&&rt().pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 expect(basic).toBeDefined();basic.zone='hand';basic.visibility={scope:'owner_only',ownerPlayerId:'p2'};
 dispatch(m,'p2',{type:'skip_normal_move'});playPair(m,'p2',basic.instanceId);
 advanceAbilityPhase(s,'battle',round);
 (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 const d=m.state.abilityRuntime!.pendingDecision!;
 expect(d?.context.abilityId).toBe('araya.s1a.origin-stillness');
 expect(d.candidates).toContain(basic.instanceId);
 expect(m.logs.some(row=>row.type==='battle_resolved'&&row.message==='miyama_town'&&Array.isArray(row.payload?.winnerPlayerIds)&&row.payload.winnerPlayerIds.includes('p1')&&!row.payload.winnerPlayerIds.includes('p2'))).toBe(true);
 function duringResponse(){
  expect(m.state.cards.find(c=>c.instanceId===avenger.instanceId)).toMatchObject({zone:'attack_area',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
  expect(m.state.abilityRuntime!.cardState[avenger.instanceId]).toMatchObject({active:false,faceDown:true});
  expect(m.projectToClientState('p3').zones.find(z=>z.id==='opponent_discard')!.cardIds).not.toContain(avenger.instanceId);
  for(const viewer of ['p2','p3','spectator:avenger'])expect(m.projectToClientState(viewer).view.cards.find(c=>c.instanceId===avenger.instanceId)?.definitionId).not.toBe('card.x-avenger');
  expect(m.projectToClientState('p1').view.cards.find(c=>c.instanceId===avenger.instanceId)?.definitionId).toBe('card.x-avenger');
 }
 duringResponse();
 (m as unknown as {checkpoint(label:string):void}).checkpoint('native Avenger closed before terminal response');
 m=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),auth);duringResponse();
 dispatch(m,'p2',{type:'choose_target',decisionId:d.id,selectedIds:[basic.instanceId]});
 // Command resolution settles the selected effect; the ordinary battle driver
 // resumes the terminal cursor and executes real round cleanup afterwards.
 for(let i=0;i<8&&m.state.round.activePhase==='battle';i++) {
  expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(m.state.abilityRuntime!.responseWindows).toEqual([]);
  (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 }
 expect(m.state.cards.find(c=>c.instanceId===avenger.instanceId)).toMatchObject({zone:'discard',ownerPlayerId:'p1',controllerPlayerId:'p1'});
 expect(m.projectToClientState('p3').zones.find(z=>z.id==='opponent_discard')!.cardIds).toContain(avenger.instanceId);
 expect(m.state.abilityRuntime!.events.filter(e=>e.type==='attack_closed'&&e.sourceCardId===avenger.instanceId&&e.abilityId==='avenger.silent-hellfire-residual')).toHaveLength(1);
 m=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),auth);
 expect(m.state.cards.find(c=>c.instanceId===avenger.instanceId)?.zone).toBe('discard');
});