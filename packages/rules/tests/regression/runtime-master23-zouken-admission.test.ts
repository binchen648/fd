import { describe, expect, it } from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

const master = 'master.zouken';
const poet = 'servant.shakespeare';
const ascension = 'master.zouken.skill.ascension';
const humanPlayerIds = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
const load = (room: ReturnType<typeof createMatchSession>) =>
  restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())));

function createRoom() {
  const startingMasterIds = [master, ...library.masters.map(x => x.id).filter(x => x !== master).slice(0, 6)];
  const base = [poet, 'servant.drake', 'servant.achilles', 'servant.tomoe', 'servant.kintoki', 'servant.jeanne', 'servant.medea'];
  for (let i = 0; i < 7; i++) {
    const room = createMatchSession({ seed: 72, startingMasterIds, humanPlayerIds,
      startingServantIds: [...base.slice(i), ...base.slice(0, i)] });
    const self = room.state.players.find(p => p.masterCardId === master && p.servantCardId === poet);
    if (!self) continue;
    for (let turn = 0; turn < 32; turn++) {
      const r = room.state.abilityRuntime!, d = r.pendingDecision, w = r.responseWindows[0];
      if (!d && !w) break;
      const reply = d ? room.dispatchPlayerAction(d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) })
        : room.dispatchPlayerAction(w!.controllerId, { type: 'decline_this_window', windowId: w!.id });
      expect(reply.ok, JSON.stringify(reply.rejection)).toBe(true);
    }
    return { room, id: self.id, seat: self.seat };
  }
  throw Error('Expected one opening with the original Shakespeare / Zouken pairing');
}
function own(room: ReturnType<typeof createMatchSession>, id: string) {
  return room.state.players.find(p => p.id === id)!;
}
function action(room: ReturnType<typeof createMatchSession>, id: string, movement: 'pending' | 'skipped') {
  const s = room.state;
  s.round.activePhase = 'action';
  s.round.prioritySeat = own(room, id).seat;
  s.modeState = { ...s.modeState, closedLocations: [], terrainAssignments: {},
    actionTurns: { version: 1, round: s.round.roundNumber, byPlayer: { [id]: { movement, regularPlay: movement === 'pending' ? 'pending' : 'complete' } } } };
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
}
function invest(room: ReturnType<typeof createMatchSession>, id: string, amount: number) {
  const source = room.state.cards.find(c => c.ownerPlayerId === id && c.definitionId === 'master.zouken.skill.s3')!;
  return room.dispatchPlayerAction(id, { type: 'activate_ability', cardInstanceId: source.instanceId,
    abilityId: 'zouken.founder.power-conversion', variables: { X: amount } });
}
function unlock(room: ReturnType<typeof createMatchSession>, id: string) {
  const source = room.state.cards.find(c => c.ownerPlayerId === id && c.definitionId === 'servant.shakespeare.skill.sc-shakespeare-2')!;
  const result = room.dispatchPlayerAction(id, { type: 'activate_ability', cardInstanceId: source.instanceId, abilityId: 'sc-shakespeare-2.role-reversal' });
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  return room.state.cards.find(c => c.ownerPlayerId === id && c.definitionId === ascension)!;
}
function arrangeBattle(room: ReturnType<typeof createMatchSession>, id: string, win: boolean) {
  const s = room.state, r = s.abilityRuntime!;
  const peers = s.players.filter(p => p.id !== id);
  for (const p of s.players) { p.locationId = 'recon'; p.vp = 0; }
  for (const p of [own(room, id), peers[0]!, peers[1]!]) p.locationId = 'miyama_town';
  s.round.activePhase = 'battle'; s.eventPlacements = []; s.currentSituationModifiers = [];
  const attacker = win ? id : peers[0]!.id;
  // Stage a known attack outcome while preserving the room's actual compiled definitions and settlement.
  const attack = s.cards.find(c => c.ownerPlayerId === attacker && ['deck', 'hand'].includes(c.zone) && r.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
  attack.zone = 'attack_area'; attack.definitionId = 'card.cardb5'; attack.visibility = { scope: 'public' };
  r.cardState[attack.instanceId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };
  return peers.map(p => p.id);
}
function moves(room: ReturnType<typeof createMatchSession>, id: string) {
  return room.getPlayerView(id).legalActions.filter(a => a.type === 'normal_move');
}

function siphon(room: ReturnType<typeof createMatchSession>, id: string) {
  return room.getPlayerView(id).legalActions.find(a =>
    a.type === 'resolve_response' && a.abilityId === 'zouken.pseudo-vampire.battle-end');
}
function resolveNativeBattles(room: ReturnType<typeof createMatchSession>) {
  (room as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
}

describe('Zouken default authoring archive in seven-seat rooms', () => {
  it('may decline Siphon without touching the selected battle or either mana pool', () => {
    const { room, id } = createRoom();
    action(room, id, 'skipped');
    const targetIds = arrangeBattle(room, id, true);
    own(room, id).mana = 6;
    own(room, targetIds[0]!).mana = 7;
    resolveNativeBattles(room);
    const restored = load(room), offer = siphon(restored, id)!;
    const r=restored.state.abilityRuntime!;
    expect(offer, JSON.stringify({windows:r.responseWindows.map(w=>({id:w.id,event:w.event,who:w.controllerId})),terminal:r.pendingBattleTerminalEvent,refund:r.battleTerminalRefundEventId,processed:r.processedEvents.slice(-8),source:restored.state.cards.find(c=>c.definitionId==='master.zouken.skill.s4')})).toBeDefined();
    expect(restored.dispatchPlayerAction(id, { type: 'decline_this_window', windowId: offer.windowId }).ok).toBe(true);
    expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(own(restored, id).mana).toBe(6);
    expect(own(restored, targetIds[0]!).mana).toBe(7);
    expect(load(restored).dispatchPlayerAction(id, offer).ok).toBe(false);
  });

  it.each(['recon', 'miyama_town'] as const)('only grants the no-opponent 3 mana at %s after accepting', (location) => {
    for (const accept of [false, true]) {
      const { room, id } = createRoom();
      action(room, id, 'skipped');
      for (const player of room.state.players) player.locationId = player.id === id ? location : 'magic_workshop';
      own(room, id).mana = 6;
      room.state.round.activePhase = 'battle';
      resolveNativeBattles(room);
      const restored = load(room), offer = siphon(restored, id)!;
      expect(offer).toBeDefined();
      expect(own(restored, id).mana).toBe(6);
      expect(restored.dispatchPlayerAction(id, accept ? offer : { type: 'decline_this_window', windowId: offer.windowId }).ok).toBe(true);
      expect(own(restored, id).mana).toBe(accept ? 9 : 6);
      expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
      expect(load(restored).dispatchPlayerAction(id, offer).ok).toBe(false);
    }
  });

  it('uses the real provisioned Creator and distinguishes 2X payment, X power and X actual-win VP', () => {
    const { room, id } = createRoom();
    const self = own(room, id), runtime = room.state.abilityRuntime!;
    const initialSituation = room.logs.find(e => e.type === 'situation_applied');
    expect(self.mana).toBe(10 + Number(initialSituation?.payload?.mana ?? 0));
    expect(runtime.manaCaps[id]).toBe(16);
    expect(self.commandSpells).toBe(0);
    const seal = (definitionId: string) => runtime.pack.cards[definitionId]?.cardType === 'command_spell';
    expect(room.state.cards.some(c => c.ownerPlayerId === id && seal(c.definitionId))).toBe(false);
    const me = room.getPlayerView(id);
    expect(me.cards.some(c => c.ownerPlayerId === id && !!c.definitionId && seal(c.definitionId))).toBe(false);
    expect(me.legalActions.some(a => 'cardInstanceId' in a && a.cardInstanceId === id + '-master.zouken.command-spell')).toBe(false);
    const others = room.state.players.filter(p => p.id !== id);
    for (const other of others) {
      expect(other.commandSpells).toBeGreaterThan(0);
      expect(room.state.cards.some(c => c.ownerPlayerId === other.id && seal(c.definitionId))).toBe(true);
    }
    expect(room.dispatchPlayerAction(id, {type:'activate_ability',cardInstanceId:id+'-master.zouken.command-spell',abilityId:'command-spell.default'}).ok).toBe(false);
    expect(room.state.cards.filter(c => c.ownerPlayerId === id && c.definitionId.startsWith(master) && c.definitionId !== ascension &&
      runtime.pack.cards[c.definitionId]?.cardType === 'master_skill').map(c => c.definitionId).sort())
      .toEqual(['s1', 's2', 's3', 's4', 's5'].map(x => master + '.skill.' + x));
    expect(room.state.cards.some(c=>c.definitionId===ascension)).toBe(false);
    action(room, id, 'skipped');
    const original = own(room, id).mana;
    expect(invest(room, id, Math.floor(original / 2) + 1).ok).toBe(false);
    expect(own(room, id).mana).toBe(original);
    expect(invest(room, id, 2).ok).toBe(true);
    expect(own(room, id).mana).toBe(original - 4);
    const mods = room.state.abilityRuntime!.ongoingEffects.filter(e => e.abilityId === 'zouken.founder.power-conversion');
    expect(mods.map(m => m.ruleModifiers[0]!.definition.value)).toEqual([2]);
    expect(invest(room, id, 2).ok).toBe(false);

    for (const win of [true, false]) {
      // Independent rooms use distinct signed persistence scopes; never branch one replay lineage twice.
      const paid = createRoom().room, control = createRoom().room;
      action(paid, id, 'skipped'); action(control, id, 'skipped');
      expect(invest(paid, id, 2).ok).toBe(true);
      expect(invest(control, id, 0).ok).toBe(true);
      const targetIds = arrangeBattle(paid, id, win);
      arrangeBattle(control, id, win);
      // Invoke the same native battle terminal producer for both real seven-seat rooms.
      (paid as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
      (control as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
      expect(paid.battleHistory.find(b => b.battlefieldId === 'miyama_town')?.winnerPlayerIds.includes(id)).toBe(win);
      expect(own(paid, id).vp - own(control, id).vp).toBe(win ? 2 : 0);
      let carry = load(paid);
      if (win) {
        const option = siphon(carry, id)!;
        expect(option).toBeDefined();
        expect(carry.state.abilityRuntime!.pendingDecision).toBeUndefined();
        expect(siphon(carry, targetIds[0]!)).toBeUndefined();
        const before = own(carry, targetIds[1]!).mana, selfBefore = own(carry, id).mana;
        expect(carry.dispatchPlayerAction(targetIds[0]!, option).ok).toBe(false);
        expect(carry.dispatchPlayerAction(id, option).ok).toBe(true);
        expect(own(carry, targetIds[1]!).mana).toBe(before);
        expect(own(carry, id).mana).toBe(selfBefore);
        carry = load(carry);
        const d = carry.state.abilityRuntime!.pendingDecision!;
        expect(d.candidates).toEqual(expect.arrayContaining(targetIds.slice(0, 2)));
        expect(carry.getPlayerView(targetIds[0]!).pendingDecision).toBeUndefined();
        const peerId = targetIds[1]!;
        const select = { type: 'choose_target' as const, decisionId: d.id, selectedIds: [peerId] };
        expect(carry.dispatchPlayerAction(peerId, select).ok).toBe(false);
        expect(carry.dispatchPlayerAction(id, select).ok).toBe(true);
        expect(own(carry, peerId).mana).toBe(before - Math.min(before, 3));
        expect(own(carry, id).mana).toBe(Math.min(16, selfBefore + Math.min(before, 3)));
        expect(carry.dispatchPlayerAction(id, select).ok).toBe(false);
      } else expect(siphon(carry, id)).toBeUndefined();
      expect(own(load(carry), id).vp).toBe(own(paid, id).vp);
    }
  });

  it('shows the original ascension only when a legal movement depends on ignoring engagement', () => {
    const { room, id } = createRoom();
    const self = own(room, id), peer = room.state.players.find(p => p.id !== id)!;
    self.locationId = peer.locationId = 'miyama_town';
    action(room, id, 'pending');
    expect(moves(room, id)).toHaveLength(0);
    const granted = unlock(room, id);
    expect(granted.visibility.scope).toBe('owner_only');
    const candidate = moves(room, id)[0]!;
    expect(candidate).toBeDefined();
    const implicit = room.dispatchPlayerAction(id, { type: 'normal_move', locationId: 'miyama_town' });
    expect(implicit.ok).toBe(false);
    expect(room.state.cards.find(c => c.instanceId === granted.instanceId)?.visibility.scope).toBe('owner_only');

    const ordinary = load(room);
    for (const other of ordinary.state.players.filter(p => p.id !== id)) other.locationId = 'recon';
    const available = moves(ordinary, id)[0]!;
    expect(ordinary.dispatchPlayerAction(id, { type: 'normal_move', locationId: available.locationId }).ok).toBe(true);
    expect(ordinary.state.cards.find(c => c.instanceId === granted.instanceId)?.visibility.scope).toBe('owner_only');

    const paid = room.dispatchPlayerAction(id, { type: 'normal_move', locationId: candidate.locationId });
    expect(paid.ok, JSON.stringify(paid.rejection)).toBe(true);
    const restored = load(room);
    expect(own(restored, id).locationId).toBe(candidate.locationId);
    expect(restored.state.cards.find(c => c.instanceId === granted.instanceId)?.visibility.scope).toBe('public');
    expect(restored.state.ruleOverrides?.ignoreEngagementForMovementPlayerIds ?? []).not.toContain(id);
  });
});
it('projects Siphon debit and credit in order once with its revealed source, never private candidates',()=>{
  const {room,id}=createRoom(); action(room,id,'skipped'); const [victim]=arrangeBattle(room,id,true);
  own(room,id).mana=6; own(room,victim!).mana=7; resolveNativeBattles(room);
  expect(room.dispatchPlayerAction(id,siphon(room,id)!).ok).toBe(true);
  const d=room.state.abilityRuntime!.pendingDecision!;
  expect(room.dispatchPlayerAction(id,{type:'choose_target',decisionId:d.id,selectedIds:[victim!]}).ok).toBe(true);
  expect([own(room,id).mana,own(room,victim!).mana]).toEqual([9,4]);
  for(const who of [id,victim!,'spectator:siphon']){
    const facts=room.projectToClientState(who).logs.flatMap(log=>Array.isArray(log.payload?.tableJournal)?log.payload.tableJournal:[]);
    const rows=facts.filter(row=>row.source===d.context.sourceCardId&&row.actor===id&&row.deltas?.length);
    expect(rows.flatMap(row=>row.deltas)).toEqual([{player:victim,resource:'mana',amount:-3},{player:id,resource:'mana',amount:3}]);
    expect(JSON.stringify(rows)).not.toContain(d.id);
  }
});

import { addPhaseSeal } from './phase-gate-fixture';

it('shared gate removes the early-return Siphon response after sealing', () => {
  const { room, id } = createRoom();
  action(room, id, 'skipped');
  const [victim] = arrangeBattle(room, id, true);
  own(room, id).mana = 6;
  own(room, victim!).mana = 7;
  resolveNativeBattles(room);
  const response = siphon(room, id)!;
  expect(response).toBeDefined();
  addPhaseSeal(room.state, id);
  expect(siphon(room, id)).toBeUndefined();
  expect(room.dispatchPlayerAction(id, response).ok).toBe(false);
});
