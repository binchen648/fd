import { expect, it } from 'vitest';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import { HeuristicPolicy } from '../../src/ai/heuristic-policy';
import type { AbilityCommand } from '../../src/ability/types';
import { createPostOpeningSession, finishOpening, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const auth = { persistenceSecret: 'regular-optional-quota', persistenceScope: 'regular-optional-quota' };
const siege = 'master.sieg';
const actor = 'p1';
const confirm = { type: 'confirm_staged_attack' } as const;
const empty = { type: 'complete_empty_regular_play' } as const;
const ai = new HeuristicPolicy();
type Session = ReturnType<typeof createPostOpeningSession>;

function create(servant = 'servant.artoriac') {
  const m = createPostOpeningSession({ ...auth, seed: 72, preserveRosterOrder: true, humanPlayerIds: humans,
    startingMasterIds: [siege, ...referenceSevenMasters.slice(1)], startingServantIds: [servant, ...referenceSevenServants.slice(1)] });
  expect(m.state.players[0]).toMatchObject({ id: actor, masterCardId: siege, servantCardId: servant });
  expect(m.state.ruleOverrides?.extraAttackPlayAllowanceByManaByPlayer?.[actor]).toEqual({ threshold: 11, amount: 1 });
  return m;
}
function dispatch(m: Session, command: AbilityCommand) {
  const result = m.dispatchPlayerAction(actor, command);
  expect(result.ok, JSON.stringify({ command, rejection: result.rejection })).toBe(true);
  return result;
}
function view(m: Session) { return m.getPlayerView(actor); }
function offered(m: Session, command: AbilityCommand) { return view(m).legalActions.some(a => JSON.stringify(a) === JSON.stringify(command)); }
function attackInstance(m: Session, id: string) {
  const card = m.state.cards.find(c => c.ownerPlayerId === actor && c.definitionId === id)!;
  expect(card, id).toBeDefined(); return card.instanceId;
}
function setOwnedHand(m: Session, ids: string[]): string[] {
  // Bounded phase fixture: use only original physical deck/hand members from the
  // real opening. Do not manufacture any card, definition, source or allowance.
  const pool = m.state.cards.filter(c => c.ownerPlayerId === actor && ['deck', 'hand'].includes(c.zone));
  const picked = ids.map((definitionId, i) => {
    const matches = pool.filter(c => c.definitionId === definitionId);
    const card = matches[ids.slice(0, i).filter(id => id === definitionId).length]!;
    expect(card, definitionId).toBeDefined(); return card;
  });
  for (const card of pool) {
    card.zone = picked.includes(card) ? 'hand' : 'deck';
    card.visibility = { scope: 'owner_only', ownerPlayerId: actor };
  }
  return picked.map(c => c.instanceId);
}
function enterAction(m: Session, mana: number, round = 2) {
  const s = m.state;
  s.eventPlacements = []; s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [], terrainAssignments: {} });
  for (const p of s.players) { p.locationId = p.seat <= 2 ? 'miyama_town' : 'shinto'; p.mana = 10; }
  s.players[0]!.mana = mana;
  advanceAbilityPhase(s, 'action', round);
  s.round.prioritySeat = 1; initializeActionTurns(s);
  dispatch(m, { type: 'skip_normal_move' });
  expect(view(m).actionTurn).toEqual({ movement: 'skipped', regularPlay: 'pending' });
}
function stage(m: Session, cardInstanceId: string, faceDown = false) {
  const command = { type: 'stage_attack_card', cardInstanceId, ...(faceDown ? { faceDown: true } : {}) } as const;
  expect(offered(m, command), JSON.stringify(command)).toBe(true);
  dispatch(m, command);
}
function complete(m: Session, count: number) {
  expect(offered(m, confirm)).toBe(true); dispatch(m, confirm);
  expect(view(m).actionTurn?.regularPlay).toBe('complete');
  expect(view(m).playSummary?.attacksDeclaredThisRound).toBe(count);
  expect(view(m).stagedAttacks?.find(s => s.playerId === actor)?.cards ?? []).toEqual([]);
}
const threeBasics = ['card.carda1', 'card.carda2', 'card.carda2'];

it.each([10, 11, 12])('requires only two ordinary attacks at %i mana, not an optional third', mana => {
  let m = create(); const ids = setOwnedHand(m, threeBasics); enterAction(m, mana);
  expect(view(m).playSummary?.attackAllowance).toBe(mana < 11 ? 2 : 3);
  stage(m, ids[0]!); expect(offered(m, confirm)).toBe(false);
  stage(m, ids[1]!);
  const third = { type: 'stage_attack_card', cardInstanceId: ids[2]! } as const;
  expect(offered(m, third)).toBe(mana >= 11);
  if (mana >= 11) {
    // The real signed save preserves both the pre-payment quota and staged choices.
    m = restoreMatchSession(m.serializeSession(), auth);
    expect(offered(m, third)).toBe(true);
  }
  complete(m, 2);
  expect(m.state.cards.find(c => c.instanceId === ids[2])?.zone).toBe('hand');
});

it('allows a third ordinary attack when the owner elects it at 11 mana', () => {
  const m = create(); const ids = setOwnedHand(m, threeBasics); enterAction(m, 11);
  for (const id of ids) stage(m, id);
  complete(m, 3);
  expect(m.state.cards.filter(c => ids.includes(c.instanceId) && c.zone === 'attack_area')).toHaveLength(3);
});

it.each([0, 1])('does not require a voluntary skill attack with %i ordinary hand cards', count => {
  const m = create(); const ids = setOwnedHand(m, threeBasics.slice(0, count)); enterAction(m, 11);
  if (count === 0) { expect(offered(m, empty)).toBe(true); dispatch(m, empty); }
  else { stage(m, ids[0]!); complete(m, 1); }
  expect(view(m).actionTurn?.regularPlay).toBe('complete');
});

it('keeps the third unaffordable face-up attack optional with a real retained Boar aura', () => {
  const m = create('servant.atalanta'); setOwnedHand(m, []); enterAction(m, 12, 1);
  const boar = attackInstance(m, 'servant.atalanta.skill.sc-atalanta-1'); stage(m, boar); complete(m, 1);
  expect(m.state.abilityRuntime!.cardState[boar]?.active).toBe(true);
  advanceAbilityPhase(m.state, 'round_end', 1);
  const ids = setOwnedHand(m, ['card.cardq3', 'card.cardq3', 'card.cardq3']); enterAction(m, 11, 2);
  expect(m.state.abilityRuntime!.cardState[boar]?.active).toBe(true);
  expect(ids.map(id => view(m).cards.find(c => c.instanceId === id)?.currentManaCost)).toEqual([4, 4, 4]);
  stage(m, ids[0]!); stage(m, ids[1]!);
  const unaffordable = { type: 'stage_attack_card', cardInstanceId: ids[2]! } as const;
  expect(offered(m, unaffordable)).toBe(false);
  const before = m.getState(); expect(m.dispatchPlayerAction(actor, unaffordable).ok).toBe(false); expect(m.getState()).toEqual(before);
  complete(m, 2);
  expect(m.state.players[0]!.mana).toBe(3);
});

it('required Triple Blade does not consume ordinary quota and keeps its existing exact-three-card requirement', () => {
  const m = create('servant.sasaki'); const ids = setOwnedHand(m, ['card.cardq1', 'card.cardq2', 'card.cardq3']); enterAction(m, 11);
  const extra = attackInstance(m, 'servant.sasaki.skill.sc-sasaki-3');
  expect(view(m).cards.find(c => c.instanceId === extra)?.requiredAdditionalPlay).toBe(true);
  expect(offered(m, { type: 'stage_attack_card', cardInstanceId: extra })).toBe(false);
  stage(m, ids[0]!); stage(m, ids[1]!); stage(m, extra);
  expect(offered(m, { type: 'stage_attack_card', cardInstanceId: ids[2]! })).toBe(false);
  complete(m, 2);
  expect(m.state.cards.find(c => c.instanceId === extra)?.zone).toBe('attack_area');
});

it.each([false, true])('generic required additional Ridel keeps the optional ordinary third independent (%s)', includeThird => {
  const m = create('servant.sigurd'); const ids = setOwnedHand(m, ['card.cardq1', 'card.cardq2', 'card.cardq3']); enterAction(m, 11);
  const extra = attackInstance(m, 'servant.sigurd.skill.sc-sigurd-3');
  expect(view(m).cards.find(c => c.instanceId === extra)?.requiredAdditionalPlay).toBe(true);
  expect(offered(m, { type: 'stage_attack_card', cardInstanceId: extra })).toBe(false);
  stage(m, ids[0]!); stage(m, ids[1]!); stage(m, extra);
  if (includeThird) stage(m, ids[2]!);
  complete(m, includeThird ? 3 : 2);
  expect(m.state.cards.find(c => c.instanceId === extra)?.zone).toBe('attack_area');
});

it('a normal additionalPlay card remains exempt rather than becoming the third ordinary declaration', () => {
  const m = create('servant.mechaeli'); const ids = setOwnedHand(m, ['card.cardq1', 'card.cardb1', 'basic.luck']); enterAction(m, 11);
  const extra = attackInstance(m, 'servant.mechaeli.skill.sc-mechaeli-1');
  expect(m.state.abilityRuntime!.pack.cards['servant.mechaeli.skill.sc-mechaeli-1']?.additionalPlay).toBe(true);
  expect(view(m).cards.find(c => c.instanceId === extra)?.requiredAdditionalPlay).not.toBe(true);
  stage(m, ids[0]!); stage(m, ids[1]!); stage(m, extra);
  complete(m, 2); expect(m.state.cards.find(c => c.instanceId === extra)?.zone).toBe('attack_area');
});

it.each([2, 4])('combines a genuinely paid King’s Cannon next-round bonus with Sieg for a voluntary %i-attack batch', count => {
  const m = create('servant.kinggil'); setOwnedHand(m, []); enterAction(m, 12, 2);
  const construction = attackInstance(m, 'servant.kinggil.skill.sc-kinggil-1'); stage(m, construction); complete(m, 1);
  expect(m.state.abilityRuntime!.cardState[construction]?.active).toBe(true);
  advanceAbilityPhase(m.state, 'round_end', 2); enterAction(m, 12, 3);
  const cannon = attackInstance(m, 'servant.kinggil.skill.sc-kinggil-3'); stage(m, cannon); complete(m, 1);
  expect(m.state.abilityRuntime!.roundPlayBonuses).toEqual([expect.objectContaining({beneficiaryId:actor,dueRound:4,drawn:false})]);
  // Native startRound consumes the real scheduled receipt after normal preparation draw.
  advanceAbilityPhase(m.state, 'round_end', 3);
  m['startRound'](4, m.state, 1); finishOpening(m);
  expect(m.state.abilityRuntime!.roundPlayBonuses).toEqual([expect.objectContaining({beneficiaryId:actor,dueRound:4,drawn:true})]);
  expect(m.state.cards.filter(c => c.ownerPlayerId === actor && c.zone === 'hand')).toHaveLength(5);
  enterAction(m, 11, 4); expect(view(m).playSummary?.attackAllowance).toBe(4);
  // Actual draw determines which hand cards can be staged. Use only offered native hand attacks.
  for (let n=0;n<count;n++) {
    const v=view(m), next=v.legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&v.cards.find(c=>c.instanceId===a.cardInstanceId)?.zone==='hand');
    expect(next).toBeDefined(); dispatch(m,next!);
  }
  complete(m, count);
},30000);

it('the real AI completes a two-attack ordinary step and passes the priority with optional third still legal', () => {
  const m = create(); setOwnedHand(m, threeBasics); enterAction(m, 11);
  Object.assign(m, { humanPlayerIds: humans.slice(1), aiPolicy: ai });
  const actions: string[] = [];
  for (let n=0; n<12 && m.state.round.prioritySeat===1; n++) {
    const result=m.stepAiOnce(); expect(result.acted,JSON.stringify(result)).toBe(true); actions.push(result.actionType!);
  }
  expect(actions.slice(0,3)).toEqual(['stage_attack_card','stage_attack_card','confirm_staged_attack']);
  expect(actions).toContain('pass_turn'); expect(m.state.round.prioritySeat).toBe(2);
  expect(view(m).playSummary?.attacksDeclaredThisRound).toBe(2);
},30000);
