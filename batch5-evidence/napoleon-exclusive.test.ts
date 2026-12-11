import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {dispatchAbilityCommand,getLegalActions,initializeAbilityRuntime,resolveTargetCandidates} from '../packages/rules/src/ability/interpreter';
import {resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import type {CardInstance} from '../packages/rules/src/schema/card';

const raw=JSON.parse(readFileSync('batch5-evidence/servant.napoleon.partial.json','utf8'));
const library=JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json','utf8'));
const trump={type:'activate_ability' as const,cardInstanceId:'trump',abilityId:'sc-napoleon-1.hidden-trump'};
const bow={type:'activate_ability' as const,cardInstanceId:'bow',abilityId:'sc-napoleon-2.light-of-possibility'};
function physical(instanceId:string,definitionId:string,zone:CardInstance['zone'],p='p1'):CardInstance {
  return {instanceId,definitionId,zone,ownerPlayerId:p,controllerPlayerId:p,
    visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId:p}};
}
function setup() {
  const pack=loadAuthoringJson(raw);
  expect(pack.report).toEqual([]);
  for(const id of ['card.cardb4','card.luck'])pack.cards[id]=library.rules.cards[id];
  const s=createSeededGameState({activeSeats:[1,2,3]});
  s.cards=[];s.eventPlacements=[];s.currentSituationModifiers=[];
  s.round.activePhase='battle';s.round.prioritySeat=1;
  for(const p of s.players.slice(0,3)){p.locationId='shinto';p.mana=9;p.vp=4;}
  s.players[0]!.servantCardId='servant.napoleon';
  s.players[2]!.locationId='miyama_town';s.players[2]!.vp=20;
  initializeAbilityRuntime(s,pack);
  s.cards=[physical('trump',raw.cards[0].id,'skill'),physical('bow',raw.cards[1].id,'attack_area'),
    physical('luck','card.luck','hand'),physical('their-luck','card.luck','hand','p2'),
    physical('draw','card.cardb4','deck'),physical('hand','card.cardb4','hand')];
  s.abilityRuntime!.cardState.bow={active:true,faceDown:false,playedRound:s.round.roundNumber};
  return s;
}
type State=ReturnType<typeof setup>;
function choose(s:State, ids:string[], p='p1') {
  return dispatchAbilityCommand(s,p,{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:ids});
}
it('does not show a higher VP opponent in another battlefield or with equal points; draws before showing either eligible own hand card',()=>{
  const s=setup();
  expect(getLegalActions(s,'p1')).not.toContainEqual(bow);
  s.players[1]!.vp=5;
  expect(getLegalActions(s,'p1')).toContainEqual(bow);
  const a=dispatchAbilityCommand(s,'p1',bow);
  expect(a.rejection).toBeUndefined();
  expect(s.cards.find(c=>c.instanceId==='draw')?.zone).toBe('hand');
  expect(s.abilityRuntime!.pendingDecision?.candidates).toEqual(expect.arrayContaining(['draw','hand']));
  expect(choose(s,['their-luck']).ok).toBe(false);
  expect(choose(s,['draw','hand']).ok).toBe(false);
  expect(choose(s,['draw']).rejection).toBeUndefined();
  expect(s.cards.find(c=>c.instanceId==='draw')?.zone).toBe('attack_area');
  expect(s.players[0]!.mana).toBe(9-library.rules.cards['card.cardb4'].cardFace.cost);
  expect(getLegalActions(s,'p1')).not.toContainEqual(bow);
});
it('requires paying one own Luck card, reveals, and co-wins without reducing the normal winner reward',()=>{
  const s=setup();
  expect(s.abilityRuntime!.pack.cards[raw.cards[0].id]?.cardFace.cost).toBeUndefined();
  const input={battlefieldId:'shinto' as const,participants:[{playerId:'p1',totalPower:1},{playerId:'p2',totalPower:50}]};
  const baseline=resolveBattlefield(structuredClone(s),input).nextState.battleResults.at(-1)!;
  expect(baseline.winnerPlayerIds).toEqual(['p2']);
  expect(getLegalActions(s,'p1')).toContainEqual(trump);
  const a=s.abilityRuntime!.pack.cards[raw.cards[0].id]!.abilities.find(x=>x.id===trump.abilityId)!;
  expect(a,JSON.stringify(s.abilityRuntime!.pack.cards[raw.cards[0].id])).toBeDefined();
  const candidates=resolveTargetCandidates(s,'p1','trump',a.targets[0]!);
  expect(candidates,JSON.stringify(a)).toEqual(['luck']);
  const action=dispatchAbilityCommand(s,'p1',trump);
  expect(action.rejection,JSON.stringify(action.rejection)).toBeUndefined();
  expect(s.abilityRuntime!.pendingDecision?.candidates).toEqual(['luck']);
  expect(choose(s,['their-luck']).ok).toBe(false);
  expect(choose(s,['luck']).rejection).toBeUndefined();
  expect(s.cards.find(c=>c.instanceId==='luck')?.zone).toBe('removed_from_game');
  expect(s.abilityRuntime!.revealedServants).toContain('p1');
  expect(getLegalActions(s,'p1')).not.toContainEqual(trump);
  expect(s.abilityRuntime!.ongoingEffects,JSON.stringify(s.abilityRuntime!.events.slice(-8))).toEqual(expect.arrayContaining([expect.objectContaining({abilityId:trump.abilityId})]));
  const settled=resolveBattlefield(s,input).nextState.battleResults.at(-1)!;
  expect(settled.winnerPlayerIds).toEqual(['p2','p1']);
  expect(settled.baseVpPerWinner).toBe(baseline.baseVpPerWinner);
});

it('keeps the paid same-field result after a signed restore, despite an assigned defeat at settlement',()=>{
  const config={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'napoleon-batch5-roundtrip',humanPlayerIds:['p1','p2','p3']} as const;
  const m=new MatchSession({...config,humanPlayerIds:[...config.humanPlayerIds]},false);
  m.state=setup();
  expect(m.dispatchPlayerAction('p1',trump).rejection).toBeUndefined();
  const decision=m.getPlayerView('p1').pendingDecision!;
  expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
  const resumed=restoreMatchSession(m.serializeSession(),config);
  expect(resumed.dispatchPlayerAction('p1',{type:'choose_target',decisionId:decision.id,selectedIds:['luck']}).rejection).toBeUndefined();
  const restored=restoreMatchSession(resumed.serializeSession(),config);
  const state=restored.state;
  state.abilityRuntime!.effectDefeats=[{round:state.round.roundNumber,battlefieldId:'shinto',controllerId:'p2',
    sourceCardId:'test-opponent-source',sourceDefinitionId:'test-opponent-definition',abilityId:'test-opponent-defeat',targetPlayerIds:['p1']}];
  const participants=[{playerId:'p1',totalPower:10},{playerId:'p2',totalPower:20}];
  const victory=resolveBattlefield(structuredClone(state),{battlefieldId:'shinto',participants}).nextState.battleResults.at(-1)!;
  expect(victory.winnerPlayerIds).toEqual(['p2','p1']);
  expect(victory.excludedPlayerIds??[]).not.toContain('p1');
  state.players[0]!.locationId=state.players[1]!.locationId='miyama_town';
  const remote=resolveBattlefield(state,{battlefieldId:'miyama_town',participants}).nextState.battleResults.at(-1)!;
  expect(remote.winnerPlayerIds).toEqual(['p2']);
});

it('does not arm if there is no own Luck or when trying to use the card next round',()=>{
  const s=setup();
  const luck=s.cards.find(c=>c.instanceId==='luck')!;
  luck.zone='deck';
  expect(getLegalActions(s,'p1')).not.toContainEqual(trump);
  expect(dispatchAbilityCommand(s,'p1',trump).ok).toBe(false);
  luck.zone='hand';
  expect(dispatchAbilityCommand(s,'p1',trump).ok).toBe(true);
  expect(choose(s,['luck']).ok).toBe(true);
  s.round.roundNumber++;
  s.cards.push(physical('next-luck','card.luck','hand'));
  expect(getLegalActions(s,'p1')).not.toContainEqual(trump);
  expect(s.cards.find(c=>c.instanceId==='next-luck')?.zone).toBe('hand');
  const result=resolveBattlefield(s,{battlefieldId:'shinto',participants:[{playerId:'p1',totalPower:1},{playerId:'p2',totalPower:50}]});
  expect(result.nextState.battleResults.at(-1)?.winnerPlayerIds).toEqual(['p2']);
});
