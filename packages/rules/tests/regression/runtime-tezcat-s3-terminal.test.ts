import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { advanceAbilityPhase, dispatchAbilityCommand, initializeAbilityRuntime, loadAuthoringJson } from '../../src/index';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { createSeededGameState } from '../../src/tools/seeded-state';

const servantId = 'servant.tezcat';
const sunId = servantId + '.skill.sc-tezcat-3';
const sealAbilityId = 'sc-tezcat-3.seal-play-cost';
const sunInstance = 'first-sun';
const companion = 'ordinary-attack';
const ordinaryDefinition = 'fixture.first-sun.companion';
const fixture = readFileSync(new URL('../fixtures/b33-tezcat.json', import.meta.url), 'utf8');
const stage = (cardInstanceId: string) => ({ type: 'stage_attack_card', cardInstanceId, faceDown: false } as const);

function prepare(commandSpells: number, renameSealAbility = false) {
  const archive = JSON.parse(fixture);
  const print = archive.cards.find((card: { id: string }) => card.id === sunId)!;
  if (renameSealAbility) {
    print.abilities.find((ability: { id: string }) => ability.id === sealAbilityId).id = 'fixture.renamed-seal-cost';
  }
  const pack = loadAuthoringJson({ ...archive, cards: [print] });
  expect(pack.report).toEqual([]);
  pack.cards[ordinaryDefinition] = {
    id: ordinaryDefinition, name: 'Ordinary companion attack', cardType: 'basic_attack',
    cardFace: { attributes: ['力量'], cost: 2, basePower: 2 },
    playTiming: { phase: 'action', window: 'controller_play_card_window' },
    playRequirements: [], abilities: [], mode: 'automatic',
  };
  const state = createSeededGameState({ activeSeats: [1, 2, 3] });
  Object.assign(state.players[0]!, { servantCardId: servantId, mana: 12, commandSpells, locationId: 'miyama_town' });
  state.round.activePhase = 'action';
  state.round.prioritySeat = 1;
  state.cards = [
    { instanceId: sunInstance, definitionId: sunId, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: companion, definitionId: ordinaryDefinition, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
  ];
  initializeAbilityRuntime(state, pack);
  Object.assign(state, {modeState:{actionTurns:{version:1,round:state.round.roundNumber,byPlayer:{p1:{movement:'skipped',regularPlay:'pending'}}}}});
  return state;
}

describe('First Sun per-game terminal disposition', () => {
  it.each([false, true])('only the exact committed one-Seal use is publicly removed at round end (near-match=%s)', nearMatch => {
    const state = prepare(2, nearMatch);
    expect(dispatchAbilityCommand(state, 'p1', stage(sunInstance)).ok).toBe(true);
    expect(dispatchAbilityCommand(state, 'p1', stage(companion)).ok).toBe(true);
    expect(state.players[0]).toMatchObject({ mana: 12, commandSpells: 2 });
    expect(state.abilityRuntime!.cardState[sunInstance]?.removeAtRoundEnd).toBeUndefined();
    expect(dispatchAbilityCommand(state, 'p1', { type: 'confirm_staged_attack' }).ok).toBe(true);
    expect(state.players[0]).toMatchObject({ mana: 5, commandSpells: 1 });
    expect(state.abilityRuntime!.cardState[sunInstance]?.removeAtRoundEnd).toBe(nearMatch ? undefined : true);
    expect(state.abilityRuntime!.cardState[companion]?.removeAtRoundEnd).toBeUndefined();

    const room = createMatchSession({ seed: 7, humanPlayerId: 'p1', restorePackKind: 'trusted_authoring_fixture' });
    room.state = state;
    room.logs = [];
    room.replay = [];
    room.replaySnapshots = [];
    room.battleHistory = [];
    const restored = restoreMatchSession(room.serializeSession(), { restorePackKind: 'trusted_authoring_fixture' });
    expect(restored.state.abilityRuntime!.cardState[sunInstance]?.removeAtRoundEnd).toBe(nearMatch ? undefined : true);
    advanceAbilityPhase(restored.state, 'cleanup', restored.state.round.roundNumber);
    expect(restored.runUntilHumanInputOrRoundEnd()).toBe('round_end');
    expect(restored.state.cards.find(card => card.instanceId === sunInstance)).toMatchObject({
      zone: nearMatch ? 'skill' : 'removed_from_game', visibility: { scope: 'public' },
    });
    expect(restored.state.cards.find(card => card.instanceId === companion)?.zone).toBe('discard');
    expect(restored.state.abilityRuntime!.cardState[sunInstance]?.removeAtRoundEnd).toBeUndefined();
    expect(restored.state.abilityRuntime!.abilityUsage['play:' + sunInstance + ':' +
      (nearMatch ? 'fixture.renamed-seal-cost' : sealAbilityId)]).toBe(1);
  });

  it('returns the spent First Sun to skill when native Astolfo closes it, then removes it only at round end, through signed restore', () => {
    const state = prepare(2);
    const session = createMatchSession({
      seed: 7, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2', 'p3'], restorePackKind: 'trusted_authoring_fixture',
    });
    const astolfoDef = 'servant.astolfo.skill.sc-astolfo-1';
    const astolfoSource = 'fixture.astolfo-native-source';
    const nativeAstolfo = session.state.abilityRuntime!.pack.cards[astolfoDef]!;
    expect(nativeAstolfo?.abilities.some(a => a.id === 'panic-flute-close-to-one')).toBe(true);
    state.abilityRuntime!.pack.cards[astolfoDef] = nativeAstolfo;
    state.players[1]!.locationId = 'miyama_town';
    state.players[1]!.servantCardId = 'servant.astolfo';
    state.servantOwnership = { [servantId]: 'p1', 'servant.astolfo': 'p2' };
    state.cards.push({ instanceId: astolfoSource, definitionId: astolfoDef, ownerPlayerId: 'p2',
      controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' } });
    state.abilityRuntime!.cardState[astolfoSource] = { active: true, faceDown: false, playedRound: 1 };
    session.state = state;
    session.logs = [];
    session.replay = [];
    session.replaySnapshots = [];
    session.battleHistory = [];
    expect(session.dispatchPlayerAction('p1', stage(sunInstance)).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', stage(companion)).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' }).ok).toBe(true);
    advanceAbilityPhase(session.state, 'battle');
    session.state.round.prioritySeat = 2;
    expect(session.dispatchPlayerAction('p2', { type: 'activate_ability', cardInstanceId: astolfoSource,
      abilityId: 'panic-flute-close-to-one' }).ok).toBe(true);
    const choose = session.getPlayerView('p1').pendingDecision!;
    expect(choose.candidates).toContain(sunInstance);
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: choose.id, selectedIds: [companion] }).ok).toBe(true);
    const assertClosed = (current: typeof session) => {
      expect(current.state.cards.find(c => c.instanceId === sunInstance)).toMatchObject({zone:'skill',controllerPlayerId:'p1'});
      expect(current.state.abilityRuntime!.cardState[sunInstance]).toMatchObject({
        active:false,faceDown:false,playedRound:1,removeAtRoundEnd:true,
      });
      expect(current.state.abilityRuntime!.abilityUsage['play:' + sunInstance + ':' + sealAbilityId]).toBe(1);
      expect(current.state.cards.find(c => c.instanceId === companion)?.zone).toBe('attack_area');
    };
    assertClosed(session);
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    assertClosed(restored);
    expect(restored.passPriority('p2').ok).toBe(true);
    expect(restored.passPriority('p3').ok).toBe(true);
    expect(restored.runUntilHumanInputOrRoundEnd()).toBe('round_end');
    expect(restored.state.cards.find(c => c.instanceId === sunInstance)).toMatchObject({
      zone: 'removed_from_game', controllerPlayerId: 'p1', visibility: {scope:'public'},
    });
    expect(restored.state.cards.find(c => c.instanceId === companion)?.zone).toBe('discard');
    expect(restored.state.abilityRuntime!.cardState[sunInstance]?.removeAtRoundEnd).toBeUndefined();
    expect(restored.state.players[0]).toMatchObject({commandSpells:1});
    expect(restored.state.abilityRuntime!.abilityUsage['play:' + sunInstance + ':' + sealAbilityId]).toBe(1);
    const serialized = JSON.parse(JSON.stringify(restored.serializeSession()));
    const rejoined = restoreMatchSession(serialized, { restorePackKind: 'trusted_authoring_fixture' });
    expect(rejoined.state.cards.find(c => c.instanceId === sunInstance)?.zone).toBe('removed_from_game');
    expect(rejoined.logs.filter(l => l.type === 'spent_skill_removed_at_round_end' &&
      l.payload?.cardInstanceId === sunInstance)).toHaveLength(1);
  });

  it('does not install a terminal flag or spend anything after a zero-Seal rejection', () => {
    const state = prepare(0);
    const before = structuredClone(state);
    expect(dispatchAbilityCommand(state, 'p1', stage(sunInstance)).ok).toBe(false);
    expect(state).toEqual(before);
    expect(state.abilityRuntime!.cardState[sunInstance]?.removeAtRoundEnd).toBeUndefined();
  });
});
