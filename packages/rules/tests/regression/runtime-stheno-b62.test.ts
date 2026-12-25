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
import { createMatchSession, MatchSession, restoreMatchSession } from '../../src/match-session';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { isBattleCloseDrawPlayServerAuthorityConsistent } from '../../src/ability/battle-close-draw-play-authority';
import { stepGameLoop } from '../../src/core/game-loop';
import { calculateCardPower, cardManaCost, getLegalActions, initializeAbilityRuntime, projectAbilityState } from '../../src/ability/interpreter';
import type { AbilityCommand, AuthoringAbility, AuthoringCard } from '../../src/ability/types';
import type { CardInstance } from '../../src/schema/card';

const SOURCE = 'servant.stheno.skill.sc-stheno-3';
const ABILITY = 'sc-stheno-3.goddess-conceit';
const RESPONSE = 'fixture.drawn.response';
const ACTION = 'fixture.drawn.action';
const COMBAT = 'fixture.drawn.combat';
const SECRET = 'stheno-fixture-secret';

it.each([
  { moves: false, recycle: false, returnsCard: false, phaseActions: false, skipClose: false },
  { moves: true, recycle: false, returnsCard: false, phaseActions: false, skipClose: false },
  { moves: false, recycle: true, returnsCard: false, phaseActions: false, skipClose: false },
  { moves: false, recycle: false, returnsCard: true, phaseActions: false, skipClose: false },
  { moves: false, recycle: false, returnsCard: false, phaseActions: true, skipClose: false },
  { moves: false, recycle: false, returnsCard: false, phaseActions: false, skipClose: true },
])('continues to the next seat (move: $moves, recycle: $recycle, return: $returnsCard, phase: $phaseActions, skip: $skipClose)', ({ moves, recycle, returnsCard, phaseActions, skipClose }) => {
  const pack = loadAuthoringJson(archive);
  const suzukaId = 'servant.suzuka.skill.sc-suzuka-1';
  let growthAbilities: AuthoringAbility[] = [];
  if (recycle || phaseActions) {
    const providerPack = loadAuthoringJson(readFileSync(new URL('../fixtures/b16-suzuka-historical-roster.json', import.meta.url), 'utf8'));
    expect(providerPack.report).toEqual([]);
    if (recycle) pack.cards[suzukaId] = providerPack.cards[suzukaId]!;
    if (phaseActions) growthAbilities = providerPack.cards['servant.suzuka.skill.sc-suzuka-3']!.abilities;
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
      id, name: id, cardType: 'basic_attack', cardFace: { typeLabel: '攻击', attributes: [attribute], cost, basePower: id === 'attack' ? 4 : 2 },
      playTiming: { phase: 'action', window: 'controller_play_card_window' }, playRequirements: [], abilities, mode: 'automatic',
    } as AuthoringCard;
  }
  const phaseAbilities: AuthoringAbility[] = phaseActions ? [ACTION, COMBAT].map((id) => ({
    ...response, id, kind: 'phase_action', responseWindow: {},
    targets: id === ACTION ? [{ id: 'recipient', type: 'player', selector: 'self', count: { min: 1, max: 1 } }] : [],
    cost: id === ACTION ? [{ type: 'pay_mana', amount: 1 }] : [],
    activation: { phase: id === ACTION ? 'action' : 'combat',
      opens: id === ACTION ? 'controller_action_window' : 'controller_combat_action_window', requiresSourceState: 'active' },
    limit: { type: 'per_round', uses: 1, scope: 'this_ability' }, effects: [{ type: 'adjust_mana', amount: 1, ...(id === ACTION ? { targetRef: 'recipient' } : {}) }],
  })) : [];
  const perGame: AuthoringAbility = { ...phaseAbilities[1]!, id: 'fixture.attack.once', limit: { type: 'per_game', uses: 1, scope: 'this_card' } };
  const compiled = createMatchSession({ seed: 475 }).state.abilityRuntime!.pack.cards;
  const luckDefinition = compiled['basic.luck']!;
  expect(luckDefinition.cardFace.attributes).toEqual(['特殊']);
  const luckDefinitionId = recycle ? 'card.luck' : 'basic.luck';
  Object.assign(pack.cards, { perGame: definition('per-game-attack', 3, '力量', phaseActions ? [perGame] : []),
    'basic.luck': luckDefinition, 'card.luck': compiled['card.luck']!,
    'card.cardluck': { ...luckDefinition, id: 'card.cardluck' },
    special: definition('fixture.special', 0, '特殊'), attack: definition('attack', 5, '力量', growthAbilities), zero: { ...definition('zero', 0), cardFace: { typeLabel: '攻击', attributes: ['力量'], cost: 0, basePower: 7 } },
    drawn: definition('drawn', 1, '力量', [response, ...phaseAbilities]), other: definition('other', 1, '力量', phaseAbilities) });
  const state = createSeededGameState({ activeSeats: [1, 2, 3, 4] });
  state.cards = [];
  state.round.activePhase = 'battle';
  state.round.prioritySeat = 1;
  if (phaseActions) {
    state.players[0]!.seat = 3;
    state.players[2]!.seat = 1;
    state.round.startingSeat = 2;
    state.round.prioritySeat = 3;
  }
  state.players.forEach((p, i) => { p.locationId = i < 3 ? 'miyama_town' : moves ? 'magic_workshop' : 'recon'; p.mana = i ? 0 : 8; });
  initializeAbilityRuntime(state, pack, { seed: 475 });
  function add(definitionId: string, owner: string, zone: CardInstance['zone'], active = false) {
    const instanceId = `${definitionId}:${owner}:${state.cards.length}`;
    state.cards.push({ instanceId, definitionId, ownerPlayerId: owner, controllerPlayerId: owner, zone,
      visibility: active ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: owner } });
    state.abilityRuntime!.cardState[instanceId] = { active, faceDown: false, playedRound: state.round.roundNumber };
    return instanceId;
  }
  const source = add(SOURCE, 'p1', 'field', true);
  const ordinarySpecial = add('special', 'p1', 'hand');
  const attack = add('attack', 'p2', 'attack_area', true);
  const otherAttack = add(phaseActions ? 'attack' : 'zero', 'p3', 'attack_area', true);
  const excluded = phaseActions ? add('perGame', 'p2', 'attack_area', true) : undefined;
  state.abilityRuntime!.cardState[attack]!.paidManaOnPlay = 0;
  state.players[2]!.mana = phaseActions ? 11 : 1;
  if (phaseActions) {
    Object.assign(state.cards.find(card => card.instanceId === attack)!, { powerModifiers: [{ kind: 'add', value: 9 }] });
    expect(calculateCardPower(state, attack).value).toBe(13);
    state.abilityRuntime!.cardPlayCountByInstance = { [attack]: 1 };
    expect(cardManaCost(state, attack)).toBe(6);
  }
  const drawn = add('drawn', 'p2', recycle ? 'discard' : 'deck');
  const kept = recycle ? add('other', 'p2', 'discard') : undefined;
  const oldHand = add('other', 'p2', 'hand');
  if (phaseActions) add('other', 'p2', 'field', true);
  if (recycle) add(suzukaId, 'p2', 'skill');
  const otherDrawn = add('other', 'p3', 'deck');
  const restoreOptions = { restorePackKind: 'trusted_authoring_fixture', persistenceSecret: SECRET } as const;
  let session = new MatchSession({ ...restoreOptions, humanPlayerId: phaseActions ? 'p2' : 'p1', humanPlayerIds: ['p1','p2','p3','p4'] }, false);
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
  const activation = { type: 'activate_ability', cardInstanceId: source, abilityId: ABILITY } as const;
  expect(session.getPlayerView('p1').legalActions).not.toContainEqual(activation);
  const beforeLuck = structuredClone(session.state);
  expect(session.dispatchPlayerAction('p1', activation).ok).toBe(false);
  expect(session.state).toEqual(beforeLuck);
  const luck = add(luckDefinitionId, 'p1', 'hand');
  const legacyLuck = phaseActions ? add('card.cardluck', 'p1', 'hand') : undefined;
  expect(session.getPlayerView('p1').legalActions).toContainEqual(activation);
  act('p1', activation);
  if (legacyLuck) {
    expect(session.getPlayerView('p1').pendingDecision?.candidates).toEqual([luck, legacyLuck].sort());
    roundTrip();
    choose('p1', [luck]);
    expect(session.state.cards.find(c => c.instanceId === legacyLuck)?.zone).toBe('hand');
  }
  expect(session.state.cards.find(c => c.instanceId === ordinarySpecial)?.zone).toBe('hand');
  expect(session.state.cards.find(c => c.instanceId === luck)?.zone).toBe('discard');
  if (excluded) {
    const decision = projectAbilityState(session.state, 'p1').pendingDecision!;
    expect(decision.candidates).not.toContain(excluded);
    const before = structuredClone(session.state);
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: decision.id, selectedIds: [excluded] }).ok).toBe(false);
    expect(session.state).toEqual(before);
  }
  choose('p1', [attack]);
  expect(session.state.players[1]?.mana).toBe(5);
  if (kept) {
    const keepDecision = runtime().pendingDecision;
    expect(keepDecision?.interaction).toMatchObject({ kind: 'automatic_recycle_keep_v1', controllerId: 'p2' });
    expect(projectAbilityState(session.state, 'p1').pendingDecision).toBeUndefined();
    expect(session.state.players[1]?.mana).toBe(5);
    roundTrip();
    choose('p2', [kept]);
    const duplicate = session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: keepDecision!.id, selectedIds: [kept] });
    expect(duplicate.ok).toBe(false);
    expect(session.state.cards.find(c => c.instanceId === kept)?.zone).toBe('discard');
    expect(session.state.cards.find(c => c.instanceId === oldHand)?.zone).toBe('hand');
    expect(runtime().structuredPlayerFlagsByPlayer?.p2?.['servant.suzuka:wisdom']).toBe(1);
  }
  choose('p1', skipClose ? [] : [otherAttack]);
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
  if (moves) {
    const occupied = restoreMatchSession(session.serializeSession(), restoreOptions);
    occupied.state.players[3]!.locationId = 'recon';
    expect(occupied.dispatchPlayerAction('p2', { type: 'resolve_response', windowId: window.id, cardInstanceId: drawn, abilityId: RESPONSE }).ok).toBe(true);
    const blocked = occupied.state.abilityRuntime!.pendingDecision!;
    const before = structuredClone(occupied.state);
    const result = occupied.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: blocked.id, selectedIds: ['continue'] });
    expect(result.rejection?.code).toBe('illegal_target');
    expect(occupied.state).toEqual(before);
  }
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
  if (phaseActions) {
    expect(runtime().pendingDecision).toBeUndefined();
    expect(stepGameLoop(session.state).nextState).toBe(session.state);
    const automated = restoreMatchSession(session.serializeSession(), restoreOptions);
    expect(automated.runRound()).toBe('human_input');
    expect(automated.state.abilityRuntime?.pendingDecision?.controllerId).toBe('p3');
    expect(projectAbilityState(session.state, 'p2').responseWindow?.kind).toBe('drawn_card_phase');
    expect(projectAbilityState(session.state, 'p3').responseWindow).toBeUndefined();
    const offered = session.getPlayerView('p2').legalActions;
    const windowId = projectAbilityState(session.state, 'p2').responseWindow!.id;
    const projected = session.getClientProjection('p2').interactionWindows.find(window => window.id === windowId);
    expect(projected?.legalActions).toEqual(expect.arrayContaining([
      { type: 'activate_ability', cardInstanceId: drawn, abilityId: ACTION },
      { type: 'activate_ability', cardInstanceId: drawn, abilityId: COMBAT },
      { type: 'decline_this_window', windowId },
    ]));
    expect(session.getClientProjection('p3').interactionWindows.some(window => window.id === windowId)).toBe(false);
    expect(offered.filter(action => action.type === 'activate_ability').map(action => action.cardInstanceId)).toEqual([drawn, drawn]);
    expect(getLegalActions(session.state, 'p1')).toEqual([]);
    for (const abilityId of [ACTION, COMBAT]) {
      const action = { type: 'activate_ability', cardInstanceId: drawn, abilityId } as const;
      expect(offered).toContainEqual(action);
      act('p2', action);
      if (abilityId === ACTION) {
        expect(session.state.players[1]?.mana).toBe(4);
        expect(projectAbilityState(session.state, 'p2').pendingDecision?.candidates).toEqual(['p2']);
        expect(projectAbilityState(session.state, 'p1').pendingDecision).toBeUndefined();
        roundTrip();
        choose('p2', ['p2']);
        expect(session.state.players[1]?.mana).toBe(5);
      }
      expect(session.dispatchPlayerAction('p2', action).ok).toBe(false);
      roundTrip();
    }
    const pass = getLegalActions(session.state, 'p2').find(action => action.type === 'decline_this_window');
    expect(pass).toBeDefined();
    act('p2', pass!);
    expect(session.dispatchPlayerAction('p2', pass!).ok).toBe(false);
    expect(session.state.round.prioritySeat).toBe(3);
  }
  if (skipClose) {
    expect(runtime().pendingDecision).toBeUndefined();
    expect(session.state.cards.find(card => card.instanceId === otherDrawn)?.zone).toBe('deck');
    expect(session.state.cards.find(card => card.instanceId === otherAttack)?.zone).toBe('attack_area');
  } else {
    expect(runtime().pendingDecision?.controllerId).toBe('p3');
    expect(runtime().pendingDecision?.candidates).toEqual([otherDrawn]);
    choose('p3', phaseActions ? [otherDrawn] : []);
  }
  if (phaseActions) {
    const p3Actions = session.getPlayerView('p3').legalActions;
    expect(p3Actions).toContainEqual({ type: 'activate_ability', cardInstanceId: otherDrawn, abilityId: ACTION });
    expect(p3Actions).toContainEqual({ type: 'activate_ability', cardInstanceId: otherDrawn, abilityId: COMBAT });
    expect(getLegalActions(session.state, 'p2')).toEqual([]);
    act('p3', p3Actions.find(action => action.type === 'decline_this_window')!);
  }
  expect(session.state.players[1]?.mana).toBe(phaseActions ? 6 : 5);
  expect(session.state.players[2]?.mana).toBe(phaseActions ? 11 : 1);
  expect(runtime().pendingBattleCloseDrawPlayTransaction).toBeUndefined();
  expect(session.state.round.prioritySeat).toBe(phaseActions ? 3 : 1);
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
