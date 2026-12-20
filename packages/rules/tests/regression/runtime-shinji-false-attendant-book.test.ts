import { expect, it } from 'vitest';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import { activate, createPostOpeningSession, humans, player, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const auth = (key: string) => ({ persistenceSecret:'book-fixture-proof', persistenceScope:'book-fixture:' + key });
const shinji = 'master.shinji';
const sakura = 'master.sakura';
const bookDef = shinji + '.skill.false-attendant-book';
const bookAbility = 'false-attendant-book.first-empty-seals';
const lastSeal = {type:'activate_ability',cardInstanceId:'p1-master.shinji.command-spell',abilityId:'command-spell.gain-mana'} as const;
type Session = ReturnType<typeof createPostOpeningSession>;
const seals = (p: ReturnType<typeof player>) => p as typeof p & { commandSpells: number };

function setup(seed = 67, scope = 'uninterrupted') {
  const session = createPostOpeningSession({
    ...auth(scope), seed, preserveRosterOrder: true, humanPlayerIds: humans,
    startingMasterIds: [shinji, sakura, 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
    startingServantIds: referenceSevenServants,
  });
  const s = session.state;
  advanceAbilityPhase(s, 'action', 7);
  s.round.prioritySeat = player(session, 'p1').seat;
  s.currentSituationModifiers = [];
  s.eventPlacements = [];
  for (const p of s.players) p.vp = p.id === 'p2' ? 35 : 13;
  player(session, 'p1').locationId = 'miyama_town';
  player(session, 'p1').mana = 6;
  seals(player(session, 'p1')).commandSpells = 1;
  return session;
}

const submitLastSeal = (session: Session) => activate(session, 'p1', lastSeal.cardInstanceId, lastSeal.abilityId);
function lockIn(session: Session) {
  // Bounded final-combat fixture: a real last-seat pass drives native
  // battle resolution, cleanup, and the authentic round-end boundary.
  const s = session.state;
  s.round.activePhase = 'battle';
  s.round.startingSeat = 1;
  s.round.prioritySeat = 7;
  s.currentSituationModifiers = [];
  s.eventPlacements = [];
  for (const p of s.players) p.locationId = 'magic_workshop';
  const pass = session.passPriority('p7');
  expect(pass.ok, JSON.stringify(pass.rejection)).toBe(true);
  expect(session.state.round.activePhase).toBe('round_end');
}
const replaceEvents = (session: Session) => session.state.abilityRuntime!.events.filter(ev =>
  ev.type === 'servant_replaced' && ev.playerId === 'p1' && ev.abilityId === bookAbility);

it('native Sakura seat and native last seal defer exactly one private unused-servant replacement to round end', () => {
  const session = setup();
  expect(session.pairings.find(row => row.playerId === 'p2')?.master.id).toBe(sakura);
  const beforeOwned = Object.keys(session.state.servantOwnership!);
  const oldServant = player(session, 'p1').servantCardId;
  const book = session.state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === bookDef)!;
  expect(book.zone).toBe('skill');
  const r = session.state.abilityRuntime!;
  // Existing true-name disclosure belongs to the old servant, never the new draw.
  r.revealedServants.push('p1');
  submitLastSeal(session);
  expect(player(session, 'p1')).toMatchObject({masterCardId:shinji,servantCardId:oldServant,mana:10,vp:13});
  expect(seals(player(session,'p1')).commandSpells).toBe(0);
  expect(replaceEvents(session)).toHaveLength(0);
  // Independent room scopes keep each authority's checkpoint IDs single-lineage.
  const other = setup(67, 'reconnected');
  other.state.abilityRuntime!.revealedServants.push('p1');
  submitLastSeal(other);
  const restoredWhilePending = restoreMatchSession(other.serializeSession(), auth('reconnected'));
  lockIn(session);
  lockIn(restoredWhilePending);
  const replacement = player(session,'p1').servantCardId;
  expect(replacement).not.toBe(oldServant);
  expect(beforeOwned).not.toContain(replacement);
  expect(player(session,'p1')).toMatchObject({masterCardId:shinji,mana:10,vp:13,commandSpells:3});
  expect(session.state.servantOwnership).toMatchObject({[oldServant]:null,[replacement]:'p1'});
  expect(session.state.abilityRuntime!.revealedServants).not.toContain('p1');
  const pack = session.state.abilityRuntime!.pack;
  const chosenSkills = pack.characters![replacement]!.cardIds.filter(id => pack.cards[id]?.initialZone === 'skill');
  const skills = session.state.cards.filter(c => c.ownerPlayerId === 'p1' && c.generatedBy === book.instanceId && c.zone === 'skill');
  expect(skills.map(c => c.definitionId)).toEqual(chosenSkills);
  expect(skills.every(c => c.controllerPlayerId === 'p1' && c.visibility.scope === 'owner_only')).toBe(true);
  const newDeck = session.state.cards.filter(c => c.ownerPlayerId === 'p1' && c.generatedBy === book.instanceId &&
    (c.zone === 'deck' || c.zone === 'hand'));
  expect(newDeck).toHaveLength(12);
  expect(replaceEvents(session)).toHaveLength(1);
  expect(replaceEvents(restoredWhilePending)).toEqual(replaceEvents(session));
  expect(player(restoredWhilePending,'p1').servantCardId).toBe(replacement);
  expect(restoredWhilePending.state.cards.filter(c => c.generatedBy === book.instanceId)).toEqual(
    session.state.cards.filter(c => c.generatedBy === book.instanceId));
  for (const viewer of ['p2','spectator:shin-book']) {
    const payload = JSON.stringify(session.projectToClientState(viewer));
    expect(payload).not.toContain(replacement);
    for (const c of newDeck) expect(payload).not.toContain(c.instanceId);
  }
  const after = restoreMatchSession(session.serializeSession(), auth('uninterrupted'));
  advanceAbilityPhase(after.state,'action',8);
  after.state.round.prioritySeat = player(after,'p1').seat;
  player(after,'p1').mana = 6;
  seals(player(after,'p1')).commandSpells = 1;
  submitLastSeal(after);
  lockIn(after);
  expect(replaceEvents(after)).toHaveLength(1);
  expect(player(after,'p1').servantCardId).toBe(replacement);
  expect(seals(player(after,'p1')).commandSpells).toBe(0);
});

it('a naturally drawn late Shakespeare unlocks Grail Core through his new native skill', () => {
  const session = setup(32, 'late-shakespeare');
  submitLastSeal(session);
  lockIn(session);
  const owner = player(session,'p1');
  expect(owner.servantCardId).toBe('servant.shakespeare');
  const source = session.state.cards.find(c => c.definitionId === 'servant.shakespeare.skill.sc-shakespeare-2' &&
    c.ownerPlayerId === 'p1' && c.zone === 'skill')!;
  const book = session.state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === bookDef)!;
  expect(source).toMatchObject({controllerPlayerId:'p1',generatedBy:book.instanceId});
  expect(source.instanceId).not.toBe('p1-' + source.definitionId);
  advanceAbilityPhase(session.state, 'action', 8);
  session.state.round.prioritySeat = player(session,'p1').seat;
  activate(session,'p1',source.instanceId,'sc-shakespeare-2.role-reversal');
  expect(player(session,'p1').vp).toBe(13);
  expect(session.state.cards.find(c => c.instanceId === book.instanceId)?.zone).toBe('skill');
  lockIn(session);
  expect(player(session,'p1').vp).toBe(21);
  expect(session.state.cards.find(c => c.instanceId === book.instanceId)?.zone).toBe('removed_from_game');
  const restored = restoreMatchSession(session.serializeSession(), auth('late-shakespeare'));
  expect(player(restored,'p1').vp).toBe(21);
});
