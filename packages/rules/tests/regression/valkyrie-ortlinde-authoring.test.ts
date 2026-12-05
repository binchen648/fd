import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect,it } from 'vitest';
import { compileLoadedPlaytestPack,loadPlaytestContentPack,type CompiledPlaytestContentLibrary } from '@fd/content';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { ORTLINDE, ORTLINDE_ACTION, VALKYRIE, rawOrtlindeManaAbility, isOrtlindeManaAbility } from '../../src/ability/ortlinde-action-mana';
import { createSeededGameState } from '../../src/tools/seeded-state';
import type { CardInstance } from '../../src/schema/card';
import * as rules from '../../src/index';

const S3=VALKYRIE+'.skill.sc-valkyrie-3';
const S2=VALKYRIE+'.skill.sc-valkyrie-2';
const THRUD='card.x-commanderthrud';
const start={type:'activate_ability' as const, cardInstanceId:'o', abilityId:ORTLINDE_ACTION};
function setup(nearMatch=false) {
  const archive=JSON.parse(readFileSync(new URL('../fixtures/valkyrie-hildr-candidate-authoring.json',import.meta.url),'utf8')) as CompiledPlaytestContentLibrary['rules']['archives'][number];
  const source=archive.cards.find(c=>c.id===ORTLINDE)!;
  const ability=rawOrtlindeManaAbility();
  if(nearMatch) ability.ruleModifiers[0]!.value=-3;
  (source.abilities ??= []).push(ability);
  const {library}=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:fileURLToPath(new URL('../../../../',import.meta.url))}));
  library.rules.archives=library.rules.archives.filter(a=>a.id!==VALKYRIE);
  library.rules.archives.push(archive);
  const pack=compileExecutableCardPack(library);
  expect(isOrtlindeManaAbility(pack.cards[ORTLINDE]!.abilities.find(a=>a.id===ORTLINDE_ACTION)!)).toBe(!nearMatch);
  const session=rules.createMatchSession({humanPlayerId:'p1',humanPlayerIds:['p1','p2'],restorePackKind:'trusted_authoring_fixture'});
  const s=createSeededGameState({activeSeats:[1,2,3]});
  s.round.activePhase='action';s.round.prioritySeat=1;
  s.players[0]!.servantCardId=VALKYRIE;s.players[0]!.locationId='miyama_town';s.players[0]!.mana=7;
  s.players[1]!.locationId='miyama_town';s.players[1]!.mana=7;
  session.state=s;session.logs=[];session.replay=[];session.replaySnapshots=[];session.battleHistory=[];
  const put=(instanceId:string,definitionId:string,zone:string,player='p1',controller=player):CardInstance=>({
    instanceId,definitionId,zone,ownerPlayerId:player,controllerPlayerId:controller,visibility:{scope:'public'},
  });
  const other=Object.values(pack.cards).find(c=>c.cardType==='master_skill' && c.playRequirements.some(r=>r.type==='skill_zone_mana_at_least' && r.value===8) && typeof c.cardFace.cost==='number' && c.cardFace.cost>0)!;
  s.players[0]!.masterCardId=other.ownerId!;
  s.cards=[put('o',ORTLINDE,'attack_area'),put('o2',ORTLINDE,'attack_area'),put('three',S3,'skill'),put('two',S2,'skill'),
    put('thrud',THRUD,'hand'),put('zero',ORTLINDE,'hand'),put('foreign',THRUD,'hand','p2'),put('borrowed',THRUD,'hand','p2','p1'),put('master',other.id,'skill')];
  rules.initializeAbilityRuntime(s,pack);rules.initializeActionTurns(s);
  for(const id of ['o','o2']) s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  return session;
}
const stage={type:'stage_attack_card' as const,cardInstanceId:'three',faceDown:false};
it('quotes and charges just the activated native six-card scope at below eight, once, after restore',()=>{
  const session=setup(),s=session.state;
  const before=rules.cardManaCost(s,'master');
  expect(rules.cardManaCost(s,'three')).toBe(6);
  expect(session.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
  expect(session.dispatchPlayerAction('p1',stage).ok).toBe(false);
  expect(session.dispatchPlayerAction('p2',start).ok).toBe(false);
  expect(session.dispatchPlayerAction('p1',start).ok).toBe(true);
  expect(session.dispatchPlayerAction('p1',{...start,cardInstanceId:'o2'}).ok).toBe(true);
  for(const [id,cost] of [['three',4],['two',0],['thrud',4],['zero',0],['foreign',6],['borrowed',6],['master',before]] as const)
    expect(rules.cardManaCost(s,id),id).toBe(cost);
  const restored=rules.restoreMatchSession(session.serializeSession(),{restorePackKind:'trusted_authoring_fixture'});
  expect(restored.getPlayerView('p1').cards.find(c=>c.instanceId==='three')?.currentManaCost).toBe(4);
  expect(restored.dispatchPlayerAction('p1',{...stage,cardInstanceId:'master'}).ok).toBe(false);
  expect(restored.dispatchPlayerAction('p1',stage).ok).toBe(true);
  expect(restored.dispatchPlayerAction('p1',{...stage,cardInstanceId:'zero'}).ok).toBe(true);
  const result=restored.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}); expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(restored.state.players[0]!.mana).toBe(3);
  expect(restored.state.abilityRuntime!.cardState.three.paidManaOnPlay).toBe(4);
});
it('declines equivalent-looking rule shapes, expired effects, wrong priority and closed source',()=>{
  const bad=setup(true);
  expect(bad.dispatchPlayerAction('p1',start).ok).toBe(false);
  expect(rules.cardManaCost(bad.state,'three')).toBe(6);
  const wrong=setup();
  wrong.state.round.prioritySeat=2;
  expect(wrong.dispatchPlayerAction('p1',start).ok).toBe(false);
  const normal=setup();
  expect(normal.dispatchPlayerAction('p1',start).ok).toBe(true);
  const {state}=normal;
  state.abilityRuntime!.cardState.o.faceDown=true;
  expect(rules.cardManaCost(state,'three')).toBe(6);
  state.abilityRuntime!.cardState.o.faceDown=false;
  expect(rules.cardManaCost(state,'three')).toBe(4);
  rules.advanceAbilityPhase(state,'battle',state.round.roundNumber);
  expect(normal.dispatchPlayerAction('p1',start).ok).toBe(false);
  expect(rules.cardManaCost(state,'three')).toBe(4);
  rules.advanceAbilityPhase(state,'round_start',state.round.roundNumber+1);
  rules.advanceAbilityPhase(state,'action',state.round.roundNumber);
  expect(rules.cardManaCost(state,'three')).toBe(6);
});
