
import { describe, expect, it } from 'vitest';
import { advanceAbilityPhase, processAbilityEvent } from '../../src/ability/interpreter';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';

const abilityId = 'magus-killer.setup';
const bullet = 'master.kiritsugu.deck.origin-bullet';
const humans = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];

describe('Kiritsugu game-start Origin Bullet replacement', () => {
  it('requires one private replacement before any opening draw, across restore', () => {
    const session = createMatchSession({ startingMasterIds: referenceSevenMasters, seed: 20260904, humanPlayerIds: humans });
    const owner = session.pairings.find(p => p.master.id === 'master.kiritsugu')!.playerId;
    const other = humans.find(id => id !== owner)!;
    const cards = () => session.state.cards.filter(c => c.ownerPlayerId === owner && c.zone === 'deck');
    const expectedIds = cards().map(c => c.instanceId).sort();
    expect(expectedIds).toHaveLength(12);
    expect(session.state.cards.filter(c => c.zone === 'hand')).toHaveLength(0);
    const projection = session.projectToClientState(owner);
    const window = projection.interactionWindows.find(w => w.abilityId === abilityId)!;
    expect(window).toMatchObject({kind:'target', min: 1, max: 1, controllerId: owner});
    expect(projection.priorityPlayerId).toBe(owner);
    expect(window.candidates?.map(c => c.id)).toEqual(expectedIds);
    const chosen = cards()[0]!.instanceId;
    for (const viewer of [other, 'spectator:check']) {
      const view = session.projectToClientState(viewer);
      expect(view.view.pendingDecision).toBeUndefined();
      expect(view.interactionWindows.some(w => w.id === window.id)).toBe(false);
      expect(JSON.stringify(view)).not.toContain(chosen);
    }
    const submit = (selectedIds: string[]) => ({type:'choose_target' as const, decisionId: window.id, selectedIds});
    expect(session.dispatchPlayerAction(other, submit([chosen])).ok).toBe(false);
    expect(session.dispatchPlayerAction(owner, submit([])).ok).toBe(false);
    expect(session.passPriority(owner).ok).toBe(false);
    expect(session.state.cards.filter(c => c.zone === 'hand')).toHaveLength(0);

    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
    expect(restored.projectToClientState(owner).view.pendingDecision?.id).toBe(window.id);
    for (const viewer of [other, 'spectator:check']) {
      const view = restored.projectToClientState(viewer);
      expect(view.view.pendingDecision).toBeUndefined();
      expect(view.interactionWindows.some(w => w.id === window.id)).toBe(false);
      expect(JSON.stringify(view)).not.toContain(chosen);
    }
    expect(restored.dispatchPlayerAction(owner, submit([chosen])).ok).toBe(true);
    expect(restored.state.cards.filter(c => c.ownerPlayerId === owner && ['deck','hand'].includes(c.zone))).toHaveLength(12);
    expect(restored.state.cards.filter(c => c.ownerPlayerId === owner && c.definitionId === bullet)).toMatchObject([
      {instanceId: chosen, zone: 'hand', visibility:{scope:'owner_only', ownerPlayerId:owner}},
    ]);
    expect(JSON.stringify(restored.projectToClientState(other))).not.toContain(chosen);
    expect(restored.dispatchPlayerAction(owner, submit([chosen])).ok).toBe(false);

    const completed = restoreMatchSession(JSON.parse(JSON.stringify(restored.serializeSession())));
    expect(completed.projectToClientState(owner).view.pendingDecision?.id).not.toBe(window.id);
    for (const viewer of [other, 'spectator:check']) {
      const view = completed.projectToClientState(viewer);
      expect(view.view.pendingDecision?.id).not.toBe(window.id);
      expect(view.interactionWindows.some(w => w.id === window.id)).toBe(false);
      expect(JSON.stringify(view)).not.toContain(chosen);
    }
    finishOpening(completed);
    advanceAbilityPhase(completed.state, 'preparation', 2);
    processAbilityEvent(completed.state, {id:'duplicate-opening-check', type:'game_start'});
    expect(completed.projectToClientState(owner).view.pendingDecision).toBeUndefined();
    expect(completed.getPlayerView(owner).legalActions.some(a => 'abilityId' in a && a.abilityId === abilityId)).toBe(false);
    expect(completed.state.cards.filter(c => c.ownerPlayerId === owner && c.definitionId === bullet)).toHaveLength(1);
  });
});

