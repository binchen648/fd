import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

it('projects peekedHiddenEvents exclusively to Waver (view_face_down_events) across restore', () => {
  const session = createMatchSession({
    seed: 20261222,
    humanPlayerIds: ['p1', 'p2'],
    startingMasterIds: ['master.waver', 'master.kayneth', 'master.irisviel', 'master.kiritsugu', 'master.olga-marie', 'master.maiya', 'master.gatou'],
  });
  const hiddenId = 'event.midsummer.pool_bar';
  session.state.eventPlacements = [
    {
      locationId: 'shinto',
      eventCardId: hiddenId,
      victoryPoints: 3,
      visibility: { scope: 'hidden_until_trigger' },
    },
  ];

  const waverId = session.state.players.find(p => p.masterCardId === 'master.waver')!.id;
  const otherId = session.state.players.find(p => p.id !== waverId)!.id;

  const waverState = session.projectToClientState(waverId);
  expect(waverState.currentEventPlacements).toEqual([
    { key: expect.stringMatching(/^hidden-event:/), locationId: 'shinto', visibility: 'hidden' },
  ]);
  expect(waverState.peekedHiddenEvents).toEqual([
    expect.objectContaining({
      key: waverState.currentEventPlacements![0]!.key,
      locationId: 'shinto',
      definitionId: hiddenId,
      name: expect.any(String),
      poolVp: 3,
    }),
  ]);
  expect(waverState.peekedHiddenEvents![0]!.name).not.toBe(hiddenId);

  const opponentState = session.projectToClientState(otherId);
  expect(opponentState.currentEventPlacements).toEqual([]);
  expect(opponentState.peekedHiddenEvents).toBeUndefined();
  expect(JSON.stringify(opponentState)).not.toContain(hiddenId);

  const restored = restoreMatchSession(session.serializeSession());
  expect(restored.projectToClientState(waverId).peekedHiddenEvents).toEqual(waverState.peekedHiddenEvents);
  expect(restored.projectToClientState(otherId).peekedHiddenEvents).toBeUndefined();
});
