import { expect, it } from 'vitest';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, getLegalActions } from '../../src/ability/interpreter';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';

const hero = 'servant.bradamante';
const shield = hero + '.skill.sc-bradamante-3';
const abilityId = 'sc-bradamante-3.prevent-positive-environment';
const auth = { persistenceSecret: 'brad-optional-combat', persistenceScope: 'brad-optional-combat' };
const seats = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
type Command = Parameters<MatchSession['dispatchPlayerAction']>[1];

function send(m: MatchSession, id: string, command: Command) {
  const result = m.dispatchPlayerAction(id, command);
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
}

function drain(m: MatchSession) {
  for (let i = 0; i < 24; i++) {
    const { pendingDecision: d, responseWindows: [w] } = m.state.abilityRuntime!;
    if (d) send(m, d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) });
    else if (w) send(m, w.controllerId, { type: 'decline_this_window', windowId: w.id });
    else return;
  }
  throw new Error('Decision queue did not clear');
}

it.each([false, true])('Bradamante shield applies only on voluntary activation: %s', (activate) => {
  const m = new MatchSession({
    ...auth, seed: 17, humanPlayerIds: seats,
    startingMasterIds: ['master.irisviel', 'master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.olga-marie'],
    startingServantIds: [hero, ...Object.entries(pack.rules.decks).filter(([id, deck]) => id !== hero && deck.length === 12).slice(0, 6).map(([id]) => id)],
  });
  drain(m);
  const s = m.state, library = s.abilityRuntime!.pack;
  const owner = s.players.find(p => p.servantCardId === hero)!;
  const other = s.players.find(p => p.id !== owner.id)!;
  for (const p of s.players) { p.locationId = [owner.id, other.id].includes(p.id) ? 'shinto' : 'magic_workshop'; p.mana = 20; }
  const source = s.cards.find(c => c.definitionId === shield && c.controllerPlayerId === owner.id)!;
  const basics = (id: string) => s.cards.filter(c => c.ownerPlayerId === id && ['hand', 'deck'].includes(c.zone) &&
    library.cards[c.definitionId]?.cardType === 'basic_attack');
  const attrs = (c: (typeof s.cards)[number]) => library.cards[c.definitionId]!.cardFace.attributes;
  const ownBasic = basics(owner.id).find(c => basics(other.id).some(b => attrs(b).some(a => attrs(c).includes(a))))!;
  const opposedBasic = basics(other.id).find(c => attrs(c).some(a => attrs(ownBasic).includes(a)))!;
  const tag = attrs(ownBasic).find(a => attrs(opposedBasic).includes(a))!;
  advanceAbilityPhase(s, 'action', s.round.roundNumber);
  drain(m);
  const activateShield = { type: 'activate_ability', cardInstanceId: source.instanceId, abilityId } as const;
  for (const [actor, attack] of [[owner, source], [other, opposedBasic]] as const) {
    s.round.prioritySeat = actor.seat;
    send(m, actor.id, { type: 'skip_normal_move' });
    for (const c of s.cards.filter(c => c.ownerPlayerId === actor.id && c.zone === 'hand')) c.zone = 'deck';
    for (const c of s.cards.filter(c => c.ownerPlayerId === actor.id && c.zone === 'skill' && c.instanceId !== attack.instanceId &&
      library.cards[c.definitionId]?.playKind === 'attack')) c.zone = 'removed_from_game';
    for (const c of basics(actor.id).filter(c => c.instanceId !== ownBasic.instanceId).slice(0, 5)) c.zone = 'hand';
    if (attack === opposedBasic) s.cards.find(c => c.instanceId === opposedBasic.instanceId)!.zone = 'hand';
    const legal = () => getLegalActions(s, actor.id);
    const first = legal().find(x => x.type === 'stage_attack_card' && x.cardInstanceId === attack.instanceId && !x.faceDown);
    expect(first).toBeDefined();
    send(m, actor.id, first!);
    for (let i = 0; i < 2 && !legal().some(x => x.type === 'confirm_staged_attack'); i++) {
      const next = legal().find(x => x.type === 'stage_attack_card' && x.cardInstanceId !== ownBasic.instanceId);
      expect(next).toBeDefined();
      send(m, actor.id, next!);
    }
    const confirm = legal().find(x => x.type === 'confirm_staged_attack');
    expect(confirm).toBeDefined();
    send(m, actor.id, confirm!);
    drain(m);
  }
  s.round.prioritySeat = owner.seat;
  expect(m.dispatchPlayerAction(owner.id, activateShield).ok).toBe(false);
  s.cards.find(c => c.instanceId === ownBasic.instanceId)!.zone = 'hand';
  advanceAbilityPhase(s, 'battle', s.round.roundNumber);
  drain(m);
  s.round.prioritySeat = owner.seat;
  const mana = () => s.players.find(p => p.id === owner.id)!.mana;
  const before = mana();
  send(m, owner.id, { ...activateShield, abilityId: 'sc-bradamante-3.activate-reveal-basic' });
  const d = s.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toContain(ownBasic.instanceId);
  send(m, owner.id, { type: 'choose_target', decisionId: d.id, selectedIds: [ownBasic.instanceId] });
  drain(m);
  expect(mana()).toBe(before - 4);
  expect(m.dispatchPlayerAction(other.id, activateShield).ok).toBe(false);
  if (activate) {
    send(m, owner.id, activateShield);
    expect(m.dispatchPlayerAction(owner.id, activateShield).ok).toBe(false);
  }
  expect(mana()).toBe(before - 4);
  s.currentSituationModifiers = [
    { sourceId: 'shield-fixture-positive', targetTag: tag, value: 3 },
    { sourceId: 'shield-fixture-negative', targetTag: tag, value: -2 },
  ];
  const recovered = restoreMatchSession(m.serializeSession(), auth);
  recovered.resolveBattlePhase();
  drain(recovered);
  const target = recovered.battleHistory.find(b => b.battlefieldId === 'shinto')!.participantBreakdowns.find(b => b.playerId === other.id)!;
  expect(target.modifiers.some(x => x.payload?.sourceId === 'shield-fixture-positive')).toBe(!activate);
  expect(target.modifiers.some(x => x.payload?.sourceId === 'shield-fixture-negative')).toBe(true);
});
