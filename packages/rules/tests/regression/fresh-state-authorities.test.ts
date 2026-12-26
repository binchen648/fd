import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  cloneGameStateSharingPack, dispatchAbilityCommand, initializeAbilityRuntime,
} from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import { createMatchSession } from '../../src/match-session';
import { copyFreshStateAuthorities } from '../../src/ability/fresh-state-authorities';
import { exportDoBattleCloseDrawPlayFacts } from '../../src/ability/battle-close-draw-play-authority';
import { exportDoBattlefieldAttackOfferFacts } from '../../src/ability/battlefield-attack-offer-authority';
import { exportDoCloseToOneFacts } from '../../src/ability/opponent-close-to-one-authority';
import type { AbilityCommand, AbilityDefinitionPack } from '../../src/ability/types';
import type { GameState, CardInstance } from '../../src/schema/game';
import { createSeededGameState } from '../../src/tools/seeded-state';

const production = () => createMatchSession({ seed: 475 }).state.abilityRuntime!.pack;
const facts = (s: GameState) => [
  exportDoCloseToOneFacts(s), exportDoBattlefieldAttackOfferFacts(s), exportDoBattleCloseDrawPlayFacts(s),
];

function setup(pack: AbilityDefinitionPack, servant: string, phase: 'action' | 'battle'): GameState {
  const s = createSeededGameState({ activeSeats: [1, 2, 3] });
  s.cards = [];
  s.round.activePhase = phase;
  s.round.prioritySeat = s.round.startingSeat = 1;
  s.players[0]!.servantCardId = servant;
  s.players.forEach((p) => { p.locationId = 'miyama_town'; p.mana = 8; });
  initializeAbilityRuntime(s, pack, { seed: 475 });
  return s;
}

function put(s: GameState, id: string, definitionId: string, playerId: string, zone: CardInstance['zone']) {
  const active = zone === 'attack_area' || zone === 'field';
  expect(s.abilityRuntime!.pack.cards[definitionId]).toBeDefined();
  s.cards.push({ instanceId: id, definitionId, zone, ownerPlayerId: playerId,
    controllerPlayerId: playerId, visibility: active ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: playerId } });
  s.abilityRuntime!.cardState[id] = { active, faceDown: false, playedRound: s.round.roundNumber, revealedByFaceUpPlay: active };
}

function command(s: GameState, playerId: string, cmd: AbilityCommand): void {
  const result = dispatchAbilityCommand(s, playerId, cmd);
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
}

function activate(s: GameState, abilityId: string) {
  command(s, 'p1', { type: 'activate_ability', cardInstanceId: 'source', abilityId });
}

function choose(s: GameState, playerId: string, selectedIds: string[]) {
  const d = s.abilityRuntime!.pendingDecision!;
  expect(d?.controllerId).toBe(playerId);
  command(s, playerId, { type: 'choose_target', decisionId: d.id, selectedIds });
}

function checkBranch(s: GameState, kind: number, settle: (copy: GameState) => void) {
  const before = facts(s);
  expect(before[kind]).toBeDefined();
  const copy = cloneGameStateSharingPack(s);
  copyFreshStateAuthorities(s, copy);
  expect(facts(copy)).toEqual(before);
  // Preserve a second copy of the live authority before either branch consumes it.
  const clearTarget = cloneGameStateSharingPack(s);
  copyFreshStateAuthorities(s, clearTarget);
  expect(facts(clearTarget)).toEqual(before);
  const beforeState = structuredClone(s);
  settle(copy);
  expect(facts(copy)).not.toEqual(before);
  expect(facts(s)).toEqual(before);
  expect(s).toEqual(beforeState);
  // Contract of the three original writes: absence in the source clears the
  // destination's previous authority. Reinitialize the isolated test container
  // from a fresh source; never do this to a resolved live game.
  const empty = createSeededGameState({ activeSeats: [1, 2, 3] });
  clearTarget.abilityRuntime = undefined;
  copyFreshStateAuthorities(empty, clearTarget);
  expect(facts(clearTarget)).toEqual([undefined, undefined, undefined]);
  expect(facts(s)).toEqual(before);
}

describe('fresh transaction authority handoff', () => {
  it('retains an actual production flute opponent choice in the clone only', () => {
    const s = setup(production(), 'servant.astolfo', 'battle');
    put(s, 'source', 'servant.astolfo.skill.sc-astolfo-1', 'p1', 'attack_area');
    put(s, 'p2-a', 'basic.strength.3', 'p2', 'attack_area');
    put(s, 'p2-b', 'basic.agility.3', 'p2', 'attack_area');
    activate(s, 'panic-flute-close-to-one');
    checkBranch(s, 0, (copy) => {
      choose(copy, 'p2', ['p2-a']);
      expect(exportDoCloseToOneFacts(copy)).toBeUndefined();
    });
  });

  it('retains the paid attack offer from the supported historical Tezcat contract in the clone only', () => {
    // Production Tezcat no longer carries this historical S2 action; the
    // still-supported frozen authoring contract has a dedicated replay suite.
    const loaded = loadAuthoringJson(readFileSync(new URL('../fixtures/b33-tezcat.json', import.meta.url), 'utf8'));
    expect(loaded.report).toEqual([]);
    loaded.cards['basic.strength.3'] = production().cards['basic.strength.3']!;
    const s = setup(loaded, 'servant.tezcat', 'action');
    put(s, 'source', 'servant.tezcat.skill.sc-tezcat-2', 'p1', 'attack_area');
    put(s, 'p1-basic', 'basic.strength.3', 'p1', 'hand');
    put(s, 'p2-basic', 'basic.strength.3', 'p2', 'hand');
    activate(s, 'sc-tezcat-2.battlefield-offer');
    checkBranch(s, 1, (copy) => {
      choose(copy, 'p1', []);
      expect(copy.abilityRuntime!.pendingDecision?.controllerId).toBe('p2');
    });
  });

  it('retains production Stheno close/draw receipts in the clone only', () => {
    const s = setup(production(), 'servant.stheno', 'battle');
    put(s, 'source', 'servant.stheno.skill.sc-stheno-3', 'p1', 'field');
    put(s, 'luck', 'basic.luck', 'p1', 'hand');
    put(s, 'p2-attack', 'basic.strength.5', 'p2', 'attack_area');
    put(s, 'p3-attack', 'basic.agility.5', 'p3', 'attack_area');
    put(s, 'p2-drawn', 'basic.strength.3', 'p2', 'deck');
    put(s, 'p3-drawn', 'basic.agility.3', 'p3', 'deck');
    activate(s, 'sc-stheno-3.goddess-conceit');
    choose(s, 'p1', ['p2-attack']);
    expect(exportDoBattleCloseDrawPlayFacts(s)?.draws.length).toBeGreaterThan(0);
    checkBranch(s, 2, (copy) => {
      choose(copy, 'p1', ['p3-attack']);
      expect(exportDoBattleCloseDrawPlayFacts(copy)?.draws.length).toBeGreaterThan(1);
    });
  });
});
