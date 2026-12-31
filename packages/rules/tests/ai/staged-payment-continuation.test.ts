import { expect, it, vi } from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { finishOpeningSession } from '../../../../e2e/support/fixed-roster-fixture';

const gareth = 'servant.gareth.skill.sc-gareth-3';
const emiya = 'servant.emiya-alt.skill.sc-emiya-alt-3';
function setup(servant: 'servant.gareth' | 'servant.emiya-alt', throwing = false) {
  const session = servant === 'servant.gareth' ? createMatchSession({
    seed: 73, preserveRosterOrder: true, randomizeInitialSeats: false,
    aiPolicy: throwing ? { decide() { throw Error('test policy failure'); } } : undefined,
    startingMasterIds: ['master.kayneth','master.maiya','master.gatou','master.kiritsugu','master.irisviel','master.shinji','master.olga-marie'],
    startingServantIds: ['servant.artoriac','servant.drake','servant.achilles','servant.gareth','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    humanPlayerIds: ['p7'],
  }) : createMatchSession({
    seed: 73, preserveRosterOrder: true, randomizeInitialSeats: false,
    aiPolicy: throwing ? { decide() { throw Error('test policy failure'); } } : undefined,
    startingMasterIds: ['master.kayneth','master.maiya','master.gatou','master.kiritsugu','master.irisviel','master.shinji','master.olga-marie'],
    startingServantIds: ['servant.artoriac','servant.drake','servant.achilles','servant.emiya-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    humanPlayerIds: ['p7'],
  });
  finishOpeningSession(session);
  const s = session.state, p = s.players[3]!;
  for (const player of s.players) player.locationId = [p.id, s.players[0]!.id].includes(player.id) ? 'shinto' : 'miyama_town';
  s.eventPlacements = []; s.currentSituationModifiers = []; delete s.currentSituationCardId;
  p.mana = 10;
  const runtime = s.abilityRuntime!;
  if (!runtime.revealedServants.includes(p.id)) runtime.revealedServants.push(p.id);
  for (const c of s.cards.filter(c => c.controllerPlayerId === p.id && c.zone === 'hand')) c.zone = 'deck';
  function move(id: string, zone: 'hand' | 'discard') {
    const c = s.cards.find(c => c.controllerPlayerId === p.id && c.zone === 'deck' && c.definitionId === id)!;
    expect(c).toBeDefined(); c.zone = zone;
    return c.instanceId;
  }
  const magic = move('card.carda1','hand'), strength = move('card.cardb2','hand');
  const discards = servant === 'servant.emiya-alt' ? [move('card.carda2','discard'),move('card.cardq1','discard')] : [];
  const source = s.cards.find(c => c.controllerPlayerId === p.id && c.definitionId === (servant === 'servant.gareth' ? gareth : emiya))!.instanceId;
  advanceAbilityPhase(s,'action',s.round.roundNumber); initializeActionTurns(s); s.round.prioritySeat = p.seat;
  expect(session.dispatchPlayerAction(p.id,{type:'skip_normal_move'}).ok).toBe(true);
  return { session,s,p,source,magic,strength,discards };
}
it('Kiritsugu/Gareth stock AI completes the pre-staging discard rather than repeating stage/cancel', () => {
  const { session,s,p,source,magic } = setup('servant.gareth');
  expect(session.stepAiOnce()).toMatchObject({acted:true,playerId:p.id,actionType:'stage_attack_card'});
  const pending = s.abilityRuntime!.pendingDecision!;
  expect(pending.target.id).toBe('gareth-lance-discard');
  expect(pending.min).toBe(0);
  expect(session.getPlayerView(p.id).stagedAttacks ?? []).toEqual([]);
  expect(session.stepAiOnce()).toMatchObject({acted:true,playerId:p.id,actionType:'choose_target'});
  expect(session.getPlayerView(p.id).stagedAttacks?.[0]?.cards.some(c=>c.cardInstanceId===source)).toBe(true);
  for(let i=0;i<8&&s.round.prioritySeat===p.seat;i++) expect(session.stepAiOnce().acted).toBe(true);
  expect(s.cards.find(c=>c.instanceId===source)?.zone).toBe('attack_area');
  expect(s.cards.find(c=>c.instanceId===magic)?.zone).toBe('discard');
  expect(s.round.prioritySeat).not.toBe(p.seat);
});
it('Gareth human can cancel, but deterministic AI fallback completes the same payment', () => {
  const { session,s,p,source } = setup('servant.gareth',true);
  const stage=()=>expect(session.dispatchPlayerAction(p.id,{type:'stage_attack_card',cardInstanceId:source}).ok).toBe(true);
  stage();
  expect(session.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:[]}).ok).toBe(true);
  expect(session.getPlayerView(p.id).stagedAttacks ?? []).toEqual([]);
  stage();
  const warn = vi.spyOn(console,'warn').mockImplementation(()=>{});
  try { expect(session.stepAiOnce()).toMatchObject({acted:true,actionType:'choose_target',summary:'ai.fallback'}); }
  finally { warn.mockRestore(); }
  expect(session.getPlayerView(p.id).stagedAttacks?.[0]?.cards.some(c=>c.cardInstanceId===source)).toBe(true);
});
it('Emiya Alter additional attack pays exactly two own discard cards in AI continuation', () => {
  const { session,s,p,source,magic,strength,discards } = setup('servant.emiya-alt');
  for(const id of [magic,strength,source]) expect(session.dispatchPlayerAction(p.id,{type:'stage_attack_card',cardInstanceId:id}).ok).toBe(true);
  const pending=s.abilityRuntime!.pendingDecision!;
  expect(pending.target.id).toBe('additional_discard_play_payment');
  expect(pending.candidates).toEqual([...discards].sort());
  expect(session.stepAiOnce()).toMatchObject({acted:true,actionType:'choose_target'});
  expect(session.getPlayerView(p.id).stagedAttacks?.[0]?.cards.some(c=>c.cardInstanceId===source)).toBe(true);
  expect(session.dispatchPlayerAction(p.id,{type:'confirm_staged_attack'}).ok).toBe(true);
  expect(s.cards.find(c=>c.instanceId===source)?.zone).toBe('attack_area');
  expect(discards.every(id=>s.cards.find(c=>c.instanceId===id)?.zone==='removed_from_game')).toBe(true);
});
