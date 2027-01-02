import { describe, expect, it } from 'vitest';
import { MatchRoom } from '../../src/match-room';
import { MatchSession } from '../../src/match-session';

function createActionPhaseSession(seed = 20261225): { session: MatchSession; activePlayerId: string; otherPlayerId: string } {
  const session = new MatchSession({
    seed,
    preserveRosterOrder: true,
    startingMasterIds: [
      'master.kayneth',
      'master.shinji',
      'master.kiritsugu',
      'master.maiya',
      'master.gatou',
      'master.irisviel',
      'master.olga-marie',
    ],
    startingServantIds: [
      'servant.artoriac',
      'servant.drake',
      'servant.achilles',
      'servant.artoria-alt',
      'servant.ereshkigal',
      'servant.tomoe',
      'servant.kintoki',
    ],
    humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
    manualAiSteps: true,
  });

  // Advance cleanly from opening -> preparation -> advance -> action phase until a player has skip_normal_move
  let safety = 0;
  while (safety < 180) {
    safety += 1;
    const ownerId =
      session.state.abilityRuntime?.pendingDecision?.controllerId ??
      session.state.abilityRuntime?.responseWindows[0]?.controllerId ??
      session.state.players.find((p) => p.seat === session.state.round.prioritySeat)?.id ??
      'p1';
    const view = session.getPlayerView(ownerId);
    if (
      session.state.round.activePhase === 'action' &&
      !session.state.abilityRuntime?.pendingDecision &&
      !session.state.abilityRuntime?.responseWindows.length &&
      view.legalActions.some((a) => a.type === 'skip_normal_move')
    ) {
      const otherPlayerId = session.state.players.find((p) => p.id !== ownerId)!.id;
      return { session, activePlayerId: ownerId, otherPlayerId };
    }
    const decline = view.legalActions.find((a) => a.type === 'decline_this_window');
    if (decline && decline.type === 'decline_this_window') {
      session.dispatchPlayerAction(ownerId, decline);
      continue;
    }
    const choose = view.legalActions.find((a) => a.type === 'choose_target');
    if (choose && choose.type === 'choose_target') {
      session.dispatchPlayerAction(ownerId, {
        type: 'choose_target',
        decisionId: choose.decisionId,
        selectedIds: choose.candidates.slice(0, choose.min),
      });
      continue;
    }
    const deploy = view.legalActions.find((a) => a.type === 'deploy_player');
    if (deploy && deploy.type === 'deploy_player') {
      session.dispatchPlayerAction(ownerId, deploy);
      continue;
    }
    if (session.state.round.activePhase === 'action') {
      const emptyPlay = view.legalActions.find((a) => a.type === 'complete_empty_regular_play');
      if (emptyPlay) {
        session.dispatchPlayerAction(ownerId, emptyPlay);
        continue;
      }
    }
    session.passPriority(ownerId);
  }

  throw new Error(`Could not reach clean action phase with skip_normal_move for seed ${seed}`);
}

describe('Server-authoritative Information-Safe Undo & Cancel Decision', () => {
  it('allows single-step undo of skip_normal_move for the owner only, with monotonic revision and append-only logs', () => {
    const { session, activePlayerId, otherPlayerId } = createActionPhaseSession(20261225);

    const beforeView = session.getPlayerView(activePlayerId);
    expect(beforeView.legalActions.some((a) => a.type === 'skip_normal_move')).toBe(true);
    const beforeLogCount = session.logs.length;
    const beforeRev = session.state.abilityRuntime!.revision;

    const moveRes = session.dispatchPlayerAction(activePlayerId, { type: 'skip_normal_move' });
    expect(moveRes.ok).toBe(true);
    expect(session.state.abilityRuntime!.revision).toBeGreaterThan(beforeRev);

    // Owner sees undo_last_action (mode: undo_step); opponent must NOT see it
    const ownerAfterView = session.getPlayerView(activePlayerId);
    const otherAfterView = session.getPlayerView(otherPlayerId);
    expect(ownerAfterView.legalActions).toContainEqual(
      expect.objectContaining({ type: 'undo_last_action', mode: 'undo_step', labelZh: '撤回移动' }),
    );
    expect(otherAfterView.legalActions.some((a) => a.type === 'undo_last_action')).toBe(false);

    // Opponent attempting to invoke undo_last_action is rejected
    const oppUndo = session.dispatchPlayerAction(otherPlayerId, { type: 'undo_last_action' });
    expect(oppUndo.ok).toBe(false);
    expect(oppUndo.rejection?.code).toBe('undo_unavailable');

    // Owner executes undo_last_action -> state restored, revision strictly increases, logs remain append-only
    const revBeforeUndo = session.state.abilityRuntime!.revision;
    const logsBeforeUndo = session.logs.length;
    const undoRes = session.dispatchPlayerAction(activePlayerId, { type: 'undo_last_action' });
    expect(undoRes.ok).toBe(true);
    expect(session.state.abilityRuntime!.revision).toBe(revBeforeUndo + 1);
    expect(session.logs.length).toBeGreaterThan(logsBeforeUndo);
    expect(session.logs.length).toBeGreaterThan(beforeLogCount);
    expect(session.logs.some((entry) => entry.type === 'action_undone')).toBe(true);

    // skip_normal_move is legal again after undoing it
    const restoredView = session.getPlayerView(activePlayerId);
    expect(restoredView.legalActions.some((a) => a.type === 'skip_normal_move')).toBe(true);
    expect(restoredView.legalActions.some((a) => a.type === 'undo_last_action')).toBe(false);

    // Second undo is rejected (single-step only)
    const secondUndo = session.dispatchPlayerAction(activePlayerId, { type: 'undo_last_action' });
    expect(secondUndo.ok).toBe(false);
    expect(secondUndo.rejection?.code).toBe('undo_unavailable');
  });

  it('clears undo checkpoint when priority/phase advances (multiplayer boundary)', () => {
    const { session, activePlayerId } = createActionPhaseSession(20261226);
    expect(session.dispatchPlayerAction(activePlayerId, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.getPlayerView(activePlayerId).legalActions.some((a) => a.type === 'undo_last_action')).toBe(true);

    // Complete regular play (either empty play or staging + confirming a card) and pass priority to next player
    const viewAfterMove = session.getPlayerView(activePlayerId);
    const emptyPlay = viewAfterMove.legalActions.find((a) => a.type === 'complete_empty_regular_play');
    if (emptyPlay) {
      expect(session.dispatchPlayerAction(activePlayerId, emptyPlay).ok).toBe(true);
    } else {
      for (let step = 0; step < 3; step += 1) {
        const curView = session.getPlayerView(activePlayerId);
        const confirmAction = curView.legalActions.find((a) => a.type === 'confirm_staged_attack');
        if (confirmAction) {
          expect(session.dispatchPlayerAction(activePlayerId, confirmAction).ok).toBe(true);
          break;
        }
        const stageAction = curView.legalActions.find((a) => a.type === 'stage_attack_card');
        expect(stageAction).toBeDefined();
        expect(session.dispatchPlayerAction(activePlayerId, stageAction!).ok).toBe(true);
      }
    }
    const passRes = session.passPriority(activePlayerId);
    expect(passRes.ok).toBe(true);

    const afterPassUndo = session.dispatchPlayerAction(activePlayerId, { type: 'undo_last_action' });
    expect(afterPassUndo.ok).toBe(false);
    expect(afterPassUndo.rejection?.code).toBe('undo_unavailable');
  });

  it('invalidates undo checkpoint if revision advances after a safe step (information / state boundary)', () => {
    const { session, activePlayerId } = createActionPhaseSession(20261227);
    expect(session.dispatchPlayerAction(activePlayerId, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.getPlayerView(activePlayerId).legalActions.some((a) => a.type === 'undo_last_action')).toBe(true);

    // Any subsequent server event/reveal advancing revision immediately invalidates the checkpoint
    session.state.abilityRuntime!.revision += 1;
    expect(session.getPlayerView(activePlayerId).legalActions.some((a) => a.type === 'undo_last_action')).toBe(false);
    const rejected = session.dispatchPlayerAction(activePlayerId, { type: 'undo_last_action' });
    expect(rejected.ok).toBe(false);
    expect(rejected.rejection?.code).toBe('undo_unavailable');
  });

  it('survives DO stageDoIncremental -> snapshot -> publish -> next stageDoIncremental -> undo_last_action without violating append-only invariants', () => {
    const { session, activePlayerId } = createActionPhaseSession(20261228);

    // Step 1: stageDoIncremental executes skip_normal_move and snapshots cleanly
    const stage1 = session.stageDoIncremental();
    const moveRes = stage1.candidate.dispatchPlayerAction(activePlayerId, { type: 'skip_normal_move' });
    expect(moveRes.ok).toBe(true);
    expect(() => stage1.snapshot()).not.toThrow();
    stage1.publish();
    const committed1 = stage1.candidate;
    expect(committed1.getPlayerView(activePlayerId).legalActions).toContainEqual(
      expect.objectContaining({ type: 'undo_last_action', mode: 'undo_step' }),
    );

    // Step 2: next stageDoIncremental preserves safeUndoCheckpoint, executes undo_last_action, and passes snapshot()
    const stage2 = committed1.stageDoIncremental();
    const undoRes = stage2.candidate.dispatchPlayerAction(activePlayerId, { type: 'undo_last_action' });
    expect(undoRes.ok).toBe(true);
    expect(() => stage2.snapshot()).not.toThrow();
    stage2.publish();
    const committed2 = stage2.candidate;
    expect(committed2.getPlayerView(activePlayerId).legalActions.some((a) => a.type === 'skip_normal_move')).toBe(true);
    expect(committed2.getPlayerView(activePlayerId).legalActions.some((a) => a.type === 'undo_last_action')).toBe(false);
  });

  it('blocks undo when randomState changes, cardExposureLedger upgrades in-place, or pendingDecision exposes deck/hidden opponent cards (B2)', () => {
    const { session, activePlayerId, otherPlayerId } = createActionPhaseSession(20261229);
    const runtime = session.state.abilityRuntime!;

    // 1) In-place cardExposureLedger upgrade (same length, scope changed from private_viewers -> public)
    const oppCard = session.state.cards.find((c) => c.ownerPlayerId === otherPlayerId && c.zone === 'hand')!;
    runtime.cardExposureLedger = [
      {
        instanceId: oppCard.instanceId,
        definitionId: oppCard.definitionId,
        ownerPlayerId: otherPlayerId,
        scope: 'private_viewers',
        viewerIds: [otherPlayerId],
        ownerNotified: false,
        firstExposedRound: 1,
      },
    ];
    const baseline1 = (session as unknown as { captureSafeUndoBaseline: (p: string, c: unknown) => unknown })
      .captureSafeUndoBaseline(activePlayerId, { type: 'skip_normal_move' });
    runtime.cardExposureLedger[0]!.scope = 'public';
    (session as unknown as { finalizeSafeUndoCheckpoint: (p: string, c: unknown, b: unknown, r: unknown) => void })
      .finalizeSafeUndoCheckpoint(activePlayerId, { type: 'skip_normal_move' }, baseline1, { ok: true });
    expect(session.getPlayerView(activePlayerId).legalActions.some((a) => a.type === 'undo_last_action')).toBe(false);

    // 2) RNG consumption (randomState changed)
    const baseline2 = (session as unknown as { captureSafeUndoBaseline: (p: string, c: unknown) => unknown })
      .captureSafeUndoBaseline(activePlayerId, { type: 'skip_normal_move' });
    runtime.randomState = (runtime.randomState ?? 0) + 1;
    (session as unknown as { finalizeSafeUndoCheckpoint: (p: string, c: unknown, b: unknown, r: unknown) => void })
      .finalizeSafeUndoCheckpoint(activePlayerId, { type: 'skip_normal_move' }, baseline2, { ok: true });
    expect(session.getPlayerView(activePlayerId).legalActions.some((a) => a.type === 'undo_last_action')).toBe(false);

    // 3) pendingDecision exposing own deck card -> decisionRevealsPrivateCards returns true and blocks cancel_decision
    const ownDeckCard = session.state.cards.find((c) => c.ownerPlayerId === activePlayerId && c.zone === 'deck')!;
    const baseline3 = (session as unknown as { captureSafeUndoBaseline: (p: string, c: unknown) => unknown })
      .captureSafeUndoBaseline(activePlayerId, { type: 'activate_ability', cardInstanceId: 'x', abilityId: 'y' });
    runtime.pendingDecision = {
      id: 'dec-deck-leak',
      controllerId: activePlayerId,
      target: { id: 't', type: 'card_instance', count: { min: 1, max: 1 } },
      candidates: [ownDeckCard.instanceId],
      min: 1,
      max: 1,
      context: { sourceCardId: 'x', abilityId: 'y', controllerId: activePlayerId, selections: {}, bindings: {} },
      remainingEffects: [],
    };
    (session as unknown as { finalizeSafeUndoCheckpoint: (p: string, c: unknown, b: unknown, r: unknown) => void })
      .finalizeSafeUndoCheckpoint(
        activePlayerId,
        { type: 'activate_ability', cardInstanceId: 'x', abilityId: 'y' },
        baseline3,
        { ok: true },
      );
    expect(session.getPlayerView(activePlayerId).legalActions.some((a) => a.type === 'undo_last_action')).toBe(false);
    delete runtime.pendingDecision;
  });

  it('rejects spectator undo_last_action in MatchRoom', () => {
    const room = new MatchRoom({
      roomId: 'ROOM-UNDO-SPEC',
      hostClientId: 'host',
      hostName: '房主',
      seed: 20261230,
    });
    room.selectSeat('host', 1);
    room.manageBotSeat('host', 'fill_all');
    room.joinRoom({ clientId: 'spec', displayName: '观战者', role: 'spectator' });
    room.startMatch('host');
    const specView = room.getProjection('spec');
    expect(specView.match?.view.legalActions.some((a) => a.type === 'undo_last_action')).toBe(false);
    expect(() => room.dispatchClientCommand('spec', { type: 'undo_last_action' })).toThrow();
  });

  it('allows canceling optional response-triggered decision (Baghdad Battery resolve_response -> cancel_decision -> decline_this_window)', async () => {
    const runtime = await import('../../src/match-session');
    const { default: content } = await import('../../../../data/generated/fd-playtest-v1.content-library.json');
    const compiled = content.rules as any;
    const chars: any[] = Object.values(compiled.characters);
    const m = 'master.caules-yggdmillennia';
    const mids = [m, ...chars.filter((c) => c.kind === 'master' && c.id !== m).slice(0, 6).map((c) => c.id)];
    const sids = chars.filter((c) => c.kind === 'servant' && compiled.decks[c.id]?.length === 12).slice(0, 7).map((c) => c.id);
    const session = runtime.createMatchSession({
      seed: 72,
      startingMasterIds: mids,
      startingServantIds: sids,
      humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
      persistenceSecret: 'baghdad-node-secret',
      persistenceScope: 'baghdad-node-scope',
    })!;
    const state = session.state;
    const owner = state.players.find((p) => p.masterCardId === m)!;
    for (let i = 0; i < 24; i += 1) {
      const r = state.abilityRuntime!;
      const d = r.pendingDecision;
      const w = r.responseWindows[0];
      if (!d && !w) break;
      const v = d
        ? session.dispatchPlayerAction(d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) })
        : session.dispatchPlayerAction(w!.controllerId, { type: 'decline_this_window', windowId: w!.id });
      expect(v.ok, JSON.stringify(v.rejection)).toBe(true);
    }

    const caster = state.players.find((q) => q.id === owner.id)!;
    delete caster.locationId;
    caster.mana = 5;
    state.round.activePhase = 'advance';
    state.round.prioritySeat = caster.seat;
    const dep = session.dispatchPlayerAction(caster.id, { type: 'deploy_player', locationId: 'magic_workshop' });
    expect(dep.ok, JSON.stringify(dep.rejection)).toBe(true);
    // B4: deploy_player wrote settled table logs (player_deployed / workshop_deployment_mana_awarded) -> must NOT offer undo_step even in non-DO mode
    expect(session.getPlayerView(caster.id).legalActions.some((a) => a.type === 'undo_last_action')).toBe(false);
    const manaAfterDeploy = session.state.players.find((q) => q.id === caster.id)!.mana;

    // 1) Click "发动响应" on Baghdad Battery -> opens pendingDecision
    const resolveAction = session
      .getPlayerView(caster.id)
      .legalActions.find((a) => a.type === 'resolve_response' && a.abilityId === 'caules-yggdmillennia.s2.battery');
    expect(resolveAction).toBeDefined();
    const logIdsBeforeResolve = new Set(session.logs.map((l) => l.id));
    const activation = session.dispatchPlayerAction(caster.id, resolveAction!);
    expect(activation.ok, JSON.stringify(activation.rejection)).toBe(true);
    expect(session.state.abilityRuntime?.pendingDecision).toBeDefined();
    const resolveLogIds = session.logs.filter((l) => !logIdsBeforeResolve.has(l.id)).map((l) => l.id);
    expect(resolveLogIds.length).toBeGreaterThan(0);

    // 2) Owner MUST now see undo_last_action (mode: cancel_decision, labelZh: 取消本次发动)
    const ownerViewDuringDecision = session.getPlayerView(caster.id);
    expect(ownerViewDuringDecision.legalActions).toContainEqual(
      expect.objectContaining({ type: 'undo_last_action', mode: 'cancel_decision', labelZh: '取消本次发动' }),
    );
    const otherPlayerId = session.state.players.find((q) => q.id !== caster.id)!.id;
    expect(session.getPlayerView(otherPlayerId).legalActions.some((a) => a.type === 'undo_last_action')).toBe(false);

    // 2b) Saving & restoring during pendingDecision MUST preserve cancel_decision and allow canceling
    const restoredDuringDecision = runtime.restoreMatchSession(session.serializeSession(), {
      persistenceSecret: 'baghdad-node-secret',
      persistenceScope: 'baghdad-node-scope',
    });
    expect(restoredDuringDecision.getPlayerView(caster.id).legalActions).toContainEqual(
      expect.objectContaining({ type: 'undo_last_action', mode: 'cancel_decision', labelZh: '取消本次发动' }),
    );
    expect(restoredDuringDecision.dispatchPlayerAction(caster.id, { type: 'undo_last_action' }).ok).toBe(true);
    expect(restoredDuringDecision.state.abilityRuntime?.pendingDecision).toBeUndefined();
    const restoredDecline = restoredDuringDecision.getPlayerView(caster.id).legalActions.find((a) => a.type === 'decline_this_window');
    expect(restoredDecline).toBeDefined();
    expect(restoredDuringDecision.dispatchPlayerAction(caster.id, restoredDecline!).ok).toBe(true);

    // 3) Click "取消本次发动" -> closes pendingDecision, restores Baghdad Battery response window cleanly, and suppresses canceled dispatch_ok from all 3 projections (B4)
    const cancelRes = session.dispatchPlayerAction(caster.id, { type: 'undo_last_action' });
    expect(cancelRes.ok, JSON.stringify(cancelRes.rejection)).toBe(true);
    expect(session.state.abilityRuntime?.pendingDecision).toBeUndefined();
    expect(session.state.players.find((q) => q.id === caster.id)!.mana).toBe(manaAfterDeploy);
    for (const viewer of [caster.id, otherPlayerId, 'spectator']) {
      const projectedIds = new Set(session.projectToClientState(viewer).logs.map((l) => l.id));
      for (const cancelledId of resolveLogIds) {
        expect(projectedIds.has(cancelledId)).toBe(false);
      }
    }

    // 4) Player can now choose "放弃响应" (decline_this_window) cleanly
    const declineAction = session.getPlayerView(caster.id).legalActions.find((a) => a.type === 'decline_this_window');
    expect(declineAction).toBeDefined();
    const declineRes = session.dispatchPlayerAction(caster.id, declineAction!);
    expect(declineRes.ok, JSON.stringify(declineRes.rejection)).toBe(true);
    expect(session.state.abilityRuntime?.pendingDecision).toBeUndefined();
    expect(session.state.players.find((q) => q.id === caster.id)!.mana).toBe(manaAfterDeploy);
  });

  it('DO stageDoIncremental allows FIRST-TIME cancel_decision on already-public Baghdad Battery with zero dirty events, AND preserves cancel_decision across signed serialize/restore', async () => {
    const runtime = await import('../../src/match-session');
    const { default: content } = await import('../../../../data/generated/fd-playtest-v1.content-library.json');
    const compiled = content.rules as any;
    const chars: any[] = Object.values(compiled.characters);
    const m = 'master.caules-yggdmillennia';
    const mids = [m, ...chars.filter((c) => c.kind === 'master' && c.id !== m).slice(0, 6).map((c) => c.id)];
    const sids = chars.filter((c) => c.kind === 'servant' && compiled.decks[c.id]?.length === 12).slice(0, 7).map((c) => c.id);
    const auth = { persistenceSecret: 'safe-undo-restore-secret', persistenceScope: 'safe-undo-restore-scope' };
    const session = runtime.createMatchSession({
      seed: 73,
      startingMasterIds: mids,
      startingServantIds: sids,
      humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
      ...auth,
    })!;
    const state = session.state;
    const owner = state.players.find((p) => p.masterCardId === m)!;
    for (let i = 0; i < 24; i += 1) {
      const r = state.abilityRuntime!;
      const d = r.pendingDecision;
      const w = r.responseWindows[0];
      if (!d && !w) break;
      const v = d
        ? session.dispatchPlayerAction(d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) })
        : session.dispatchPlayerAction(w!.controllerId, { type: 'decline_this_window', windowId: w!.id });
      expect(v.ok, JSON.stringify(v.rejection)).toBe(true);
    }

    const caster = state.players.find((q) => q.id === owner.id)!;
    delete caster.locationId;
    caster.mana = 5;
    state.round.activePhase = 'advance';
    state.round.prioritySeat = caster.seat;
    expect(session.dispatchPlayerAction(caster.id, { type: 'deploy_player', locationId: 'magic_workshop' }).ok).toBe(true);

    // Do NOT manually mutate revealedByFaceUpPlay — Baghdad Battery starts public face-up naturally.
    const batteryCard = state.cards.find((c) => c.ownerPlayerId === caster.id && c.definitionId === 'master.caules-yggdmillennia.skill.s2')!;
    expect(batteryCard.visibility.scope).toBe('public');
    expect(state.abilityRuntime!.cardState[batteryCard.instanceId]?.revealedByFaceUpPlay).not.toBe(true);
    const eventsBeforeStage1 = state.abilityRuntime!.events.length;

    // 1) First-time resolve_response under DO incremental appends 0 redundant source_card_revealed events
    const stage1 = session.stageDoIncremental();
    const resolveAction = stage1.candidate
      .getPlayerView(caster.id)
      .legalActions.find((a) => a.type === 'resolve_response' && a.abilityId === 'caules-yggdmillennia.s2.battery');
    expect(resolveAction).toBeDefined();
    expect(stage1.candidate.dispatchPlayerAction(caster.id, resolveAction!).ok).toBe(true);
    expect(stage1.candidate.state.abilityRuntime!.events.length).toBe(eventsBeforeStage1);
    const doSnap1 = stage1.snapshot();
    expect(doSnap1.hot.safeUndoCheckpoint).toBeDefined();
    stage1.publish();
    const committed1 = stage1.candidate;
    expect(committed1.getPlayerView(caster.id).legalActions).toContainEqual(
      expect.objectContaining({ type: 'undo_last_action', mode: 'cancel_decision', labelZh: '取消本次发动' }),
    );

    // 2) Verify DO hot snapshot carries safeUndoCheckpoint and rejects extra fields on undo_last_action (S1)
    expect(doSnap1.hot.safeUndoCheckpoint?.mode).toBe('cancel_decision');
    expect(doSnap1.hot.safeUndoCheckpoint?.playerId).toBe(caster.id);
    expect(doSnap1.hot.safeUndoCheckpoint?.state.log).toHaveLength(0);
    expect(doSnap1.hot.safeUndoCheckpoint?.state.abilityRuntime?.events).toHaveLength(0);
    expect(doSnap1.hot.safeUndoCheckpoint?.state.abilityRuntime?.processedEvents).toHaveLength(0);
    const badUndo = committed1.dispatchPlayerAction(caster.id, { type: 'undo_last_action', extra: 1 } as never);
    expect(badUndo.ok).toBe(false);
    expect(badUndo.rejection?.code).toBe('invalid_command');

    // 3) Stage 2: undo_last_action (cancel_decision) under DO incremental -> 0 dirty events left behind
    const stage2 = committed1.stageDoIncremental();
    expect(stage2.candidate.dispatchPlayerAction(caster.id, { type: 'undo_last_action' }).ok).toBe(true);
    expect(stage2.candidate.state.abilityRuntime!.events.length).toBe(eventsBeforeStage1);
    expect(() => stage2.snapshot()).not.toThrow();
    stage2.publish();
    const committed2 = stage2.candidate;
    expect(committed2.state.abilityRuntime?.pendingDecision).toBeUndefined();

    // 4) Stage 3: decline_this_window under DO incremental
    const stage3 = committed2.stageDoIncremental();
    const declineAction = stage3.candidate.getPlayerView(caster.id).legalActions.find((a) => a.type === 'decline_this_window');
    expect(declineAction).toBeDefined();
    expect(stage3.candidate.dispatchPlayerAction(caster.id, declineAction!).ok).toBe(true);
    expect(() => stage3.snapshot()).not.toThrow();
    stage3.publish();
  });

  it('strictly blocks undo on hands_revealed with own sourceCardId and on hidden->public own card flips (B1)', () => {
    const { session, activePlayerId } = createActionPhaseSession(20261231);
    const runtime = session.state.abilityRuntime!;
    const ownSkill = session.state.cards.find((c) => c.ownerPlayerId === activePlayerId && c.zone === 'skill')!;

    // 1) Even if ownSkill is already public, hands_revealed referencing ownSkill.instanceId MUST be blocked
    ownSkill.visibility = { scope: 'public' };
    runtime.cardState[ownSkill.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    const baseline1 = (session as unknown as { captureSafeUndoBaseline: (p: string, c: unknown) => unknown })
      .captureSafeUndoBaseline(activePlayerId, { type: 'activate_ability', cardInstanceId: ownSkill.instanceId, abilityId: 'test.reveal' });
    runtime.events.push({
      id: 'ev-hands-revealed-test',
      type: 'hands_revealed',
      playerId: activePlayerId,
      sourceCardId: ownSkill.instanceId,
    });
    (session as unknown as { finalizeSafeUndoCheckpoint: (p: string, c: unknown, b: unknown, r: unknown) => void })
      .finalizeSafeUndoCheckpoint(
        activePlayerId,
        { type: 'activate_ability', cardInstanceId: ownSkill.instanceId, abilityId: 'test.reveal' },
        baseline1,
        { ok: true },
      );
    expect(session.getPlayerView(activePlayerId).legalActions.some((a) => a.type === 'undo_last_action')).toBe(false);

    // 2) Hidden own card flipping to public (public->hidden rollback forbidden) MUST be blocked
    ownSkill.visibility = { scope: 'owner_only', ownerPlayerId: activePlayerId };
    runtime.cardState[ownSkill.instanceId] = { active: false, faceDown: true, playedRound: 1 };
    const baseline2 = (session as unknown as { captureSafeUndoBaseline: (p: string, c: unknown) => unknown })
      .captureSafeUndoBaseline(activePlayerId, { type: 'activate_ability', cardInstanceId: ownSkill.instanceId, abilityId: 'test.flip' });
    ownSkill.visibility = { scope: 'public' };
    runtime.cardState[ownSkill.instanceId]!.faceDown = false;
    (session as unknown as { finalizeSafeUndoCheckpoint: (p: string, c: unknown, b: unknown, r: unknown) => void })
      .finalizeSafeUndoCheckpoint(
        activePlayerId,
        { type: 'activate_ability', cardInstanceId: ownSkill.instanceId, abilityId: 'test.flip' },
        baseline2,
        { ok: true },
      );
    expect(session.getPlayerView(activePlayerId).legalActions.some((a) => a.type === 'undo_last_action')).toBe(false);
  });
});
