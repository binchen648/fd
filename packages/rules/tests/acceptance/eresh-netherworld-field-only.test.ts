import { expect, it } from 'vitest';
import { resolve } from 'node:path';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { legacyNetherworldReturnCondition, supportsNetherworldPlacement } from '../../src/ability/battlefield-placement';
import { advanceAbilityPhase, processAbilityEvent } from '../../src/ability/interpreter';
import { resolveBattlefield } from '../../src/core/combat-resolver';
import { restoreMatchSession } from '../../src/match-session';
import { activate, active, card, createPostOpeningSession, dispatch, fixture, humans, player, playPair, referenceSevenServants, rejectAtomically } from './seven-roster-test-helpers';

const protectionId = 'servant.ereshkigal.skill.sc-ereshkigal-2';

let historicalPack: ReturnType<typeof compileExecutableCardPack> | undefined;
function previousProtectionPack() {
  if (!historicalPack) {
    // Compile the current full authored pack with only the immediately prior
    // Protection clauses. Normal compiler hashing and production restore must
    // accept this exact legacy shape, without pinning unrelated future cards.
    const input = compileLoadedPlaytestPack(loadPlaytestContentPack(resolve('data/packs/fd-playtest-v1/pack.json'),
      {workspaceRoot:resolve('.')})).library;
    const protection = input.rules.archives.find(a=>a.id==='servant.ereshkigal')!.cards.find(a=>a.id===protectionId)!;
    const exemption = protection.abilities!.find(a=>a.id==='sc-ereshkigal-2.self-exempt')!;
    const cleanup = protection.abilities!.find(a=>a.id==='sc-ereshkigal-2.return-to-skill-zone')!;
    exemption.printedClause = exemption.printedClause.slice(0, -cleanup.printedClause.length);
    cleanup.conditions = [];
    historicalPack = compileExecutableCardPack(input);
  }
  return structuredClone(historicalPack);
}

it('only accepts the exact historical Protection declaration shape, never a passive or altered combination',()=>{
  const old = previousProtectionPack().cards[protectionId]!;
  expect(supportsNetherworldPlacement(old)).toBe(true);
  expect(old.playKind).toBe('ability_only');
  expect(legacyNetherworldReturnCondition(old)).toEqual({type:'source_phase_ability_used_this_round',abilityId:'sc-ereshkigal-2.self-exempt'});
  const foreign = structuredClone(old); foreign.ownerId='servant.sasaki';
  const passive = structuredClone(old); passive.abilities[2]!.kind='passive';
  const forged = structuredClone(old); forged.abilities[3]!.effects[0]!.to={zone:'hand',owner:'controller'};
  const wrongCondition = structuredClone(old); wrongCondition.abilities[3]!.conditions=[{type:'source_phase_ability_used_this_round',abilityId:'bogus'}];
  for(const card of [foreign,passive,forged,wrongCondition]) {
    expect(supportsNetherworldPlacement(card)).toBe(false);
    expect(legacyNetherworldReturnCondition(card)).toBeUndefined();
  }
});

it.each([0, 8])('does not offer or accept ordinary play of Netherworld Protection at %i mana', mana => {
  const { session, playerId, sourceId } = fixture(protectionId);
  player(session, playerId).mana = mana;
  expect(session.getPlayerView(playerId).legalActions).not.toContainEqual(
    expect.objectContaining({ type: 'stage_attack_card', cardInstanceId: sourceId }),
  );
  rejectAtomically(session, playerId, { type: 'stage_attack_card', cardInstanceId: sourceId });
  rejectAtomically(session, playerId, { type: 'play_card', cardInstanceId: sourceId });
  expect(card(session, sourceId).zone).toBe('skill');
  expect(player(session, playerId).mana).toBe(mana);
});

it('places the same public field entity via the played noble phantasm, not another attack', () => {
  const { session, playerId, sourceId } = fixture('servant.ereshkigal.skill.sc-ereshkigal-3');
  const id = session.state.cards.find(c => c.definitionId === protectionId)!.instanceId;
  playPair(session, playerId, sourceId);
  const openingMana = player(session, playerId).mana;
  const first = session.state.abilityRuntime!.events.length;
  activate(session, playerId, sourceId, 'sc-ereshkigal-3.blooming-netherworld');
  const emitted = session.state.abilityRuntime!.events.slice(first);
  expect(emitted).toContainEqual(expect.objectContaining({ type: 'card_placed', cardInstanceId: id }));
  expect(emitted.some(e => e.type === 'card_played' && e.cardInstanceId === id)).toBe(false);
  expect(player(session, playerId).mana).toBe(openingMana);
  for (const viewerId of [...session.state.players.map(p => p.id), 'spectator:public']) {
    expect(session.getClientProjection(viewerId).view.cards.find(c => c.instanceId === id)).toMatchObject({
      definitionId: protectionId, zone: 'field', boardLocationId: 'miyama_town',
    });
  }
  rejectAtomically(session, playerId, { type: 'activate_ability', cardInstanceId: sourceId, abilityId: 'sc-ereshkigal-3.blooming-netherworld' });
  activate(session, playerId, id, 'sc-ereshkigal-2.self-exempt');
});

it('blocks the optional self-exemption at the shared phase gate after Sasaki declares silence', () => {
  const session = createPostOpeningSession({ seed: 20260907, humanPlayerIds: humans,
    startingServantIds: [...referenceSevenServants.slice(0, 6), 'servant.sasaki'] });
  const protection = session.state.cards.find(c => c.definitionId === protectionId)!;
  const blade = session.state.cards.find(c => c.definitionId === 'servant.sasaki.skill.sc-sasaki-2')!;
  const eresh = player(session, protection.controllerPlayerId), sasaki = player(session, blade.controllerPlayerId);
  session.state.round.activePhase = 'action';
  eresh.locationId = sasaki.locationId = 'miyama_town';
  active(session, blade.instanceId); // bounded state: the blade was played, its silence not yet declared
  const exempt = { type: 'activate_ability' as const, cardInstanceId: protection.instanceId, abilityId: 'sc-ereshkigal-2.self-exempt' };
  session.state.round.prioritySeat = eresh.seat;
  expect(session.getPlayerView(eresh.id).legalActions).toContainEqual(expect.objectContaining(exempt));
  session.state.round.prioritySeat = sasaki.seat;
  activate(session, sasaki.id, blade.instanceId, 'sc-sasaki-2.same-battlefield-silence');
  session.state.round.prioritySeat = eresh.seat;
  expect(session.getPlayerView(eresh.id).legalActions).not.toContainEqual(expect.objectContaining(exempt));
  rejectAtomically(session, eresh.id, exempt);
});


it.each([ [false,false], [true,false], [false,true], [true,true] ] as const)('returns Protection only after its own confirmed exemption (%s), historical definition=%s, including signed restore', (useExemption, historical) => {
  const { session, playerId, sourceId } = fixture('servant.ereshkigal.skill.sc-ereshkigal-3');
  const id = session.state.cards.find(c => c.definitionId === protectionId)!.instanceId;
  if (historical) {
    const runtime=session.state.abilityRuntime!;
    runtime.pack=previousProtectionPack();
    // A current opening witness must reject a replacement pack. This scenario
    // specifically reconstructs the authenticated historical, pre-membership schema.
    expect(()=>restoreMatchSession(session.serializeSession())).toThrow(/Invalid MatchSession state container/);
    delete runtime.openingDeckMembership;
  }
  playPair(session, playerId, sourceId);
  activate(session, playerId, sourceId, 'sc-ereshkigal-3.blooming-netherworld');
  const abilityId = 'sc-ereshkigal-2.self-exempt';
  expect(session.getPlayerView(playerId).legalActions).toContainEqual(expect.objectContaining({
    type: 'activate_ability', cardInstanceId: id, abilityId,
  }));
  expect(session.state.abilityRuntime!.ongoingEffects.some(e => e.abilityId === abilityId && e.sourceCardId === id)).toBe(false);
  if (useExemption) activate(session, playerId, id, abilityId);
  const opponent = session.state.players.find(p => p.id !== playerId)!;
  opponent.locationId = 'miyama_town';
  for (const p of session.state.players) if (p.id !== playerId && p.id !== opponent.id) {
    p.status = 'eliminated'; delete p.locationId;
  }
  session.state.round.activePhase = 'battle';
  const snapshot = session.serializeSession();
  const restored = restoreMatchSession(snapshot);
  expect(restored.state.abilityRuntime!.pack).toEqual(snapshot.state.abilityRuntime!.pack);
  expect(restored.state.abilityRuntime!.openingDeckMembership).toEqual(snapshot.state.abilityRuntime!.openingDeckMembership);
  if(historical)expect(restored.state.abilityRuntime!.openingDeckMembership).toBeUndefined();
  const changed = structuredClone(snapshot);
  changed.state.abilityRuntime!.usedAbilities['tampered-eresh-audit'] = 1;
  expect(() => restoreMatchSession(changed)).toThrow();
  (restored as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  expect(card(restored,id).zone).toBe(useExemption ? 'skill' : 'field');
  expect(restored.state.abilityRuntime!.cardState[id]!.active).toBe(!useExemption);
  expect(restored.state.abilityRuntime!.events.filter(e => e.type === 'source_card_moved' &&
    e.sourceCardId === id && e.abilityId === 'sc-ereshkigal-2.return-to-skill-zone')).toHaveLength(useExemption ? 1 : 0);
  if (!useExemption) {
    advanceAbilityPhase(restored.state,'action',restored.state.round.roundNumber+1);
    expect(card(restored,id).zone).toBe('field');
    expect(restored.state.abilityRuntime!.cardState[id]).toMatchObject({ active:true, boardLocationId:'miyama_town' });
    const retainedRound = restored.state.round.roundNumber;
    player(restored,playerId).locationId = 'miyama_town';
    player(restored,opponent.id).locationId = 'miyama_town';
    restored.state.currentSituationModifiers = [{sourceId:'eresh-retained-round',targetTag:'特殊',value:2}];
    const result = resolveBattlefield(restored.state, {battlefieldId:'miyama_town',participants:[
      {playerId,totalPower:4,attackTags:['特殊']},
      {playerId:opponent.id,totalPower:4,attackTags:['特殊']},
    ]}).nextState.battleResults.at(-1)!;
    for (const participant of result.participantBreakdowns) {
      expect(participant.modifiers.filter(m=>m.source==='situation').reduce((n,m)=>n+m.value,0)).toBe(-2);
    }
    const mana = player(restored,playerId).mana;
    processAbilityEvent(restored.state, {id:'eresh-next-round-deployment',type:'after_player_deployed_to_battlefield',playerId:opponent.id,locationId:'miyama_town'});
    expect(player(restored,playerId).mana).toBe(mana+1);
    restored.state.round.prioritySeat = player(restored,playerId).seat;
    activate(restored,playerId,id,abilityId);
    expect(restored.state.abilityRuntime!.ongoingEffects).toContainEqual(expect.objectContaining({sourceCardId:id,abilityId,startRound:retainedRound}));
    restored.state.battleResults = [];
    restored.state.round.activePhase = 'battle';
    (restored as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    // The tied second battle opens the opponent's optional Artoria trigger first.
    // Finish that real response before testing the phase-wide terminal.
    const window = restored.state.abilityRuntime!.responseWindows.find(w => w.group?.groupId === 'artoriac-pilgrim-unique-on-win');
    expect(window).toBeDefined();
    dispatch(restored,window!.controllerId,{type:'decline_this_window',windowId:window!.id});
    if (card(restored,id).zone === 'field') (restored as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(card(restored,id).zone).toBe('skill');
    expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='source_card_moved' && e.sourceCardId===id &&
      e.abilityId==='sc-ereshkigal-2.return-to-skill-zone')).toHaveLength(1);
  }
});
