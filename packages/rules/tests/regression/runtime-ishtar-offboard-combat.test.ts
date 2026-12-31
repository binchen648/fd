import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns, getLegalActions, hasActiveRuleModifier } from '../../src/ability/interpreter';
import { getTotalPowerBreakdowns } from '../../src/core/combat-resolver';
import { finishOpeningSession } from '../../../../e2e/support/fixed-roster-fixture';

const auth={persistenceSecret:'ishtar-offboard-combat-test',persistenceScope:'ishtar-offboard-combat-test'};
const npAbility='sc-ishtar-2.claim-victory';
const remoteAbility='basic.luck.immune-to-defeat';
const masterAbility='kirei.executor-power';

function setup() {
  const room=createMatchSession({...auth,seed:73,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.kirei','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.ishtar','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  finishOpeningSession(room);
  const s=room.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  advanceAbilityPhase(s,'action',2);
  for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'shinto';p.mana=12;}
  s.round.prioritySeat=1;s.round.startingSeat=1;initializeActionTurns(s);
  const np=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.ishtar.skill.sc-ishtar-2')!;
  const remote=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='basic.surveil')!;
  const master=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.kirei.skill.executor')!;
  remote.zone='hand';
  for(const a of [{type:'skip_normal_move' as const},{type:'stage_attack_card' as const,cardInstanceId:np.instanceId},
    {type:'stage_attack_card' as const,cardInstanceId:remote.instanceId},{type:'confirm_staged_attack' as const}]){
    const result=room.dispatchPlayerAction('p1',a);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  expect(s.players[0]!.locationId).toBeUndefined();
  expect(s.abilityRuntime!.revealedServants).toContain('p1');
  expect(s.abilityRuntime!.cardState[np.instanceId]).toMatchObject({active:true,faceDown:false});
  expect(s.abilityRuntime!.cardState[remote.instanceId]).toMatchObject({active:true,faceDown:false});
  expect(room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:remote.instanceId,abilityId:'basic.surveil.battle-dash'}).ok).toBe(false);
  expect(s.players[0]!.locationId).toBeUndefined();
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
  return {room,np:np.instanceId,remote:remote.instanceId,master:master.instanceId};
}
const command=(cardInstanceId:string,abilityId:string)=>({type:'activate_ability' as const,cardInstanceId,abilityId});
const offered=(room:ReturnType<typeof createMatchSession>,id:string,abilityId:string)=>
  room.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===id&&a.abilityId===abilityId);
const chooseClaim=(room:ReturnType<typeof createMatchSession>,np:string)=>{
  expect(room.dispatchPlayerAction('p1',command(np,npAbility)).ok).toBe(true);
  const d=room.getPlayerView('p1').pendingDecision!;
  expect(d.candidates).toContain('shinto');
  expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['shinto']}).ok).toBe(true);
};
const power=(room:ReturnType<typeof createMatchSession>)=>getTotalPowerBreakdowns(room.state,{playerId:'p1',totalPower:0}).reduce((n,b)=>n+b.value,0);

it.each([false,true])('departed Ishtar retains normal non-location combat abilities before/after claim selection (%s)',claimFirst=>{
  const {room:initial,np,remote,master}=setup();let room=initial;
  if(claimFirst)chooseClaim(room,np);
  expect(offered(room,remote,remoteAbility)).toBe(true);
  expect(offered(room,master,masterAbility)).toBe(true);
  expect(getLegalActions(room.state,'p1').some(a=>['normal_move','play_card','stage_attack_card','use_ruler_seal_binding'].includes(a.type))).toBe(false);
  const prior=power(room);
  expect(room.dispatchPlayerAction('p1',command(remote,remoteAbility)).ok).toBe(true);
  expect(hasActiveRuleModifier(room.state,'p1','immune_to_defeat','add',{requireActivation:true})).toBe(true);
  expect(room.dispatchPlayerAction('p1',command(master,masterAbility)).ok).toBe(true);
  expect(power(room)).toBe(prior+2);
  expect(room.dispatchPlayerAction('p1',command(master,masterAbility)).ok).toBe(false);
  if(!claimFirst)chooseClaim(room,np);
  expect(room.state.players[0]!.locationId).toBeUndefined();
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(room.state.players[0]!.locationId).toBeUndefined();
  expect(power(room)).toBe(prior+2);
  expect(hasActiveRuleModifier(room.state,'p1','immune_to_defeat','add',{requireActivation:true})).toBe(true);
  expect(offered(room,remote,remoteAbility)).toBe(false);
  expect(offered(room,master,masterAbility)).toBe(false);
},15000);

it('departed Ishtar still cannot use an inactive attack or make an ordinary move/play',()=>{
  const {room,remote}=setup();
  const s=room.state;
  s.abilityRuntime!.cardState[remote]!.active=false; // bounded inactive source, not a claimed effect receipt
  expect(offered(room,remote,remoteAbility)).toBe(false);
  expect(room.dispatchPlayerAction('p1',command(remote,remoteAbility)).ok).toBe(false);
  const hand=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')!;
  expect(hand).toBeDefined();
  expect(room.dispatchPlayerAction('p1',{type:'play_card',cardInstanceId:hand.instanceId}).ok).toBe(false);
  expect(room.dispatchPlayerAction('p1',{type:'normal_move',locationId:'shinto'}).ok).toBe(false);
  expect(room.state.players[0]!.locationId).toBeUndefined();
});
