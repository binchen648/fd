import { expect, it } from 'vitest';
import { hasSakuraCorruptedChalice } from '../../src/ability/sakura-master';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import { targetNativeLateServant } from '../acceptance/late-servant-seed';
import { activate, createPostOpeningSession, dispatch, humans, player, referenceSevenServants, rejectAtomically } from '../acceptance/seven-roster-test-helpers';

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
  const session = targetNativeLateServant('servant.shakespeare',84,seed=>{
    const session = setup(seed, 'late-shakespeare');
    submitLastSeal(session);
    return session;
  },lockIn);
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
it('converted Sakura keeps ordinary eight-mana qualification until the real R8-end Chalice activation', () => {
  const scope='converted-sakura-eight-mana';
  let room=setup(67,scope,'master.kayneth');
  const owner=()=>player(room,'p1');
  const first='p1-servant.artoriac.skill.sc-artoriac-1', second='p1-servant.artoriac.skill.sc-artoriac-2';
  const chalice='shinji-book-master:p1:master.sakura.skill.s4';
  const faceUp=(cardInstanceId:string)=>({type:'stage_attack_card' as const,cardInstanceId,faceDown:false});
  const legal=()=>room.getPlayerView('p1').legalActions;
  const prepareAction=(round:number)=>{
    advanceAbilityPhase(room.state,'action',round);
    const s=room.state;
    s.eventPlacements=[];s.currentSituationModifiers=[];s.round.prioritySeat=owner().seat;
    owner().locationId='miyama_town';
    initializeActionTurns(s);
    dispatch(room,'p1',{type:'skip_normal_move'});
  };
  const stageHandDark=()=>{
    const offer=legal().find(a=>a.type==='stage_attack_card'&&a.faceDown&&room.state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));
    expect(offer).toBeDefined();dispatch(room,'p1',offer!);
  };
  submitLastSeal(room);lockIn(room);
  expect(owner()).toMatchObject({masterCardId:sakura,servantCardId:'servant.artoriac',mana:4,commandSpells:2});
  expect(room.state.abilityRuntime!.cardState[chalice]?.active).toBe(false);
  expect(hasSakuraCorruptedChalice(room.state,'p1')).toBe(false);
  room=restoreMatchSession(room.serializeSession(),auth(scope));
  prepareAction(8);
  const definition=room.state.abilityRuntime!.pack.cards['servant.artoriac.skill.sc-artoriac-1'];
  expect(definition?.playRequirements).toContainEqual(expect.objectContaining({type:'skill_zone_mana_at_least',value:8}));
  expect(definition?.cardFace.cost).toBe(3);
  expect(room.state.cards.find(c=>c.instanceId===first)?.zone).toBe('skill');
  for(const mana of [4,7]){
    owner().mana=mana;
    expect(legal().some(a=>(a.type==='stage_attack_card'||a.type==='play_card')&&a.cardInstanceId===first)).toBe(false);
    rejectAtomically(room,'p1',faceUp(first));
    rejectAtomically(room,'p1',{type:'play_card',cardInstanceId:first,faceDown:false});
  }
  owner().mana=8;
  expect(legal().some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===first&&!a.faceDown)).toBe(true);
  dispatch(room,'p1',faceUp(first));stageHandDark();
  owner().mana=7;
  expect(legal().some(a=>a.type==='confirm_staged_attack')).toBe(false);
  rejectAtomically(room,'p1',{type:'confirm_staged_attack'});
  owner().mana=8;
  dispatch(room,'p1',{type:'confirm_staged_attack'});
  expect(owner().mana).toBe(5);
  expect(room.state.abilityRuntime!.cardState[first]?.paidManaOnPlay).toBe(3);
  expect(hasSakuraCorruptedChalice(room.state,'p1')).toBe(false);
  // The real round-end transition, not a hand-seeded active flag, activates the Chalice.
  for(const p of room.state.players)p.vp=p.id==='p1'?30:p.seat===2?35:p.seat===3?32:p.seat===4?31:10;
  lockIn(room);
  expect(hasSakuraCorruptedChalice(room.state,'p1')).toBe(true);
  expect(room.state.abilityRuntime!.cardState[chalice]?.active).toBe(true);
  room=restoreMatchSession(room.serializeSession(),auth(scope));
  prepareAction(9);owner().mana=4;
  expect(hasSakuraCorruptedChalice(room.state,'p1')).toBe(true);
  expect(room.state.abilityRuntime!.pack.cards['servant.artoriac.skill.sc-artoriac-2']?.playRequirements).toContainEqual(expect.objectContaining({type:'skill_zone_mana_at_least',value:8}));
  expect(legal().some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===second&&!a.faceDown)).toBe(true);
  dispatch(room,'p1',faceUp(second));stageHandDark();stageHandDark();
  dispatch(room,'p1',{type:'confirm_staged_attack'});
  expect(owner().mana).toBe(4);
  expect(room.state.abilityRuntime!.cardState[second]?.paidManaOnPlay).toBe(0);
  expect(room.state.abilityRuntime!.attackPlayFacts?.filter(f=>f.playerId==='p1'&&f.round===9)).toHaveLength(3);
},30000);

it.each([true,false])('native Medusa Mystic Eyes honors the eight-mana gate in round 6 (converted Sakura=%s)', converted=>{
  const scope='medusa-eyes-eight-'+converted;
  let room=converted
    ? createPostOpeningSession({...auth(scope),seed:67,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.shinji','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.medusa','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],randomizeInitialSeats:false})
    : createPostOpeningSession({...auth(scope),seed:67,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.sakura','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.medusa','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],randomizeInitialSeats:false});
  const owner=()=>player(room,'p1');
  if(converted){
    advanceAbilityPhase(room.state,'action',5);room.state.round.prioritySeat=owner().seat;
    room.state.eventPlacements=[];room.state.currentSituationModifiers=[];
    owner().locationId='miyama_town';owner().mana=6;seals(owner()).commandSpells=1;
    submitLastSeal(room);lockIn(room);
    expect(owner()).toMatchObject({masterCardId:sakura,servantCardId:'servant.medusa',mana:4,commandSpells:2});
    expect(room.state.abilityRuntime!.cardState['shinji-book-master:p1:master.sakura.skill.s4']?.active).toBe(false);
    room=restoreMatchSession(room.serializeSession(),auth(scope));
  }
  advanceAbilityPhase(room.state,'action',6);
  const s=room.state,id='p1-servant.medusa.skill.sc-medusa-2';
  s.eventPlacements=[];s.currentSituationModifiers=[];s.round.prioritySeat=owner().seat;
  owner().locationId='miyama_town';owner().mana=6;initializeActionTurns(s);
  dispatch(room,'p1',{type:'skip_normal_move'});
  expect(hasSakuraCorruptedChalice(s,'p1')).toBe(false);
  expect(s.cards.find(c=>c.instanceId===id)).toMatchObject({definitionId:'servant.medusa.skill.sc-medusa-2',zone:'skill'});
  const def=s.abilityRuntime!.pack.cards['servant.medusa.skill.sc-medusa-2'];
  expect(def?.cardFace).toMatchObject({cost:4,basePower:1});
  const stage={type:'stage_attack_card' as const,cardInstanceId:id,faceDown:false};
  const stageDarkHand=()=>{
    const offer=room.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));
    expect(offer).toBeDefined();dispatch(room,'p1',offer!);
  };
  const offeredAtSix=room.getPlayerView('p1').legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===id&&!a.faceDown);
  const before=structuredClone(s);
  const attempt=room.dispatchPlayerAction('p1',stage);
  if(attempt.ok){
    // If this regression reappears, reproduce the actual old payment to make
    // the failure distinguish an eight-mana admission bug from free payment.
    stageDarkHand();dispatch(room,'p1',{type:'confirm_staged_attack'});
  }
  expect(attempt.ok,JSON.stringify({offeredAtSix,mana:owner().mana,paid:s.abilityRuntime!.cardState[id]?.paidManaOnPlay})).toBe(false);
  expect(s).toEqual(before);expect(offeredAtSix).toBe(false);
  expect(def?.playRequirements).toContainEqual(expect.objectContaining({type:'skill_zone_mana_at_least',value:8}));
  rejectAtomically(room,'p1',{type:'play_card',cardInstanceId:id,faceDown:false});
  owner().mana=8;
  expect(room.getPlayerView('p1').legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===id&&!a.faceDown)).toBe(true);
  dispatch(room,'p1',stage);stageDarkHand();dispatch(room,'p1',{type:'confirm_staged_attack'});
  expect(owner().mana).toBe(4);
  expect(s.abilityRuntime!.cardState[id]?.paidManaOnPlay).toBe(4);
  expect(s.cards.find(c=>c.instanceId===id)?.zone).toBe('attack_area');
},30000);
