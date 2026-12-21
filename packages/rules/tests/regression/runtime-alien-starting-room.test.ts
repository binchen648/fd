import { expect, it } from 'vitest';
import { createMatchRoom, restoreMatchRoom } from '../../src/match-room';
import { listPlayableStartingMasterIds } from '../../src/match-session';

const alien = 'master.u-olga-marie';
const ordinary = 'master.olga-marie';
const apostles = ['muramasa', 'rasputin', 'douman'].map(id => alien + '.skill.apostle-' + id).sort();
const seats = ['host', 'guest-2', 'guest-3', 'guest-4', 'guest-5', 'guest-6', 'guest-7'];

function draft(seed: number) {
  const room = createMatchRoom({ roomId: 'alien-starting-draft-' + seed, seed, emptySeats: true, hostClientId: 'host' });
  for (let index = 1; index < seats.length; index += 1) {
    const clientId = seats[index]!;
    room.joinRoom({ clientId, displayName: clientId });
    room.selectSeat(clientId, index + 1);
    room.setSeatReady(clientId, true);
  }
  room.startDraft('host', { masterChoiceCount: 4 });
  return room;
}

it('deals the native Alien and ordinary Olga to different seats and grants apostles only to the native Alien', () => {
  expect(listPlayableStartingMasterIds()).toContain(alien);
  const room = Array.from({ length: 32 }, (_, i) => i + 1).map(draft).find(candidate => {
    const choices = seats.map(clientId => candidate.getProjection(clientId).draft!.myDraft!.masterChoices);
    const u = choices.findIndex(row => row.includes(alien));
    const o = choices.findIndex(row => row.includes(ordinary));
    return u >= 0 && o >= 0 && u !== o;
  });
  expect(room).toBeDefined();
  const restoredDraft = restoreMatchRoom(room!.serializeRoom(), room!.getPersistenceContext());
  for (const clientId of seats) {
    const option = restoredDraft.getProjection(clientId).draft!.myDraft!;
    const nextMaster = option.masterChoices.find(id => id === alien || id === ordinary) ?? option.masterChoices[0]!;
    restoredDraft.pickDraftMaster(clientId, nextMaster);
    restoredDraft.pickDraftServant(clientId, option.servantChoices[0]!);
  }
  const session = restoredDraft.session!;
  const u = session.state.players.find(player => player.masterCardId === alien)!;
  const o = session.state.players.find(player => player.masterCardId === ordinary)!;
  expect(u?.id).toBeTruthy();
  expect(o?.id).toBeTruthy();
  expect(o.id).not.toBe(u.id);
  const ownedApostles = (active: typeof session) => active.state.cards
    .filter(card => card.ownerPlayerId === u.id && card.zone === 'skill' && apostles.includes(card.definitionId))
    .map(card => card.definitionId).sort();
  expect(ownedApostles(session)).toEqual(apostles);
  expect(session.state.cards.some(card => card.ownerPlayerId === o.id && apostles.includes(card.definitionId))).toBe(false);
  const cold = restoreMatchRoom(restoredDraft.serializeRoom(), restoredDraft.getPersistenceContext());
  expect(ownedApostles(cold.session!)).toEqual(apostles);
});
