import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import { advanceAbilityPhase, calculateCardPower, initializeAbilityRuntime } from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import { hasTimedAttackRetention, KAYNETH_RETAIN_ATTACK } from '../../src/ability/timed-attack-retention';
import { createMatchSession } from '../../src/match-session';

const humanPlayerIds = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
const KAYNETH_ASCENSION = 'master.kayneth.skill.ascension';
const TREASURY = 'servant.kinggil.skill.sc-kinggil-2';
const REBELLION = 'servant.mordred.skill.sc-mordred-2';
const FOREST = 'servant.jaguarman.skill.sc-jaguarman-2';
const WFD = 'servant.edison.skill.sc-edison-3';

type Session = ReturnType<typeof createMatchSession>;
function publicAttack(session: Session, instanceId: string, definitionId: string, ownerPlayerId = 'p1') {
  const state = session.state;
  state.cards.push({ instanceId, definitionId, ownerPlayerId, controllerPlayerId: ownerPlayerId,
    zone: 'attack_area', visibility: { scope: 'public' } });
  state.abilityRuntime!.cardState[instanceId] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 100 };
}

function setupGrantedRetention(definitionId: string) {
  const session = createMatchSession({ seed: 72, humanPlayerIds, restorePackKind: 'trusted_authoring_fixture' });
  const state = session.state;
  const player = state.players[0]!;
  player.masterCardId = 'master.kayneth';
  player.locationId = 'miyama_town';
  player.mana = 20;
  state.cards = [];
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  state.round.activePhase = 'action';
  state.round.prioritySeat = player.seat;
  state.modeState = { ...state.modeState, closedLocations: [], cardPlayForbids: [],
    actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'pending' } } } };

  // This is the exact executable clause from the partial ascension archive; the
  // full Kayneth candidate is not admitted to the production pack in this test.
  const { verification: _archiveVerification, ...candidate } = JSON.parse(readFileSync(
    'data/authoring-candidates/master-legacy-ascensions/master.kayneth.ascension.card.json', 'utf8',
  ));
  const loaded = loadAuthoringJson({ schemaVersion: 'fd-card-authoring-v1', id: 'master.kayneth', cards: [candidate] });
  expect(loaded.report).toEqual([]);
  const pack = state.abilityRuntime!.pack;
  delete state.abilityRuntime;
  initializeAbilityRuntime(state, { ...pack, cards: { ...pack.cards,
    [KAYNETH_ASCENSION]: { ...loaded.cards[KAYNETH_ASCENSION]!, ownerId: 'master.kayneth' },
  } });
  publicAttack(session, 'target', definitionId);
  state.cards.push(
    { instanceId: 'material', definitionId: 'basic.magecraft.3', ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'provider', definitionId: KAYNETH_ASCENSION, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      zone: 'skill', visibility: { scope: 'public' } },
  );
  state.abilityRuntime!.cardState.provider = { active: false, faceDown: false, playedRound: 1, playedAtSequence: 90 };
  return session;
}

function send(session: Session, command: Parameters<Session['dispatchPlayerAction']>[1]) {
  const result = session.dispatchPlayerAction('p1', command);
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
}

describe('a retained physical attack survives expiry of its own temporary bonus', () => {
  it.each([
    { name: 'Treasury acquired attributes', definitionId: TREASURY, suffix: 'discard-attributes', basePower: 3, armedPower: 3 },
    { name: 'Treasury battle multiplier', definitionId: TREASURY, suffix: 'double-current-power', basePower: 3, armedPower: 6 },
    { name: 'Mordred mana-burst power', definitionId: REBELLION, suffix: 'mana-burst', basePower: 1, armedPower: 5 },
  ])('$name', ({ definitionId, suffix, basePower, armedPower }) => {
    const session = setupGrantedRetention(definitionId);
    const state = session.state;
    const physical = () => state.cards.find(card => card.instanceId === 'target')!;
    const attr = () => getEffectiveCardAttributes(state, 'target');
    const baseAttributes = attr();
    const power = () => calculateCardPower(state, 'target').value;
    expect(power()).toBe(basePower);
    if (suffix === 'double-current-power') {
      advanceAbilityPhase(state, 'battle', 1);
      state.round.prioritySeat = 1;
    }
    const abilityId = definitionId + '.' + suffix;
    send(session, { type: 'activate_ability', cardInstanceId: 'target', abilityId,
      ...(suffix === 'mana-burst' ? { variables: { X: 2 } } : {}) });
    expect(power()).toBe(armedPower);
    if (suffix === 'discard-attributes') expect(attr()).toHaveLength(baseAttributes.length + 1);
    expect(state.abilityRuntime!.ongoingEffects).toContainEqual(expect.objectContaining({
      sourceCardId: 'target', abilityId, expiresAtRound: 2, cleanup: 'expire_after_duration',
    }));

    advanceAbilityPhase(state, 'cleanup', 1);
    state.round.prioritySeat = 1;
    const window = state.abilityRuntime!.responseWindows.find(entry =>
      entry.choices.some(choice => choice.abilityId === KAYNETH_RETAIN_ATTACK));
    expect(window).toBeDefined();
    send(session, { type: 'resolve_response', windowId: window!.id, cardInstanceId: 'provider', abilityId: KAYNETH_RETAIN_ATTACK });
    const choice = state.abilityRuntime!.pendingDecision!;
    expect(choice.candidates).toContain('target');
    send(session, { type: 'choose_target', decisionId: choice.id, selectedIds: ['target'] });
    expect(session.runUntilHumanInputOrRoundEnd()).toBe('round_end');
    expect(physical().zone).toBe('attack_area');
    expect(hasTimedAttackRetention(state, physical())).toBe(true);

    advanceAbilityPhase(state, 'round_start', 2);
    expect(state.abilityRuntime!.ongoingEffects.some(effect => effect.sourceCardId === 'target' && effect.abilityId === abilityId)).toBe(false);
    expect(attr()).toEqual(baseAttributes);
    expect(power()).toBe(basePower);
    expect(physical()).toMatchObject({ zone: 'attack_area', visibility: { scope: 'public' } });
    expect(state.abilityRuntime!.cardState.target).toMatchObject({ active: true, faceDown: false, playedAtSequence: 100 });
    expect(hasTimedAttackRetention(state, physical())).toBe(true);
  });
});

describe('explicit battlefield source-card closure is independent of modifier expiry', () => {
  it.each([
    { name: 'Jaguarman alone', source: FOREST, rival: undefined, closes: false },
    { name: 'Jaguarman in opposed combat', source: FOREST, rival: 'basic.strength.3', closes: true },
    { name: 'Edison against a physical attack', source: WFD, rival: 'basic.strength.3', closes: false },
    { name: 'Edison against a magecraft attack', source: WFD, rival: 'basic.magecraft.3', closes: true },
  ])('$name', ({ source, rival, closes }) => {
    const session = createMatchSession({ seed: 72, humanPlayerIds });
    const state = session.state;
    // Create a deterministic terminal fixture, with no unrelated opening responses.
    delete state.modeState!.roundOpening;
    delete state.modeState!.matchReveal;
    state.eventPlacements = [];
    state.currentSituationModifiers = [];
    for (const player of state.players) {
      if (player.id === 'p1' || (rival && player.id === 'p2')) player.locationId = 'miyama_town';
      else delete player.locationId;
    }
    publicAttack(session, 'target', source);
    if (rival) publicAttack(session, 'rival', rival, 'p2');
    state.abilityRuntime!.responseWindows = [];
    state.abilityRuntime!.hostRequests = [];
    delete state.abilityRuntime!.pendingDecision;
    state.round.activePhase = 'battle';

    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(state.cards.find(card => card.instanceId === 'target')?.zone).toBe(closes ? 'skill' : 'attack_area');
    expect(state.abilityRuntime!.cardState.target!.active).toBe(!closes);
  });
});
