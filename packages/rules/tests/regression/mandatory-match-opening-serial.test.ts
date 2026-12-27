import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import content from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { loadAuthoringJson } from '../../src/ability/loader';
import { initializeAbilityRuntime, processAbilityEvent, projectAbilityState } from '../../src/ability/interpreter';
import type { GameState } from '../../src/schema/game';
import { restoreTrustedAuthoringFixtureSession } from '../trusted-authoring-fixture';

const archive=JSON.parse(readFileSync('data/authoring/masters/master.goredolf.json','utf8'));
const opening='goredolf.opening';
const magus='magus-killer.setup';
const sion='sion.s1.training';
const fist='master.goredolf.deck.fist';
const bullet='master.kiritsugu.deck.origin-bullet';
const gameStart={id:'match-session-game-start',type:'game_start'} as const;

function fixture(reverse: boolean, train: boolean, automatic=false) {
  const room=createMatchSession({seed:17,preserveRosterOrder:true,
    // The exact historical seed roster supplies the pre-fixture genesis state and native p3 skill set.
    startingMasterIds:['master.waver','master.bazett','master.shinji','master.zouken','master.olga-marie','master.fou','master.kiritsugu'],
    startingServantIds:['servant.bradamante','servant.musashi','servant.cu','servant.corday','servant.emiya-alt','servant.okita','servant.melusine'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  const s=room.state;
  const pack=s.abilityRuntime!.pack;
  const {cards}=loadAuthoringJson({...archive,cards:[archive.cards[0],archive.cards[2]]});
  s.round.roundNumber=1;s.round.activePhase='round_start';s.round.startingSeat=s.round.prioritySeat=1;
  const g=reverse?'p2':'p1', k=reverse?'p1':'p2';
  s.players.find(p=>p.id===g)!.masterCardId='master.goredolf';
  s.players.find(p=>p.id===k)!.masterCardId='master.kiritsugu';
  if(train)s.players.find(p=>p.id==='p3')!.masterCardId='master.sion';
  const nativeSkills=s.cards.filter(c=>c.zone==='skill'&&c.ownerPlayerId==='p3'&&pack.cards[c.definitionId]?.cardType==='servant_skill');
  const instance=(definitionId:string,instanceId:string,owner:string,zone:'skill'|'deck'):GameState['cards'][number]=>
    ({definitionId,instanceId,ownerPlayerId:owner,controllerPlayerId:owner,zone,visibility:{scope:'owner_only',ownerPlayerId:owner}});
  s.cards=[
    instance('master.goredolf.skill.s1','goredolf-source',g,'skill'),
    instance('master.kiritsugu.skill.magus-killer','magus-source',k,'skill'),
    ...(train ? [instance('master.sion.skill.s1','p3-master.sion.skill.s1','p3','skill'),...nativeSkills] : []),
    ...(automatic ? ['card.carda4','card.cardq3','card.carda2','basic.surveil'] : content.rules.decks['servant.medea']).map((definitionId,i)=>instance(definitionId,'medea-'+i,g,'deck')),
    ...content.rules.decks['servant.medea'].map((definitionId,i)=>instance(definitionId,'kiritsugu-'+i,k,'deck')),
  ];
  delete s.abilityRuntime;
  initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...cards}});
  processAbilityEvent(s,gameStart);
  return {room,g,k};
}

it.each([[false,false],[true,false],[false,true],[true,true]])('serializes mandatory game-start choices, reverse=%s train=%s',(reverse,train)=>{
  let {room,g,k}=fixture(reverse,train);
  const choices=reverse?[magus,opening]:[opening,magus];
  if(train)choices.push(sion,sion,sion);
  for (const abilityId of choices) {
    const decision=room.state.abilityRuntime!.pendingDecision!;
    expect(decision.context.abilityId).toBe(abilityId);
    expect(decision.controllerId).toBe(abilityId===magus?k:abilityId===opening?g:'p3');
    expect(room.state.cards.some(c=>c.zone==='hand')).toBe(false);
    for (const other of ['p1','p2','p3','spectator'].filter(id=>id!==decision.controllerId))
      expect(projectAbilityState(room.state,other).pendingDecision).toBeUndefined();
    expect(projectAbilityState(room.state,decision.controllerId).pendingDecision?.candidates).toEqual(decision.candidates);
    if (abilityId===opening) {
      const eligible=decision.candidates.map(id=>room.state.cards.find(c=>c.instanceId===id)!.definitionId);
      expect(eligible).toHaveLength(4);
      expect([...eligible].sort()).toEqual(['basic.luck','card.carda3','card.carda3','card.cardq3'].sort());
      expect(decision.candidates).toEqual([...decision.candidates].sort());
      expect(decision.min).toBe(1);
    }
    room=restoreTrustedAuthoringFixtureSession(room.serializeSession());
    const action={type:'choose_target' as const,decisionId:decision.id,selectedIds:decision.candidates.slice(0,decision.min)};
    const done=room.dispatchPlayerAction(decision.controllerId,action);
    expect(done.ok,JSON.stringify(done.rejection)).toBe(true);
    expect(room.dispatchPlayerAction(decision.controllerId,action).ok).toBe(false);
  }
  expect(room.state.cards.filter(c=>c.ownerPlayerId===g&&c.definitionId===fist)).toHaveLength(2);
  expect(room.state.cards.filter(c=>c.ownerPlayerId===k&&c.definitionId===bullet)).toHaveLength(1);
  if(train)expect(room.state.cards.filter(c=>c.ownerPlayerId==='p3'&&room.state.abilityRuntime!.cardState[c.instanceId]?.trainingCover)).toHaveLength(3);
  expect(room.state.cards.some(c=>c.zone==='hand')).toBe(true);
  const before=room.state.cards.map(c=>[c.instanceId,c.definitionId,c.zone]);
  processAbilityEvent(room.state,gameStart);
  expect(room.state.cards.map(c=>[c.instanceId,c.definitionId,c.zone])).toEqual(before);
});

it.each([false,true])('preserves native Sion and Kiritsugu opening choices in both seat orders, reverse=%s',(reverse)=>{
  const [first,second]=reverse?['master.kiritsugu','master.sion']:['master.sion','master.kiritsugu'];
  const auth={persistenceSecret:'opening-serial-native',persistenceScope:'opening-serial-native'};
  let room=createMatchSession({
    seed:17,startingMasterIds:[first,second,'master.alice','master.akiha','master.shinji','master.maiya','master.gatou'],
    startingServantIds:Object.entries(content.rules.decks).filter(([,deck])=>deck.length===12).slice(0,7).map(([id])=>id),
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],...auth
  });
  const seen:string[]=[];
  while (room.state.abilityRuntime!.pendingDecision) {
    const decision=room.state.abilityRuntime!.pendingDecision!;
    expect(seen.length).toBeLessThan(4);
    expect(room.state.cards.some(c=>c.zone==='hand')).toBe(false);
    expect(room.getClientProjection('spectator').view.pendingDecision).toBeUndefined();
    expect(room.getClientProjection(decision.controllerId).view.pendingDecision?.id).toBe(decision.id);
    seen.push(decision.context.abilityId);
    room=restoreMatchSession(room.serializeSession(),auth);
    const chosen=room.dispatchPlayerAction(decision.controllerId,{type:'choose_target',decisionId:decision.id,
      selectedIds:decision.candidates.slice(0,decision.min)});
    expect(chosen.ok,JSON.stringify(chosen.rejection)).toBe(true);
  }
  const sionSeat=room.state.players.find(p=>p.masterCardId==='master.sion')!.seat;
  const kiritsuguSeat=room.state.players.find(p=>p.masterCardId==='master.kiritsugu')!.seat;
  // The real seed shuffles the selected master list into actual room seats.
  expect(sionSeat<kiritsuguSeat).toBe(reverse);
  expect(seen).toEqual(sionSeat<kiritsuguSeat?[sion,sion,sion,magus]:[magus,sion,sion,sion]);
  expect(room.state.cards.filter(c=>c.definitionId===bullet)).toHaveLength(1);
  expect(room.state.cards.filter(c=>room.state.abilityRuntime!.cardState[c.instanceId]?.trainingCover)).toHaveLength(3);
  expect(room.state.cards.some(c=>c.zone==='hand')).toBe(true);
});

it.each([false,true])('keeps the other mandatory choice when Fist replacement needs no prompt, reverse=%s',(reverse)=>{
  const {room,g,k}=fixture(reverse,false,true);
  const d=room.state.abilityRuntime!.pendingDecision!;
  expect(d.context.abilityId).toBe(magus);
  expect(d.controllerId).toBe(k);
  expect(room.state.cards.some(c=>c.zone==='hand')).toBe(false);
  const done=room.dispatchPlayerAction(k,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
  expect(done.ok,JSON.stringify(done.rejection)).toBe(true);
  expect(room.state.cards.filter(c=>c.ownerPlayerId===g&&c.definitionId===fist)).toHaveLength(2);
  expect(room.state.cards.filter(c=>c.ownerPlayerId===k&&c.definitionId===bullet)).toHaveLength(1);
  expect(room.state.cards.some(c=>c.zone==='hand')).toBe(true);
});