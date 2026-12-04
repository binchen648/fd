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
    id: ordinaryDefinition, name: 'Ordinary companion attack', cardType: 'basic_attack', printedText: '',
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
  state.modeState = { actionTurns: { version: 1, round: state.round.roundNumber, byPlayer: { p1: { movement: 'skipped', regularPlay: 'pending' } } } };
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

  it('does not install a terminal flag or spend anything after a zero-Seal rejection', () => {
    const state = prepare(0);
    const before = structuredClone(state);
    expect(dispatchAbilityCommand(state, 'p1', stage(sunInstance)).ok).toBe(false);
    expect(state).toEqual(before);
    expect(state.abilityRuntime!.cardState[sunInstance]?.removeAtRoundEnd).toBeUndefined();
  });
});
