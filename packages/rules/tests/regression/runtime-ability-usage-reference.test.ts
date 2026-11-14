import { describe, expect, it } from 'vitest';
import { loadAuthoringJson, initializeAbilityRuntime, evaluateFormula } from '../../src/index';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';

const usageRef = (id: string) => ({ formulaRef: 'ability.usesThisRound', id });
const escalatingCost = { op: 'min', args: [1, usageRef('probe.used')] };
const usageReason = 'Usage references require a declared same-card per_round ability';
// Base emitted 'Unmapped formula reference' for every one of these shapes, so asserting
// only report.length would stay green with the new admission helper deleted.
const expectUsageRejection = (report: Array<{ path: string; reason: string }>) => {
  const usageIssues = report.filter(entry => entry.reason === usageReason);
  expect(usageIssues.length).toBeGreaterThan(0);
  expect(usageIssues.every(entry => entry.path.endsWith('.formulaRef'))).toBe(true);
  expect(report.some(entry => entry.reason === 'Unmapped formula reference')).toBe(false);
};

function usedAbility(overrides: Record<string, unknown> = {}) {
  return {
    id: 'probe.used', kind: 'phase_action', printedClause: '行动阶段：支付 min(1, 本回合已发动次数) 点魔力，获得 1 点魔力。',
    activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
    conditions: [], targets: [], cost: [{ type: 'pay_mana', amount: escalatingCost }],
    effects: [{ type: 'adjust_mana', player: 'controller', amount: 1 }],
    limit: { type: 'per_round', uses: 6, scope: 'this_card' },
    execution: { mode: 'automatic' },
    ...overrides,
  };
}
function watchAbility(overrides: Record<string, unknown> = {}) {
  return {
    id: 'probe.watch', kind: 'forced_trigger', printedClause: '回合结束：若本回合发动过 probe.used，获得 1 点魔力。',
    activation: { trigger: 'round_end' },
    conditions: [{ type: 'gt', left: usageRef('probe.used'), right: 0 }],
    targets: [], cost: [], effects: [{ type: 'adjust_mana', player: 'controller', amount: 1 }],
    execution: { mode: 'automatic' },
    ...overrides,
  };
}
function archive(abilities: unknown[], faceCost: unknown = 0) {
  return {
    schemaVersion: 'fd-card-authoring-v1', id: 'fixture.usage', cards: [{
      id: 'fixture.usage.card', name: 'Usage probe', cardType: 'basic_attack',
      cardFace: { cost: faceCost, basePower: 1, attributes: [] },
      playTiming: { phase: 'action', window: 'controller_play_card_window' },
      playRequirements: [], verification: { implementationStatus: 'complete' },
      abilities,
    }],
  };
}
function readerState(round = 3) {
  const compiled = loadAuthoringJson(archive([usedAbility(), watchAbility()]));
  expect(compiled.report).toEqual([]);
  const s = createSeededGameState(); s.cards = [];
  initializeAbilityRuntime(s, compiled);
  s.round = { roundNumber: round, activePhase: 'action', prioritySeat: 1 };
  s.cards.push({ instanceId: 'u1', definitionId: 'fixture.usage.card', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'field', visibility: { scope: 'public' } });
  return s;
}
const usageKey = (round: number, abilityId = 'probe.used') => `u1:${abilityId}:round:${round}`;

describe('loader admission of ability usage references', () => {
  it('admits the frozen same-card per_round shape in both costs and conditions', () => {
    expect(loadAuthoringJson(archive([usedAbility(), watchAbility()])).report).toEqual([]);
  });
  it('rejects references that do not name a declared same-card per_round ability', () => {
    const badShapes = [
      [usedAbility({ cost: [{ type: 'pay_mana', amount: { op: 'min', args: [1, usageRef('probe.absent')] } }] })],
      [usedAbility({ limit: { type: 'per_game', uses: 1, scope: 'this_card' } })],
      [usedAbility({ limit: undefined })],
      [usedAbility({ cost: [{ type: 'pay_mana', amount: { op: 'min', args: [1, { ...usageRef('probe.used'), owner: 'controller' }] } }] })],
      [usedAbility({ cost: [{ type: 'pay_mana', amount: { op: 'min', args: [1, { formulaRef: 'ability.usesThisRound' }] } }] })],
      [usedAbility(), watchAbility({ conditions: [{ type: 'gt', left: usageRef('probe.watch'), right: 0 }] })],
    ];
    for (const abilities of badShapes) expectUsageRejection(loadAuthoringJson(archive(abilities)).report);
  });
  it('rejects a usage reference outside an ability context', () => {
    const report = loadAuthoringJson(archive([usedAbility()], { formula: usageRef('probe.used') })).report;
    expectUsageRejection(report);
    expect(report.filter(entry => entry.reason === usageReason).every(entry => entry.path.startsWith('cardFace.cost'))).toBe(true);
  });
});

describe('read-only usage reference consumer', () => {
  it('reads the existing per-round ledger instead of a second counter', () => {
    const s = readerState();
    expect(evaluateFormula(usageRef('probe.used'), s, 'p1', 'u1').value).toBe(0);
    s.abilityRuntime!.abilityUsage[usageKey(3)] = 2;
    expect(evaluateFormula(usageRef('probe.used'), s, 'p1', 'u1').value).toBe(2);
    expect(Object.keys(s.abilityRuntime!.abilityUsage)).toEqual([usageKey(3)]);
  });
  it('isolates counts by round and evaluates the frozen escalating cost shape', () => {
    const s = readerState();
    s.abilityRuntime!.abilityUsage[usageKey(3)] = 2;
    expect(evaluateFormula(escalatingCost, s, 'p1', 'u1').value).toBe(1);
    s.round.roundNumber = 4;
    expect(evaluateFormula(usageRef('probe.used'), s, 'p1', 'u1').value).toBe(0);
    expect(evaluateFormula(escalatingCost, s, 'p1', 'u1').value).toBe(0);
  });
  it('rejects corrupt ledger counts and references the runtime cannot resolve', () => {
    const s = readerState();
    for (const corrupt of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1, '2' as unknown as number]) {
      s.abilityRuntime!.abilityUsage[usageKey(3)] = corrupt;
      expect(() => evaluateFormula(usageRef('probe.used'), s, 'p1', 'u1')).toThrow();
    }
    delete s.abilityRuntime!.abilityUsage[usageKey(3)];
    expect(() => evaluateFormula(usageRef('probe.absent'), s, 'p1', 'u1')).toThrow();
    const compiled = loadAuthoringJson(archive([usedAbility(), watchAbility()]));
    compiled.cards['fixture.usage.card']!.abilities.find(a => a.id === 'probe.used')!.limit = { type: 'per_game', uses: 1, scope: 'this_card' };
    const altered = createSeededGameState(); altered.cards = [];
    initializeAbilityRuntime(altered, compiled);
    altered.round = { roundNumber: 3, activePhase: 'action', prioritySeat: 1 };
    altered.cards.push({ instanceId: 'u1', definitionId: 'fixture.usage.card', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'field', visibility: { scope: 'public' } });
    expect(() => evaluateFormula(usageRef('probe.used'), altered, 'p1', 'u1')).toThrow();
  });
  it('keeps the reference read pure', () => {
    const s = readerState();
    s.abilityRuntime!.abilityUsage[usageKey(3)] = 2;
    const before = structuredClone(s);
    evaluateFormula(usageRef('probe.used'), s, 'p1', 'u1');
    evaluateFormula(escalatingCost, s, 'p1', 'u1');
    expect(s).toEqual(before);
    s.abilityRuntime!.abilityUsage[usageKey(3)] = -1;
    const rejectedBefore = structuredClone(s);
    expect(() => evaluateFormula(usageRef('probe.used'), s, 'p1', 'u1')).toThrow();
    expect(s).toEqual(rejectedBefore);
  });
});

/** Candidate Isolation: an unchanged production Session with controlled runtime
 * definitions. No pack or library registration, no B archive import. */
function sessionFixture(abilities: unknown[]) {
  const compiled = loadAuthoringJson(archive(abilities));
  expect(compiled.report).toEqual([]);
  const session = createPostOpeningSession({ seed: 20260907, humanPlayerIds: humans, restorePackKind: 'trusted_authoring_fixture' });
  const runtime = session.state.abilityRuntime!;
  runtime.hostRequests = []; runtime.responseWindows = [];
  delete runtime.pendingDecision;
  const owner = session.state.players[0]!;
  // Below the 12-point storage cap so a real +1 grant is observable.
  owner.mana = 6; owner.locationId = 'miyama_town';
  session.state.round.activePhase = 'action';
  session.state.round.prioritySeat = owner.seat;
  const source = session.state.cards.find(card => card.controllerPlayerId === owner.id &&
    runtime.pack.cards[card.definitionId]?.cardType === 'servant_skill')!;
  expect(source).toBeDefined();
  const definition = structuredClone(runtime.pack.cards[source.definitionId]!);
  definition.id = 'fixture.session.usage';
  definition.abilities = compiled.cards['fixture.usage.card']!.abilities;
  runtime.pack.cards[definition.id] = definition;
  source.definitionId = definition.id;
  source.zone = 'attack_area';
  source.visibility = { scope: 'public' };
  runtime.cardState[source.instanceId] = { active: true, faceDown: false, playedRound: session.state.round.roundNumber };
  const playerId = owner.id;
  expect(session.dispatchPlayerAction(playerId, { type: 'skip_normal_move' }).ok).toBe(true);
  return { session, playerId, sourceId: source.instanceId, round: session.state.round.roundNumber };
}
type Fixture = ReturnType<typeof sessionFixture>;
const activate = (fixture: Fixture, abilityId: string) =>
  fixture.session.dispatchPlayerAction(fixture.playerId, { type: 'activate_ability', cardInstanceId: fixture.sourceId, abilityId });
const manaOf = (session: Fixture['session'], playerId: string) => session.state.players.find(p => p.id === playerId)!.mana;
const usesOf = (fixture: Fixture, abilityId: string) =>
  fixture.session.state.abilityRuntime!.abilityUsage[`${fixture.sourceId}:${abilityId}:round:${fixture.round}`] ?? 0;

describe('real MatchSession usage-reference consumers', () => {
  it('quotes the first use free and a later use at one mana through the real cost consumer', () => {
    const first = sessionFixture([usedAbility(), watchAbility()]);
    expect(activate(first, 'probe.used').ok).toBe(true);
    expect(manaOf(first.session, first.playerId)).toBe(7);
    expect(usesOf(first, 'probe.used')).toBe(1);

    // A second real activation in the same round is blocked by the once-per-round phase_action
    // eligibility rule, which has no per_round uses>1 exemption (registered separately as
    // A-RUNTIME-REPEATED-PHASE-USE-REGISTERED). The escalating quote below therefore replays a
    // count the real writer produced instead of activating twice.
    const blocked = first.session.getState();
    expect(activate(first, 'probe.used').ok).toBe(false);
    expect(first.session.getState()).toEqual(blocked);
    expect(usesOf(first, 'probe.used')).toBe(1);

    // Controlled fixture: one prior use already recorded by the real writer, so the
    // next real activation must quote min(1, 1) = 1 instead of the free first use.
    const later = sessionFixture([usedAbility(), watchAbility()]);
    later.session.state.abilityRuntime!.abilityUsage[`${later.sourceId}:probe.used:round:${later.round}`] = 1;
    expect(activate(later, 'probe.used').ok).toBe(true);
    expect(manaOf(later.session, later.playerId)).toBe(6);
    expect(usesOf(later, 'probe.used')).toBe(2);
  });
  it('gates a second ability on the first ability count through real conditions', () => {
    const mutual = (id: string, other: string) => usedAbility({
      id, cost: [], limit: { type: 'per_round', uses: 1, scope: 'this_card' },
      conditions: [{ type: 'lte', left: usageRef(other), right: 0 }],
    });
    const fixture = sessionFixture([mutual('probe.normal', 'probe.moved'), mutual('probe.moved', 'probe.normal')]);
    expect(activate(fixture, 'probe.normal').ok).toBe(true);
    expect(manaOf(fixture.session, fixture.playerId)).toBe(7);
    expect(usesOf(fixture, 'probe.normal')).toBe(1);
    const before = fixture.session.getState();
    expect(activate(fixture, 'probe.moved').ok).toBe(false);
    expect(fixture.session.getState()).toEqual(before);
    expect(usesOf(fixture, 'probe.moved')).toBe(0);
  });
  it('fires a round-end trigger only when the referenced ability was used, and keeps the count across restore', () => {
    const fixture = sessionFixture([usedAbility(), watchAbility()]);
    expect(activate(fixture, 'probe.used').ok).toBe(true);
    const restored = restoreMatchSession(fixture.session.serializeSession(), { restorePackKind: 'trusted_authoring_fixture' });
    expect(restored.state.abilityRuntime!.abilityUsage[`${fixture.sourceId}:probe.used:round:${fixture.round}`]).toBe(1);
    const manaBefore = manaOf(restored, fixture.playerId);
    advanceAbilityPhase(restored.state, 'round_end', fixture.round);
    expect(manaOf(restored, fixture.playerId)).toBe(manaBefore + 1);

    const unused = sessionFixture([usedAbility(), watchAbility()]);
    const unusedMana = manaOf(unused.session, unused.playerId);
    advanceAbilityPhase(unused.session.state, 'round_end', unused.round);
    expect(manaOf(unused.session, unused.playerId)).toBe(unusedMana);
  });
});
