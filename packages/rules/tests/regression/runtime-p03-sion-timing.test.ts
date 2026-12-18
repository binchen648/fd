import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { getLegalActions, initializeActionTurns } from '../../src/index';
import { createMatchSession } from '../../src/match-session';

const library = JSON.parse(readFileSync(new URL('../../../../data/generated/fd-playtest-v1.content-library.json', import.meta.url), 'utf8')) as {
  servants: { id: string; startingDeck?: { size: number } }[];
};
const masters = ['master.sion', 'master.alice', 'master.akiha', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou'];
const auth = { persistenceSecret: 'p03-sion-training', persistenceScope: 'p03-sion-training' };
const s6 = 'master.sion.skill.s6';
const s15 = 'master.sion.skill.s15';
const hunt = 'sion.s6.hunt';

function trainedRoom() {
  const benkei = 'servant.benkei';
  const roster = [benkei, ...library.servants
    .filter(s => s.id !== benkei && s.id !== 'servant.albion' && s.startingDeck?.size === 12)
    .slice(0, 6).map(s => s.id)];
  let room: ReturnType<typeof createMatchSession> | undefined;
  for (let i = 0; i < roster.length; i++) {
    const ordered = [...roster];
    [ordered[0], ordered[i]] = [ordered[i]!, ordered[0]!];
    const candidate = createMatchSession({ seed: 17, startingMasterIds: masters, startingServantIds: ordered,
      humanPlayerIds: masters.map((_, j) => 'p' + (j + 1)), ...auth });
    if (candidate.state.players.some(p => p.masterCardId === 'master.sion' && p.servantCardId === benkei)) { room = candidate; break; }
  }
  if (!room) throw new Error("Failed to pin Sion and Benkei");
  const match = room;
  expect(room).toBeDefined();
  type Command = Parameters<typeof match.dispatchPlayerAction>[1];
  const send = (id: string, command: Command, ok = true) => {
    const result = match.dispatchPlayerAction(id, command);
    expect(result.ok, JSON.stringify(result.rejection)).toBe(ok);
  };
  for (let i = 0; i < 50; i++) {
    const { pendingDecision: d, responseWindows: [w] } = match.state.abilityRuntime!;
    if (d) send(d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) });
    else if (w) send(w.controllerId, { type: 'decline_this_window', windowId: w.id });
    else break;
  }
  const owner = () => match.state.players.find(p => p.masterCardId === 'master.sion')!;
  const card = (id: string) => match.state.cards.find(c => c.instanceId === id)!;
  const core = match.state.cards.find(c => c.ownerPlayerId === owner().id && c.definitionId === 'master.sion.skill.s1')!;
  const school = match.state.cards.find(c => c.ownerPlayerId === owner().id && c.definitionId === 'master.sion.skill.s3')!;
  const schoolState = match.state.abilityRuntime!.cardState[school.instanceId]!;
  const sourceId = schoolState.trainingCover!.coveredInstanceId;
  // Start at a preparation checkpoint with an authentic cover and two earned Cafeteria experience.
  schoolState.sionCafeteriaExperience = 2;
  Object.assign(match.state.round, { roundNumber: 3, activePhase: 'preparation', prioritySeat: owner().seat, startingSeat: owner().seat });
  const available = (abilityId: string, source = sourceId) => getLegalActions(match.state, owner().id)
    .some(a => a.type === 'activate_ability' && a.cardInstanceId === source && a.abilityId === abilityId);
  return { send, owner, card, core, school, sourceId, available, room: () => match };
}

it('Sion with native Lancer training has no Moon Cancer preparation action despite two Cafeteria experience', () => {
  const t = trainedRoom();
  expect(t.available('sion.s1.train-class-ex', t.core.instanceId)).toBe(true);
  expect(t.available('sion.s1.train-moon', t.core.instanceId)).toBe(false);
  t.send(t.owner().id, { type: 'activate_ability', cardInstanceId: t.core.instanceId, abilityId: 'sion.s1.train-moon' }, false);
  expect(t.card(t.school.instanceId).zone).toBe('skill');
  expect(t.room().state.cards.some(c => c.ownerPlayerId === t.owner().id && c.definitionId === s15 && c.zone === 'skill')).toBe(false);
  t.send(t.owner().id, { type: 'activate_ability', cardInstanceId: t.core.instanceId, abilityId: 'sion.s1.train-class-ex' });
  expect(t.card(t.sourceId)).toMatchObject({ definitionId: s6, zone: 'skill' });
}, 20_000);

it('Sion Hunt needs a committed trained Lancer and Action timing, then commits a paid Recon choice', () => {
  const t = trainedRoom();
  t.send(t.owner().id, { type: 'activate_ability', cardInstanceId: t.core.instanceId, abilityId: 'sion.s1.train-class-ex' });
  const activate = { type: 'activate_ability', cardInstanceId: t.sourceId, abilityId: hunt } as const;
  expect(t.available(hunt)).toBe(false);
  t.send(t.owner().id, activate, false);

  const s = t.room().state;
  Object.assign(s.round, { activePhase: 'action', prioritySeat: t.owner().seat });
  for (const p of s.players) p.locationId = p.id === t.owner().id ? 'shinto' : 'magic_workshop';
  initializeActionTurns(s);
  t.send(t.owner().id, { type: 'skip_normal_move' });
  t.owner().mana = 8;
  expect(t.card(t.sourceId).zone).toBe('skill');
  expect(t.available(hunt)).toBe(false);
  t.send(t.owner().id, activate, false);
  const basic = s.cards.find(c => c.ownerPlayerId === t.owner().id && c.zone === 'hand'
    && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
  t.send(t.owner().id, { type: 'stage_attack_card', cardInstanceId: t.sourceId, faceDown: false });
  t.send(t.owner().id, { type: 'stage_attack_card', cardInstanceId: basic.instanceId, faceDown: true });
  t.send(t.owner().id, { type: 'confirm_staged_attack' });
  expect(t.card(t.sourceId).zone).toBe('attack_area');
  expect(t.available(hunt)).toBe(true);
  t.send(t.owner().id, activate);
  const d = t.room().state.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toContain('recon');
  expect(d.candidates).not.toContain('shinto');
  expect(t.room().getPlayerView(t.room().state.players.find(p => p.id !== t.owner().id)!.id).pendingDecision).toBeUndefined();
  const before = t.owner().mana;
  t.send(t.owner().id, { type: 'choose_target', decisionId: d.id, selectedIds: ['recon'] });
  expect(t.owner().locationId).toBe('recon');
  expect(t.owner().mana).toBe(before - 1);
  t.send(t.owner().id, { type: 'choose_target', decisionId: d.id, selectedIds: ['recon'] }, false);
}, 20_000);
