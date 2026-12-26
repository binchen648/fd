import hokusaiArchive from '../../../../data/authoring/servants/servant.hokusai.json';
import { currentDeploymentBonus } from '../../src/core/terrain-advantage';
import ciel from '../../../../data/authoring/masters/master.ciel.json';
import { describe, expect, it } from 'vitest';
import { advanceAbilityPhase, createMatchSession, initializeAbilityRuntime, loadAuthoringJson, restoreMatchSession } from '../../src/index';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { MORGAN_IDEAL, MORGAN_IDEAL_MARKER, MORGAN_IDEAL_PRINT, MORGAN_IDEAL_RECEIPT, readMorganIdealOutcome } from '../../src/ability/morgan-ideal-removals';

import { MORGAN_AVALON, MORGAN_AVALON_ABILITY, MORGAN_AVALON_PRINT } from '../../src/ability/morgan-avalon-advance';

const persistence = { persistenceSecret: 'morgan-s1-targeted-fixture', persistenceScope: 'morgan-s1-terminal',
  restorePackKind: 'trusted_authoring_fixture' as const };
const definitionId = 'fixture.morgan.ordinary-printed-np';
const source = 'morgan-source';
const avalonSource = `p1-${MORGAN_AVALON}`;
const magicId = 'fixture.morgan.new-avalon-np';
const cielS2 = 'master.ciel.skill.s2';
const cielSource = 'ciel-s2-physical';
const timing = { phase: 'action', window: 'controller_play_card_window' };
const shot = (round: number) => 'physical:' + round;

function fixture(marker: boolean) {
  const session = createMatchSession({ ...persistence, seed: 71, humanPlayerIds: ['p1', 'p2'] });
  const state = createSeededGameState({ activeSeats: [1, 2] });
  Object.assign(state.players[0]!, { servantCardId: 'servant.morgan' });
  state.servantOwnership = { 'servant.morgan': 'p1' };
  state.players[1]!.vp = 100;
  const pack = loadAuthoringJson({
    schemaVersion: 'fd-card-authoring-v1', id: 'fixture.morgan.terminal', name: 'Morgan terminal',
    cards: [
      { id: MORGAN_IDEAL, name: '止境', cardType: 'servant_skill', cardFace: { cost: 5, basePower: 10, attributes: ['魔术'] },
        playTiming: timing, abilities: marker ? [{ id: MORGAN_IDEAL_MARKER, kind: 'passive', printedClause: MORGAN_IDEAL_PRINT,
          activation: {}, effects: [], execution: { mode: 'automatic' } }] : [] },
      { id: definitionId, name: 'Printed NP', cardType: 'basic_attack', cardFace: { cost: 1, basePower: 10, attributes: ['宝具'] },
        playTiming: timing, abilities: [] },
      { id: magicId, name: 'Magic converted by Avalon', cardType: 'basic_attack', cardFace: { cost: 1, basePower: 10, attributes: ['魔术'] },
        playTiming: timing, abilities: [] },
      { id: MORGAN_AVALON, name: '来自止境', cardType: 'servant_skill', owner: { type: 'servant', id: 'servant.morgan' }, cardFace: { attributes: ['宝具'] },
        playTiming: { mode: 'ability_only' }, abilities: [{ id: MORGAN_AVALON_ABILITY, sourceEligibility: { kind: 'native_skill_or_active' }, kind: 'phase_action',
          printedClause: MORGAN_AVALON_PRINT, activation: { phase: 'advance', opens: 'controller_action_window' },
          lifecycle: { duration: 'this_round' }, effects: [], execution: { mode: 'automatic' } }] },
    ],
  });
  expect(pack.report).toEqual([]);
  pack.cards[MORGAN_AVALON] = { ...pack.cards[MORGAN_AVALON]!, initialZone: 'skill', ownerId: 'servant.morgan' };
  pack.characters = { ...pack.characters, 'servant.morgan': { id: 'servant.morgan', name: 'Morgan', class: 'Berserker', kind: 'servant', cardIds: [MORGAN_AVALON], publicInformation: {} } };
  pack.cards[cielS2] = loadAuthoringJson(ciel).cards[cielS2]!;
  state.cards = [
    { instanceId: source, definitionId: MORGAN_IDEAL, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      zone: 'removed_from_game', visibility: { scope: 'public' } },
    { instanceId: avalonSource, definitionId: MORGAN_AVALON, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ...Array.from({ length: 7 }, (_, i) => ({ instanceId: shot(i + 1), definitionId: i === 6 ? magicId : definitionId, ownerPlayerId: 'p1',
      controllerPlayerId: 'p1', zone: 'deck' as const, visibility: { scope: 'owner_only' as const, ownerPlayerId: 'p1' } })),
  ];
  initializeAbilityRuntime(state, pack);
  session.state = state;
  session.logs = [];
  session.replay = [];
  session.replaySnapshots = [];
  session.battleHistory = [];
  return session;
}

function win(session: ReturnType<typeof fixture>, round: number) {
  const s = session.state;
  // Start from deterministic phase checkpoints, but pay and play through real player commands.
  if (round === 7) {
    advanceAbilityPhase(s, 'advance', round);
    s.round.prioritySeat = 1;
    s.players[0]!.commandSpells = 1;
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: avalonSource,
      abilityId: MORGAN_AVALON_ABILITY }).rejection).toBeUndefined();
    expect(s.players[0]!.commandSpells).toBe(0);
  }
  advanceAbilityPhase(s, 'action', round);
  s.round.prioritySeat = 1;
  s.battleResults = [];
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  Object.assign(s.players[0]!, { mana: 5, locationId: 'miyama_town' });
  Object.assign(s.players[1]!, { locationId: 'miyama_town' });
  if (round === 7) {
    Object.assign(s.players[0]!, { masterCardId: 'master.ciel' });
    s.players[1]!.locationId = 'shinto';
    s.cards.push({ instanceId: cielSource, definitionId: cielS2, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      zone: 'skill', visibility: { scope: 'public' } });
  }
  s.cards.find(c => c.instanceId === shot(round))!.zone = 'hand';
  Object.assign(s, { modeState: { actionTurns: { version: 1, round, byPlayer: {} }, terrainAssignments: { miyama_town: ['p1'] } } });
  expect(session.dispatchPlayerAction('p1', { type: 'skip_normal_move' }).rejection).toBeUndefined();
  expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: shot(round), faceDown: false }).rejection).toBeUndefined();
  if (round === 7) expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: cielSource, faceDown: false }).rejection).toBeUndefined();
  expect(session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' }).rejection).toBeUndefined();
  expect(s.players[0]!.mana).toBe(round === 7 ? 3 : 4);
  advanceAbilityPhase(s, 'battle', round);
  s.round.prioritySeat = 1;
  const vpBefore = s.players[0]!.vp;
  const terrain = currentDeploymentBonus(s, 'p1');
  if (round === 7) {
    const declare = session.getPlayerView('p1').legalActions.find(action =>
      action.type === 'activate_ability' && action.abilityId === 'exorcism-uncontested-win');
    expect(declare).toBeDefined();
    expect(session.dispatchPlayerAction('p1', declare!).ok).toBe(true);
  }
  expect(session.passPriority('p1').ok).toBe(true);
  expect(session.passPriority('p2').ok).toBe(true);
  const reason = session.runUntilHumanInputOrRoundEnd();
  expect(session.battleHistory.filter(b => b.battlefieldId === 'miyama_town').at(-1)?.winnerPlayerIds).toEqual(['p1']);
  if (round === 7) {
    expect(terrain).toBeGreaterThan(0);
    const battleVp = session.state.scoringBreakdown?.find(e => e.playerId === 'p1')?.vpDelta ?? 0;
    expect(session.state.players[0]!.vp).toBe(vpBefore + battleVp + terrain);
  }
  return reason;
}

describe('Morgan bounded alternate match outcome', () => {
  it('ends despite lower VP when the seventh removal is a real S2-granted NP after signed restore', () => {
    let session = fixture(true);
    for (let round = 1; round <= 6; round++) expect(win(session, round)).toBe('round_end');
    expect(session.projectToClientState('p2').outcome).toBeUndefined();
    session = restoreMatchSession(session.serializeSession(), persistence);
    expect(session.state.abilityRuntime!.events.filter(e => e.type === MORGAN_IDEAL_RECEIPT)).toHaveLength(6);
    expect(win(session, 7)).toBe('match_complete');
    expect(session.state.players[1]!.vp).toBeGreaterThan(session.state.players[0]!.vp);
    expect(session.projectToClientState('p2').outcome).toEqual({
      kind: 'winner', reason: 'morgan_ideal', winnerPlayerId: 'p1', round: 7, tiedTopPlayerIds: [],
    });
    expect(session.state.cards.find(c => c.instanceId === shot(7))?.zone).toBe('removed_from_game');
    expect(session.state.abilityRuntime!.events.find(e => e.type === MORGAN_IDEAL_RECEIPT && e.cardInstanceId === shot(7)))
      .toMatchObject({ details: { basis: 'avalon', definitionId: magicId, round: '7' } });
    const exorcism = session.state.abilityRuntime!.events.filter(e => e.abilityId === 'exorcism-uncontested-win.settle');
    expect(exorcism).not.toEqual([]);
    expect(exorcism).toContainEqual(expect.objectContaining({
      playerId: 'p1', abilityId: 'exorcism-uncontested-win.settle', type: 'effect_resolved',
    }));

    expect(session.logs.filter(l => l.type === 'final_scoring')).toHaveLength(1);
    expect(session.replaySnapshots.at(-1)?.stopReason).toBe('match_complete');
    expect(session.projectToClientState('p2').finalRanking[0]).toMatchObject({ playerId: 'p1', rank: 1 });
    expect(session.logs.some(l => l.type === 'standard_round_end_resolved' && l.round === 7)).toBe(false);
    const edited = structuredClone(session.serializeSession());
    edited.state.abilityRuntime!.events.find(e => e.type === MORGAN_IDEAL_RECEIPT)!.cardInstanceId = source;
    expect(() => restoreMatchSession(edited, persistence)).toThrow();
    const restored = restoreMatchSession(session.serializeSession(), persistence);
    expect(restored.projectToClientState('p2').outcome).toEqual(session.projectToClientState('p2').outcome);
    expect(restored.getPlayerView('p2').legalActions).toEqual([]);
    expect(restored.passPriority('p1').rejection?.code).toBe('match_complete');
    expect(restored.dispatchPlayerAction('p1', { type: 'pass' }).rejection?.code).toBe('match_complete');
  });
  it('keeps ordinary battle and cleanup unchanged without the exact marker', () => {
    const session = fixture(false);
    expect(win(session, 1)).toBe('round_end');
    expect(session.state.cards.find(c => c.instanceId === shot(1))?.zone).toBe('discard');
    expect(session.projectToClientState('p2').outcome).toBeUndefined();
  });
});

const borrowedHokusai = 'physical:residual-hokusai';
const residualDefinition = 'servant.hokusai.skill.sc-hokusai-3';
const ordinaryHigher = 'fixture.morgan.residual-test-higher';
const setPhase = (s: ReturnType<typeof fixture>['state'], round: number, phase: 'action' | 'battle') => {
  advanceAbilityPhase(s, phase, round);
  s.round.prioritySeat = 1;
};
function act(session: ReturnType<typeof fixture>, playerId: string, id: string) {
  expect(session.dispatchPlayerAction(playerId, { type: 'skip_normal_move' }).rejection).toBeUndefined();
  expect(session.dispatchPlayerAction(playerId, { type: 'stage_attack_card', cardInstanceId: id, faceDown: false }).rejection).toBeUndefined();
  expect(session.dispatchPlayerAction(playerId, { type: 'confirm_staged_attack' }).rejection).toBeUndefined();
}
function field(s: ReturnType<typeof fixture>['state'], round: number) {
  s.battleResults = []; s.currentSituationModifiers = []; s.eventPlacements = [];
  s.players.slice(0, 2).forEach(p => { p.locationId = 'miyama_town'; p.mana = 10; });
  Object.assign(s, { modeState: { actionTurns: { version: 1, round, byPlayer: {} } } });
}

it.each([true, false])('residual NP after signed restore depends on its original activation, not current custody (Morgan played=%s)', (morganPlayed) => {
  const session = fixture(true);
  const s = session.state;
  const hokusai = loadAuthoringJson(hokusaiArchive).cards[residualDefinition]!;
  expect(hokusai.abilities.some(a => a.kind === 'residual')).toBe(true);
  Object.assign(s.abilityRuntime!.pack.cards, {
    [residualDefinition]: hokusai,
    [ordinaryHigher]: { id: ordinaryHigher, name: 'High ordinary power', cardType: 'basic_attack',
      cardFace: { cost: 1, basePower: 45, attributes: ['力量'] }, playTiming: timing,
      playRequirements: [], mode: 'automatic', abilities: [] },
  });
  const firstActor = morganPlayed ? 'p1' : 'p2';
  const other = morganPlayed ? 'p2' : 'p1';
  s.cards.push(
    { instanceId: borrowedHokusai, definitionId: residualDefinition, ownerPlayerId: 'p2', controllerPlayerId: firstActor,
      zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: firstActor } },
    { instanceId: 'round-one-blocker', definitionId: ordinaryHigher, ownerPlayerId: other, controllerPlayerId: other,
      zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: other } },
  );
  setPhase(s, 1, 'action'); field(s, 1);
  act(session, 'p1', morganPlayed ? borrowedHokusai : 'round-one-blocker');
  s.round.prioritySeat = 2;
  act(session, 'p2', morganPlayed ? 'round-one-blocker' : borrowedHokusai);
  setPhase(s, 1, 'battle');
  expect(session.passPriority('p1').ok).toBe(true);
  expect(session.passPriority('p2').ok).toBe(true);
  expect(session.runUntilHumanInputOrRoundEnd()).toBe('round_end');
  expect(session.battleHistory.at(-1)?.winnerPlayerIds).toEqual([other]);
  expect(session.state.cards.find(c => c.instanceId === borrowedHokusai)).toMatchObject({ zone: 'attack_area', ownerPlayerId: 'p2' });
  expect(session.state.abilityRuntime!.events.filter(e => e.type === MORGAN_IDEAL_RECEIPT)).toEqual([]);

  const restored = restoreMatchSession(session.serializeSession(), persistence);
  const next = restored.state;
  setPhase(next, 2, 'battle'); field(next, 2);
  // Checkpoint fixture isolates later custody from actual prior play; it does not model a new activation.
  if (!morganPlayed) next.cards.find(c => c.instanceId === borrowedHokusai)!.controllerPlayerId = 'p1';
  expect(next.abilityRuntime!.attackPlayFacts).toEqual([]);
  expect(restored.passPriority('p1').ok).toBe(true);
  expect(restored.passPriority('p2').ok).toBe(true);
  expect(restored.runUntilHumanInputOrRoundEnd()).toBe('round_end');
  expect(restored.battleHistory.at(-1)?.winnerPlayerIds).toEqual(['p1']);
  const after = restoreMatchSession(restored.serializeSession(), persistence);
  const result = after.state.abilityRuntime!.events.filter(e => e.type === MORGAN_IDEAL_RECEIPT);
  const physical = after.state.cards.find(c => c.instanceId === borrowedHokusai)!;
  expect(physical.ownerPlayerId).toBe('p2');
  if (morganPlayed) {
    expect(result).toMatchObject([{ cardInstanceId: borrowedHokusai, details: { basis: 'residual', round: '2' } }]);
    expect(physical.zone).toBe('removed_from_game');
  } else {
    expect(result).toEqual([]);
    expect(physical.zone).toBe('skill');
  }
});

it('still awards Morgan ideal victory on later rounds after 7th/8th removals', () => {
  const session = fixture(true);
  for (let round = 1; round <= 6; round++) expect(win(session, round)).toBe('round_end');
  // 7th removal on round 7 (without needing Ciel) and advancing to round 8 still yields morgan_ideal.
  const s = session.state;
  advanceAbilityPhase(s, 'advance', 7);
  s.round.prioritySeat = 1;
  s.players[0]!.commandSpells = 1;
  expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: avalonSource,
    abilityId: MORGAN_AVALON_ABILITY }).rejection).toBeUndefined();
  advanceAbilityPhase(s, 'action', 7);
  s.round.prioritySeat = 1;
  s.battleResults = []; s.eventPlacements = []; s.currentSituationModifiers = [];
  Object.assign(s.players[0]!, { mana: 5, locationId: 'miyama_town' });
  Object.assign(s.players[1]!, { locationId: 'shinto' });
  s.cards.find(c => c.instanceId === shot(7))!.zone = 'hand';
  Object.assign(s, { modeState: { actionTurns: { version: 1, round: 7, byPlayer: {} }, terrainAssignments: { miyama_town: ['p1'] } } });
  expect(session.dispatchPlayerAction('p1', { type: 'skip_normal_move' }).rejection).toBeUndefined();
  expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: shot(7), faceDown: false }).rejection).toBeUndefined();
  expect(session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' }).rejection).toBeUndefined();
  advanceAbilityPhase(s, 'battle', 7);
  s.round.prioritySeat = 1;
  expect(session.passPriority('p1').ok).toBe(true);
  expect(session.passPriority('p2').ok).toBe(true);
  expect(session.runUntilHumanInputOrRoundEnd()).toBe('match_complete');
  expect(session.state.abilityRuntime!.events.filter(e => e.type === MORGAN_IDEAL_RECEIPT)).toHaveLength(7);
  s.round.roundNumber = 8;
  expect(readMorganIdealOutcome(s)).toEqual({
    kind: 'winner', reason: 'morgan_ideal', winnerPlayerId: 'p1', round: 7, tiedTopPlayerIds: [],
  });
});
