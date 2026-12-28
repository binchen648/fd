import { expect, it } from 'vitest';
import { hasSakuraCorruptedChalice } from '../../src/ability/sakura-master';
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

function setup(seed = 67, scope = 'uninterrupted', secondMaster = sakura) {
  const session = createPostOpeningSession({
    ...auth(scope), seed, preserveRosterOrder: true, humanPlayerIds: humans,
    startingMasterIds: [shinji, secondMaster, 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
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
  // Seed 84 is a real late draw from the expanded formal unused-servant pool.
  // The previous seed 33 selected Diarmuid once Hercules entered the pool.
  const session = setup(84, 'late-shakespeare');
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

it('when Sakura is absent the final seal resolves first, then only the master changes at round end', () => {
  const s = setup(67, 'absent', 'master.kayneth');
  const owner = player(s,'p1');
  const oldServant = owner.servantCardId;
  owner.mana = 4;
  submitLastSeal(s);
  expect(player(s,'p1')).toMatchObject({masterCardId:shinji,servantCardId:oldServant,mana:8,commandSpells:0,vp:13});
  const restored = restoreMatchSession(s.serializeSession(), auth('absent'));
  for (const run of [s, restored]) {
    lockIn(run);
    expect(player(run,'p1')).toMatchObject({masterCardId:sakura,servantCardId:oldServant,mana:4,commandSpells:2,vp:13});
    expect(run.state.cards.filter(c => c.ownerPlayerId === 'p1' && c.zone === 'skill' && c.definitionId.startsWith(shinji+'.'))).toHaveLength(0);
    const kit = run.state.cards.filter(c => c.ownerPlayerId === 'p1' && c.zone === 'skill' && c.definitionId.startsWith(sakura+'.'));
    expect(kit.map(c=>c.definitionId).sort()).toEqual(['master.sakura.command-spell','master.sakura.skill.s3','master.sakura.skill.s4']);
    for(const who of ['p2','spectator:test']) {
      const view=JSON.stringify(run.projectToClientState(who));
      for(const c of kit.filter(c=>c.definitionId.includes('.skill.')))expect(view).not.toContain(c.instanceId);
    }
    const facts=()=>run.state.abilityRuntime!.events.filter(e=>e.type==='command_seals_adjusted'&&e.abilityId===bookAbility);
    expect(facts()).toHaveLength(1);
    expect(facts()[0]).toMatchObject({before:0,after:2,delta:2});
    // Next round, real end processing must recognize these generated Sakura slots.
    run.state.round.activePhase='cleanup';run.state.round.roundNumber=8;
    for(const p of run.state.players)p.vp=p.id==='p1'?1:5;
    advanceAbilityPhase(run.state,'round_end',8);
    expect(hasSakuraCorruptedChalice(run.state,'p1')).toBe(true);
    expect(run.state.abilityRuntime!.cardState['shinji-book-master:p1:master.sakura.skill.s3']?.active).not.toBe(true);
    expect(facts()).toHaveLength(1);
    expect(new Set(kit.map(c=>c.definitionId)).size).toBe(kit.length);
  }
});
it('depleting both replacement Sakura seals never triggers the Book again', () => {
  const room=setup(67,'second-depletion','master.kayneth');
  const servant=player(room,'p1').servantCardId;
  submitLastSeal(room);
  lockIn(room);
  const restored=restoreMatchSession(room.serializeSession(),auth('second-depletion'));
  for(const round of [8,9]) {
    advanceAbilityPhase(restored.state,'action',round);
    restored.state.round.prioritySeat=player(restored,'p1').seat;
    activate(restored,'p1','p1-master.sakura.command-spell','command-spell.gain-mana');
    expect(seals(player(restored,'p1')).commandSpells).toBe(9-round);
    lockIn(restored);
    expect(player(restored,'p1')).toMatchObject({masterCardId:sakura,servantCardId:servant,commandSpells:9-round});
  }
  expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='command_seals_adjusted'&&e.abilityId===bookAbility)).toHaveLength(1);
  expect(restored.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.sakura.command-spell')).toHaveLength(1);
});