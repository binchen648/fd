import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';

const read=(file:string)=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'));
const card=read('./amakusa-original-evidence.json').skills[1];
const source='amakusa-s2-release-probe';
const publicA='event.probe.public-a',publicB='event.probe.public-b',hidden='event.probe.hidden',old='event.probe.old';
function setup(){
  const archive=read('./servant.amakusa.candidate.json');
  const authored=archive.cards.find((entry:{id:string})=>entry.id===card.id);
  expect(authored.cardFace.basePower.printedExpression).toBe('X');
  const pack=rules.loadAuthoringJson(archive);
  expect(pack.report).toEqual([]);
  const s=createSeededGameState({activeSeats:[1,2]});
  s.cards=[{instanceId:source,definitionId:card.id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}}];
  s.round.activePhase='action';s.round.prioritySeat=1;
  s.players[0]!.servantCardId=archive.id;
  s.players[0]!.mana=7;
  s.eventPlacements=[];s.eventOutsideGame=[];
  rules.initializeAbilityRuntime(s,pack);
  return s;
}
it('reuses native skill-zone gate, payment, true-name and one-play-per-game without requiring a new field',()=>{
  const s=setup();
  const play=()=>rules.dispatchAbilityCommand(s,'p1',{type:'play_card',cardInstanceId:source});
  expect(play().ok).toBe(false);
  expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
  s.players[0]!.mana=8;
  expect(play().ok).toBe(true);
  expect(s.players[0]!.mana).toBe(1);
  expect(s.abilityRuntime!.revealedServants).toContain('p1');
  // Prepare legal next-round re-entry; preserve the play record created by the real command.
  rules.advanceAbilityPhase(s,'action',s.round.roundNumber+1);
  s.cards[0]!.zone='skill';
  s.players[0]!.mana=12;
  expect(play().rejection?.code).toBe('card_limit_reached');
  expect(s.players[0]!.mana).toBe(12);
});
function seedEvents(s:ReturnType<typeof setup>){
  const pack=s.abilityRuntime!.pack;
  const event=(id:string,printedReward:number)=>({id,tags:[],eventSetIds:[],printedReward});
  pack.eventCatalog={
    [publicA]:event(publicA,3),[publicB]:event(publicB,2),[hidden]:event(hidden,9),[old]:event(old,7),
  };
  s.eventOutsideGame=[old];
  s.eventDeck=[old];
  s.eventDiscardPile=[{eventCardId:old,visibility:{scope:'public'},victoryPoints:7}];
  s.eventPlacements=[
    {eventCardId:publicA,locationId:'shinto',victoryPoints:8,challengedByPlayerIds:['p2'],visibility:{scope:'public'}},
    {eventCardId:publicB,locationId:'miyama_town',victoryPoints:2,visibility:{scope:'public'}},
    {eventCardId:hidden,locationId:'shinto',victoryPoints:9,visibility:{scope:'hidden_until_trigger'}},
  ];
  s.players[0]!.mana=8;
}
it('on actual play removes only face-up placements across fields and uses printed VP from that batch',()=>{
  const s=setup();
  seedEvents(s);
  const vp=s.players[0]!.vp;
  expect(rules.dispatchAbilityCommand(s,'p1',{type:'play_card',cardInstanceId:source}).ok).toBe(true);
  expect(s.eventOutsideGame).toEqual([old,publicA,publicB]);
  expect(s.eventPlacements.map(c=>c.eventCardId)).toEqual([hidden]);
  expect(s.eventDeck).toEqual([old]);
  expect(s.eventDiscardPile?.map(c=>c.eventCardId)).toEqual([old]);
  expect(s.players[0]!.vp).toBe(vp);
  expect(rules.calculateCardPower(s,source).value).toBe(10);
  s.eventPlacements[0]!.visibility={scope:'public'};
  rules.processAbilityEvent(s,{id:'retrigger-amakusa-play',type:'on_card_played',playerId:'p1',sourceCardId:source});
  expect(s.eventOutsideGame).toEqual([old,publicA,publicB]);
  expect(rules.calculateCardPower(s,source).value).toBe(10);
});
it('legally plays with no public events and records zero without moving hidden events',()=>{
  const s=setup();
  seedEvents(s);
  s.eventPlacements=s.eventPlacements.filter(c=>c.eventCardId===hidden);
  expect(rules.dispatchAbilityCommand(s,'p1',{type:'play_card',cardInstanceId:source}).ok).toBe(true);
  expect(s.eventOutsideGame).toEqual([old]);
  expect(s.eventPlacements.map(c=>c.eventCardId)).toEqual([hidden]);
  expect(s.abilityRuntime!.cardState[source]!.values?.removed_event_power).toBe(0);
  expect(rules.calculateCardPower(s,source).value).toBe(0);
});
it('does not compile the automatic event move under a different card identity',()=>{
  const archive=read('./servant.amakusa.candidate.json');
  const authored=archive.cards.find((entry:{id:string})=>entry.id===card.id);
  authored.id='servant.amakusa.skill.other';
  expect(rules.loadAuthoringJson(archive).report).not.toHaveLength(0);
});

it('preserves the settled X across a signed match save and restore',()=>{
  const s=setup();
  seedEvents(s);
  const config={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'amakusa-zero-test',
    persistenceScope:'batch5-amakusa',humanPlayerIds:['p1','p2']};
  const match=new MatchSession(config,false);
  match.state=s;
  expect(rules.dispatchAbilityCommand(match.state,'p1',{type:'play_card',cardInstanceId:source}).ok).toBe(true);
  rules.advanceAbilityPhase(match.state,'battle',match.state.round.roundNumber);
  const restored=restoreMatchSession(match.serializeSession(),config).state;
  expect(restored.eventOutsideGame).toEqual([old,publicA,publicB]);
  expect(rules.calculateCardPower(restored,source).value).toBe(10);
});
it('rolls back payment, reveal and event movement if a face-up card lacks its printed reward',()=>{
  const s=setup();
  seedEvents(s);
  delete s.abilityRuntime!.pack.eventCatalog![publicB]!.printedReward;
  expect(rules.dispatchAbilityCommand(s,'p1',{type:'play_card',cardInstanceId:source}).rejection?.code).toBe('missing_event_vp');
  expect(s.players[0]!.mana).toBe(8);
  expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
  expect(s.eventOutsideGame).toEqual([old]);
  expect(s.eventPlacements).toHaveLength(3);
});
