import { expect, it } from 'vitest';
import { restoreMatchSession } from '../../src/match-session';
import { AKIHA_BLOODLUST_STACKS, AKIHA_TRANSFORMED_ROUND } from '../../src/ability/akiha-red-vermilion';
import { ANDERSEN_STORY } from '../../src/ability/andersen-story';
import { predictionKey } from '../../src/core/waver-scoring-state';
import { createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants, type Session } from '../acceptance/seven-roster-test-helpers';

const auth = { persistenceSecret: 'board-receipts-test-only', persistenceScope: 'board-receipts' };

function setup() {
  const session = createPostOpeningSession({
    ...auth, seed: 20260907, humanPlayerIds: humans, preserveRosterOrder: true,
    startingMasterIds: ['master.akiha', ...referenceSevenMasters.slice(1)],
    startingServantIds: [referenceSevenServants[0], 'servant.andersen', ...referenceSevenServants.slice(2)],
  });
  const state = session.state;
  state.round.activePhase = 'battle';
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  for (const p of state.players) {
    delete p.locationId;
    p.vp = 0;
  }
  state.cards.find(c => c.definitionId === 'master.akiha.skill.s2')!.visibility = { scope: 'public' };
  return session;
}

function receipts(session: Session, viewer = 'p1') {
  return session.projectToClientState(viewer).logs.filter(
    e => e.type === 'battle_scored' || e.type === 'recon_reward_scored',
  );
}

function settle(session: Session) {
  (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
}

it('forwards only fresh, paid recon rewards; the signed log cursor survives restore', () => {
  const session = setup();
  const s = session.state, r = s.abilityRuntime!;
  for (const p of s.players.slice(0, 3)) p.locationId = 'recon';
  (r.structuredPlayerFlagsByPlayer ??= {}).p1 = {
    [AKIHA_TRANSFORMED_ROUND]: s.round.roundNumber, [AKIHA_BLOODLUST_STACKS]: 15,
  };
  r.abilityUsage['recon-excluded:' + predictionKey('p2', s.round.roundNumber)] = 1;
  s.log.push({ type: 'recon_reward_scored', message: 'old', payload: { playerId: 'p7', vpDelta: 20 } });
  settle(session);
  const logs = receipts(session).filter(e => e.type === 'recon_reward_scored');
  expect(s.players.slice(0, 3).map(p => p.vp)).toEqual([1, 0, 2]);
  expect(logs.map(e => e.payload)).toEqual([1, 2].map((value, i) => ({
    playerId: i ? 'p3' : 'p1', vpDelta: value,
    reasons: [{ source: 'recon_vp', label: 'recon.scout', value }],
  })));
  expect(new Set(logs.map(e => e.id)).size).toBe(2);
  const restored = restoreMatchSession(session.serializeSession(), auth);
  for (const viewer of ['p1', 'p2', 'spectator:board']) {
    expect(receipts(restored, viewer)).toEqual(receipts(session));
  }
});

it('binds the actual rounded award to each battlefield, not nominal pools, skill VP or suppressed shares', () => {
  const session = setup();
  const s = session.state, r = s.abilityRuntime!;
  (r.structuredPlayerFlagsByPlayer ??= {}).p1 = {
    [AKIHA_TRANSFORMED_ROUND]: s.round.roundNumber, [AKIHA_BLOODLUST_STACKS]: 15,
  };
  const story = s.cards.find(c => c.definitionId === ANDERSEN_STORY)!;
  expect(story.controllerPlayerId).toBe('p2');
  story.zone = 'field';
  story.visibility = { scope: 'public' };
  r.cardState[story.instanceId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };
  // Controlled provisional results. The real Session scorer now rounds/suppresses each line.
  s.battleResults = (['shinto', 'miyama_town'] as const).map(battlefieldId => ({
    battlefieldId, winnerPlayerId: null, winnerPlayerIds: ['p1', 'p2'], margin: 0, tied: true,
    participantBreakdowns: [], vpReward: 1, vpAdjustments: [
      ...['p1', 'p2'].map(playerId => ({
        playerId, source: 'competition_vp' as const, label: battlefieldId + '.competition', delta: 3,
      })),
      { playerId: 'p1', source: 'location_vp', label: battlefieldId + '.location', delta: 2 },
      { playerId: 'p3', source: 'location_vp', label: 'private.skill.name', delta: 7 },
      { playerId: 'p3', source: 'battle_vp', label: battlefieldId + '.location', delta: 4 },
    ],
  }));
  expect(receipts(session)).toEqual([]);
  settle(session);
  expect(s.players.slice(0, 3).map(p => p.vp)).toEqual([6, 0, 22]);
  const logs = receipts(session).filter(e => e.type === 'battle_scored');
  expect(logs.map(e => e.payload)).toEqual(['shinto', 'miyama_town'].map(battlefieldId => ({
    battlefieldId, scoringBreakdown: [{
      playerId: 'p1', vpDelta: 3, reasons: [
        { source: 'competition_vp', label: battlefieldId + '.competition', value: 2 },
        { source: 'location_vp', label: battlefieldId + '.location', value: 1 },
      ],
    }],
  })));
  for (const viewer of ['p2', 'spectator:board']) expect(receipts(session, viewer)).toEqual(receipts(session));
});

it('routes a real victory from combat through the scoring barrier to the projected log exactly once', () => {
  const session = setup();
  const s = session.state, r = s.abilityRuntime!;
  for (const p of s.players.slice(0, 2)) {
    p.locationId = 'shinto';
    const instanceId = 'board-attack:' + p.id;
    s.cards.push({ instanceId, definitionId: p.id === 'p1' ? 'basic.strength.5' : 'basic.strength.2',
      controllerPlayerId: p.id, ownerPlayerId: p.id, visibility: { scope: 'public' }, zone: 'attack_area' });
    r.cardState[instanceId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };
  }
  settle(session);
  const logs = receipts(session).filter(e => e.payload?.battlefieldId === 'shinto');
  expect(logs).toHaveLength(1);
  // The ordinary battle point stays in the total but is not a location award.
  expect(s.players[0]!.vp).toBe(4);
  expect(s.scoringBreakdown?.find(row => row.playerId === 'p1')?.reasons).toContainEqual({
    source: 'battle_vp', label: 'shinto.vp', value: 1,
  });
  expect(logs[0]?.payload?.scoringBreakdown).toEqual([{
    playerId: 'p1', vpDelta: 3, reasons: [{ source: 'competition_vp', label: 'shinto.competition', value: 3 }],
  }]);
});
