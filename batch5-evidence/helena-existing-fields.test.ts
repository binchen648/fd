import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import * as rules from '../packages/rules/src/index';
import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {createMatchRoom} from '../packages/rules/src/match-room';
import {referenceSevenServants} from '../packages/rules/tests/acceptance/seven-roster-test-helpers';
import type { GameState } from '../packages/rules/src/schema/game';
import { createSeededGameState } from '../packages/rules/src/tools/seeded-state';

const ID = 'servant.helena.skill.sc-helena-3';
const MASTER_SKILL = 'fixture.helena.master-skill';
const SERVANT_SKILL = 'fixture.helena.servant-skill';
const NON_SKILL = 'fixture.helena.event';

function rawArchive() {
  return JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.helena.playtest.json', import.meta.url), 'utf8'));
}

function targetCard(id: string, cardType: 'master_skill' | 'servant_skill' | 'event') {
  return {
    id,
    name: id,
    cardType,
    cardFace: { cost: 0, basePower: cardType === 'servant_skill' ? 1 : 0, attributes: [] },
    playTiming: { phase: 'action', window: 'controller_play_card_window' },
    playRequirements: [],
    abilities: [],
  };
}

function runtimePack() {
  const real = rawArchive();
  const pack = rules.loadAuthoringJson({
    schemaVersion: 'fd-card-authoring-v1',
    id: 'fixture.helena.consumer-runtime',
    name: 'Helena consumer runtime fixture',
    cards: [
      ...real.cards,
      targetCard(MASTER_SKILL, 'master_skill'),
      targetCard(SERVANT_SKILL, 'servant_skill'),
      targetCard(NON_SKILL, 'event'),
    ],
  });
  expect(pack.report).toEqual([]);
  return pack;
}

function add(
  state: GameState,
  instanceId: string,
  definitionId: string,
  playerId: string,
  zone: 'skill' | 'attack_area' | 'hand' = 'skill',
  active = false,
  faceDown = false,
) {
  state.cards.push({
    instanceId,
    definitionId,
    ownerPlayerId: playerId,
    controllerPlayerId: playerId,
    zone,
    visibility: zone === 'attack_area' ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: playerId },
  });
  state.abilityRuntime!.cardState[instanceId] = { active, faceDown, playedRound: state.round.roundNumber };
}

function setup() {
  const state = createSeededGameState({ activeSeats: [1, 2, 3] });
  state.cards = [];
  state.round.activePhase = 'action';
  for (const player of state.players.slice(0, 3)) {
    player.locationId = 'miyama_town';
    player.mana = 20;
  }
  rules.initializeAbilityRuntime(state, runtimePack(), { seed: 20260920 });
  add(state, 'helena-source', ID, 'p1', 'attack_area', true, false);
  return state;
}

function activate(state: GameState) {
  state.round.prioritySeat = state.players.find((candidate) => candidate.id === 'p1')!.seat;
  const round = state.round.roundNumber;
  const result = rules.dispatchAbilityCommand(state, 'p1', {
    type: 'activate_ability',
    cardInstanceId: 'helena-source',
    abilityId: 'mana-synchronization',
  });
  expect(result.ok).toBe(true);
  expect(state.abilityRuntime!.ongoingEffects).toContainEqual(expect.objectContaining({
    sourceCardId: 'helena-source',
    abilityId: 'mana-synchronization',
    controllerId: 'p1',
    duration: 'this_round',
    startRound: round,
    expiresAtRound: round + 1,
  }));
}

function dispatchPlay(state: GameState, playerId: string, instanceId: string) {
  state.round.prioritySeat = state.players.find((candidate) => candidate.id === playerId)!.seat;
  return rules.dispatchAbilityCommand(state, playerId, { type: 'play_card', cardInstanceId: instanceId });
}

describe('Batch 5 Helena native magic synchronization', () => {
  it('activates through the action window and blocks same-location opponent face-down master and servant skill use for this round', () => {
    for (const [definitionId, suffix] of [[MASTER_SKILL, 'master'], [SERVANT_SKILL, 'servant']] as const) {
      const state = setup();
      activate(state);
      add(state, `target-${suffix}`, definitionId, 'p2', 'skill', false, true);
      expect(dispatchPlay(state, 'p2', `target-${suffix}`)).toEqual(expect.objectContaining({
        ok: false,
        rejection: expect.objectContaining({ code: 'play_forbidden' }),
      }));
      expect(state.cards.find((entry) => entry.instanceId === `target-${suffix}`)!.zone).toBe('skill');
    }
  });

  it('does not match controller cards, face-up skills, non-skill cards, or different-location opponents', () => {
    const controller = setup();
    activate(controller);
    add(controller, 'controller-skill', SERVANT_SKILL, 'p1', 'skill', false, true);
    expect(dispatchPlay(controller, 'p1', 'controller-skill').ok).toBe(true);

    const faceUp = setup();
    activate(faceUp);
    add(faceUp, 'face-up', MASTER_SKILL, 'p2', 'skill', false, false);
    expect(dispatchPlay(faceUp, 'p2', 'face-up').ok).toBe(true);

    const nonSkill = setup();
    activate(nonSkill);
    add(nonSkill, 'event-card', NON_SKILL, 'p2', 'skill', false, true);
    expect(dispatchPlay(nonSkill, 'p2', 'event-card').ok).toBe(true);

    const away = setup();
    activate(away);
    away.players.find((candidate) => candidate.id === 'p2')!.locationId = 'recon';
    add(away, 'away-skill', MASTER_SKILL, 'p2', 'skill', false, true);
    expect(dispatchPlay(away, 'p2', 'away-skill').ok).toBe(true);
  });

});

it('preserves the CHM deck and the Noble Phantasm printed cost and power', () => {
  expect(rawArchive().deck.map((entry: {cardId: string}) => entry.cardId)).toEqual(['card.cardb1','card.cardb1','card.cardb2','card.cardq1','card.cardq2','card.carda2','card.carda3','card.carda3','card.carda4','card.cardluck','card.cardpreparation','card.cardpreparation']);
  const card = runtimePack().cards[ID]!;
  expect(card.cardFace).toMatchObject({cost:3,basePower:7,attributes:['魔术','宝具']});
  expect(rules.definitionHasStructuralTrueNameRelease(card)).toBe(true);
});

it.each(['owner_only','public'] as const)('Olcott pays for one Strength basic and hides only a same-location opponent face-up servant skill (%s)', visibility => {
  const state=setup();
  const source='servant.helena.skill.sc-helena-1';
  const ability='sc-helena-1.olcott';
  const library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
  const rt=state.abilityRuntime!;
  for(const id of ['card.cardb4','card.cardq1']) rt.pack.cards[id]=library.rules.cards[id];
  add(state,'olcott',source,'p1');
  add(state,'pay-strength','card.cardb4','p1','hand');
  add(state,'quick','card.cardq1','p1','hand');
  add(state,'discard-strength','card.cardb4','p1','hand');
  state.cards.find(c=>c.instanceId==='discard-strength')!.zone='discard';
  add(state,'other-strength','card.cardb4','p2','hand');
  add(state,'local-face-up',SERVANT_SKILL,'p2');
  if(visibility==='public') state.cards.find(c=>c.instanceId==='local-face-up')!.visibility={scope:'public'};
  add(state,'already-down',SERVANT_SKILL,'p2','skill',false,true);
  add(state,'local-master',MASTER_SKILL,'p2');
  add(state,'own-skill',SERVANT_SKILL,'p1');
  add(state,'remote-skill',SERVANT_SKILL,'p3');
  state.players[2]!.locationId='recon';
  state.round.prioritySeat=1;
  const actor=state.players[0]!;
  actor.mana=0;
  const command={type:'activate_ability' as const,cardInstanceId:'olcott',abilityId:ability};
  expect(rules.dispatchAbilityCommand(state,'p1',command).ok).toBe(false);
  state.players[0]!.mana=2;
  const activated=rules.dispatchAbilityCommand(state,'p1',command);
  expect(activated.rejection).toBeUndefined();
  expect(activated.ok).toBe(true);
  const pending=state.abilityRuntime!.pendingDecision!;
  expect(pending.candidates).toEqual(['pay-strength']);
  expect(rules.dispatchAbilityCommand(state,'p1',{type:'choose_target',decisionId:pending.id,selectedIds:['quick']}).ok).toBe(false);
  expect(rules.dispatchAbilityCommand(state,'p1',{type:'choose_target',decisionId:pending.id,selectedIds:['pay-strength']}).ok).toBe(true);
  const target=state.abilityRuntime!.pendingDecision!;
  expect(target.candidates).toEqual(['local-face-up']);
  expect(rules.projectAbilityState(state,'p1').cards.find(c=>c.instanceId==='local-face-up')?.definitionId).toBe(SERVANT_SKILL);
  expect(rules.projectAbilityState(state,'p3').cards.some(c=>c.instanceId==='local-face-up')).toBe(visibility==='public');
  expect(rules.dispatchAbilityCommand(state,'p1',{type:'choose_target',decisionId:target.id,selectedIds:['remote-skill']}).ok).toBe(false);
  expect(state.players[0]!.mana).toBe(2);
  expect(state.cards.find(c=>c.instanceId==='pay-strength')?.zone).toBe('hand');
  expect(rules.dispatchAbilityCommand(state,'p1',{type:'choose_target',decisionId:target.id,selectedIds:['local-face-up']}).ok).toBe(true);
  expect(state.players[0]!.mana).toBe(1);
  expect(state.abilityRuntime!.cardState['local-face-up']).toMatchObject({faceDown:true,active:false});
  expect(state.cards.find(c=>c.instanceId==='local-face-up')).toMatchObject({zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p2'}});
  expect(rules.projectAbilityState(state,'p1').cards.some(c=>c.instanceId==='local-face-up')).toBe(false);
  expect(rules.projectAbilityState(state,'p2').cards.find(c=>c.instanceId==='local-face-up')).toMatchObject({faceDown:true,definitionId:SERVANT_SKILL});
  expect(state.cards.find(c=>c.instanceId==='pay-strength')).toMatchObject({zone:'attack_area',visibility:{scope:'public'}});
  expect(state.abilityRuntime!.cardState['pay-strength']).toMatchObject({active:true,faceDown:false,paidManaOnPlay:1});
  expect(state.cards.find(c=>c.instanceId==='olcott')?.zone).toBe('skill');
  const basic=state.abilityRuntime!.pack.cards['card.cardb4']!;
  expect(basic.cardFace.cost).toBe(1);
  expect(state.abilityRuntime!.cardState['local-master']?.faceDown).toBe(false);
  expect(state.abilityRuntime!.cardState['own-skill']?.faceDown).toBe(false);
  expect(state.abilityRuntime!.cardState['remote-skill']?.faceDown).toBe(false);
});

it('hiding a true name does not turn an existing face-up skill face down', () => {
  const s=setup(), id='fixture.helena.hide-true-name', ability='hide-name';
  const tmp=rules.loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'fixture.helena.hide',name:'Hide name probe',
    cards:[{id,name:'Hide name',cardType:'servant_skill',cardFace:{typeLabel:'被动',attributes:[]},playTiming:{mode:'ability_only'},
      abilities:[{id:ability,kind:'phase_action',activation:{phase:'action',opens:'controller_action_window'},
        effects:[{type:'hide_servant_true_name'}],execution:{mode:'automatic'}}]}]});
  expect(tmp.report).toEqual([]);
  s.abilityRuntime!.pack.cards[id]=tmp.cards[id]!;
  add(s,'hide',id,'p1');
  add(s,'already-played',SERVANT_SKILL,'p1','skill',false,false);
  s.abilityRuntime!.cardState['already-played']!.revealedByFaceUpPlay=true;
  const before=structuredClone(s.cards.find(c=>c.instanceId==='already-played'));
  s.abilityRuntime!.revealedServants=['p1'];
  s.round.prioritySeat=1;
  expect(rules.dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:'hide',abilityId:ability}).ok).toBe(true);
  expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
  expect(s.abilityRuntime!.cardState['already-played']?.faceDown).toBe(false);
  expect(s.cards.find(c=>c.instanceId==='already-played')).toEqual(before);
  expect(rules.projectAbilityState(s,'p2').cards.find(c=>c.instanceId==='already-played')?.definitionId).toBe(SERVANT_SKILL);
});

const UNKNOWN = 'servant.helena.skill.sc-helena-2';
function unknown(state: GameState, shown = false) {
  add(state,'unknown',UNKNOWN,'p1','skill',false,!shown);
  if (shown) state.abilityRuntime!.cardState.unknown!.revealedByFaceUpPlay = true;
  return () => state.players[0]!.vp;
}
function fight(state: GameState, suffix: string, participants: string[], winners: string[]) {
  const battlePhaseResolutionId='battle-phase:'+state.round.roundNumber;
  const battleId=battlePhaseResolutionId+':'+suffix;
  const resultId=battleId+':result';
  const battlefieldId=suffix==='away'?'shinto':'miyama_town';
  state.round.activePhase='battle';
  rules.processAbilityEvent(state,{id:resultId,type:'after_battle_result_determined',battleId,resultId,
    battlePhaseResolutionId,battlefieldId,battleParticipantIds:participants,
    battleResult:{winners,loserIds:participants.filter(id=>!winners.includes(id))}});
}
function revealFixture(state: GameState, id: string, type: 'servant_skill' | 'master_skill' = 'servant_skill') {
  const def=targetCard(id,type);
  const probe=rules.loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'fixture.helena.flip',name:'Flip probe',
    cards:[{...def,cardFace:{typeLabel:'被动',attributes:[]},playTiming:{mode:'ability_only'},
      abilities:[{id:'flip',kind:'phase_action',activation:{phase:'action',opens:'controller_action_window'},
        effects:[{type:'reveal_source_card'}],execution:{mode:'automatic'}}]}]});
  expect(probe.report).toEqual([]);
  state.abilityRuntime!.pack.cards[id]=probe.cards[id]!;
  add(state,id,id,'p2','skill',false,false);
  return () => {
    state.round.prioritySeat=2;
    return rules.dispatchAbilityCommand(state,'p2',{type:'activate_ability',cardInstanceId:id,abilityId:'flip'});
  };
}

describe('探求未知: actual flips, battle membership and simultaneous state', () => {
  it('uses the printed passive face; each real winner qualifies once, not each played skill', () => {
    const s=setup(), vp=unknown(s), before=vp();
    add(s,'still-hidden',MASTER_SKILL,'p3','skill',false,true);
    const face=s.abilityRuntime!.pack.cards[UNKNOWN]!;
    expect(face.cardFace.cost).toBeUndefined();
    expect(face.cardFace.basePower).toBeUndefined();
    expect(face.playTiming.mode).toBe('ability_only');
    add(s,'first',SERVANT_SKILL,'p2','hand',false,true);
    add(s,'second',SERVANT_SKILL,'p2','hand',false,true);
    add(s,'third',SERVANT_SKILL,'p3','hand',false,true);
    s.round.prioritySeat=2;
    expect(rules.playAbilityCardBatch(s,'p2',[{cardInstanceId:'first'},{cardInstanceId:'second'}])).toBeUndefined();
    expect(dispatchPlay(s,'p3','third').ok).toBe(true);
    expect(vp()).toBe(before);
    fight(s,'home',['p1','p2','p3'],['p2','p3']);
    expect(vp()).toBe(before+4);
    fight(s,'home',['p1','p2','p3'],['p2','p3']);
    expect(vp()).toBe(before+4);
  });
  it('ignores dark plays, opening true name, a different battle, and a flip from a previous round', () => {
    const s=setup(), vp=unknown(s), before=vp();
    add(s,'still-hidden',MASTER_SKILL,'p3','skill',false,true);
    const basic='card.cardb1';
    s.abilityRuntime!.pack.cards[basic]=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8')).rules.cards[basic];
    add(s,'hidden',basic,'p2','hand');
    add(s,'dark-skill',SERVANT_SKILL,'p2','attack_area',false,true);
    s.round.prioritySeat=2;
    expect(rules.dispatchAbilityCommand(s,'p2',{type:'play_card',cardInstanceId:'hidden',faceDown:true}).ok).toBe(true);
    s.abilityRuntime!.revealedServants.push('p2');
    fight(s,'dark',['p1','p2'],['p2']);
    expect(vp()).toBe(before);
    s.round.activePhase='action';
    const flip=revealFixture(s,'fixture.helena.flip-source');
    expect(flip().rejection).toBeUndefined();
    fight(s,'away',['p3','p2'],['p2']);
    expect(vp()).toBe(before);
    s.round.roundNumber++;
    fight(s,'next',['p1','p2'],['p2']);
    expect(vp()).toBe(before);
  });
  it('requires the same instant, counts master skills, excludes removed cards and never repeats', () => {
    const s=setup(), vp=unknown(s,true), before=vp();
    s.players[1]!.servantCardId='servant.helena';
    add(s,'last',MASTER_SKILL,'p2','skill',false,true);
    add(s,'prior',SERVANT_SKILL,'p2','skill',false,true);
    add(s,'outside',SERVANT_SKILL,'p3','skill',false,true);
    s.cards.find(c=>c.instanceId==='outside')!.zone='removed_from_game';
    s.abilityRuntime!.cardState.prior!.revealedByFaceUpPlay=true;
    rules.processAbilitySystemEvent(s,'test-name',{type:'on_true_name_revealed',playerId:'p2'});
    expect(vp()).toBe(before);
    expect(dispatchPlay(s,'p2','last').ok).toBe(true);
    expect(vp()).toBe(before);
    expect(dispatchPlay(s,'p2','prior').ok).toBe(true);
    expect(vp()).toBe(before+5);
    const config={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'helena-face-up-fixture',
      humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3']} as const;
    const match=new MatchSession({...config,humanPlayerIds:[...config.humanPlayerIds]},false);
    s.round.activePhase='preparation';
    match.state=s;
    const restored=restoreMatchSession(match.serializeSession(),config);
    rules.processAbilitySystemEvent(restored.state,'test-restore',{type:'phase_changed'});
    expect(restored.state.players[0]!.vp).toBe(before+5);
  });
  it('an actual effect turning an ability-only skill face up counts; its repeated exposure does not', () => {
    const s=setup(), vp=unknown(s), before=vp();
    add(s,'still-hidden',MASTER_SKILL,'p3','skill',false,true);
    const flip=revealFixture(s,'fixture.helena.passive-source');
    expect(flip().rejection).toBeUndefined();
    expect(s.abilityRuntime!.cardState['fixture.helena.passive-source']?.faceDown).toBe(false);
    fight(s,'home',['p1','p2'],['p2']);
    expect(vp()).toBe(before+2);
    s.round.roundNumber++;
    s.round.activePhase='action';
    expect(flip().rejection).toBeUndefined();
    fight(s,'next',['p1','p2'],['p2']);
    expect(vp()).toBe(before+2);
  });
});

it.each([[true,2],[false,7]] as const)('pays the right reward in a real room battle (other dark skill: %s)', (hasHiddenSkill,reward) => {
  const room=createMatchRoom({roomId:'helena-batch5-battle',hostClientId:'host',hostName:'Helena test',seed:20260914,startingServantIds:referenceSevenServants});
  room.selectSeat('host',5);
  room.startMatch('host');
  const session=room.session!, state=session.state, runtime=state.abilityRuntime!;
  state.round.activePhase='action'; state.round.prioritySeat=2;
  state.currentSituationModifiers=[];
  state.eventPlacements=[];
  runtime.hostRequests=[]; runtime.responseWindows=[]; delete runtime.pendingDecision;
  for (const p of state.players) {
    p.status=['p6','p7'].includes(p.id)?'eliminated':'active';
    p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';
    p.vp=0;
  }
  state.cards=[];
  runtime.cardState={};
  runtime.pack.cards[UNKNOWN]=runtimePack().cards[UNKNOWN]!;
  runtime.pack.cards[SERVANT_SKILL]=runtimePack().cards[SERVANT_SKILL]!;
  unknown(state);
  add(state,'real-winner-skill',SERVANT_SKILL,'p2','hand',false,true);
  if (hasHiddenSkill) add(state,'still-hidden',SERVANT_SKILL,'p3','skill',false,true);
  expect(session.dispatchPlayerAction('p2',{type:'skip_normal_move'}).rejection).toBeUndefined();
  expect(rules.playAbilityCardBatch(state,'p2',[{cardInstanceId:'real-winner-skill'}])).toBeUndefined();
  state.round.prioritySeat=5;
  expect(session.dispatchPlayerAction('p5',{type:'skip_normal_move'}).ok).toBe(true);
  expect(session.dispatchPlayerAction('p5',{type:'complete_empty_regular_play'}).ok).toBe(true);
  expect(room.endClientTurn('host').ok).toBe(true);
  expect(room.endClientTurn('host').ok).toBe(true);
  expect(session.projectToClientState('p5').battleBreakdowns[0]?.winnerPlayerIds).toEqual(['p2']);
  expect(session.state.players.find(p=>p.id==='p1')?.vp).toBe(reward);
});
