import {readFileSync} from 'node:fs';
import {loadAuthoringJson} from '../../src/ability/loader';
import {expect,it} from 'vitest';
import { createPostOpeningSession,referenceSevenServants,humans } from '../acceptance/seven-roster-test-helpers';
import {restoreMatchSession} from '../../src/match-session';
import {commitVictoryPoints} from '../../src/core/victory-point-transaction';
import {commitObservedAbilityVictoryPoints} from '../../src/ability/definition-resource-binding-capability';
import {advanceAbilityPhase,initializeActionTurns,calculateCardPower} from '../../src/ability/interpreter';
import {applyBattleScoring,settleReconRewardsAtPowerSettlement} from '../../src/core/scoring-resolver';
import {observeCielRoundVpCredits,validCielDoctrineRestore} from '../../src/ability/ciel-doctrine';
import {historicalGrantedMasterSource,liveGrantedMasterSource} from '../../src/ability/native-master-granted-source';
import {CIEL_ASCENSION,isCielStrengthTraits} from '../../src/ability/ciel-ascension-capability';
const CIEL='master.ciel',SCRIPTURE=CIEL+'.skill.s3';
const auth={persistenceSecret:'ciel-doctrine-test',persistenceScope:'ciel-doctrine-test'};
const game=()=>createPostOpeningSession({...auth,seed:73,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
 startingMasterIds:['master.ciel','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:referenceSevenServants});
function receipt(s:ReturnType<typeof game>['state'],id:string,amount:number,semantic:'ability'|'rule'|'cost'|'refund'='rule'){
  const p=s.players.find(p=>p.id===id)!;
  if(semantic==='ability')return commitObservedAbilityVictoryPoints(s,{playerId:id,after:p.vp+amount});
  return commitVictoryPoints(s,{playerId:id,after:p.vp+amount,semantic});
}
const scripture=(s:ReturnType<typeof game>['state'])=>s.cards.filter(c=>c.definitionId===SCRIPTURE&&c.ownerPlayerId==='p1');
it('only actual single opposing player round earnings trigger; the originally created face is unique, and repeat gain in skill does not recreate',()=>{
  const {state}=game();
  expect(scripture(state)).toHaveLength(0);
  receipt(state,'p1',9);receipt(state,'p2',4);receipt(state,'p3',3);receipt(state,'p2',4,'refund');
  expect(scripture(state)).toHaveLength(0);
  receipt(state,'p2',3,'ability');
  expect(scripture(state)).toHaveLength(1);const card=scripture(state)[0]!;expect(card.zone).toBe('skill');
  const initialEvents=state.abilityRuntime!.events.filter(e=>e.cardInstanceId===card.instanceId&&e.type==='card_created');expect(initialEvents).toHaveLength(1);
  receipt(state,'p2',1);receipt(state,'p3',8);expect(scripture(state)).toEqual([card]);
  expect(state.abilityRuntime!.events.filter(e=>e.cardInstanceId===card.instanceId&&e.type==='card_returned_by_definition')).toHaveLength(0);
});
it('same or later opponent successful subsequent earnings return the same entity, but retain its separate once-per-game play ledger across signed restore',()=>{
 const room=game(),s=room.state;receipt(s,'p2',7);const c=scripture(s)[0]!;
 const limit=`play:${c.instanceId}:ciel.s3.once-per-game`;
 s.eventPlacements=[];s.currentSituationModifiers=[];advanceAbilityPhase(s,'action');
 for(const p of s.players){p.locationId=p.id==='p1'?'shinto':'magic_workshop';p.mana=12;}
 s.round.prioritySeat=1;initializeActionTurns(s);
 const dispatch=(command:Parameters<typeof room.dispatchPlayerAction>[1])=>{const result=room.dispatchPlayerAction('p1',command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);};
 dispatch({type:'skip_normal_move'});
 dispatch({type:'stage_attack_card',cardInstanceId:c.instanceId});
 const second=room.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId!==c.instanceId&&a.faceDown===true)!;
 expect(second).toBeDefined();dispatch(second);dispatch({type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.abilityUsage[limit]).toBe(1);
 expect(scripture(s)[0]?.zone).toBe('attack_area');
 advanceAbilityPhase(s,'cleanup',s.round.roundNumber);
 expect(room.runUntilHumanInputOrRoundEnd()).toBe('round_end');
 expect(scripture(s)[0]?.zone).toBe('removed_from_game');
 receipt(s,'p2',0);expect(scripture(s)[0]?.zone).toBe('removed_from_game');
 // Bounded transient cleanup input on the genuinely returned physical Scripture:
 // neither the old empty retention callback nor the shared pure authority retains these.
 Object.assign(s.abilityRuntime!.cardState[c.instanceId]!,{values:{sionTerritoryWins:3,temporaryPower:17},reversed:true});
 receipt(s,'p2',1);expect(scripture(s)[0]?.zone).toBe('skill');expect(s.abilityRuntime!.abilityUsage[limit]).toBe(1);
 expect(s.abilityRuntime!.cardState[c.instanceId]!.values).toBeUndefined();
 expect(s.abilityRuntime!.cardState[c.instanceId]!.reversed).toBeUndefined();
 const restored=restoreMatchSession(room.serializeSession(),auth);const rs=restored.state;const old=scripture(rs)[0]!;
 expect(old.instanceId).toBe(c.instanceId);old.zone='removed_from_game';
 rs.round.roundNumber+=1;rs.roundVpCredits=[];
 receipt(rs,'p3',6);expect(old.zone).toBe('removed_from_game');receipt(rs,'p3',1);expect(old.zone).toBe('skill');
 expect(scripture(rs)).toHaveLength(1);expect(rs.abilityRuntime!.abilityUsage[limit]).toBe(1);
 advanceAbilityPhase(rs,'action',rs.round.roundNumber);rs.round.prioritySeat=1;initializeActionTurns(rs);
 rs.players.find(p=>p.id==='p1')!.mana=12;
 expect(restored.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
 expect(restored.getPlayerView('p1').cards.find(row=>row.instanceId===old.instanceId)?.playLifecycle).toBe('exhausted_for_match');
 expect(restored.getPlayerView('p1').legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===old.instanceId)).toBe(false);
 const before=structuredClone(rs);expect(restored.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:old.instanceId}).ok).toBe(false);expect(rs).toEqual(before);
});
it('actual scouting scoring credits on the battle settlement path can complete the opposing threshold',()=>{
 const {state:s}=game();advanceAbilityPhase(s,'battle',2);s.roundVpCredits=[];
 for(const p of s.players)p.locationId=p.id==='p2'?'recon':'magic_workshop';
 receipt(s,'p2',5);expect(scripture(s)).toHaveLength(0);
 settleReconRewardsAtPowerSettlement(s);expect(scripture(s)).toHaveLength(1);
});

it('does not backfill a blocked prior threshold and keeps initial provision private',()=>{
  const room=game(),s=room.state;
  const source=s.cards.find(c=>c.definitionId===CIEL+'.skill.s1b')!;
  source.zone='removed_from_game';receipt(s,'p2',7);expect(scripture(s)).toHaveLength(0);
  source.zone='skill';receipt(s,'p2',0);expect(scripture(s)).toHaveLength(0);
  receipt(s,'p2',1);const c=scripture(s)[0]!;expect(c).toBeDefined();
  expect(room.getPlayerView('p1').cards.find(row=>row.instanceId===c.instanceId)?.definitionId).toBe(SCRIPTURE);
  for(const id of ['p2','spectator:ciel'])expect(room.getPlayerView(id).cards.some(row=>row.instanceId===c.instanceId&&row.definitionId===SCRIPTURE)).toBe(false);
});
it('uses the converted actual earnings and defers provisional battle scoring until adoption',()=>{
 const room=createPostOpeningSession({...auth,seed:73,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
   startingMasterIds:['master.ciel','master.shinji','master.caren','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:referenceSevenServants});
 const s=room.state;for(const p of s.players){p.locationId=p.id==='p2'||p.id==='p3'?'shinto':'magic_workshop';p.mana=12;}
 expect(s.cards.some(c=>c.definitionId==='master.caren.skill.s2'&&c.ownerPlayerId==='p3'&&c.zone==='skill')).toBe(true);
 receipt(s,'p2',5);
 const drake=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.drake.skill.sc-drake-3')!;
 const p2=s.players.find(p=>p.id==='p2')!,before=p2.vp;
 commitObservedAbilityVictoryPoints(s,{playerId:'p2',after:before+2,sourceCardId:drake.instanceId,abilityId:'sc-drake-3.plunder'});
 expect(p2.vp-before).toBe(1);expect(s.roundVpCredits!.filter(row=>row.playerId==='p2').reduce((n,row)=>n+row.amount,0)).toBe(6);
 expect(scripture(s)).toHaveLength(0);
 s.battleResults=[{battlefieldId:'shinto',winnerPlayerId:'p2',winnerPlayerIds:['p2'],vpReward:1,
   participantResults:[],modifierBreakdowns:[]} as typeof s.battleResults[number]];
 const plan=applyBattleScoring(s);expect(scripture(s)).toHaveLength(0);expect(scripture(plan.nextState)).toHaveLength(0);
 Object.assign(s,plan.nextState);observeCielRoundVpCredits(s);expect(scripture(s)).toHaveLength(1);
});

it('the real Shakespeare unlock supplies +4 to each active strength attack, and historical proof does not grant new activation after source closure',()=>{
 const room=createPostOpeningSession({...auth,seed:73,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.ciel','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 const s=room.state;receipt(s,'p2',7);s.eventPlacements=[];s.currentSituationModifiers=[];advanceAbilityPhase(s,'action');
 for(const p of s.players){p.locationId=p.id==='p1'?'shinto':'magic_workshop';p.mana=12;}
 s.round.prioritySeat=1;initializeActionTurns(s);
 const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 const send=(command:Parameters<typeof room.dispatchPlayerAction>[1])=>{const result=room.dispatchPlayerAction('p1',command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);};
 send({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 const grant=liveGrantedMasterSource(s,'p1',CIEL_ASCENSION,isCielStrengthTraits)!;expect(grant).toBeDefined();
 expect(historicalGrantedMasterSource(s,'p1',CIEL_ASCENSION,isCielStrengthTraits)).toBe(grant);
 const basic=s.cards.find(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.attributes?.includes('力量'))!;
 expect(basic).toBeDefined();basic.zone='hand';basic.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 send({type:'skip_normal_move'});const scriptureId=scripture(s)[0]!.instanceId;
 send({type:'stage_attack_card',cardInstanceId:scriptureId});send({type:'stage_attack_card',cardInstanceId:basic.instanceId});send({type:'confirm_staged_attack'});
 const activeIds=[scriptureId,basic.instanceId];const activePowers=activeIds.map(id=>calculateCardPower(s,id).value);
 const liveGrant=s.cards.find(c=>c.instanceId===grant.instanceId)!;liveGrant.zone='removed_from_game';
 expect(liveGrantedMasterSource(s,'p1',CIEL_ASCENSION,isCielStrengthTraits)).toBeUndefined();
 expect(historicalGrantedMasterSource(s,'p1',CIEL_ASCENSION,isCielStrengthTraits)).toBe(liveGrant);
 expect(activePowers.map((power,i)=>power-calculateCardPower(s,activeIds[i]!).value)).toEqual([4,4]);
 const restored=restoreMatchSession(room.serializeSession(),auth);expect(historicalGrantedMasterSource(restored.state,'p1',CIEL_ASCENSION,isCielStrengthTraits)?.instanceId).toBe(grant.instanceId);
 const witness=restored.state.abilityRuntime!.events.find(e=>e.type==='card_created'&&e.cardInstanceId===grant.instanceId)!;witness.playerId='p2';
 expect(historicalGrantedMasterSource(restored.state,'p1',CIEL_ASCENSION,isCielStrengthTraits)).toBeUndefined();
});
it('rejects malformed signed-state doctrine cursor or a substituted non-creation event',()=>{
 const {state:s}=game();receipt(s,'p2',7);const c=scripture(s)[0]!;
 expect(validCielDoctrineRestore(s)).toBe(true);
 const invalidCursor=structuredClone(s);invalidCursor.abilityRuntime!.abilityUsage['ciel.doctrine.receipt-cursor:'+s.round.roundNumber]=999;
 expect(validCielDoctrineRestore(invalidCursor)).toBe(false);
 const falseReceipt=structuredClone(s);const event=falseReceipt.abilityRuntime!.events.find(e=>e.type==='card_created'&&e.cardInstanceId===c.instanceId)!;event.type='card_returned_by_definition';
 expect(validCielDoctrineRestore(falseReceipt)).toBe(false);
});
it('rejects altered doctrine thresholds, fake source role and forged ascension shape at the exact authoring gate',()=>{
 const full=JSON.parse(readFileSync('data/authoring/masters/master.ciel.playtest.json','utf8'));
 const asc=(x:typeof full)=>x.cards.find((c:{id:string})=>c.id===CIEL_ASCENSION);
 const doctrine=(x:typeof full)=>x.cards.find((c:{id:string})=>c.id===CIEL+'.skill.s1b');
 expect(loadAuthoringJson(full).report).toEqual([]);
 for(const mutate of [
   (x:typeof full)=>{doctrine(x).abilities[0].effects[0].threshold=6;},
   (x:typeof full)=>{doctrine(x).abilities[0].effects[0].definitionId=CIEL+'.skill.s2';},
   (x:typeof full)=>{doctrine(x).playTiming={mode:'attack',phase:'action'};},
   (x:typeof full)=>{doctrine(x).abilities[0].kind='phase_action';},
 ]){const changed=structuredClone(full);mutate(changed);expect(loadAuthoringJson(changed).report.some(i=>i.path==='ciel.doctrine.gateway')).toBe(true);}
 for(const mutate of [
   (x:typeof full)=>{asc(x).initialPlacement='skill';},
   (x:typeof full)=>{asc(x).playTiming={mode:'attack',phase:'action'};},
   (x:typeof full)=>{asc(x).abilities[0].effects[0].amount=5;},
 ]){const changed=structuredClone(full);mutate(changed);expect(loadAuthoringJson(changed).report.some(i=>i.path==='ciel.strengthTraits.gateway')).toBe(true);}
});
