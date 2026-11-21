import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadAuthoringJson } from '../../src/ability/loader';

const archive = readFileSync(new URL('../fixtures/b62-stheno-s3.json', import.meta.url), 'utf8');

describe('Stheno B62 Divine Core', () => {
  it('loads the historical exact S3 contract against the cumulative A baseline', () => {
    const loaded = loadAuthoringJson(archive);
    expect(loaded.report).toEqual([]);
    const ability = loaded.cards['servant.stheno.skill.sc-stheno-3']!.abilities[0]!;
    expect(ability.id).toBe('sc-stheno-3.goddess-conceit');
    expect(ability.execution.mode).toBe('automatic');
  });
});
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { isBattleCloseDrawPlayServerAuthorityConsistent } from '../../src/ability/battle-close-draw-play-authority';
import { stepGameLoop } from '../../src/core/game-loop';
import { initializeAbilityRuntime, projectAbilityState } from '../../src/ability/interpreter';
import type { AbilityCommand, AuthoringAbility, AuthoringCard } from '../../src/ability/types';
import type { CardInstance } from '../../src/schema/card';

const SOURCE = 'servant.stheno.skill.sc-stheno-3';
const ABILITY = 'sc-stheno-3.goddess-conceit';
const RESPONSE = 'fixture.drawn.response';
const SECRET = 'stheno-fixture-secret';

it.each([
  { moves: false, recycle: false, returnsCard: false },
  { moves: true, recycle: false, returnsCard: false },
  { moves: false, recycle: true, returnsCard: false },
  { moves: false, recycle: false, returnsCard: true },
])('continues to the next seat (move: $moves, recycle: $recycle, return: $returnsCard)', ({ moves, recycle, returnsCard }) => {
  const pack = loadAuthoringJson(archive);
  const suzukaId = 'servant.suzuka.skill.sc-suzuka-1';
  if (recycle) {
    const providerPack = loadAuthoringJson(readFileSync(new URL('../fixtures/b16-suzuka-historical-roster.json', import.meta.url), 'utf8'));
    expect(providerPack.report).toEqual([]);
    pack.cards[suzukaId] = providerPack.cards[suzukaId]!;
  }
  const response: AuthoringAbility = {
    id: RESPONSE, kind: 'optional_trigger', printedClause: RESPONSE,
    activation: { trigger: 'on_card_played', requiresSourceState: 'active' },
    conditions: [], targets: [{ id: 'choice', type: 'choice', options: [{ id: 'continue' }], count: { min: 1, max: 1 } }],
    effects: [{ type: 'adjust_mana', amount: 1 }, ...(moves ? [{ type: 'move_player', to: 'recon' }] : []), ...(returnsCard ? [{ type: 'move_card', target: 'source_card', to: { zone: 'hand' } }] : [])], cost: [], ruleModifiers: [], creates: [], lifecycle: {},
    responseWindow: { opens: 'on_card_played', order: 'turn_order', passBehavior: 'decline_this_window' },
    limit: {}, visibility: {}, execution: { mode: 'automatic', allowedOperations: [] },
  };
  function definition(id: string, cost: number, attribute = '力量', abilities: AuthoringAbility[] = []) {
    return {
      id, name: id, cardType: 'basic_attack', cardFace: { typeLabel: '攻击', attributes: [attribute], cost, basePower: 2 },
      playTiming: { phase: 'action', window: 'controller_play_card_window' }, playRequirements: [], abilities, mode: 'automatic',
    } as AuthoringCard;
  }
  Object.assign(pack.cards, { luck: definition('luck', 0, '幸运'), attack: definition('attack', 2),
    drawn: definition('drawn', 1, '力量', [response]), other: definition('other', 1) });
  const state = createSeededGameState({ activeSeats: [1, 2, 3, 4] });
  state.cards = [];
  state.round.activePhase = 'battle';
  state.round.prioritySeat = 1;
  state.players.forEach((p, i) => { p.locationId = i < 3 ? 'miyama_town' : 'recon'; p.mana = i ? 0 : 8; });
  initializeAbilityRuntime(state, pack, { seed: 475 });
  function add(definitionId: string, owner: string, zone: CardInstance['zone'], active = false) {
    const instanceId = `${definitionId}:${owner}:${state.cards.length}`;
    state.cards.push({ instanceId, definitionId, ownerPlayerId: owner, controllerPlayerId: owner, zone,
      visibility: active ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: owner } });
    state.abilityRuntime!.cardState[instanceId] = { active, faceDown: false, playedRound: state.round.roundNumber };
    return instanceId;
  }
  const source = add(SOURCE, 'p1', 'field', true);
  const luck = add('luck', 'p1', 'hand');
  const attack = add('attack', 'p2', 'attack_area', true);
  const otherAttack = add('attack', 'p3', 'attack_area', true);
  const drawn = add('drawn', 'p2', recycle ? 'discard' : 'deck');
  const kept = recycle ? add('other', 'p2', 'discard') : undefined;
  const oldHand = add('other', 'p2', 'hand');
  if (recycle) add(suzukaId, 'p2', 'skill');
  const otherDrawn = add('other', 'p3', 'deck');
  const restoreOptions = { restorePackKind: 'trusted_authoring_fixture', persistenceSecret: SECRET } as const;
  let session = new MatchSession({ ...restoreOptions, humanPlayerId: 'p1', humanPlayerIds: ['p1','p2','p3','p4'] }, false);
  session.state = state;
  session.logs = [];
  session.replay = [];
  session.replaySnapshots = [];
  session.battleHistory = [];
  const runtime = () => session.state.abilityRuntime!;
  function act(player: string, command: AbilityCommand) {
    const result = session.dispatchPlayerAction(player, command);
    expect(result.rejection).toBeUndefined();
    expect(result.ok).toBe(true);
  }
  function choose(player: string, ids: string[]) {
    act(player, { type: 'choose_target', decisionId: runtime().pendingDecision!.id, selectedIds: ids });
  }
  const roundTrip = () => { session = restoreMatchSession(session.serializeSession(), restoreOptions); };
  act('p1', { type: 'activate_ability', cardInstanceId: source, abilityId: ABILITY });
  expect(session.state.cards.find(c => c.instanceId === luck)?.zone).toBe('discard');
  choose('p1', [attack]);
  if (kept) {
    const keepDecision = runtime().pendingDecision;
    expect(keepDecision?.interaction).toMatchObject({ kind: 'automatic_recycle_keep_v1', controllerId: 'p2' });
    expect(projectAbilityState(session.state, 'p1').pendingDecision).toBeUndefined();
    expect(session.state.players[1]?.mana).toBe(2);
    roundTrip();
    choose('p2', [kept]);
    const duplicate = session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: keepDecision!.id, selectedIds: [kept] });
    expect(duplicate.ok).toBe(false);
    expect(session.state.cards.find(c => c.instanceId === kept)?.zone).toBe('discard');
    expect(session.state.cards.find(c => c.instanceId === oldHand)?.zone).toBe('hand');
    expect(runtime().structuredPlayerFlagsByPlayer?.p2?.['servant.suzuka:wisdom']).toBe(1);
  }
  choose('p1', [otherAttack]);
  roundTrip();
  expect(runtime().pendingDecision?.controllerId).toBe('p2');
  expect(runtime().pendingDecision?.candidates).toEqual([drawn]);
  expect(projectAbilityState(session.state, 'p3').pendingDecision).toBeUndefined();
  expect(projectAbilityState(session.state, 'p2').pendingDecision?.candidates).toEqual([drawn]);
  const firstDecision = runtime().pendingDecision!.id;
  const duplicate = () => session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: firstDecision, selectedIds: [drawn] });
  const invalid = session.dispatchPlayerAction('p3', { type: 'choose_target', decisionId: firstDecision, selectedIds: [drawn] });
  expect(invalid.ok).toBe(false);
  choose('p2', [drawn]);
  expect(duplicate().ok).toBe(false);
  const window = runtime().responseWindows[0]!;
  expect(window).toBeDefined();
  roundTrip();
  act('p2', { type: 'resolve_response', windowId: window.id, cardInstanceId: drawn, abilityId: RESPONSE });
  expect(runtime().pendingDecision?.candidates).toEqual(['continue']);
  roundTrip();
  choose('p2', ['continue']);
  expect(session.state.players[1]?.locationId).toBe(moves ? 'recon' : 'miyama_town');
  if (returnsCard) {
    expect(session.state.cards.find(card => card.instanceId === drawn)?.zone).toBe('hand');
    expect(runtime().cardState[drawn]?.actionAbilityAllowedInCombatRound).toBeUndefined();
  }
  roundTrip();
  expect(runtime().pendingDecision?.controllerId).toBe('p3');
  expect(runtime().pendingDecision?.candidates).toEqual([otherDrawn]);
  choose('p3', []);
  expect(session.state.players[1]?.mana).toBe(2);
  expect(session.state.players[2]?.mana).toBe(2);
  expect(runtime().pendingBattleCloseDrawPlayTransaction).toBeUndefined();
  roundTrip();
  session.state = stepGameLoop(session.state).nextState;
  expect(session.state.round.activePhase).toBe('cleanup');
  expect(isBattleCloseDrawPlayServerAuthorityConsistent(session.state)).toBe(true);
  const roundEnd = stepGameLoop(session.state).nextState;
  expect(roundEnd.round.activePhase).toBe('round_end');
  expect(isBattleCloseDrawPlayServerAuthorityConsistent(roundEnd)).toBe(true);
  const nextRound = stepGameLoop(roundEnd, { eventDraws: [] }).nextState;
  expect(nextRound.round.activePhase).toBe('round_start');
  expect(nextRound.abilityRuntime?.cardState[drawn]?.actionAbilityAllowedInCombatRound).toBeUndefined();
  expect(nextRound.abilityRuntime?.battleCloseDrawImmediatePlayHistory ?? []).toEqual([]);
  expect(isBattleCloseDrawPlayServerAuthorityConsistent(nextRound)).toBe(true);
});




