import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { beforeAll, describe, expect, it } from 'vitest';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { getLegalActions, initializeActionTurns, playAbilityCardBatch } from '../../src/ability/interpreter';
import type { ExecutableCardPack } from '../../src/ability/types';
import { createMatchSession } from '../../src/match-session';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';

const skills = {
  kayneth: ['double-master', 'alchemist', 'pride'],
  shinji: ['drain-command', 'useless-person', 'clown', 'false-attendant-book'],
  kiritsugu: ['magus-killer', 'time-alter', 'square-accel'],
  maiya: ['military'],
  gatou: ['seeker'],
  irisviel: ['proxy-master', 'conversion-magic'],
  'olga-marie': ['astronomical-science', 'chaldeas', 'trismegistus-grief'],
};
const ids = Object.entries(skills).flatMap(([master, names]) => names.map(name => `master.${master}.skill.${name}`));
let pack: ExecutableCardPack;

beforeAll(() => {
  const input = loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() });
  pack = compileExecutableCardPack(compileLoadedPlaytestPack(input).library);
});

function setup(definitionId: string) {
  const session = afterKiritsuguSetup(createMatchSession({
    startingMasterIds: Object.keys(skills).map(id => `master.${id}`),
    humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
    seed: 20261213,
  }));
  const state = session.state;
  const runtime = state.abilityRuntime!;
  runtime.pack = pack;
  const source = state.cards.find(c => c.definitionId === definitionId)!;
  const actor = state.players.find(p => p.id === source.controllerPlayerId)!;
  for (const p of state.players) {
    p.locationId = 'shinto';
    p.mana = 12;
  }
  state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: actor.seat };
  state.modeState = {};
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  runtime.hostRequests = [];
  runtime.responseWindows = [];
  delete runtime.pendingDecision;
  initializeActionTurns(state);
  expect(session.dispatchPlayerAction(actor.id, { type: 'skip_normal_move' }).ok).toBe(true);
  return { session, state, source, actor };
}

describe('legacy master printed abilities are not ordinary card plays', () => {
  it.each(ids)('%s is ability-only without pseudo 0/0 and rejects ordinary play atomically', id => {
    const def = pack.cards[id]!;
    expect(def.playTiming).toEqual({ mode: 'ability_only' });
    expect(def.playKind).toBe('ability_only');
    expect(def.cardFace).not.toHaveProperty('cost');
    expect(def.cardFace).not.toHaveProperty('basePower');
    const { session, state, source, actor } = setup(id);
    // Probe command authorization even if a special source normally starts outside the skill zone.
    for (const zone of ['skill', 'hand'] as const) {
      source.zone = zone;
      const before = JSON.stringify(state);
      expect(getLegalActions(state, actor.id).some(action =>
        (action.type === 'play_card' || action.type === 'stage_attack_card') && action.cardInstanceId === source.instanceId,
      )).toBe(false);
      for (const type of ['play_card', 'stage_attack_card'] as const) {
        for (const faceDown of [true, false]) {
          expect(session.dispatchPlayerAction(actor.id, { type, cardInstanceId: source.instanceId, faceDown }).ok).toBe(false);
        }
      }
      expect(() => playAbilityCardBatch(state, actor.id, [{ cardInstanceId: source.instanceId }])).toThrow();
      expect(JSON.stringify(state)).toBe(before);
    }
  });

  it('preserves the Alchemist action from the skill zone', () => {
    const id = 'master.kayneth.skill.alchemist';
    const { session, state, source, actor } = setup(id);
    const top = state.cards.find(c => c.zone === 'independent_deck' && c.ownerPlayerId === actor.id)!;
    expect(top.definitionId).toMatch(/^master\.kayneth\.deck\.volumen-hydrargyrum/);
    const action = { type: 'activate_ability', cardInstanceId: source.instanceId, abilityId: 'alchemist.draw-volumen' } as const;
    expect(getLegalActions(state, actor.id)).toContainEqual(action);
    expect(session.dispatchPlayerAction(actor.id, action).ok).toBe(true);
    expect(state.cards.find(c => c.instanceId === source.instanceId)?.zone).toBe('skill');
    expect(state.cards.find(c => c.instanceId === top.instanceId)).toMatchObject({
      definitionId: top.definitionId, ownerPlayerId: actor.id, zone: 'hand',
    });
  });

  it('does not turn physical attack cards or Command Seals into ability-only sources', () => {
    expect(pack.cards['master.kayneth.deck.volumen-hydrargyrum']).toMatchObject({ playKind: 'attack', cardFace: { cost: 0, basePower: 2 } });
    expect(pack.cards['master.kiritsugu.deck.origin-bullet']).toMatchObject({ playKind: 'attack', cardFace: { cost: 0, basePower: 2 } });
    expect(pack.cards['master.maiya.deck.support-shot']).toMatchObject({ playKind: 'attack', cardFace: { cost: 2, basePower: 0 } });
    for (const id of ['master.gatou.command-spell', 'master.olga-marie.command-spell']) {
      expect(pack.cards[id]).toMatchObject({ cardType: 'command_spell', playKind: 'support' });
    }
  });
});
