import { describe, expect, it } from 'vitest';
import type { AbilityCommand } from '../../src/ability/types';
import { restoreMatchSession } from '../../src/match-session';
import { card, createPostOpeningSession, humans, player } from '../acceptance/seven-roster-test-helpers';

// Bounded post-opening action turn. Use actual Tomoe cards and the viewer's
// projected commands, not a mock of the planner or a direct counter mutation.
function turn(count: number, mana = 8) {
  let session = createPostOpeningSession({ seed: 20260904, humanPlayerIds: humans, eventPoolId: 'event-set.midsummer' });
  const state = session.state;
  const id = 'p1';
  expect(player(session, id).servantCardId).toBe('servant.tomoe');
  Object.assign(state.round, { activePhase: 'action', prioritySeat: 1 });
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  const match = state as typeof state & { modeState: Record<string, unknown> };
  Object.assign(match.modeState, { cardPlayForbids: [], closedLocations: [] });
  for (const p of state.players) p.locationId = 'magic_workshop';
  player(session, id).mana = mana;
  const hand = state.cards.filter(c => c.controllerPlayerId === id && c.zone === 'hand');
  expect(hand.length).toBeGreaterThanOrEqual(count);
  hand.slice(count).forEach(c => { c.zone = 'deck'; });
  const skills = [2, 3].map(n => state.cards.find(c => c.controllerPlayerId === id && c.zone === 'skill'
    && c.definitionId === 'servant.tomoe.skill.sc-tomoe-' + n)!.instanceId);
  const view = () => session.getClientProjection(id).view;
  const submit = (action: AbilityCommand) => {
    expect(view().legalActions).toContainEqual(action);
    const result = session.dispatchPlayerCommand(id, action);
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  };
  const reject = (action: AbilityCommand) => {
    expect(view().legalActions).not.toContainEqual(action);
    const before = session.getState();
    expect(session.dispatchPlayerCommand(id, action)).toMatchObject({ ok: false, events: [] });
    expect(session.getState()).toEqual(before);
  };
  const complete = (spent: number, cards: string[]) => {
    expect(view().actionTurn?.regularPlay).toBe('complete');
    expect(view().playSummary?.attacksDeclaredThisRound).toBe(cards.length);
    expect(player(session, id).mana).toBe(mana - spent);
    for (const cid of cards) expect(card(session, cid).zone).toBe('attack_area');
    for (const c of hand.slice(0, count).filter(c => !cards.includes(c.instanceId))) {
      expect(card(session, c.instanceId).zone).toBe('hand');
      expect(JSON.stringify(session.getClientProjection('p2'))).not.toContain(c.instanceId);
    }
    expect(session.passPriority(id).ok).toBe(true);
    expect(session.state.round.prioritySeat).toBe(2);
  };
  submit({ type: 'skip_normal_move' });
  return {
    hand: hand.slice(0, count).map(c => c.instanceId), first: skills[0]!, second: skills[1]!,
    view, submit, reject, complete, manaLeft: () => player(session, id).mana,
    restore: () => { session = restoreMatchSession(session.serializeSession()); },
  };
}

const stage = (cardInstanceId: string, dark = false) =>
  ({ type: 'stage_attack_card' as const, cardInstanceId, ...(dark ? { faceDown: true } : {}) });
const confirm = { type: 'confirm_staged_attack' } as const;
const empty = { type: 'complete_empty_regular_play' } as const;

describe('§9.4 regular attack sources', () => {
  it.each([0, 1, 2])('can keep all %i hand cards and pay for two skills together', count => {
    const t = turn(count);
    if (count > 0) {
      t.reject(empty);
      t.reject({ type: 'play_card', cardInstanceId: t.first });
    }
    t.submit(stage(t.first));
    if (count > 0) t.reject(confirm);
    t.submit(stage(t.second));
    expect(t.manaLeft()).toBe(8);
    if (count === 1) t.restore();
    t.submit(confirm);
    t.complete(7, [t.first, t.second]);
  });

  it.each([1, 2])('can stage a hand attack before an optional skill with %i in hand', count => {
    const t = turn(count);
    const h = t.hand[0]!;
    t.submit(stage(h, true));
    if (count > 1) t.reject(confirm);
    else expect(t.view().legalActions).toContainEqual(confirm);
    t.submit(stage(t.first));
    t.submit(confirm);
    t.complete(3, [h, t.first]);
  });

  it('allows one hand card alone through direct play even with legal skills', () => {
    const t = turn(1);
    expect(t.view().legalActions).toContainEqual(stage(t.first));
    t.reject(empty);
    t.submit({ type: 'play_card', cardInstanceId: t.hand[0]!, faceDown: true });
    t.complete(0, t.hand);
  });

  it('can decline skills and confirm the only hand card after cancelling a mixed plan', () => {
    const t = turn(1);
    t.submit(stage(t.first));
    t.submit(stage(t.hand[0]!, true));
    t.submit({ type: 'cancel_staged_attack' });
    t.submit(stage(t.hand[0]!, true));
    t.submit(confirm);
    t.complete(0, t.hand);
  });

  it('does not force a skill into an empty hand', () => {
    const t = turn(0);
    expect(t.view().legalActions).toContainEqual(stage(t.first));
    t.submit(empty);
    t.complete(0, []);
  });

  it('retains voluntary skill play with no hand attacks instead of forcing a skip', () => {
    const t = turn(0);
    expect(t.view().legalActions).toContainEqual(empty);
    t.submit({ type: 'play_card', cardInstanceId: t.first });
    t.complete(3, [t.first]);
  });

  it('keeps the mana gate and cannot voluntarily underfill a playable hand', () => {
    const t = turn(2, 7);
    t.reject(empty);
    t.reject(stage(t.first));
    t.reject({ type: 'play_card', cardInstanceId: t.hand[0]!, faceDown: true });
    t.submit(stage(t.hand[0]!, true));
    t.reject(confirm);
    t.submit(stage(t.hand[1]!, true));
    t.submit(confirm);
    t.complete(0, t.hand);
  });
});
