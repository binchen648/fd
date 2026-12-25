import { describe, expect, it } from 'vitest';
import type { GameState } from '../../src/ability/types';
import { advanceAbilityPhase, dispatchAbilityCommand, getLegalActions, initializeActionTurns,
  isBattleLossUnpreventableVpTriggerSemantic, processAbilityEvent } from '../../src/ability/interpreter';
import { THRUD, THRUD_TERMINAL } from '../../src/ability/thrud-terminal-close';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const auth = { persistenceSecret: 'committed-terminal-source-gate-test', persistenceScope: 'committed-terminal-source-gate-test' };
const independent = [
  ['servant.tomoe.skill.sc-tomoe-1', 'sc-tomoe-1.penalty-on-defeat', -5],
  ['servant.euryale.skill.sc-euryale-1', 'servant.euryale.skill.sc-euryale-1.loss-penalty', -5],
  ['servant.tristan.skill.sc-tristan-3', 'servant.tristan.skill.sc-tristan-3.loss-penalty', -5],
  ['servant.chiron.skill.sc-chiron-1', 'servant.chiron.skill.sc-chiron-1.loss-penalty', -5],
  ['servant.robin.skill.sc-robin-1', 'servant.robin.skill.sc-robin-1.loss-penalty', -5],
  ['servant.gil.skill.sc-gil-1', 'servant.gil.skill.sc-gil-1.loss-penalty', -5],
  ['servant.atalanta.skill.sc-atalanta-3', 'servant.atalanta.skill.sc-atalanta-3.loss-penalty', -5],
  ['servant.baobhan.skill.sc-baobhan-3', 'servant.baobhan.skill.sc-baobhan-3.loss-penalty', -5],
  ['servant.emiya-alt.skill.sc-emiya-alt-1', 'servant.emiya-alt.skill.sc-emiya-alt-1.loss-penalty', -5],
  ['servant.ishtar.skill.sc-ishtar-3', 'servant.ishtar.skill.sc-ishtar-3.loss-penalty', -5],
  ['servant.napoleon.skill.sc-napoleon-3', 'servant.napoleon.skill.sc-napoleon-3.loss-penalty', -5],
  ['master.sion.skill.s7', 'sion.s7.independent-loss', -3],
  ['master.sion.skill.new-chaldea.independent-action', 'sion.new-chaldea.independent-action.2', -5],
] as const;

function room(servant: string, master?: string) {
  const session = createMatchSession({ ...auth, seed: 394, humanPlayerIds: humans, preserveRosterOrder: true,
    startingMasterIds: master ? [master, ...referenceSevenMasters.filter(id => id !== master).slice(0, 6)] : referenceSevenMasters,
    startingServantIds: [servant, ...referenceSevenServants.filter(id => id !== servant).slice(0, 6)] });
  finishOpening(session);
  const s = session.state;
  const actor = s.players.find(p => p.servantCardId === servant && (!master || p.masterCardId === master))!;
  expect(actor, `${servant}/${master ?? ''}`).toBeDefined();
  return { session, s, actorId: actor.id, opponentId: s.players.find(p => p.id !== actor.id)!.id };
}
function send(s: GameState, actorId: string, command: Parameters<typeof dispatchAbilityCommand>[2]) {
  const result = dispatchAbilityCommand(s, actorId, command);
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
}
function action(s: GameState, actorId: string, opponentId: string) {
  const actor = s.players.find(p => p.id === actorId)!;
  actor.mana = 20; actor.vp = 10; actor.locationId = 'miyama_town';
  s.players.find(p => p.id === opponentId)!.locationId = 'miyama_town';
  s.eventPlacements = []; s.currentSituationModifiers = [];
  Object.assign(s.round, { activePhase: 'action', prioritySeat: actor.seat, startingSeat: actor.seat });
  initializeActionTurns(s);
  send(s, actorId, { type: 'skip_normal_move' });
}
function play(s: GameState, actorId: string, sourceId: string, faceDown = false) {
  send(s, actorId, { type: 'stage_attack_card', cardInstanceId: sourceId, faceDown });
  const actions = getLegalActions(s, actorId);
  if (!actions.some(a => a.type === 'confirm_staged_attack')) {
    const companion = actions.find(a => a.type === 'stage_attack_card' && a.cardInstanceId !== sourceId && a.faceDown === true);
    expect(companion).toBeDefined();
    send(s, actorId, companion!);
  }
  send(s, actorId, { type: 'confirm_staged_attack' });
  expect(s.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({ instanceId: sourceId,
    definitionId: s.cards.find(c => c.instanceId === sourceId)!.definitionId, playerId: actorId, round: s.round.roundNumber, faceDown }));
}
function retire(s: GameState, sourceId: string, zone = 'removed_from_game') {
  s.cards.find(c => c.instanceId === sourceId)!.zone = zone;
  if (s.abilityRuntime!.cardState[sourceId]) { s.abilityRuntime!.cardState[sourceId]!.active = false; s.abilityRuntime!.cardState[sourceId]!.faceDown = true; }
}
function lose(s: GameState, actorId: string, opponentId: string, ordinal: number) {
  s.round.activePhase = 'battle';
  const phase = `battle-phase:${s.round.roundNumber}`, battle = `${phase}:battle:miyama_town:${ordinal}`, result = `${battle}:result`;
  processAbilityEvent(s, { id: result, resultId: result, battleId: battle, battlePhaseResolutionId: phase,
    type: 'after_battle_result_determined', battlefieldId: 'miyama_town', locationId: 'miyama_town',
    battleParticipantIds: [opponentId, actorId], battleResult: { winners: [opponentId], loserIds: [actorId] } });
  expect(s.abilityRuntime!.trustedBattleResultSnapshots?.[result]?.loserIds).toContain(actorId);
}
const vp = (s: GameState, actorId: string) => s.players.find(p => p.id === actorId)!.vp;
function prepareIndependent(definitionId: string) {
  const isMaster = definitionId.startsWith('master.');
  const { session, s, actorId, opponentId } = room(isMaster ? 'servant.atalanta' : definitionId.split('.skill.')[0]!, isMaster ? 'master.sion' : undefined);
  if (definitionId === 'master.sion.skill.s7') {
    const owner = s.players.find(p => p.id === actorId)!;
    const school = s.cards.find(c => c.ownerPlayerId === actorId && c.definitionId === 'master.sion.skill.s3')!;
    const core = s.cards.find(c => c.ownerPlayerId === actorId && c.definitionId === 'master.sion.skill.s1')!;
    s.abilityRuntime!.cardState[school.instanceId]!.sionCafeteriaExperience = 2;
    Object.assign(s.round, { roundNumber: 3, activePhase: 'preparation', prioritySeat: owner.seat, startingSeat: owner.seat });
    send(s, actorId, { type: 'activate_ability', cardInstanceId: core.instanceId, abilityId: 'sion.s1.train-class-ex' });
  }
  if (definitionId === 'master.sion.skill.new-chaldea.independent-action') {
    // Same bounded formal skill-zone admission fixture as master-attack-playkind-admission; no play receipt is fabricated.
    const existing = s.cards.find(c => c.ownerPlayerId === actorId && c.definitionId === definitionId);
    const skill = existing ?? { instanceId: `${actorId}-${definitionId}`, definitionId, ownerPlayerId: actorId,
      controllerPlayerId: actorId, zone: 'skill', visibility: { scope: 'owner_only' as const, ownerPlayerId: actorId } };
    if (!existing) s.cards.push(skill); else skill.zone = 'skill';
    s.abilityRuntime!.cardState[skill.instanceId] = { active: false, faceDown: false, playedRound: 0 };
  }
  const source = s.cards.find(c => c.ownerPlayerId === actorId && c.definitionId === definitionId)!;
  expect(source).toBeDefined();
  action(s, actorId, opponentId);
  return { session, s, actorId, opponentId, sourceId: source.instanceId };
}

describe('retired committed terminal sources', () => {
  it.each(independent)('%s settles its actual same-round played penalty once after removal', (definitionId, abilityId, delta) => {
    const { session, s, actorId, opponentId, sourceId } = prepareIndependent(definitionId);
    expect(isBattleLossUnpreventableVpTriggerSemantic(s.abilityRuntime!.pack.cards[definitionId]!.abilities.find(a => a.id === abilityId)!)).toBe(true);
    play(s, actorId, sourceId);
    retire(s, sourceId);
    s.abilityRuntime!.preventEffects = true;
    // Verify signed restore preserves the true play before a trusted result on one representative native card.
    const state = definitionId === independent[0][0] ? restoreMatchSession(session.serializeSession(), auth).state : s;
    expect(state.abilityRuntime!.attackPlayFacts?.some(f => f.instanceId === sourceId && f.round === state.round.roundNumber)).toBe(true);
    const before = vp(state, actorId);
    lose(state, actorId, opponentId, 1);
    expect(vp(state, actorId)).toBe(before + delta);
    expect(state.abilityRuntime!.events.filter(e => e.type === 'victory_points_adjusted' && e.sourceCardId === sourceId && e.abilityId === abilityId)).toEqual([
      expect.objectContaining({ delta, unpreventable: true }),
    ]);
    lose(state, actorId, opponentId, 2);
    expect(vp(state, actorId)).toBe(before + delta);
    state.round.roundNumber++;
    lose(state, actorId, opponentId, 1);
    expect(vp(state, actorId)).toBe(before + delta);
  }, 40_000);

  it.each([false, true])('accepts the real optional regularHand receipt only for a face-up play (%s)', faceDown => {
    const { s, actorId, opponentId } = room('servant.tomoe', 'master.peperoncino');
    advanceAbilityPhase(s, 'preparation');
    expect(s.modeState?.indiaEraCycle).toBeDefined();
    const source = s.cards.find(c => c.definitionId === independent[0][0] && c.ownerPlayerId === actorId)!;
    // Bounded hand-zone fixture; the actual India regular-play path must write regularHand itself.
    source.zone = 'hand'; source.visibility = { scope: 'owner_only', ownerPlayerId: actorId };
    action(s, actorId, opponentId);
    if (faceDown) {
      const rejected = dispatchAbilityCommand(s, actorId, { type: 'stage_attack_card', cardInstanceId: source.instanceId, faceDown: true });
      expect(rejected.rejection?.code).toBe('illegal_face_down');
      expect(s.abilityRuntime!.attackPlayFacts?.some(f => f.instanceId === source.instanceId)).not.toBe(true);
    } else {
      play(s, actorId, source.instanceId);
      expect(s.abilityRuntime!.attackPlayFacts).toContainEqual({ instanceId: source.instanceId, definitionId: source.definitionId,
        playerId: actorId, round: s.round.roundNumber, faceDown: false, regularHand: true });
    }
    retire(s, source.instanceId);
    lose(s, actorId, opponentId, 1);
    expect(vp(s, actorId)).toBe(faceDown ? 10 : 5);
  }, 40_000);

  it('does not turn a signed dark historical record into a face-up commitment after reveal and retirement', () => {
    const { session, s, actorId, opponentId, sourceId } = prepareIndependent(independent[0][0]);
    play(s, actorId, sourceId);
    // Bounded negative save fixture, not a legal production play route: Independent Action
    // cannot actually be played dark. Model a dark historical record followed by a reveal,
    // with the live-facing raw flag public/face-up even after retirement.
    const fact = s.abilityRuntime!.attackPlayFacts!.find(f => f.instanceId === sourceId)!;
    fact.faceDown = true;
    retire(s, sourceId);
    s.abilityRuntime!.cardState[sourceId]!.faceDown = false;
    const restored = restoreMatchSession(session.serializeSession(), auth).state;
    expect(restored.abilityRuntime!.attackPlayFacts!.find(f => f.instanceId === sourceId)?.faceDown).toBe(true);
    expect(restored.abilityRuntime!.cardState[sourceId]?.faceDown).toBe(false);
    lose(restored, actorId, opponentId, 1);
    expect(vp(restored, actorId)).toBe(10);
  }, 40_000);

  it('does not turn playedRound alone, forged losses or outside-game cards into a new trigger', () => {
    const { s, actorId, opponentId, sourceId } = prepareIndependent(independent[0][0]);
    retire(s, sourceId);
    s.abilityRuntime!.cardState[sourceId] = { active: false, faceDown: false, playedRound: s.round.roundNumber };
    expect(s.abilityRuntime!.attackPlayFacts?.some(f => f.instanceId === sourceId)).not.toBe(true);
    lose(s, actorId, opponentId, 1);
    expect(vp(s, actorId)).toBe(10);
    const outside = prepareIndependent(independent[0][0]);
    play(outside.s, outside.actorId, outside.sourceId);
    retire(outside.s, outside.sourceId, 'outside_game');
    lose(outside.s, outside.actorId, outside.opponentId, 1);
    expect(vp(outside.s, outside.actorId)).toBe(10);
    const forged = prepareIndependent(independent[0][0]);
    play(forged.s, forged.actorId, forged.sourceId);
    retire(forged.s, forged.sourceId);
    // Historical loss settlement is not permission to declare a new action on the retired card.
    const newAction = {type:'activate_ability',cardInstanceId:forged.sourceId,abilityId:'sc-tomoe-1.independent-action'} as const;
    expect(getLegalActions(forged.s, forged.actorId)).not.toContainEqual(newAction);
    expect(dispatchAbilityCommand(forged.s, forged.actorId, newAction).ok).toBe(false);
    forged.s.round.activePhase = 'battle';
    processAbilityEvent(forged.s, { id: 'unauthenticated-loss', type: 'after_controller_loses_battle', playerId: forged.actorId });
    expect(vp(forged.s, forged.actorId)).toBe(10);
  }, 40_000);

  it.each(['declared', 'never-declared', 'declared-and-played'] as const)('Gawain round-end mana debt follows a real advance declaration (%s)', mode => {
    const { session, s: originalState, actorId, opponentId } = room('servant.gawain');
    let s = originalState;
    const declared = mode !== 'never-declared';
    const owes = mode === 'declared';
    const actor = s.players.find(p => p.id === actorId)!;
    const source = s.cards.find(c => c.definitionId === 'servant.gawain.skill.sc-gawain-2' && c.ownerPlayerId === actorId)!;
    actor.locationId = 'miyama_town'; actor.mana = 3;
    Object.assign(s.round, { activePhase: 'advance', prioritySeat: actor.seat });
    if (declared) send(s, actorId, { type: 'activate_ability', cardInstanceId: source.instanceId, abilityId: 'sc-gawain-2.advance-promise' });
    if (mode === 'declared-and-played') { action(s, actorId, opponentId); play(s, actorId, source.instanceId); }
    const mana = () => s.players.find(p => p.id === actorId)!.mana;
    const before = mana();
    retire(s, source.instanceId);
    if (owes) {
      const key = `${source.instanceId}:sc-gawain-2.advance-promise`;
      expect(s.abilityRuntime!.usedAbilities[key]).toBe(s.round.roundNumber);
      s = restoreMatchSession(session.serializeSession(), auth).state;
      expect(s.abilityRuntime!.usedAbilities[key]).toBe(s.round.roundNumber);
      expect(s.abilityRuntime!.abilityUsage[`${key}:round:${s.round.roundNumber}`]).toBe(1);
    }
    advanceAbilityPhase(s, 'round_end');
    expect(mana()).toBe(owes ? 0 : before);
    const count = () => s.abilityRuntime!.events.filter(e => e.type === 'mana_adjusted' && e.sourceCardId === source.instanceId && e.abilityId === 'sc-gawain-2.settle-promise').length;
    expect(count()).toBe(owes ? 1 : 0);
    processAbilityEvent(s, { id: 'another-round-end', type: 'round_end' });
    expect(count()).toBe(owes ? 1 : 0);
  }, 40_000);

  it.each([true, false])('Thrud closes other active commanders only after a real play (%s)', played => {
    const { session, s, actorId, opponentId } = room('servant.valkyrie');
    const actor = s.players.find(p => p.id === actorId)!;
    actor.locationId = 'miyama_town'; actor.mana = 20;
    Object.assign(s.round, { activePhase: 'advance', prioritySeat: actor.seat });
    const s1 = s.cards.find(c => c.definitionId === 'servant.valkyrie.skill.sc-valkyrie-1' && c.ownerPlayerId === actorId)!;
    send(s, actorId, { type: 'activate_ability', cardInstanceId: s1.instanceId, abilityId: 'sc-valkyrie-1.maiden-descent' });
    const choice = s.abilityRuntime!.pendingDecision!;
    send(s, actorId, { type: 'choose_target', decisionId: choice.id, selectedIds: [played ? `${THRUD}::hand` : `${THRUD}::attack_area`, 'card.x-commanderhildr::attack_area', 'card.x-commanderortlinde::attack_area'] });
    const thrud = s.cards.find(c => c.ownerPlayerId === actorId && c.definitionId === THRUD)!;
    expect(thrud).toBeDefined();
    action(s, actorId, opponentId);
    if (played) play(s, actorId, thrud.instanceId);
    // Bounded battlefield fixture: the other two genuine commander instances belong to the opposing side.
    // The real battle result removes the loser Thrud; only its committed on-play terminal can close the winners.
    const targets = s.cards.filter(c => c.ownerPlayerId === actorId && ['card.x-commanderhildr', 'card.x-commanderortlinde'].includes(c.definitionId));
    expect(targets).toHaveLength(2);
    for (const target of targets) { target.controllerPlayerId = opponentId; target.ownerPlayerId = opponentId; }
    for (const p of s.players) p.locationId = p.id === actorId || p.id === opponentId ? 'miyama_town' : 'recon';
    // Seed the opposing attack area using its actual basic deck cards, as the existing commander loss regression does.
    for (const c of s.cards.filter(c => c.ownerPlayerId === opponentId && ['hand','deck'].includes(c.zone) &&
      s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')) {
      c.zone = 'attack_area'; c.visibility = { scope: 'public' };
      s.abilityRuntime!.cardState[c.instanceId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };
    }
    s.round.activePhase = 'battle';
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(session.battleHistory.find(b => b.battlefieldId === 'miyama_town')?.winnerPlayerIds).toEqual([opponentId]);
    expect(s.cards.find(c=>c.instanceId===thrud.instanceId)?.zone).toBe('removed_from_game');
    expect(s.abilityRuntime!.events.filter(e=>e.type==='effect_resolved' && e.sourceCardId===thrud.instanceId && e.abilityId===THRUD_TERMINAL)).toHaveLength(played ? 1 : 0);
    expect(s.abilityRuntime!.cardState[thrud.instanceId]?.faceDown).toBe(true);
    if (played) {
      const events=s.abilityRuntime!.events;
      const removal=events.findIndex(e=>e.sourceCardId===thrud.instanceId && e.abilityId===`${THRUD}.remove-on-battle-loss` && e.type==='visual_card_transition_committed');
      const settled=events.findIndex(e=>e.sourceCardId===thrud.instanceId && e.abilityId===THRUD_TERMINAL && e.type==='effect_resolved');
      expect(removal).toBeGreaterThanOrEqual(0);
      expect(settled).toBeGreaterThan(removal);
    }
    for (const target of targets) expect(s.abilityRuntime!.events.some(e=>e.type==='attack_closed' && e.sourceCardId===target.instanceId)).toBe(played);
    const phaseId = `battle-phase:${s.round.roundNumber}`;
    processAbilityEvent(s, {id:`${phaseId}:after_battle_ended`, type:'after_battle_ended', battlePhaseResolutionId:phaseId});
    expect(s.abilityRuntime!.events.filter(e=>e.type==='effect_resolved' && e.sourceCardId===thrud.instanceId && e.abilityId===THRUD_TERMINAL)).toHaveLength(played ? 1 : 0);
    expect(session.state).toBe(s);
  }, 40_000);
});
