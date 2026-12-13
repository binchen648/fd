import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import * as rules from '../../src/index';
import { createMatchSession } from '../../src/match-session';

const library = JSON.parse(readFileSync(new URL('../../../../data/generated/fd-playtest-v1.content-library.json', import.meta.url), 'utf8')) as {
  servants: { id: string; startingDeck?: { size: number } }[];
};
const masters = ['master.sion', 'master.alice', 'master.akiha', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou'];
const seats = masters.map((_id, index) => 'p' + (index + 1));
const routes = [
  ['servant.altera', 's5'], ['servant.benkei', 's6'], ['servant.atalanta', 's7'],
  ['servant.achilles', 's8'], ['servant.anastasia', 's9'], ['servant.carmilla', 's10'],
  ['servant.hokusai', 's16'],
] as const;

function roomFor(servantId: string) {
  const roster = [servantId, ...library.servants
    .filter(s => s.id !== servantId && s.id !== 'servant.albion' && s.startingDeck?.size === 12)
    .slice(0, 6).map(s => s.id)];
  for (let i = 0; i < roster.length; i++) {
    const ordered = [...roster];
    [ordered[0], ordered[i]] = [ordered[i]!, ordered[0]!];
    const room = createMatchSession({ seed: 17, startingMasterIds: masters, startingServantIds: ordered, humanPlayerIds: seats });
    if (room.state.players.find(p => p.masterCardId === 'master.sion')?.servantCardId === servantId) return room;
  }
  throw new Error('Failed to pin the Sion and servant pairing: ' + servantId);
}

it.each(routes)('Sion + %s cannot normally play trained %s below eight', (servantId, suffix) => {
  const room = roomFor(servantId);
  const s = room.state;
  type Command = Parameters<typeof room.dispatchPlayerAction>[1];
  const command = (id: string, action: Command) => {
    const result = room.dispatchPlayerAction(id, action);
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  };
  for (let i = 0; i < 50; i++) {
    const { pendingDecision: d, responseWindows: [w] } = s.abilityRuntime!;
    if (d) command(d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) });
    else if (w) command(w.controllerId, { type: 'decline_this_window', windowId: w.id });
    else break;
  }
  const owner = s.players.find(p => p.masterCardId === 'master.sion')!;
  expect(owner.servantCardId).toBe(servantId);
  const school = s.cards.find(c => c.ownerPlayerId === owner.id && c.definitionId === 'master.sion.skill.s3')!;
  const origin = s.cards.find(c => c.ownerPlayerId === owner.id && c.definitionId === 'master.sion.skill.s1')!;
  const schoolState = s.abilityRuntime!.cardState[school.instanceId]!;
  const originalId = schoolState.trainingCover!.coveredInstanceId;
  // Fixture checkpoint: preserve the genuine school and cover; supply the two already-earned experience.
  schoolState.sionCafeteriaExperience = 2;
  Object.assign(s.round, { roundNumber: 3, activePhase: 'preparation', prioritySeat: owner.seat, startingSeat: owner.seat });
  command(owner.id, { type: 'activate_ability', cardInstanceId: origin.instanceId, abilityId: 'sion.s1.train-class-ex' });
  expect(s.cards.find(c => c.instanceId === originalId)?.definitionId).toBe('master.sion.skill.' + suffix);
  expect(s.cards.find(c => c.instanceId === school.instanceId)?.zone).toBe('removed_from_game');

  Object.assign(s.round, { activePhase: 'action', prioritySeat: owner.seat });
  for (const p of s.players) p.locationId = 'shinto';
  const currentOwner = () => s.players.find(p => p.id === owner.id)!;
  currentOwner().mana = 7;
  rules.initializeActionTurns(s);
  command(owner.id, { type: 'skip_normal_move' });
  const play = { type: 'stage_attack_card', cardInstanceId: originalId, faceDown: false } as const;
  expect(room.dispatchPlayerAction(owner.id, play).rejection?.code).toBe('play_requirement');
  expect(currentOwner().mana).toBe(7);
  expect(s.cards.find(c => c.instanceId === originalId)?.zone).toBe('skill');
  currentOwner().mana = 8;
  const hand = s.cards.find(c => c.ownerPlayerId === owner.id && c.zone === 'hand' &&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
  command(owner.id, play);
  command(owner.id, { type: 'stage_attack_card', cardInstanceId: hand.instanceId, faceDown: true });
  command(owner.id, { type: 'confirm_staged_attack' });
  expect(s.cards.find(c => c.instanceId === originalId)?.zone).toBe('attack_area');
}, 20_000);

