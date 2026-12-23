import { expect, it } from 'vitest';
import { initializeActionTurns } from '../../src/index';
import { restoreMatchSession } from '../../src/match-session';
import { active, activate, createPostOpeningSession, dispatch, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const role = 'servant.mordred';
const helm = role + '.skill.sc-mordred-1';
const clarent = role + '.skill.sc-mordred-2';
const viewers = ['p1', 'p2', 'spectator:p04-conceal'];
const auth = { persistenceSecret: 'p04-mordred-signature', persistenceScope: 'p04-mordred-concealment' };

function setup() {
  const m = createPostOpeningSession({ seed: 20260907, humanPlayerIds: humans, preserveRosterOrder: true,
    startingServantIds: [role, ...referenceSevenServants.slice(1)], ...auth });
  const s = m.state;
  expect(s.players.find(p => p.id === 'p1')?.servantCardId).toBe(role);
  s.round.activePhase = 'action';
  s.round.prioritySeat = 1;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  for (const p of s.players) { p.locationId = 'shinto'; p.mana = 12; }
  const source = s.cards.find(c => c.definitionId === helm && c.ownerPlayerId === 'p1')!;
  // The Helm is already in this Action's attack area. True-name changes below are native commands.
  active(m, source.instanceId);
  initializeActionTurns(s);
  dispatch(m, 'p1', { type: 'skip_normal_move' });
  const hide = () => activate(m, 'p1', source.instanceId, helm + '.hide-name');
  const facts = (viewer: string, kind: string) => m.projectToClientState(viewer).logs
    .flatMap(log => (log.payload?.tableJournal ?? []) as Record<string, unknown>[])
    .filter(f => f.kind === kind);
  const publicSkills = (viewer: string) => m.projectToClientState(viewer).view.cards
    .filter(c => c.ownerPlayerId === 'p1' && c.publiclyVisible && c.definitionId?.startsWith(role + '.skill.'))
    .map(c => c.instanceId).sort();
  return { m, s, hide, facts, publicSkills };
}

it('native Mordred concealment records exactly one actor-only fact while retaining published skills', () => {
  const { m, s, hide, facts, publicSkills } = setup();
  const release = s.cards.find(c => c.definitionId === clarent && c.ownerPlayerId === 'p1')!;
  const other = s.cards.find(c => c.ownerPlayerId === 'p1' && c.zone === 'hand'
    && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
  dispatch(m, 'p1', { type: 'stage_attack_card', cardInstanceId: release.instanceId, faceDown: false });
  dispatch(m, 'p1', { type: 'stage_attack_card', cardInstanceId: other.instanceId, faceDown: true });
  dispatch(m, 'p1', { type: 'confirm_staged_attack' });
  expect(s.abilityRuntime!.revealedServants).toContain('p1');
  for (const viewer of viewers) expect(facts(viewer, 'true_name_revealed')).toEqual([{ kind: 'true_name_revealed', actor: 'p1' }]);
  const before = publicSkills('p2');
  expect(before.length).toBeGreaterThanOrEqual(3);

  hide();
  expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
  for (const viewer of ['p2','spectator:p04-conceal']) {
    const raw = m.projectToClientState(viewer);
    expect(raw.view.players.find(p => p.id === 'p1')?.servantPackage).toBeUndefined();
    expect(publicSkills(viewer)).toEqual(before);
    expect(JSON.stringify(raw.logs)).not.toContain(other.instanceId);
  }
  for (const viewer of viewers) {
    const visual = m.projectToClientState(viewer).recentVisualEvents.filter(e => String(e.kind) === 'true_name_hidden');
    expect(visual).toHaveLength(1);
    expect(visual[0]).toMatchObject({ actorPlayerId: 'p1', targetPlayerIds: ['p1'] });
    expect(visual[0]).not.toHaveProperty('cardInstanceId');
    expect(JSON.stringify(visual)).not.toContain(other.instanceId);
  }
  const restored = restoreMatchSession(m.serializeSession(), auth);
  for (const viewer of viewers) {
    const view = restored.projectToClientState(viewer);
    if (viewer !== 'p1') {
      expect(view.view.players.find(p => p.id === 'p1')?.servantPackage).toBeUndefined();
      expect(JSON.stringify(view.logs)).not.toContain(other.instanceId);
    }
    const restoredFacts = view.logs
      .flatMap(log => (log.payload?.tableJournal ?? []) as Record<string, unknown>[])
      .filter(f => f.kind === 'true_name_hidden');
    expect(restoredFacts).toEqual(facts(viewer, 'true_name_hidden'));
    expect(restoredFacts).toEqual([{ kind: 'true_name_hidden', actor: 'p1' }]);
  }
});

it('Mordred cannot report a concealment transition when their name was already hidden', () => {
  const { m, s, hide, facts } = setup();
  expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
  hide();
  expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
  for (const viewer of viewers) {
    expect(facts(viewer, 'true_name_hidden')).toEqual([]);
    expect(m.projectToClientState(viewer).recentVisualEvents.some(e => String(e.kind) === 'true_name_hidden')).toBe(false);
  }
});

function openBattleHelm() {
  const { m, s, hide } = setup();
  const src = s.cards.find(c => c.definitionId === helm && c.ownerPlayerId === 'p1')!;
  const played = s.cards.find(c => c.ownerPlayerId === 'p1' && c.zone === 'hand')!;
  active(m, played.instanceId);
  s.abilityRuntime!.revealedServants.push('p1');
  hide();
  s.round.activePhase = 'battle';
  s.round.prioritySeat = 1;
  activate(m, 'p1', src.instanceId, helm + '.close-and-play');
  return { m, src, played };
}

it.each(['hand', 'skill', 'pass'])('battle helm projects the actual private choices and settles %s', mode => {
  const { m, src, played } = openBattleHelm();
  const snapshot = m.state.abilityRuntime!.pendingDecision!;
  expect(snapshot.candidates).toHaveLength(5);
  const d = m.getPlayerView('p1').pendingDecision!;
  expect(d.candidates).toEqual(snapshot.candidates);
  expect(m.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining({
    type: 'choose_target', decisionId: d.id, candidates: d.candidates, min: 0, max: 1
  }));
  for (const viewer of viewers.slice(1)) {
    expect(m.getPlayerView(viewer).pendingDecision?.candidates ?? []).toEqual([]);
    expect(m.getPlayerView(viewer).legalActions.some(a => a.type === 'choose_target')).toBe(false);
  }
  const opp = m.state.cards.find(c => c.ownerPlayerId === 'p2' && c.zone === 'hand')!;
  for (const id of [src.instanceId, played.instanceId, opp.instanceId]) {
    expect(d.candidates).not.toContain(id);
    expect(m.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d.id, selectedIds: [id] }).ok).toBe(false);
  }
  const restored = restoreMatchSession(m.serializeSession(), auth);
  expect(restored.getPlayerView('p1').pendingDecision?.candidates).toEqual(d.candidates);
  const card = restored.state.cards.find(c => d.candidates.includes(c.instanceId) &&
    (mode === 'skill' ? c.definitionId === clarent : c.zone === 'hand' &&
      restored.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack'))!;
  dispatch(restored, 'p1', { type: 'choose_target', decisionId: d.id, selectedIds: mode === 'pass' ? [] : [card.instanceId] });
  if (mode === 'skill') {
    const pay = restored.getPlayerView('p1').pendingDecision!;
    expect(pay.candidates).toContain('mordred-helm-x:1');
    expect(restored.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining({ type: 'choose_target', candidates: pay.candidates }));
    dispatch(restored, 'p1', { type: 'choose_target', decisionId: pay.id, selectedIds: ['mordred-helm-x:1'] });
  }
  const state = restored.state;
  expect(state.abilityRuntime!.cardState[src.instanceId]!.active).toBe(mode === 'pass');
  expect(state.abilityRuntime!.revealedServants.includes('p1')).toBe(mode === 'skill');
  expect(state.players.find(p => p.id === 'p1')!.mana).toBe(mode === 'skill' ? 10 : 12);
  if (mode !== 'pass') expect(state.cards.find(c => c.instanceId === card.instanceId)?.zone).toBe('attack_area');
});

it('battle helm filters obsolete entries without offering newly available cards', () => {
  const { m, played } = openBattleHelm();
  const pending = m.state.abilityRuntime!.pendingDecision!;
  const np = m.state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === clarent)!;
  expect(pending.candidates).toContain(np.instanceId);
  m.state.players.find(p => p.id === 'p1')!.mana = 0;
  played.zone = 'hand';
  const d = m.getPlayerView('p1').pendingDecision!;
  expect(d.candidates).not.toContain(np.instanceId);
  expect(d.candidates).not.toContain(played.instanceId);
  expect(m.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining({type: 'choose_target', candidates: d.candidates}));
  expect(m.dispatchPlayerAction('p1', {type: 'choose_target', decisionId: d.id, selectedIds: [np.instanceId]}).ok).toBe(false);
  expect(m.state.players.find(p => p.id === 'p1')!.mana).toBe(0);
});

it.each(['play','cancel'])('a changed balance still allows the remaining helm choice: %s', mode => {
  const { m } = openBattleHelm();
  const d = m.getPlayerView('p1').pendingDecision!;
  m.state.players.find(p => p.id === 'p1')!.mana = 0;
  const hand = m.state.cards.find(c => c.zone === 'hand' && d.candidates.includes(c.instanceId) &&
    m.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
  expect(m.getPlayerView('p1').pendingDecision!.candidates).toContain(hand.instanceId);
  dispatch(m, 'p1', {type: 'choose_target', decisionId: d.id, selectedIds: mode === 'play' ? [hand.instanceId] : []});
  expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(m.state.players.find(p => p.id === 'p1')!.mana).toBe(0);
});

it('restores a signed changed-balance helm window without trusting altered or unsigned offers', () => {
  const { m } = openBattleHelm();
  m.state.players.find(p => p.id === 'p1')!.mana = 0;
  const snap = m.serializeSession();
  const offer = m.getPlayerView('p1').pendingDecision!;
  const restored = restoreMatchSession(snap, auth);
  expect(restored.getPlayerView('p1').pendingDecision!.candidates).toEqual(offer.candidates);
  dispatch(restored, 'p1', {type:'choose_target', decisionId:offer.id,selectedIds:[]});
  expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
  const forged = structuredClone(snap);
  forged.state.abilityRuntime!.pendingDecision!.candidates.pop();
  expect(() => restoreMatchSession(forged, auth)).toThrow();
  const unsigned = structuredClone(snap);
  delete unsigned.deferredRuntimeStateSeal;
  expect(() => restoreMatchSession(unsigned, auth)).toThrow();
});
