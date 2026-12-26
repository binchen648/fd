import { referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { hasEffectDefeat } from '../../src/ability/effect-defeat';
import { createSeededGameState } from '../../src/tools/seeded-state';
import type { GameState } from '../../src/schema/game';

const ARCHIVE = 'packages/rules/tests/fixtures/b16-suzuka-historical-roster.json';
const ROOT = 'servant.suzuka';
const SC1 = `${ROOT}.skill.sc-suzuka-1`;
const SC2 = `${ROOT}.skill.sc-suzuka-2`;
const SC3 = `${ROOT}.skill.sc-suzuka-3`;
const COUNTER = 'servant.suzuka:wisdom';
const SC1_TEXT_SHA = 'cd69a157df7f2ee4c13c1fcbad23c2603f55c3ec4f8ef2cbcdb12fae58b547ff';
const SC2_TEXT_SHA = 'd9f5e7b4d3518899acd71d736d3f71635812ab39f75e3bb1eaf91c4bbaff5d6d';
const SC3_TEXT_SHA = 'a55a092d54ce61769a8236c78ac50bd0a9558de44007b2b726718efb7a5ab13d';

const sha = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
function rawArchive(path = ARCHIVE) { return JSON.parse(readFileSync(path, 'utf8')); }
function pack(path = ARCHIVE) {
  const loaded = rules.loadAuthoringJson(rawArchive(path));
  expect(loaded.report).toEqual([]);
  return loaded;
}
function basic(id: string, cost: number, basePower = cost || 1) {
  return { id, name: id, cardType: 'basic_attack', cardFace: { typeLabel: '攻击', attributes: ['力量'], cost, basePower },
    playTiming: { phase: 'action', window: 'controller_play_card_window' }, playRequirements: [], abilities: [], mode: 'automatic' } as any;
}
function add(state: GameState, definitionId: string, owner: string, zone: string, instanceId = `${definitionId}:${state.cards.length}`) {
  state.cards.push({ instanceId, definitionId, ownerPlayerId: owner, controllerPlayerId: owner, zone,
    visibility: ['field','attack_area'].includes(zone) ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: owner } } as any);
  state.abilityRuntime!.cardState[instanceId] = { active: ['field','attack_area'].includes(zone), faceDown: false, playedRound: state.round.roundNumber };
  return instanceId;
}
function setup() {
  const library = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() })).library;
  const compiled = compileExecutableCardPack(library);
  for (let i = 1; i <= 8; i++) (compiled.cards as Record<string, any>)[`formal.suzuka.basic.${i}`] = basic(`formal.suzuka.basic.${i}`, i % 3, i === 4 ? 4 : 2);
  const state = createSeededGameState({ activeSeats: [1,2] });
  state.cards = []; state.round.activePhase = 'action'; state.round.prioritySeat = 1; state.players[0]!.mana = 30;
  state.players[0]!.servantCardId = ROOT;
  rules.initializeAbilityRuntime(state, compiled, { seed: 20260929 });
  return { state, loaded: compiled };
}
function activate(state: GameState, source: string, abilityId: string) {
  const out = rules.dispatchAbilityCommand(state, 'p1', { type: 'activate_ability', cardInstanceId: source, abilityId });
  expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
}
function choose(state: GameState, selectedIds: string[]) {
  const decision = state.abilityRuntime!.pendingDecision!;
  const out = rules.dispatchAbilityCommand(state, decision.controllerId, { type: 'choose_target', decisionId: decision.id, selectedIds });
  expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
}
function playSkill(state: GameState, cardId: string) {
  const source = add(state, cardId, 'p1', 'skill', `${cardId}:source`);
  const action = rules.getLegalActions(state, 'p1').find((entry) => entry.type === 'play_card' && entry.cardInstanceId === source);
  expect(action).toBeDefined();
  expect(rules.dispatchAbilityCommand(state, 'p1', action!).ok).toBe(true);
  return source;
}

describe('B16 Suzuka source, runtime and candidate boundary', () => {
  it('materializes exactly sc1 + sc2 + sc3 with frozen text/static metadata and accepted generic seams', () => {
    const raw = rawArchive(); const loaded = pack();
    expect(raw).toMatchObject({ id: ROOT, name: '铃鹿御前', class: 'Saber' });
    expect(raw.cards.map((card: any) => card.id)).toEqual([SC1, SC2, SC3]);
    expect([sha(raw.cards[0].printedText), sha(raw.cards[1].printedText), sha(raw.cards[2].printedText)]).toEqual([SC1_TEXT_SHA, SC2_TEXT_SHA, SC3_TEXT_SHA]);
    expect(raw.cards.map((card: any) => [card.cardFace.typeLabel, card.cardFace.cost, card.cardFace.basePower])).toEqual([
      ['被动',0,0], ['力量/宝具',5,0], ['迅捷',0,5],
    ]);
    expect(raw.cards.map((card: any) => card.playRequirements)).toEqual([
      [], [{ type: 'skill_zone_mana_at_least', value: 8 }], [{ type: 'skill_zone_mana_at_least', value: 8 }],
    ]);
    expect(loaded.cards[SC1]!.abilities.some(rules.isAcceptedAutomaticRecycleKeepGainCounterAbility)).toBe(true);
    expect(loaded.cards[SC1]!.abilities.some(rules.isAcceptedSpendCounterIgnoreBattleLossAbility)).toBe(true);
    expect(loaded.cards[SC2]!.abilities.some(rules.isAcceptedDiscardBasicReplayCounterAbility)).toBe(true);
    expect(loaded.cards[SC3]!.abilities.some(rules.isAcceptedPhysicalCardReplayGrowthAbility)).toBe(true);
    expect(loaded.cards[SC2]!.abilities.find((ability) => ability.id === 'true-name-release')!.visibility).toMatchObject({ revealsTrueName: true, revealTiming: 'on_use_declared', revealScope: 'servant_package' });
    const library=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()})).library;
    library.rules.archives = library.rules.archives.filter(existing => existing.id !== raw.id);
    library.rules.archives.push(raw);
    const replay = raw.cards[1].abilities.find((ability: {id: string}) => ability.id === 'sc-suzuka-2.tenkiame-replay');
    replay.activation.requiresSourceState = 'active';
    const compiled=compileExecutableCardPack(library);
    expect(compiled.cards[SC2]?.abilities.find(ability => ability.id === replay.id)?.activation).toEqual(replay.activation);
    expect(compiled.characters[ROOT]?.cardIds).toEqual([SC1,SC2,SC3]);
    expect(compiled.decks[ROOT]).toHaveLength(12);
  });

  it('runs sc1 automatic recycle keep choice, gains Wisdom, and spends it for current-round defeat suppression', () => {
    const { state } = setup();
    const sc1 = add(state, SC1, 'p1', 'skill', `p1-${SC1}`);
    const draw = { id:'formal.suzuka.draw', name:'draw', cardType:'servant_skill', owner:{type:'servant',id:ROOT}, cardFace:{typeLabel:'fixture',attributes:[],cost:0,basePower:0}, playTiming:{phase:'action',window:'controller_play_card_window'}, playRequirements:[], abilities:[{ id:'draw-one', kind:'phase_action', printedClause:'draw', activation:{phase:'action',opens:'controller_action_window'}, conditions:[],targets:[],effects:[{type:'draw_cards',count:1}],cost:[],ruleModifiers:[],creates:[],lifecycle:{},responseWindow:{order:'turn_order',passBehavior:'decline_this_window'},limit:{},visibility:{},execution:{mode:'automatic',allowedOperations:[]} }] } as any;
    (state.abilityRuntime!.pack as any).cards[draw.id] = draw;
    const drawSource = add(state, draw.id, 'p1', 'attack_area', 'draw-source');
    state.cards.find(c=>c.instanceId===drawSource)!.visibility={scope:'public'};
    const discard = [1,2,3,4].map((i) => add(state, `formal.suzuka.basic.${i}`, 'p1', 'discard', `discard-${i}`));
    activate(state, drawSource, 'draw-one');
    expect(state.abilityRuntime!.pendingDecision?.interaction).toMatchObject({ kind:'automatic_recycle_keep_v1', counterKey:COUNTER });
    choose(state, discard.slice(0,3));
    expect(state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.[COUNTER]).toBe(1);
    state.round.activePhase = 'advance';
    state.players[0]!.locationId='miyama_town';
    const mark={round:1,battlefieldId:'miyama_town',controllerId:'p2',sourceCardId:'test-effect',sourceDefinitionId:'test.effect',abilityId:'assign',targetPlayerIds:['p1']};
    state.abilityRuntime!.effectDefeats = [mark];
    expect(hasEffectDefeat(state,'p1')).toBe(true);
    activate(state, sc1, 'sc-suzuka-1.ignore-defeat');
    expect(hasEffectDefeat(state,'p1')).toBe(false);
    const paidState=structuredClone(state);
    expect(rules.dispatchAbilityCommand(state,'p1',{type:'activate_ability',cardInstanceId:sc1,abilityId:'sc-suzuka-1.ignore-defeat'}).ok).toBe(false);
    expect(state).toEqual(paidState);
    expect(state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.[COUNTER]).toBe(0);
    state.players[0]!.locationId='miyama_town'; state.players[1]!.locationId='miyama_town'; state.round.activePhase='battle';
    const first = rules.resolveBattlefield(state,{battlefieldId:'miyama_town',participants:[{playerId:'p1',totalPower:1},{playerId:'p2',totalPower:5}]}).nextState;
    expect(first.battleResults.at(-1)!.winnerPlayerId).toBe('p2');
    // The explicit defeat marker is a separate rule from ordinary loss side effects.
    const marked = rules.resolveBattlefield(state, {
      battlefieldId: 'miyama_town',
      participants: [{ playerId: 'p1', totalPower: 9 }, { playerId: 'p2', totalPower: 5 }],
    }).nextState;
    expect(marked.battleResults.at(-1)!.winnerPlayerId).toBe('p1');
    rules.advanceAbilityPhase(state,'advance',2);
    state.abilityRuntime!.effectDefeats = [{...mark,round:2}];
    expect(hasEffectDefeat(state,'p1')).toBe(true);
  });

  it('enforces the final 8-mana gate and printed costs for sc2/sc3', () => {
    for (const [cardId, printedCost] of [[SC2,5],[SC3,0]] as const) {
      const low = setup(); low.state.players[0]!.mana = 7; const lowId = add(low.state, cardId, 'p1', 'skill', `${cardId}:low`);
      expect(rules.getLegalActions(low.state,'p1').some((entry) => entry.type==='play_card' && entry.cardInstanceId===lowId)).toBe(false);
      const exact = setup(); exact.state.players[0]!.mana = 8; const id = add(exact.state,cardId,'p1','skill',`${cardId}:exact`);
      const action = rules.getLegalActions(exact.state,'p1').find((entry) => entry.type==='play_card' && entry.cardInstanceId===id);
      expect(action).toBeDefined(); expect(rules.dispatchAbilityCommand(exact.state,'p1',action!).ok).toBe(true);
      expect(exact.state.players[0]!.mana).toBe(8-printedCost);
    }
  });

  it('keeps the Wisdom passive out of the ordinary play and staging routes', () => {
    const {state} = setup();
    const sc1 = add(state, SC1, 'p1', 'skill');
    expect(rules.getLegalActions(state, 'p1').filter(action =>
      'cardInstanceId' in action && action.cardInstanceId === sc1)).toEqual([]);
    const before = structuredClone(state);
    expect(rules.dispatchAbilityCommand(state, 'p1', {type: 'play_card', cardInstanceId: sc1}).ok).toBe(false);
    expect(() => rules.playAbilityCardBatch(state, 'p1', [{cardInstanceId: sc1}])).toThrow();
    expect(state).toEqual(before);
    state.cards.find(card => card.instanceId === sc1)!.zone = 'hand';
    expect(rules.getLegalActions(state, 'p1')).not.toContainEqual({type: 'play_card', cardInstanceId: sc1});
  });

  it('requires Tenkiame to stay active and controlled through both replay decisions', () => {
    const {state} = setup();
    const id = add(state, SC2, 'p1', 'skill');
    const replay = {type: 'activate_ability' as const, cardInstanceId: id, abilityId: 'sc-suzuka-2.tenkiame-replay'};
    expect(rules.getLegalActions(state, 'p1')).not.toContainEqual(replay);
    expect(rules.dispatchAbilityCommand(state, 'p1', replay).ok).toBe(false);
    expect(rules.dispatchAbilityCommand(state, 'p1', {type: 'play_card', cardInstanceId: id}).ok).toBe(true);
    const discard = add(state, 'formal.suzuka.basic.1', 'p1', 'discard');
    state.abilityRuntime!.structuredPlayerFlagsByPlayer = {p1: {[COUNTER]: 1}};
    activate(state, id, replay.abilityId);
    const chooseCommand = (s: GameState, selectedIds: string[]) => ({
      type: 'choose_target' as const, decisionId: s.abilityRuntime!.pendingDecision!.id, selectedIds,
    });
    const roundTrip = (s: GameState) => {
      const session = rules.createMatchSession({humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'trusted_authoring_fixture'});
      session.state = s; session.logs = []; session.replay = []; session.replaySnapshots = []; session.battleHistory = [];
      rules.initializeActionTurns(s);
      return rules.restoreMatchSession(session.serializeSession(), {restorePackKind: 'trusted_authoring_fixture'}).state;
    };
    const invalidSource = (s: GameState, selection: string[]) => {
      for (const invalidate of [
        (copy: GameState) => {copy.abilityRuntime!.cardState[id]!.active = false;},
        (copy: GameState) => {copy.abilityRuntime!.cardState[id]!.faceDown = true;},
        (copy: GameState) => {copy.cards.find(card => card.instanceId === id)!.controllerPlayerId = 'p2';},
      ]) {
        const copy = structuredClone(s);
        invalidate(copy);
        const before = structuredClone(copy);
        expect(rules.dispatchAbilityCommand(copy, 'p1', chooseCommand(copy, selection)).ok).toBe(false);
        expect(copy).toEqual(before);
        expect(() => roundTrip(copy)).toThrow();
      }
    };
    let restored = roundTrip(state);
    invalidSource(restored, ['counter:1']);
    expect(rules.dispatchAbilityCommand(restored, 'p1', chooseCommand(restored, ['counter:1'])).ok).toBe(true);
    restored = roundTrip(restored);
    invalidSource(restored, [discard]);
    const command = chooseCommand(restored, [discard]);
    expect(rules.dispatchAbilityCommand(restored, 'p1', command).ok).toBe(true);
    expect(rules.dispatchAbilityCommand(restored, 'p1', command).ok).toBe(false);
    expect(restored.cards.find(card => card.instanceId === discard)?.zone).toBe('attack_area');
    expect(restored.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.[COUNTER]).toBe(0);
  });

  it('runs sc2 X=2 discard-basic replay with ordinary costs and exact-card return to deck after battle', () => {
    const { state } = setup();
    state.abilityRuntime!.structuredPlayerFlagsByPlayer = { p1: { [COUNTER]: 2 } };
    const sc2 = playSkill(state, SC2);
    const ids = [1,2,3,4,5].map((i) => add(state,`formal.suzuka.basic.${i}`,'p1','discard',`replay-${i}`));
    const before = state.players[0]!.mana;
    activate(state, sc2, 'sc-suzuka-2.tenkiame-replay');
    choose(state, ['counter:2']);
    expect(state.abilityRuntime!.pendingDecision?.max).toBe(5);
    expect(rules.projectAbilityState(state,'p1').pendingDecision?.playBudget?.costs[ids[0]!]).toBe(1);
    expect(rules.projectAbilityState(state,'p2').pendingDecision).toBeUndefined();
    state.players[0]!.mana=2;
    const beforeRejected=structuredClone(state);
    const invalid=rules.dispatchAbilityCommand(state,'p1',{type:'choose_target',decisionId:state.abilityRuntime!.pendingDecision!.id,selectedIds:ids});
    expect(invalid.ok).toBe(false);
    expect(state).toEqual(beforeRejected);
    state.players[0]!.mana=before;
    choose(state, ids);
    const expectedCost = ids.reduce((sum,_,i)=>sum+((i+1)%3),0);
    expect(state.players[0]!.mana).toBe(before-expectedCost);
    expect(ids.every((id)=>state.cards.find((c)=>c.instanceId===id)!.zone==='attack_area')).toBe(true);
    const randomBefore=state.abilityRuntime!.randomState;
    rules.processAbilityEvent(state,{id:'battle-phase:1:after_battle_ended',type:'after_battle_ended',playerId:'p1',battlePhaseResolutionId:'battle-phase:1'} as any);
    expect(ids.every((id)=>state.cards.find((c)=>c.instanceId===id)!.zone==='deck')).toBe(true);
    expect(state.abilityRuntime!.randomState).not.toBe(randomBefore);
  });

  it('runs sc3 permanent physical-card cost growth and printed-Power-4 top-three round bonus', () => {
    const { state } = setup();
    const sc3 = add(state,SC3,'p1','skill','suzuka-sc3');
    const top = [1,4,2].map((i,index)=>add(state,`formal.suzuka.basic.${i}`,'p1','deck',`top-${index}`));
    const first = rules.getLegalActions(state,'p1').find((entry)=>entry.type==='play_card' && entry.cardInstanceId===sc3)!;
    expect(rules.dispatchAbilityCommand(state,'p1',first).ok).toBe(true);
    expect(state.abilityRuntime!.cardPlayCountByInstance?.[sc3]).toBe(1);
    expect(rules.cardManaCost(state,sc3)).toBe(1);
    expect(state.abilityRuntime!.cardState[sc3]!.roundPowerBonus).toMatchObject({amount:1,round:state.round.roundNumber});
    expect(rules.calculateCardPower(state,sc3).value).toBe(6);
    expect(top.every((id)=>state.cards.find((c)=>c.instanceId===id)!.zone==='discard')).toBe(true);
    const session = rules.createMatchSession({humanPlayerId:'p1',humanPlayerIds:['p1','p2'],restorePackKind:'trusted_authoring_fixture'});
    session.state=state; session.logs=[]; session.replay=[]; session.replaySnapshots=[]; session.battleHistory=[];
    rules.initializeActionTurns(state);
    expect(()=>rules.restoreMatchSession(session.serializeSession(),{restorePackKind:'trusted_authoring_fixture'})).not.toThrow();
    rules.advanceAbilityPhase(state,'action',2);
    state.cards.find(c=>c.instanceId===sc3)!.zone='skill';
    state.abilityRuntime!.cardState[sc3]!.active=false;
    const skip=rules.getLegalActions(state,'p1').find(action=>action.type==='skip_normal_move');
    if (skip) expect(rules.dispatchAbilityCommand(state,'p1',skip).ok).toBe(true);
    const second = rules.getLegalActions(state,'p1').find((entry)=>entry.type==='play_card' && entry.cardInstanceId===sc3)!;
    expect(rules.dispatchAbilityCommand(state,'p1',second).ok).toBe(true);
    expect(rules.cardManaCost(state,sc3)).toBe(2);
  });


});

it('offers the keep choice during the Session round-opening draw and restores before continuing', () => {
  const {loaded}=setup();
  // This fixture replaces every physical card with Suzuka's opening scene.
  // Do not randomly seat a character whose opening receipt is about those cards.
  const session=rules.createMatchSession({
    seed:20260907, restorePackKind:'trusted_authoring_fixture', startingServantIds: referenceSevenServants,
  });
  const canonical=session.state.abilityRuntime!.pack;
  const current=session.state;
  delete current.abilityRuntime;
  rules.initializeAbilityRuntime(current,{...canonical,cards:{...canonical.cards,...loaded.cards}});
  current.round={roundNumber:1,activePhase:'round_start',prioritySeat:1,startingSeat:1};
  current.modeState={};
  current.cards=[];
  add(current,SC1,'p1','skill','round-opening-wisdom');
  const discarded=[1,2,3,4].map(i=>add(current,`formal.suzuka.basic.${i}`,'p1','discard',`opening-${i}`));
  session.runUntilHumanInputOrRoundEnd();
  const decision=session.state.abilityRuntime!.pendingDecision!;
  expect(decision.interaction?.kind).toBe('automatic_recycle_keep_v1');
  const restored=rules.restoreMatchSession(session.serializeSession(),{restorePackKind:'trusted_authoring_fixture'});
  expect(restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:decision.id,selectedIds:[discarded[0]!]}).ok).toBe(true);
  expect(restored.state.cards.filter(card=>card.ownerPlayerId==='p1'&&card.zone==='hand')).toHaveLength(3);
  expect(restored.state.cards.find(card=>card.instanceId===discarded[0])?.zone).toBe('discard');
  expect(restored.state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.[COUNTER]).toBe(1);
});

it('counts a normal staged play toward the same physical fee and revealed-card power', () => {
 const {state}=setup();
 const sc3=add(state,SC3,'p1','hand','direct-growth');
 const partner=add(state,'formal.suzuka.basic.3','p1','hand','direct-partner');
 add(state,'formal.suzuka.basic.4','p1','deck','top-power-four');
 rules.initializeActionTurns(state);
 const mana=state.players[0]!.mana;
 expect(rules.dispatchAbilityCommand(state,'p1',{type:'skip_normal_move'}).ok).toBe(true);
 expect(rules.dispatchAbilityCommand(state,'p1',{type:'stage_attack_card',cardInstanceId:sc3,faceDown:false}).ok).toBe(true);
 expect(rules.dispatchAbilityCommand(state,'p1',{type:'stage_attack_card',cardInstanceId:partner,faceDown:true}).ok).toBe(true);
 expect(rules.dispatchAbilityCommand(state,'p1',{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(state.players[0]!.mana).toBe(mana);
 expect(rules.cardManaCost(state,sc3)).toBe(1);
 expect(rules.calculateCardPower(state,sc3).value).toBe(6);
});

it('requires a legal public source and preserves the internal direct-play writer growth contract', () => {
 const {state}=setup();
 const sc3=add(state,SC3,'p1','hand','direct-writer-growth');
 add(state,'formal.suzuka.basic.4','p1','deck','top-power-four');
 // Fixture-only effect: the public ability gate must reject an unplayed red attack.
 const directAbility={id:'test-self-play',kind:'phase_action',printedClause:'Fixture only',activation:{phase:'action',opens:'controller_action_window'},
  conditions:[],targets:[],effects:[{type:'play_source_card',face:'face_up'}],cost:[],ruleModifiers:[],creates:[],lifecycle:{},
  responseWindow:{order:'turn_order',passBehavior:'decline_this_window'},limit:{},visibility:{},execution:{mode:'automatic',allowedOperations:[]}};
 state.abilityRuntime!.pack.cards[SC3]!.abilities.push(directAbility as never);
 const mana=state.players[0]!.mana;
 const rejected=rules.dispatchAbilityCommand(state,'p1',{type:'activate_ability',cardInstanceId:sc3,abilityId:directAbility.id});
 expect(rejected.ok).toBe(false);
 expect(state.cards.find(card=>card.instanceId===sc3)?.zone).toBe('hand');
 expect(state.players[0]!.mana).toBe(mana);
 // Unit contract for the internal writer, not a claim that this synthetic activation is legal.
 rules.resolveEffect(state,{controllerId:'p1',sourceCardId:sc3,abilityId:directAbility.id,variables:{},selections:{}},directAbility.effects[0]!);
 expect(state.cards.find(card=>card.instanceId===sc3)).toMatchObject({zone:'attack_area',visibility:{scope:'public'}});
 expect(state.players[0]!.mana).toBe(mana);
 expect(rules.cardManaCost(state,sc3)).toBe(1);
 expect(rules.calculateCardPower(state,sc3).value).toBe(6);
 expect(state.abilityRuntime!.attackPlayFacts?.filter(fact=>fact.instanceId===sc3)).toEqual([expect.objectContaining({instanceId:sc3,playerId:'p1',faceDown:false})]);
});

it('restores the paid immunity and ignores a subsequent native defeat assignment', () => {
 const {state}=setup();
 const sc1=add(state,SC1,'p1','skill',`p1-${SC1}`);
 const sourcePack=rules.loadAuthoringJson(rawArchive('data/authoring/servants/servant.jeanne.json'));
 const sourceDefinition=sourcePack.cards['servant.jeanne.skill.sc-jeanne-3']!;
 const redLotus=sourceDefinition.abilities.find(a=>a.id==='sc-jeanne-3.red-lotus')!;
 state.abilityRuntime!.pack.cards[sourceDefinition.id]=sourceDefinition;
 const opponent=add(state,sourceDefinition.id,'p2','attack_area'); state.players[0]!.locationId='shinto'; state.players[1]!.locationId='shinto';
 state.round.activePhase='advance';
 state.abilityRuntime!.structuredPlayerFlagsByPlayer={p1:{[COUNTER]:1}};
 activate(state,sc1,'sc-suzuka-1.ignore-defeat');
 const session=rules.createMatchSession({humanPlayerId:'p1',restorePackKind:'trusted_authoring_fixture'});
 session.state=state; session.logs=[]; session.replay=[]; session.replaySnapshots=[]; session.battleHistory=[];
 const restored=rules.restoreMatchSession(session.serializeSession(),{restorePackKind:'trusted_authoring_fixture'}).state;
 const ctx={controllerId:'p2',sourceCardId:opponent,abilityId:redLotus.id,variables:{},selections:{participants:['p1','p2']}};
 rules.resolveEffect(restored,ctx,redLotus.effects[0]!);
 expect(restored.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.[COUNTER]).toBe(0);
 expect(restored.abilityRuntime!.effectDefeats?.at(-1)?.targetPlayerIds).toContain('p1');
 expect(hasEffectDefeat(restored,'p1')).toBe(false);
 rules.advanceAbilityPhase(restored,'advance',2);
 rules.resolveEffect(restored,ctx,redLotus.effects[0]!);
 expect(hasEffectDefeat(restored,'p1')).toBe(true);
});

it('uses the same keep choice from the typed paid advance draw and charges once', () => {
 const {state}=setup();
 add(state,SC1,'p1','skill','typed-provider');
 const ability={id:'paid-draw',kind:'phase_action',printedClause:'Typed fixture',activation:{phase:'advance',opens:'controller_action_window'},
  conditions:[],targets:[],effects:[{type:'draw_cards',player:'controller',count:2}],cost:[{type:'pay_mana',player:'controller',amount:1}],
  ruleModifiers:[],creates:[],lifecycle:{},responseWindow:{order:'turn_order',passBehavior:'decline_this_window'},limit:{},visibility:{},
  execution:{mode:'automatic',allowedOperations:[]}};
 state.abilityRuntime!.pack.cards['fixture.typed-draw']={...basic('fixture.typed-draw',0),abilities:[ability]};
 const source=add(state,'fixture.typed-draw','p1','skill','typed-draw');
 const discarded=[1,2,3].map(i=>add(state,`formal.suzuka.basic.${i}`,'p1','discard',`typed-discard-${i}`));
 state.round.activePhase='advance';
 const before=state.players[0]!.mana;
 activate(state,source,'paid-draw');
 expect(state.abilityRuntime!.pendingDecision?.interaction?.kind).toBe('automatic_recycle_keep_v1');
 expect(state.players[0]!.mana).toBe(before-1);
 choose(state,[discarded[0]!]);
 expect(state.players[0]!.mana).toBe(before-1);
 expect(state.cards.filter(card=>card.zone==='hand')).toHaveLength(2);
 expect(state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.[COUNTER]).toBe(1);
});
