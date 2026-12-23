import { expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { CARMILLA_S1, CARMILLA_VAMPIRISM } from '../../src/ability/carmilla-vampirism';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { createMatchSession, initializeAbilityRuntime, initializeActionTurns } from '../../src/index';

function battle(sealed: boolean, owner: string, source: string, resolve = true) {
  const { library } = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',
    { workspaceRoot: fileURLToPath(new URL('../../../../', import.meta.url)) }));
  const room = createMatchSession({ humanPlayerId: 'p1', humanPlayerIds: ['p1','p2','p3','p4','p5'] });
  const s = room.state = createSeededGameState({ activeSeats: [1,2,3,4,5] });
  s.round.activePhase = 'action';
  s.round.prioritySeat = 2;
  s.players[0]!.servantCardId = owner;
  s.players[1]!.servantCardId = 'servant.sasaki';
  for (const p of s.players) {
    p.locationId = p.seat <= 3 ? 'shinto' : 'miyama_town';
    p.mana = 5;
  }
  s.cards = [source, 'servant.sasaki.skill.sc-sasaki-2'].map((definitionId, i) => ({
    definitionId, instanceId: 'card'+i, zone: 'attack_area', visibility: { scope: 'public' },
    ownerPlayerId: 'p'+(i+1), controllerPlayerId: 'p'+(i+1),
  }));
  initializeAbilityRuntime(s, compileExecutableCardPack(library));
  initializeActionTurns(s);
  for (const c of s.cards) s.abilityRuntime!.cardState[c.instanceId] = {
    active: true, faceDown: false, playedRound: s.round.roundNumber,
  };
  if (sealed) expect(room.dispatchPlayerAction('p2', { type: 'activate_ability', cardInstanceId: 'card1',
    abilityId: 'sc-sasaki-2.same-battlefield-silence' }).ok).toBe(true);
  const effects = structuredClone(room.state.abilityRuntime!.ongoingEffects);
  room.state.round.activePhase = 'battle';
  room.state.round.prioritySeat = 1;
  if (owner !== 'servant.hassan' && resolve) (room as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  return { room, effects };
}

it.each([
  ['servant.carmilla', CARMILLA_S1, CARMILLA_VAMPIRISM],
] as const)('checks %s combat declaration at opening and rejects a stale activation without charging', (owner, source, ability) => {
  const { room: open } = battle(false, owner, source, false);
  const declaration = open.getPlayerView('p1').legalActions.find(a =>
    a.type === 'activate_ability' && a.cardInstanceId === 'card0' && a.abilityId === ability);
  expect(declaration).toBeDefined();
  expect(open.dispatchPlayerAction('p1', declaration!).ok).toBe(true);
  (open as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  expect(open.state.abilityRuntime!.responseWindows.flatMap(w => w.choices.map(c => c.abilityId))).not.toContain(ability);
  const { room: sealed } = battle(true, owner, source, false);
  const sealedDeclaration = sealed.getPlayerView('p1').legalActions.find(a =>
    a.type === 'activate_ability' && a.cardInstanceId === 'card0' && a.abilityId === ability);
  expect(sealedDeclaration).toBeUndefined();
  const before = structuredClone(sealed.state);
  expect(sealed.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'card0', abilityId: ability }).ok).toBe(false);
  expect(sealed.state).toEqual(before);
});

it('offers native Hassan a Battle phase declaration only before the shared silence', () => {
  const source = 'servant.hassan.skill.sc-hassan-1';
  const ability = 'sc-hassan-1.presence-concealment';
  const { room: open } = battle(false, 'servant.hassan', source);
  const declaration = open.getPlayerView('p1').legalActions.find(a => a.type === 'activate_ability' && a.abilityId === ability);
  expect(declaration).toBeDefined();
  const { room: sealed, effects } = battle(true, 'servant.hassan', source);
  expect(sealed.getPlayerView('p1').legalActions).not.toContainEqual(declaration);
  open.state.abilityRuntime!.ongoingEffects = effects;
  const before = structuredClone(open.state);
  expect(open.getPlayerView('p1').legalActions).not.toContainEqual(declaration);
  expect(open.dispatchPlayerAction('p1', declaration!).ok).toBe(false);
  expect(open.state).toEqual(before);
  expect(open.passPriority('p1').ok).toBe(true);
});