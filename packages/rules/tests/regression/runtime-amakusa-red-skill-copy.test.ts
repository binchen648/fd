import { expect, it } from 'vitest';
import { createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { initializeActionTurns, advanceAbilityPhase } from '../../src/ability/interpreter';
import { amakusaOriginalLocked, isHistoricalAmakusaCopiedSource } from '../../src/ability/amakusa-linked-copy';
import { nonClimaxSituations } from '../../src/core/match-situations';
import { restoreMatchSession } from '../../src/match-session';

const copyAbility = 'amakusa.s1a.copy';
function board(memberServant: string) {
  const auth = { persistenceSecret: 'amakusa-red-back-copy-contract', persistenceScope: memberServant };
  const m = createPostOpeningSession({ ...auth, seed: 20260907,
    startingMasterIds: ['master.amakusa','master.maiya', ...referenceSevenMasters.filter(id=>id!=='master.maiya').slice(0,5)],
    startingServantIds: ['servant.artoriac', memberServant, ...referenceSevenServants.filter(id=>id!=='servant.artoriac'&&id!==memberServant).slice(0,5)],
    preserveRosterOrder: true, humanPlayerIds: humans, eventPoolId:'event-set.midsummer',
  });
  const s=m.state;
  Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{shinto:['p1']}});
  Object.assign(s.players[0]!,{mana:25,locationId:'shinto'});
  for(const p of s.players.slice(1))p.locationId='magic_workshop';
  s.map.locations.find(l=>l.id==='shinto')!.terrainBonuses=[3];
  expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.p2?.['amakusa.memberSeat']).toBe(s.players[0]!.seat);
  initializeActionTurns(s);
  const get=(actor:string,definitionId:string)=>s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===definitionId)!;
  const source=get('p1','master.amakusa.skill.s1a');
  const activate={type:'activate_ability' as const,cardInstanceId:source.instanceId,abilityId:copyAbility};
  const choose=(decisionId:string,id:string)=>({type:'choose_target' as const,decisionId,selectedIds:[id]});
  const dispatch=(session:typeof m, command:Parameters<typeof m.dispatchPlayerAction>[1])=>{
    const result=session.dispatchPlayerAction('p1',command);expect(result.ok,JSON.stringify([command,result.rejection])).toBe(true);
  };
  return {m,s,auth,get,source,activate,choose,dispatch};
}

it('Amakusa copies the truly provisioned member red master attack and uses it under signed lineage',()=>{
  const {m,s,auth,get,source,activate,choose,dispatch}=board('servant.jeanne');
  const shot=get('p2','master.maiya.deck.support-shot'), black=get('p2','master.maiya.skill.military');
  const noCopy=get('p2','servant.jeanne.skill.sc-jeanne-1');
  const hidden=get('p2','servant.jeanne.skill.sc-jeanne-2');
  const nonMember=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.zone==='skill'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='servant_skill')!;
  expect(shot).toMatchObject({zone:'skill',ownerPlayerId:'p2',controllerPlayerId:'p2'});
  expect(shot.generatedBy).toBe(black.instanceId);
  // The actual opening creates this master's red skill. No new fake instance is inserted.
  expect(s.abilityRuntime!.events.some(e=>e.cardInstanceId===shot.instanceId&&e.sourceCardId===black.instanceId&&['visual_card_transition_committed','card_created'].includes(e.type))).toBe(true);
  noCopy.visibility={scope:'public'};
  hidden.visibility={scope:'owner_only',ownerPlayerId:'p2'};
  s.abilityRuntime!.cardState[hidden.instanceId]={active:false,faceDown:true,playedRound:0};
  expect(nonMember).toBeDefined();nonMember.visibility={scope:'public'};
  dispatch(m,{type:'skip_normal_move'});
  dispatch(m,activate);
  const d=m.getPlayerView('p1').pendingDecision!;
  expect(d.candidates).toContain(shot.instanceId);
  expect(d.candidates).not.toContain(black.instanceId);
  expect(d.candidates).not.toContain(noCopy.instanceId);
  expect(d.candidates).not.toContain(hidden.instanceId);
  expect(d.candidates).not.toContain(nonMember.instanceId);
  expect(m.dispatchPlayerAction('p1',choose(d.id,black.instanceId)).ok).toBe(false);
  expect(m.dispatchPlayerAction('p1',choose(d.id,noCopy.instanceId)).ok).toBe(false);
  dispatch(m,choose(d.id,shot.instanceId));
  const copy=s.cards.find(c=>c.generatedBy===source.instanceId&&c.definitionId===shot.definitionId)!;
  expect(copy).toMatchObject({zone:'skill',ownerPlayerId:'p1',controllerPlayerId:'p1'});
  expect(amakusaOriginalLocked(s,shot.instanceId,'p2')).toBe(false);
  let restored=restoreMatchSession(m.serializeSession(),auth);
  const basics=restored.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&restored.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
  expect(basics).toHaveLength(2);
  for(const c of [basics[0]!,copy,basics[1]!])dispatch(restored,{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
  dispatch(restored,{type:'confirm_staged_attack'});
  expect(amakusaOriginalLocked(restored.state,shot.instanceId,'p2')).toBe(true);
  expect(restored.state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p2?.['amakusa.memberSeat']).toBeUndefined();
  expect(restored.state.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({instanceId:copy.instanceId,playerId:'p1',faceDown:false}));
  restored=restoreMatchSession(restored.serializeSession(),auth);
  expect(amakusaOriginalLocked(restored.state,shot.instanceId,'p2')).toBe(true);
  const r=restored.state.abilityRuntime!;
  expect(isHistoricalAmakusaCopiedSource(restored.state,'p1',copy.instanceId,shot.definitionId,restored.state.round.roundNumber,r.events.length)).toBe(true);
  r.events=r.events.filter(e=>!(e.cardInstanceId===shot.instanceId&&e.sourceCardId===black.instanceId&&['visual_card_transition_committed','card_created'].includes(e.type)));
  expect(isHistoricalAmakusaCopiedSource(restored.state,'p1',copy.instanceId,shot.definitionId,restored.state.round.roundNumber,r.events.length)).toBe(false);
  expect(()=>restoreMatchSession(restored.serializeSession(),auth)).toThrow();
});

it('Amakusa keeps revealed red ability-only servant skills eligible without treating them as attacks',()=>{
  const {m,s,auth,get,source,activate,choose,dispatch}=board('servant.achilles');
  const original=get('p2','servant.achilles.skill.sc-achilles-1');
  expect(s.abilityRuntime!.pack.cards[original.definitionId]!.playTiming.mode).toBe('ability_only');
  original.visibility={scope:'public'};
  dispatch(m,{type:'skip_normal_move'});dispatch(m,activate);
  const d=m.getPlayerView('p1').pendingDecision!;
  expect(d.candidates).toContain(original.instanceId);
  dispatch(m,choose(d.id,original.instanceId));
  const copied=s.cards.find(c=>c.generatedBy===source.instanceId&&c.definitionId===original.definitionId)!;
  expect(copied.zone).toBe('skill');
  expect(m.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:copied.instanceId}).ok).toBe(false);
  expect(restoreMatchSession(m.serializeSession(),auth).state.cards).toContainEqual(expect.objectContaining({instanceId:copied.instanceId}));
});

it('Amakusa accepts the genuine Gravity Circle red grant with complementary creation receipts and rejects duplicates or conflicts',()=>{
  const auth={persistenceSecret:'amakusa-gravity-red-card',persistenceScope:'member-gravity'};
  const m=createPostOpeningSession({...auth,seed:17,preserveRosterOrder:true,humanPlayerIds:humans,eventPoolId:'event-set.midsummer',
    startingMasterIds:['master.u-olga-marie',...referenceSevenMasters.slice(0,5),'master.amakusa'],
    startingServantIds:['servant.shakespeare',...referenceSevenServants.slice(1)],
  });
  const s=m.state;
  expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.['amakusa.memberSeat']).toBe(s.players.find(p=>p.id==='p7')!.seat);
  advanceAbilityPhase(s,'action',4);s.currentSituationCardId=nonClimaxSituations[0]!.id;
  s.players.find(p=>p.id==='p1')!.locationId='miyama_town';s.round.prioritySeat=s.players.find(p=>p.id==='p1')!.seat;
  const send=(session:typeof m,actor:string,command:Parameters<typeof m.dispatchPlayerAction>[1])=>{
    const result=session.dispatchPlayerAction(actor,command);expect(result.ok,JSON.stringify([command,result.rejection])).toBe(true);
  };
  const get=(owner:string,definitionId:string)=>s.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===definitionId)!;
  const shakespeare=get('p1','servant.shakespeare.skill.sc-shakespeare-2');
  const apostle=get('p1','master.u-olga-marie.skill.apostle-muramasa');
  const removedSkill=get('p1','servant.shakespeare.skill.sc-shakespeare-1');
  send(m,'p1',{type:'activate_ability',cardInstanceId:shakespeare.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  const choose=(id:string)=>send(m,'p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:[id]});
  choose(apostle.instanceId);choose(removedSkill.instanceId);choose('finish');
  const np=get('p1','master.u-olga-marie.skill.np-muramasa');
  expect(np.zone).toBe('skill');
  const receipts=s.abilityRuntime!.events.filter(e=>e.cardInstanceId===np.instanceId&&e.sourceCardId===np.generatedBy);
  expect(receipts.map(e=>e.type)).toEqual(expect.arrayContaining(['card_created','visual_card_transition_committed']));
  // Next real command is the member-copy activation; no hand-written grant or copy.
  s.round.prioritySeat=s.players.find(p=>p.id==='p7')!.seat;
  Object.assign(s.players.find(p=>p.id==='p7')!,{locationId:'shinto',mana:25});
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{shinto:['p7']}});
  s.eventPlacements=[];s.currentSituationModifiers=[];initializeActionTurns(s);
  const source=get('p7','master.amakusa.skill.s1a');
  send(m,'p7',{type:'skip_normal_move'});
  send(m,'p7',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:copyAbility});
  const d=m.getPlayerView('p7').pendingDecision!;
  expect(d.candidates).toContain(np.instanceId);
  send(m,'p7',{type:'choose_target',decisionId:d.id,selectedIds:[np.instanceId]});
  const copy=s.cards.find(c=>c.generatedBy===source.instanceId&&c.definitionId===np.definitionId)!;
  expect(copy.zone).toBe('skill');
  const restored=restoreMatchSession(m.serializeSession(),auth);
  expect(restored.state.cards).toContainEqual(expect.objectContaining({instanceId:copy.instanceId}));
  for(const conflict of [false,true]){
    const tampered=restoreMatchSession(m.serializeSession(),auth),r=tampered.state.abilityRuntime!;
    if(conflict){
      const visual=r.events.find(e=>e.type==='visual_card_transition_committed'&&e.cardInstanceId===np.instanceId&&e.details?.transitionKind==='generate')!;
      visual.abilityId='uolga.gravity-circle.invalid';
    }else{
      const created=r.events.find(e=>e.type==='card_created'&&e.cardInstanceId===np.instanceId)!;
      r.events.push(structuredClone(created));
    }
    expect(()=>restoreMatchSession(tampered.serializeSession(),auth)).toThrow();
  }
});