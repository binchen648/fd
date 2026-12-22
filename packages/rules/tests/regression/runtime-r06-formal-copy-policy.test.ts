import { expect,it } from 'vitest';
import { initializeActionTurns } from '../../src/index';
import { active, activate, createPostOpeningSession, dispatch, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

it('Atalanta can temporarily copy a paid ordinary attack or a non-NP skill played in the same action',()=>{
  const servant='servant.atalanta';
  const m=createPostOpeningSession({seed:20260907,humanPlayerIds:humans,preserveRosterOrder:true,
    startingServantIds:[servant,...referenceSevenServants.slice(1)]});
  const s=m.state;
  s.eventPlacements=[];
  s.currentSituationModifiers=[];
  Object.assign(s.round,{activePhase:'action',prioritySeat:1});
  for(const p of s.players) { p.locationId=p.id==='p1'?'shinto':'magic_workshop';p.mana=12; }
  Object.assign(s.modeState!,{terrainAssignments:{shinto:['p1']}});
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===servant+'.skill.sc-atalanta-2')!;
  active(m,source.instanceId);
  initializeActionTurns(s);
  dispatch(m,'p1',{type:'skip_normal_move'});
  const skill=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===servant+'.skill.sc-atalanta-3')!;
  const basic=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  dispatch(m,'p1',{type:'stage_attack_card',cardInstanceId:skill.instanceId,faceDown:false});
  dispatch(m,'p1',{type:'stage_attack_card',cardInstanceId:basic.instanceId,faceDown:false});
  dispatch(m,'p1',{type:'confirm_staged_attack'});
  expect(s.abilityRuntime!.attackPlayFacts?.map(f=>f.instanceId)).toEqual(expect.arrayContaining([skill.instanceId,basic.instanceId]));
  activate(m,'p1',source.instanceId,'sc-atalanta-2.copy');
  const d=m.getPlayerView('p1').pendingDecision!;
  expect(d.candidates).toContain(basic.instanceId);
  expect(d.candidates).toContain(skill.instanceId);
  expect(d.candidates).not.toContain(source.instanceId);
  expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[source.instanceId]}).ok).toBe(false);
  dispatch(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[skill.instanceId]});
  expect(s.cards.filter(c=>c.generatedBy===source.instanceId)).toHaveLength(1);
});



it('Musashi Wind may copy a formal ordinary attack, not a peer’s played skill',()=>{
  const m=createPostOpeningSession({seed:20260907,humanPlayerIds:humans,preserveRosterOrder:true,
    startingServantIds:['servant.musashi','servant.ushiwakamaru',...referenceSevenServants.slice(2)]});
  const s=m.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.round,{activePhase:'action',prioritySeat:2});
  for(const p of s.players) {p.locationId=p.id==='p1'?'miyama_town':p.id==='p2'?'shinto':'magic_workshop';p.mana=12;}
  // Checkpoint after Wind was already earned. The physical Wheel and both original plays are native.
  ((s.abilityRuntime!.structuredPlayerFlagsByPlayer??={}).p1??={}).musashiWheelMask=2;
  initializeActionTurns(s);
  dispatch(m,'p2',{type:'skip_normal_move'});
  const skill=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.ushiwakamaru.skill.sc-ushiwakamaru-1')!;
  const basic=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='hand'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  dispatch(m,'p2',{type:'stage_attack_card',cardInstanceId:skill.instanceId,faceDown:false});
  dispatch(m,'p2',{type:'stage_attack_card',cardInstanceId:basic.instanceId,faceDown:false});
  dispatch(m,'p2',{type:'confirm_staged_attack'});
  s.round.prioritySeat=1;
  dispatch(m,'p1',{type:'skip_normal_move'});
  const wheel=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.musashi.skill.sc-musashi-six-wheels')!;
  const mana=s.players[0]!.mana;
  const use={type:'activate_ability' as const,cardInstanceId:wheel.instanceId,abilityId:'sc-musashi-six-wheels.wind'};
  expect(m.dispatchPlayerAction('p1',use).ok).toBe(false);
  expect(s.players[0]!.mana).toBe(mana);
  const own=s.cards.filter(c=>c.ownerPlayerId==='p1'&&['deck','hand'].includes(c.zone)&&c.definitionId==='card.cardb1').slice(0,2);
  for(const c of own)c.zone='hand';
  expect(own).toHaveLength(2);
  for(const c of own)dispatch(m,'p1',{type:'stage_attack_card',cardInstanceId:c.instanceId});
  dispatch(m,'p1',{type:'confirm_staged_attack'});
  const before=s.players.find(p=>p.id==='p1')!.mana;
  activate(m,'p1',wheel.instanceId,'sc-musashi-six-wheels.wind');
  const d=m.getPlayerView('p1').pendingDecision!;
  expect(d.candidates).toContain(own[0]!.instanceId);
  expect(d.candidates).not.toContain(basic.instanceId);
  expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[basic.instanceId]}).ok).toBe(false);
  expect(d.candidates).not.toContain(skill.instanceId);
  expect(s.players.find(p=>p.id==='p1')!.mana).toBe(before-1);
  expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[skill.instanceId]}).ok).toBe(false);
  dispatch(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[own[0]!.instanceId]});
  expect(s.players.find(p=>p.id==='p1')!.mana).toBe(before-1);
  const copy=s.cards.find(c=>c.generatedBy===wheel.instanceId)!;
  expect(s.abilityRuntime!.cardState[copy.instanceId]!.temporaryAttack).toMatchObject({basePower:1,attributes:s.abilityRuntime!.pack.cards[own[0]!.definitionId]!.cardFace.attributes});
});
