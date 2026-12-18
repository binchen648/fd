import { expect, it } from 'vitest';
import { initializeActionTurns } from '../../src/index';
import { active, createPostOpeningSession, dispatch, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const servant = 'servant.meltryllis';
const definition = servant + '.skill.sc-meltryllis-3';
const viewers = ['p1', 'p2', 'spectator:p05-ego'];

it.each([true, false])('projects the actual public Alter Ego closure only on commitment (%s)', (commit) => {
  const m = createPostOpeningSession({ seed: 20260907, humanPlayerIds: humans, preserveRosterOrder: true,
    startingServantIds: [servant, ...referenceSevenServants.slice(1)] });
  const s = m.state;
  expect(s.players[0]?.servantCardId).toBe(servant);
  Object.assign(s.round, { activePhase: 'action', prioritySeat: 1 });
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  for (const p of s.players) { p.locationId = 'shinto'; p.mana = 12; }
  const source = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === definition)!;
  // Existing public residual; the attack and all response commands are native.
  active(m, source.instanceId);
  initializeActionTurns(s);
  dispatch(m, 'p1', { type: 'skip_normal_move' });
  const [shown, dark] = s.cards.filter(c => c.ownerPlayerId === 'p1' && c.zone === 'hand'
    && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack');
  dispatch(m, 'p1', { type: 'stage_attack_card', cardInstanceId: shown!.instanceId, faceDown: false });
  dispatch(m, 'p1', { type: 'stage_attack_card', cardInstanceId: dark!.instanceId, faceDown: true });
  dispatch(m, 'p1', { type: 'confirm_staged_attack' });
  const actions = m.getPlayerView('p1').legalActions;
  const response = actions.find(a => a.type === 'resolve_response' && a.cardInstanceId === source.instanceId);
  expect(response).toBeDefined();
  if (commit) {
    dispatch(m, 'p1', response!);
    const d = m.getPlayerView('p1').pendingDecision!;
    expect(d.candidates.length).toBe(3);
    dispatch(m, 'p1', { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, 1) });
    expect(s.abilityRuntime!.events.filter(e => e.type === 'source_card_closed' && e.sourceCardId === source.instanceId)).toHaveLength(1);
  } else {
    const decline = actions.find(a => a.type === 'decline_this_window');
    expect(decline).toBeDefined();
    dispatch(m, 'p1', decline!);
  }
  expect(s.cards.find(c => c.instanceId === source.instanceId)?.zone).toBe(commit ? 'skill' : 'attack_area');
  expect(s.abilityRuntime!.cardState[source.instanceId]?.active).toBe(!commit);
  for (const viewer of viewers) {
    const view = m.projectToClientState(viewer);
    const facts = view.logs.flatMap(log => (log.payload?.tableJournal ?? []) as Record<string, unknown>[])
      .filter(f => f.source === source.instanceId && Array.isArray(f.closedCards) && f.closedCards.some(c => c?.instanceId === source.instanceId));
    const visual = view.recentVisualEvents.filter(e => e.kind === 'skill_effect_feedback' &&
      e.cardInstanceId === source.instanceId && e.targetCardInstanceIds?.includes(source.instanceId));
    expect.soft(facts, viewer + " journal").toHaveLength(commit ? 1 : 0);
    expect.soft(visual, viewer + " visual").toHaveLength(commit ? 1 : 0);
    if (viewer !== 'p1') expect(JSON.stringify({ facts, visual })).not.toContain(dark!.instanceId);
  }
});
