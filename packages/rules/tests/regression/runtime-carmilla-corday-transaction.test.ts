import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { resolveBattlefield } from '../../src/core/combat-resolver';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import type { AbilityCommand, LegalAction } from '../../src/ability/types';

const blood = 'servant.carmilla.skill.sc-carmilla-1';
const bath = blood + '.bloodbath-rebirth';
const corday = 'servant.corday.skill.sc-corday-1';
const strike = 'sc-corday-1.presence-concealment';
const field = 'shinto';

function fixture(activeBlood: boolean) {
  const persistence = { persistenceSecret: randomBytes(32).toString('hex'), persistenceScope: 'carmilla-production-presence-r4' };
  let room = createMatchSession({
    ...persistence, seed: 394, eventPoolId: 'event-set.midsummer', humanPlayerId: 'p7', humanPlayerIds: ['p7'],
    manualAiSteps: true, aiSeatConfigs: {}, autoSkipAiHostDirectives: false, maxActionsPerPlayer: 2, preserveRosterOrder: true,
    startingMasterIds: ['master.shinji', 'master.kayneth', 'master.waver', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel'],
    startingServantIds: ['servant.carmilla', 'servant.kintoki', 'servant.corday', 'servant.drake', 'servant.achilles', 'servant.ereshkigal', 'servant.tomoe'],
  });
  const actions = (id: string) => room.getPlayerView(id).legalActions;
  const use = (id: string, action: AbilityCommand | undefined) => {
    expect(action).toBeDefined();
    const result = room.dispatchPlayerAction(id, action!);
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  };

  const s = room.state;
  for (let i = 0; i < 12 && s.round.activePhase === 'round_start'; i++) {
    const id = room.getClientProjection('p1').priorityPlayerId!;
    const target = actions(id).find(a => a.type === 'choose_target');
    use(id, target ? { type: 'choose_target', decisionId: target.decisionId, selectedIds: target.candidates.slice(0, target.min) }
      : actions(id).find(a => a.type === 'decline_this_window'));
  }
  const r = s.abilityRuntime!;
  // Controlled start state, but actual production cards, stage/commit and native response commands.
  const card = (owner: string, definition: string) => s.cards.find(c => c.ownerPlayerId === owner && c.definitionId === definition)!;
  const basics = (owner: string, power: number, count = 1) => s.cards.filter(c => c.ownerPlayerId === owner &&
    r.pack.cards[c.definitionId]?.cardType === 'basic_attack' && r.pack.cards[c.definitionId]?.cardFace.basePower === power).slice(0, count);
  const bloodSource = card('p1', blood), knife = card('p3', corday);
  const high = basics('p1', 5)[0]!, peers = [...basics('p2', 2, 1), ...basics('p2', 4, 1)];
  const regions = [activeBlood ? [] : [high, ...basics('p1', 4)], peers, [knife, ...basics('p3', 2)]];
  for (const [i, active] of regions.entries()) {
    for (const c of s.cards.filter(c => c.ownerPlayerId === 'p' + (i + 1))) {
      if (c === bloodSource || r.pack.cards[c.definitionId]?.cardType === 'command_spell') continue;
      if (active.includes(c)) {
        c.zone = 'attack_area'; c.visibility = { scope: 'public' };
        r.cardState[c.instanceId] = { active: true, faceDown: false, playedRound: 4 };
      } else if (activeBlood && c === high) {
        c.zone = 'hand'; c.visibility = { scope: 'owner_only', ownerPlayerId: 'p1' };
      } else if (c.zone === 'skill' || c.zone === 'hand') c.zone = 'outside_game';
    }
  }
  Object.assign(s.round, { roundNumber: 4, activePhase: activeBlood ? 'action' : 'battle', startingSeat: 1, prioritySeat: 1 });
  s.currentSituationCardId = 'situation.battle_of_shinto'; s.currentSituationModifiers = []; s.eventPlacements = [];
  const sea = 'event.midsummer.sea_flier';
  expect(s.eventDeck).toContain(sea);
  s.eventDeck!.splice(s.eventDeck!.indexOf(sea), 1);
  room['recordEventPlacement'](s, sea, field, 'public');
  Object.assign((s as typeof s & {modeState: Record<string, unknown>}).modeState, { cardPlayForbids: [], closedLocations: [], actionTurns: { version: 1, round: 4,
    byPlayer: Object.fromEntries(s.players.map(p => [p.id, { movement: 'skipped', regularPlay: p.id === 'p1' && activeBlood ? 'pending' : 'complete' }])) } });
  s.players.forEach(p => Object.assign(p, { vp: p.id === 'p1' ? 3 : 0, mana: p.id === 'p1' && activeBlood ? 8 : 0,
    commandSpells: p.id === 'p1' && activeBlood ? 1 : 0, locationId: p.seat <= 3 ? field : 'magic_workshop' }));
  if (activeBlood) {
    for (const source of [high, bloodSource]) {
      use('p1', actions('p1').find((a): a is Extract<LegalAction, {type: 'stage_attack_card'}> => a.type === 'stage_attack_card' && !a.faceDown && a.cardInstanceId === source.instanceId));
    }
    use('p1', actions('p1').find(a => a.type === 'confirm_staged_attack'));
    use('p1', actions('p1').find((a): a is Extract<LegalAction, {type: 'activate_ability'}> => a.type === 'activate_ability' && a.abilityId === 'command-spell.power-victory'));
    const q = actions('p1').find(a => a.type === 'choose_target');
    if (q) use('p1', { type: 'choose_target', decisionId: q.decisionId, selectedIds: q.candidates.slice(0, q.min) });
    expect(room.passPriority('p1').ok).toBe(true);
    const visible = room.getPlayerView('p3').cards.find(c => c.instanceId === bloodSource.instanceId);
    expect(visible).toMatchObject({ definitionId: blood, zone: 'attack_area', publiclyVisible: true });
  }

  const tick = () => {
    const stepped = room.stepAiOnce();
    if (!stepped.acted && stepped.playerId === 'p7' && stepped.pauseReason === 'human_input') {
      expect(room.passPriority('p7').ok).toBe(true);
      return;
    }
    expect(stepped.acted, JSON.stringify(stepped)).toBe(true);
    expect(stepped.actionType).not.toBe('skip_host_directive');
  };
  const response = (id: string, ability: string) => actions(id).find((a): a is Extract<LegalAction, { type: 'resolve_response' }> =>
    a.type === 'resolve_response' && a.abilityId === ability);
  room.state.round.activePhase = 'battle';
  room.state.round.prioritySeat = 3;
  use('p3', actions('p3').find(a => a.type === 'activate_ability' && a.abilityId === strike));
  room.state = resolveBattlefield(room.state, { battlefieldId: field, revealHiddenEvents: true }).nextState;
  expect(room.state.abilityRuntime!.pendingPresenceConcealmentDefeats?.[0]?.participantPowers)
    .toEqual({ p1: activeBlood ? 8 : 9, p2: 6, p3: 6 });
  const offer = response('p1', bath);
  expect(offer).toBeDefined();
  expect(room.getPlayerView('p3').responseWindow).toBeUndefined();
  return {
    use, actions, offer: offer!, get room() { return room; },
    receipt: () => room.state.abilityRuntime!.events.filter(e => e.type === 'carmilla_bloodbath_paid'),
    card: () => room.state.cards.find(c => c.instanceId === bloodSource.instanceId)!,
    restore: () => { const snap = room.serializeSession(false); room = restoreMatchSession(snap, persistence); },
    drift: () => { room.state.abilityRuntime!.cardState[peers[0]!.instanceId]!.active = false; },
    finish: () => {
      for (let i = 0; i < 15 && room.state.round.activePhase !== 'round_end'; i++) tick();
      expect(room.state.round.activePhase).toBe('round_end');
      return room.battleHistory.find(b => b.battlefieldId === field)!;
    },
  };
}

describe('Production Corday Presence versus Carmilla Bloodbath', () => {
  it.each([true, false])('accepts a signed private payment with active source=%s', (active) => {
    const t = fixture(active);
    expect(t.room.dispatchPlayerAction('p2', t.offer).ok).toBe(false);
    t.restore();
    t.use('p1', t.offer);
    expect(t.receipt()).toHaveLength(1);
    expect(t.receipt()[0]).toMatchObject({ delta: -3, before: 3, after: 0 });
    expect(t.card().zone).toBe('removed_from_game');
    expect(t.room.state.players[0]!.vp).toBe(0);
    t.restore();
    expect(t.room.dispatchPlayerAction('p1', t.offer).ok).toBe(false);
    expect(t.receipt()).toHaveLength(1);
    const b = t.finish();
    expect(b.winnerPlayerIds).toEqual(['p1']);
    expect(b.presenceConcealmentDefeatedPlayerIds ?? []).toEqual([]);
    expect(b.participantBreakdowns?.map(p => p.effectivePower)).toEqual([active ? 7 : 9, 6, 6]);
    expect(t.room.state.players.slice(0, 3).map(p => p.vp)).toEqual([active ? 8 : 6, 0, 0]);
  });

  it('preserves the original two 6-power winners on decline', () => {
    const t = fixture(true);
    t.use('p1', t.actions('p1').find(a => a.type === 'decline_this_window'));
    expect(t.finish().winnerPlayerIds?.slice().sort()).toEqual(['p2', 'p3']);
    expect(t.room.state.players.slice(0, 3).map(p => p.vp)).toEqual([3, 3, 3]);
    expect(t.receipt()).toHaveLength(0);
  });

  it('rejects pre-payment corruption without mutation; still rejects drift after a valid payment', () => {
    const t = fixture(true), runtime = t.room.state.abilityRuntime!;
    t.drift(); // deliberate internal corruption, not a normal player command
    const windows = structuredClone(runtime.responseWindows), revision = runtime.revision;
    const reply = t.room.dispatchPlayerAction('p1', t.offer);
    expect(reply.rejection?.code).toBe('illegal_response');
    expect(t.room.state.abilityRuntime?.revision).toBe(revision);
    expect(t.room.state.abilityRuntime?.responseWindows).toEqual(windows);
    expect(t.room.state.players[0]!.vp).toBe(3);
    expect(t.card().zone).toBe('attack_area');
    expect(t.receipt()).toHaveLength(0);

    const paid = fixture(true);
    paid.use('p1', paid.offer);
    paid.drift();
    expect(() => paid.finish()).toThrow('Presence Concealment frozen battle Power snapshot changed before settlement');
  });
});
