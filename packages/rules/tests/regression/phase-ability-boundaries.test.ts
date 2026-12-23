import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { createSeededGameState } from '../../src/tools/seeded-state';
import {
  createMatchSession, initializeAbilityRuntime, initializeActionTurns, processAbilityEvent,
  restoreMatchSession,
} from '../../src/index';
import { createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const ARTORIAC_CARD = 'servant.artoriac.skill.sc-artoriac-6';
const ABILITY = 'sc-artoriac-6.gain-vp-if-not-sole-winner';

function sasakiBoundary(sealed: boolean) {
  const { library } = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',
    { workspaceRoot: fileURLToPath(new URL('../../../../', import.meta.url)) }));
  const room = createMatchSession({ humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'] });
  const s = room.state = createSeededGameState({ activeSeats: [1, 2] });
  s.round.activePhase = 'action';
  s.round.prioritySeat = 2;
  s.players[0]!.servantCardId = 'servant.artoriac';
  s.players[1]!.servantCardId = 'servant.sasaki';
  for (const p of s.players) { p.locationId = 'shinto'; p.mana = 5; p.vp = 0; }
  s.cards = [
    { definitionId: ARTORIAC_CARD, instanceId: 'card0', zone: 'attack_area', visibility: { scope: 'public' }, ownerPlayerId: 'p1', controllerPlayerId: 'p1' },
    { definitionId: 'servant.sasaki.skill.sc-sasaki-2', instanceId: 'card1', zone: 'attack_area', visibility: { scope: 'public' }, ownerPlayerId: 'p2', controllerPlayerId: 'p2' },
    { definitionId: ARTORIAC_CARD, instanceId: 'card2', zone: 'attack_area', visibility: { scope: 'public' }, ownerPlayerId: 'p1', controllerPlayerId: 'p1' },
  ];
  initializeAbilityRuntime(s, compileExecutableCardPack(library));
  initializeActionTurns(s);
  for (const c of s.cards) s.abilityRuntime!.cardState[c.instanceId] = {
    active: true, faceDown: false, playedRound: s.round.roundNumber,
  };
  if (sealed) {
    const silence = room.dispatchPlayerAction('p2', {
      type: 'activate_ability', cardInstanceId: 'card1', abilityId: 'sc-sasaki-2.same-battlefield-silence',
    });
    expect(silence.ok).toBe(true);
  }
  s.round.activePhase = 'battle';
  s.round.prioritySeat = s.players.find(p => p.id === 'p1')!.seat;
  return { room, s };
}

function sharedWinResult(s: ReturnType<typeof sasakiBoundary>['s']) {
  const round = s.round.roundNumber;
  const resultId = `battle-phase:${round}:battle:shinto:1:result`;
  processAbilityEvent(s, {
    id: resultId, resultId, type: 'after_battle_result_determined',
    battlePhaseResolutionId: `battle-phase:${round}`, battleId: `battle-phase:${round}:battle:shinto:1`,
    battlefieldId: 'shinto', battleParticipantIds: ['p1', 'p2'],
    battleResult: { winners: ['p1', 'p2'], loserIds: [] },
  });
}

describe('phase declaration / automatic settlement boundaries', () => {
  it('blocks an undeclared declaration under Second Blade with no marker and no settlement', () => {
    const { room, s } = sasakiBoundary(true);
    const declaration = room.getPlayerView('p1').legalActions.find(a =>
      a.type === 'activate_ability' && a.cardInstanceId === 'card0' && a.abilityId === ABILITY);
    expect(declaration).toBeUndefined();
    const before = structuredClone(s);
    expect(room.dispatchPlayerAction('p1', {
      type: 'activate_ability', cardInstanceId: 'card0', abilityId: ABILITY,
    }).ok).toBe(false);
    expect(s).toEqual(before);
    expect(s.abilityRuntime!.usedAbilities[`card0:${ABILITY}`]).toBeUndefined();
    sharedWinResult(s);
    expect(s.players.find(p => p.id === 'p1')!.vp).toBe(0);
  });

  it('still automatically settles an already declared ability after Second Blade seals the phase', () => {
    const { room, s } = sasakiBoundary(false);
    const declaration = room.getPlayerView('p1').legalActions.find(a =>
      a.type === 'activate_ability' && a.cardInstanceId === 'card0' && a.abilityId === ABILITY);
    expect(declaration).toBeDefined();
    expect(room.dispatchPlayerAction('p1', declaration!).ok).toBe(true);
    expect(s.abilityRuntime!.usedAbilities[`card0:${ABILITY}`]).toBe(1);
    const sealed = sasakiBoundary(true).s;
    s.abilityRuntime!.ongoingEffects = structuredClone(sealed.abilityRuntime!.ongoingEffects);
    expect(room.getPlayerView('p1').legalActions.find(a =>
      a.type === 'activate_ability' && a.cardInstanceId === 'card2' && a.abilityId === ABILITY)).toBeUndefined();
    expect(room.dispatchPlayerAction('p1', {
      type: 'activate_ability', cardInstanceId: 'card2', abilityId: ABILITY,
    }).ok).toBe(false);
    const before = s.players.find(p => p.id === 'p1')!.vp;
    sharedWinResult(s);
    expect(s.players.find(p => p.id === 'p1')!.vp).toBe(before + 2);
    expect(s.abilityRuntime!.events).toContainEqual(expect.objectContaining({
      type: 'victory_points_adjusted', sourceCardId: 'card0', abilityId: `${ABILITY}.settle`, delta: 2,
    }));
  });
});

describe('old save stale responseWindow recovery', () => {
  it('restores old snapshots without touching legal event or optional windows and keeps phase routing available', () => {
    const auth = { persistenceSecret: 'stale-phase-route', persistenceScope: 'stale-phase-route' };
    const session = createPostOpeningSession({
      seed: 20260907, humanPlayerIds: humans, preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters], startingServantIds: [...referenceSevenServants], ...auth,
    });
    const s = session.state;
    const staleSource = 'stale-artoriac-destiny';
    const activeSource = 'live-artoriac-destiny';
    const chironSource = 'stale-chiron-exchange';
    const optionalSource = 'legal-volumen-response';
    s.cards.push(
      { instanceId: staleSource, definitionId: ARTORIAC_CARD, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
        zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: activeSource, definitionId: ARTORIAC_CARD, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
        zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: chironSource, definitionId: 'servant.chiron.skill.sc-chiron-2', ownerPlayerId: 'p1',
        controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: optionalSource, definitionId: 'master.kayneth.deck.volumen-hydrargyrum', ownerPlayerId: 'p1',
        controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    );
    s.abilityRuntime!.cardState[staleSource] = { active: false, faceDown: false, playedRound: s.round.roundNumber };
    s.abilityRuntime!.cardState[activeSource] = { active: true, faceDown: false, playedRound: s.round.roundNumber };
    s.abilityRuntime!.cardState[chironSource] = { active: false, faceDown: false, playedRound: s.round.roundNumber };
    s.round.activePhase = 'battle';
    s.round.prioritySeat = s.players.find(p => p.id === 'p1')!.seat;
    const event = {
      id: 'legacy-phase-route-result', type: 'after_controller_wins_battle', playerId: 'p1',
      resultId: 'legacy-phase-route-result', battlePhaseResolutionId: `battle-phase:${s.round.roundNumber}`,
      battleId: `battle-phase:${s.round.roundNumber}:battle:shinto:1`, battlefieldId: 'shinto',
      battleParticipantIds: ['p1', 'p2'], battleResult: { winners: ['p1', 'p2'], loserIds: [] },
    };
    s.abilityRuntime!.responseWindows.push(
      { id: 'legacy-declaration-window', kind: 'response', opens: 'after_controller_wins_battle', controllerId: 'p1',
        choices: [{ cardInstanceId: staleSource, abilityId: ABILITY, controllerId: 'p1' }],
        event, passBehavior: 'decline_this_window', order: 'turn_order' },
      { id: 'legacy-settlement-window', kind: 'response', opens: 'after_controller_wins_battle', controllerId: 'p1',
        choices: [{ cardInstanceId: staleSource, abilityId: `${ABILITY}.settle`, controllerId: 'p1' }],
        event, passBehavior: 'decline_this_window', order: 'turn_order' },
      { id: 'legacy-chiron-window', kind: 'response', opens: 'after_battle_result_determined', controllerId: 'p1',
        choices: [{ cardInstanceId: chironSource, abilityId: 'sc-chiron-2.exchange.strength', controllerId: 'p1' }],
        event, passBehavior: 'decline_this_window', order: 'turn_order' },
      { id: 'legal-optional-window', kind: 'response', opens: 'controller_combat_action_window', controllerId: 'p1',
        choices: [{ cardInstanceId: optionalSource, abilityId: 'volumen.extra-play', controllerId: 'p1' }],
        event, passBehavior: 'decline_this_window', order: 'turn_order' },
    );
    const restored = restoreMatchSession(session.serializeSession(), auth);
    const windows = restored.state.abilityRuntime!.responseWindows;
    expect(windows.some(w => w.id === 'legacy-declaration-window')).toBe(false);
    expect(windows.some(w => w.id === 'legacy-settlement-window')).toBe(false);
    expect(windows.some(w => w.id === 'legacy-chiron-window')).toBe(false);
    expect(windows.some(w => w.id === 'legal-optional-window')).toBe(true);
    expect(windows.flatMap(w => w.choices).some(c => c.abilityId === 'sc-chiron-2.exchange.strength')).toBe(false);
    restored.state.abilityRuntime!.responseWindows = restored.state.abilityRuntime!.responseWindows
      .filter(w => w.id !== 'legal-optional-window');
    const declaration = restored.getPlayerView('p1').legalActions.find(a =>
      a.type === 'activate_ability' && a.cardInstanceId === activeSource && a.abilityId === ABILITY);
    expect(declaration, JSON.stringify(restored.getPlayerView('p1').legalActions)).toBeDefined();
    expect(restored.dispatchPlayerAction('p1', declaration!).ok).toBe(true);
    expect(restored.state.abilityRuntime!.usedAbilities[`${activeSource}:${ABILITY}`]).toBe(restored.state.round.roundNumber);
  });

  it('keeps misattributed migrated windows for original validation instead of cleaning by ability ID alone', () => {
    const auth = { persistenceSecret: 'misattributed-window-restore', persistenceScope: 'misattributed-window-restore' };
    const session = createPostOpeningSession({
      seed: 20260907, humanPlayerIds: humans, preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters], startingServantIds: [...referenceSevenServants], ...auth,
    });
    const s = session.state;
    const wrongSource = 'wrong-source-for-migrated-window';
    s.cards.push({
      instanceId: wrongSource, definitionId: 'servant.sasaki.skill.sc-sasaki-2', ownerPlayerId: 'p1',
      controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
    });
    s.round.activePhase = 'battle';
    s.round.prioritySeat = s.players.find(p => p.id === 'p1')!.seat;
    const event = {
      id: 'misattributed-window-result', type: 'after_controller_wins_battle', playerId: 'p1',
      resultId: 'misattributed-window-result', battlePhaseResolutionId: `battle-phase:${s.round.roundNumber}`,
      battleId: `battle-phase:${s.round.roundNumber}:battle:shinto:1`, battlefieldId: 'shinto',
      battleParticipantIds: ['p1', 'p2'], battleResult: { winners: ['p1', 'p2'], loserIds: [] },
    };
    s.abilityRuntime!.responseWindows.push(
      { id: 'misattributed-retired-window', kind: 'response', opens: 'after_battle_result_determined', controllerId: 'p1',
        choices: [{ cardInstanceId: wrongSource, abilityId: 'sc-chiron-2.exchange.strength', controllerId: 'p1' }],
        event, passBehavior: 'decline_this_window', order: 'turn_order' },
      { id: 'misattributed-migrated-window', kind: 'response', opens: 'after_controller_wins_battle', controllerId: 'p1',
        choices: [{ cardInstanceId: wrongSource, abilityId: ABILITY, controllerId: 'p1' }],
        event, passBehavior: 'decline_this_window', order: 'turn_order' },
    );
    const restored = restoreMatchSession(session.serializeSession(), auth);
    const windows = restored.state.abilityRuntime!.responseWindows;
    expect(windows.find(w => w.id === 'misattributed-retired-window')?.choices).toEqual([
      expect.objectContaining({ cardInstanceId: wrongSource, abilityId: 'sc-chiron-2.exchange.strength' }),
    ]);
    expect(windows.find(w => w.id === 'misattributed-migrated-window')?.choices).toEqual([
      expect.objectContaining({ cardInstanceId: wrongSource, abilityId: ABILITY }),
    ]);
    expect(() => restored.dispatchPlayerAction('p1', {
      type: 'resolve_response', windowId: 'misattributed-retired-window',
      cardInstanceId: wrongSource, abilityId: 'sc-chiron-2.exchange.strength',
    })).toThrow('Ability is not available');
    expect(() => restored.dispatchPlayerAction('p1', {
      type: 'resolve_response', windowId: 'misattributed-migrated-window',
      cardInstanceId: wrongSource, abilityId: ABILITY,
    })).toThrow('Ability is not available');
  });

  it('restores an old snapshot and drops stale response windows for migrated declarations', () => {
    const auth = { persistenceSecret: 'stale-window-restore', persistenceScope: 'stale-window-restore' };
    const session = createPostOpeningSession({
      seed: 20260907, humanPlayerIds: humans, preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters], startingServantIds: [...referenceSevenServants], ...auth,
    });
    const s = session.state;
    const sourceId = 'stale-artoriac-destiny';
    s.cards.push({
      instanceId: sourceId, definitionId: ARTORIAC_CARD, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
    });
    s.abilityRuntime!.cardState[sourceId] = { active: false, faceDown: false, playedRound: s.round.roundNumber };
    s.round.activePhase = 'battle';
    s.round.prioritySeat = s.players.find(p => p.id === 'p1')!.seat;
    const event = {
      id: 'legacy-window-result', type: 'after_controller_wins_battle', playerId: 'p1', resultId: 'legacy-window-result',
      battlePhaseResolutionId: `battle-phase:${s.round.roundNumber}`,
      battleId: `battle-phase:${s.round.roundNumber}:battle:shinto:1`, battlefieldId: 'shinto',
      battleParticipantIds: ['p1', 'p2'], battleResult: { winners: ['p1', 'p2'], loserIds: [] },
    };
    s.abilityRuntime!.responseWindows.push({
      id: 'legacy-window', kind: 'response', opens: 'after_controller_wins_battle', controllerId: 'p1',
      choices: [{ cardInstanceId: sourceId, abilityId: ABILITY, controllerId: 'p1' }],
      event, passBehavior: 'decline_this_window', order: 'turn_order',
    });
    const snapshot = session.serializeSession();
    const restored = restoreMatchSession(snapshot, auth);
    expect(restored.state.abilityRuntime!.responseWindows.some(w => w.id === 'legacy-window')).toBe(false);
    expect(restored.state.abilityRuntime!.responseWindows.some(w => w.choices.some(c => c.abilityId === ABILITY))).toBe(false);
    expect(restored.getPlayerView('p1').responseWindow).toBeUndefined();
    expect(restored.state.players.find(p => p.id === 'p1')!.vp).toBe(s.players.find(p => p.id === 'p1')!.vp);
  });
});
