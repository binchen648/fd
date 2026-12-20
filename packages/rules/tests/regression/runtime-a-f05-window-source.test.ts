import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { describe, expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';

const abilityId = 'test.window-source';
const viewerId = 'p1';

function setupSourceWindow(faceDown: boolean) {
  const session = afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, seed: 20260905, humanPlayerIds: ['p1', 'p2', 'p3'] }));
  const state = session.state;
  const runtime = state.abilityRuntime!;
  const source = state.cards.find((card) => card.ownerPlayerId === 'p2' && card.zone === 'hand')!;
  source.zone = 'attack_area';
  source.visibility = faceDown ? { scope: 'owner_only', ownerPlayerId: 'p2' } : { scope: 'public' };
  runtime.cardState[source.instanceId] = { ...runtime.cardState[source.instanceId], faceDown };
  runtime.pendingDecision = {
    id: 'test-target-window',
    controllerId: viewerId,
    target: { id: 'target', type: 'player' },
    candidates: ['p2'],
    min: 0,
    max: 1,
    context: { controllerId: viewerId, sourceCardId: source.instanceId, abilityId, variables: {}, selections: {} },
    remainingEffects: [],
  };
  return { session, source, decisionId: runtime.pendingDecision.id };
}

describe('F05 target window source projection', () => {
  it('forwards a visible physical source through an ordinary window without a template', () => {
    const { session, source, decisionId } = setupSourceWindow(false);
    const result = session.projectToClientState(viewerId);
    expect(result.view.cards).toContainEqual(expect.objectContaining({ instanceId: source.instanceId, definitionId: source.definitionId }));
    expect(result.view.pendingDecision).toMatchObject({
      id: decisionId, sourceCardInstanceId: source.instanceId, abilityId,
    });
    expect(result.view.pendingDecision).not.toHaveProperty('template');
    expect(result.interactionWindows.find((window) => window.id === decisionId)).toMatchObject({
      kind: 'target', sourceCardInstanceId: source.instanceId, abilityId,
    });
    for (const observer of ['p3', 'spectator:test']) {
      const other = session.projectToClientState(observer);
      expect(other.view.pendingDecision).toBeUndefined();
      expect(other.interactionWindows.some((window) => window.id === decisionId)).toBe(false);
    }
  });

  it('does not attach source identifiers to a legal target window when the source is a hidden placeholder', () => {
    const { session, source, decisionId } = setupSourceWindow(true);
    const result = session.projectToClientState(viewerId);
    expect(result.view.cards).not.toContainEqual(expect.objectContaining({ instanceId: source.instanceId }));
    expect(result.view.cards).toContainEqual(expect.objectContaining({
      instanceId: expect.stringMatching(/^hidden-field-/), ownerPlayerId: 'p2', zone: 'attack_area',
    }));
    const window = result.interactionWindows.find((entry) => entry.id === decisionId);
    for (const projection of [result.view.pendingDecision, window]) {
      expect(projection).toBeDefined();
      expect(projection).not.toHaveProperty('sourceCardInstanceId');
      expect(projection).not.toHaveProperty('abilityId');
    }
    expect(window?.legalActions).toContainEqual(expect.objectContaining({ type: 'choose_target' }));
  });
});
