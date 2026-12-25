import { expect, it } from 'vitest';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { projectAbilityFieldPower } from '../../src/core/combat-resolver';
import { restoreMatchSession } from '../../src/match-session';
import { activate, createPostOpeningSession, humans, player, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { addPhaseSeal } from './phase-gate-fixture';
import type { AutomaticFact } from '../../src/projection/automatic-settlement';

const auth = { persistenceSecret: 'shin-grail-test', persistenceScope: 'shin-grail-test' };
const cardId = 'master.shinji.skill.ascension';
const bookId = 'master.shinji.skill.false-attendant-book';
const shakespeare = 'servant.shakespeare';
const reversalId = shakespeare + '.skill.sc-shakespeare-2';
const reversal = 'sc-shakespeare-2.role-reversal';
const privateNoble = shakespeare + '.skill.sc-shakespeare-3';

function setup(first = true) {
  const session = createPostOpeningSession({
    ...auth, seed: 72, preserveRosterOrder: true, humanPlayerIds: humans,
    startingMasterIds: ['master.shinji', 'master.kayneth', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
    startingServantIds: [first ? shakespeare : referenceSevenServants[0], ...referenceSevenServants.slice(1)],
  });
  const s = session.state;
  s.round.activePhase = 'action';
  s.round.roundNumber = 8;
  s.round.prioritySeat = player(session, 'p1').seat;
  s.currentSituationModifiers = [];
  s.eventPlacements = [];
  for (const entry of s.players) entry.vp = 10;
  return session;
}

const core = (session: ReturnType<typeof setup>) => session.state.cards.find(c =>
  c.definitionId === cardId && c.ownerPlayerId === 'p1');
const book = (session: ReturnType<typeof setup>) => session.state.cards.find(c =>
  c.definitionId === bookId && c.ownerPlayerId === 'p1');
function unlock(session: ReturnType<typeof setup>, source = 'p1-' + reversalId) {
  activate(session, 'p1', source, reversal);
}
function closeRound8(session: ReturnType<typeof setup>) {
  advanceAbilityPhase(session.state, 'round_end', 8);
}
function setBattle(session: ReturnType<typeof setup>, battlefield: 'miyama_town' | 'shinto') {
  session.state.round.activePhase = 'battle';
  session.state.round.roundNumber = 9;
  player(session, 'p1').locationId = battlefield;
  player(session, 'p2').locationId = battlefield;
  return projectAbilityFieldPower(session.state, battlefield, ['p1', 'p2']).get('p1');
}

it('publishes Grail Core immediately but only enables first-servant Grail Core after R8 ends, removing the Book without granting 8 VP', () => {
  const session = setup();
  expect(core(session)).toBeUndefined();
  const before = player(session, 'p1').vp;
  unlock(session);
  expect(core(session)).toMatchObject({ zone: 'skill', visibility: { scope: 'public' } });
  const activated=core(session)!.instanceId+':grail-core-activated';
  expect(session.state.abilityRuntime!.abilityUsage[activated]).toBeUndefined();
  expect(book(session)?.zone).toBe('skill');
  expect(player(session, 'p1').vp).toBe(before);
  for(const viewer of ['p2','spectator:grail'])expect(session.getClientProjection(viewer).view.cards.some(c=>c.definitionId===cardId)).toBe(true);
  closeRound8(session);
  expect(session.state.abilityRuntime!.abilityUsage[activated]).toBe(8);
  expect(core(session)).toMatchObject({ zone: 'skill', visibility: { scope: 'public' } });
  expect(book(session)?.zone).toBe('removed_from_game');
  expect(player(session, 'p1').vp).toBe(before);
  const restored = restoreMatchSession(session.serializeSession(), auth);
  expect(book(restored)?.zone).toBe('removed_from_game');
  expect(setBattle(restored, 'miyama_town')).toBe(12);
  expect(setBattle(restored, 'shinto')).toBe(0);
  player(restored, 'p1').servantCardId = referenceSevenServants[0];
  expect(setBattle(restored, 'miyama_town')).toBe(0);
});

it('does not activate when Shakespeare has departed by the end of R8', () => {
  const session = setup();
  unlock(session);
  player(session, 'p1').servantCardId = referenceSevenServants[0];
  closeRound8(session);
  expect(core(session)?.visibility.scope).toBe('public');
  expect(session.state.abilityRuntime!.abilityUsage[core(session)!.instanceId+':grail-core-activated']).toBeUndefined();
  expect(book(session)?.zone).toBe('skill');
  expect(player(session, 'p1').vp).toBe(10);
  const restored=restoreMatchSession(session.serializeSession(),auth);
  expect(setBattle(restored,'miyama_town')).toBe(0);
});

it('uses the +8 branch once for a replacement Shakespeare unlocked after R8', () => {
  const session = setup(false);
  closeRound8(session);
  advanceAbilityPhase(session.state, 'action', 9);
  const owner = player(session, 'p1');
  const source = 'servant-replace-skill-99999';
  // Bounded replacement-state fixture: the starting deck and all ability definitions
  // retain official provenance; the S2 unlock below is a real player submission.
  owner.servantCardId = shakespeare;
  owner.locationId = 'miyama_town';
  session.state.round.prioritySeat = owner.seat;
  session.state.cards.push({ instanceId: source, definitionId: reversalId,
    ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill',
    generatedBy: 'replacement-fixture', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } });
  unlock(session, source);
  expect(core(session)?.visibility.scope).toBe('public');
  expect(book(session)?.zone).toBe('removed_from_game');
  expect(player(session, 'p1').vp).toBe(18);
  const restored = restoreMatchSession(session.serializeSession(), auth);
  advanceAbilityPhase(restored.state, 'round_end', 9);
  expect(player(restored, 'p1').vp).toBe(18);
  expect(setBattle(restored, 'miyama_town')).toBe(0);
});

it('uses real workshop VP settlement, including actual debits and no replay on restore', () => {
  const session = setup();
  unlock(session);
  closeRound8(session);
  advanceAbilityPhase(session.state, 'advance', 9);
  const owner = player(session, 'p1');
  session.state.round.prioritySeat = owner.seat;
  for (const current of session.state.players) {
    current.vp = 10;
    delete current.locationId;
  }
  player(session, 'p2').locationId = 'miyama_town';
  player(session, 'p3').locationId = 'miyama_town';
  player(session, 'p3').vp = 1;
  player(session, 'p4').locationId = 'shinto';
  const workshopSource = session.state.cards.find(c => c.definitionId === shakespeare + '.skill.sc-shakespeare-1' &&
    c.ownerPlayerId === 'p1')!;
  workshopSource.zone = 'attack_area';
  workshopSource.visibility = { scope: 'public' };
  session.state.abilityRuntime!.cardState[workshopSource.instanceId] = { active: true, faceDown: false, playedRound: 8 };
  const result = session.dispatchPlayerAction('p1', { type: 'deploy_player', locationId: 'magic_workshop' });
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  expect(player(session, 'p1').vp, 'native Shakespeare deployment gain').toBe(12);
  expect(['p2', 'p3', 'p4'].map(id => player(session, id).vp)).toEqual([8, 0, 10]);
  const rows = session.state.abilityRuntime!.events.filter(e =>
    e.abilityId === 'shinji.ascension.grail-core' && e.resource === 'victory_points');
  expect(rows.map(e => [e.playerId, e.delta, e.requestedDelta])).toEqual([['p2', -2, -2], ['p3', -1, -2]]);
  expect(JSON.stringify(session.getClientProjection('p2'))).not.toContain(privateNoble);
  const restored = restoreMatchSession(session.serializeSession(), auth);
  expect(['p1', 'p2', 'p3', 'p4'].map(id => player(restored, id).vp)).toEqual([12, 8, 0, 10]);
  expect(restored.state.abilityRuntime!.events.filter(e =>
    e.abilityId === 'shinji.ascension.grail-core' && e.resource === 'victory_points')).toEqual(rows);
});

it('observes each actual gain when the last combat pass settles a native Miyama victory', () => {
  const session = setup();
  unlock(session);
  closeRound8(session);
  advanceAbilityPhase(session.state, 'battle', 9);
  session.state.round.startingSeat = 1;
  session.state.round.prioritySeat = 7;
  session.state.eventPlacements = [];
  session.state.currentSituationModifiers = [];
  for (const entry of session.state.players) {
    entry.vp = 18;
    entry.locationId = ['p1','p2','p3'].includes(entry.id) ? 'miyama_town' : 'magic_workshop';
  }
  const pass = session.passPriority('p7');
  expect(pass.ok, JSON.stringify(pass.rejection)).toBe(true);
  const battle = session.battleHistory.find(x => x.battlefieldId === 'miyama_town');
  expect(battle?.winnerPlayerIds).toEqual(['p1']);
  const paid = player(session, 'p1').vp - 18;
  const earned = session.state.scoringBreakdown?.find(row => row.playerId === 'p1')?.reasons
    .map(row => row.value).filter(value => value > 0) ?? [];
  expect(earned.length).toBeGreaterThanOrEqual(2);
  expect(earned.reduce((a,b) => a+b, 0)).toBe(paid);
  expect(['p2','p3','p4'].map(id => player(session,id).vp)).toEqual([18 - paid, 18 - paid, 18]);
  const losses = session.state.abilityRuntime!.events.filter(e =>
    e.abilityId === 'shinji.ascension.grail-core' && e.resource === 'victory_points');
  expect(losses.map(e => [e.playerId, e.delta])).toEqual(
    earned.flatMap(gain => [['p2', -gain], ['p3', -gain]]));
  const facts = (match: ReturnType<typeof setup>, viewer: string) => {
    const projection = match.projectToClientState(viewer);
    if (viewer !== 'p1') expect(JSON.stringify(projection)).not.toContain(privateNoble);
    return projection.logs.flatMap(log => (log.payload?.automaticFacts ?? []) as AutomaticFact[])
      .filter(fact => fact.source.abilityId === 'shinji.ascension.grail-core');
  };
  const restored = restoreMatchSession(session.serializeSession(), auth);
  for (const viewer of ['p1','p2','spectator:shin-grail']) {
    const publicLosses = facts(session, viewer);
    expect(publicLosses.map(fact => [fact.playerId, fact.change, fact.sourceCardName, fact.audience])).toEqual(
      losses.map(e => [e.playerId, {kind:'resource',resource:'vp',before:e.before,after:e.after,delta:e.delta},
        '圣杯核心','public']));
    expect(facts(restored, viewer)).toEqual(publicLosses);
  }
});

it.each(['sealed','wrong phase','wrong owner'] as const)('rejects the S2 command through the shared phase gate: %s', reason => {
  const session = setup();
  const actor = reason === 'wrong owner' ? 'p2' : 'p1';
  session.state.round.prioritySeat = player(session, actor).seat;
  if (reason === 'sealed') addPhaseSeal(session.state, actor);
  if (reason === 'wrong phase') session.state.round.activePhase = 'battle';
  const cmd = { type:'activate_ability', cardInstanceId:'p1-' + reversalId, abilityId:reversal } as const;
  expect(session.getPlayerView(actor).legalActions).not.toContainEqual(expect.objectContaining(cmd));
  const rejected = session.dispatchPlayerAction(actor, cmd);
  expect(rejected.ok).toBe(false);
  if (reason === 'sealed') expect(rejected.rejection?.code).toBe('ability_forbidden_by_sasaki');
  expect(core(session)).toBeUndefined();
  expect(book(session)?.zone).toBe('skill');
});
