import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

describe('A-TABLE-PROJECTION-P0: attackOrder, isNoblePhantasm, response source, resolution chain & privacy', () => {
  it('projects relative attackOrder without exposing playedAtSequence, omits when missing, and stays strictly read-only', () => {
    const session = rules.createMatchSession({ seed: 20260905, humanPlayerIds: ['p1', 'p2'] });
    const state = session.state;
    const cards = state.cards.filter((c) => c.controllerPlayerId === 'p1' && ['hand', 'deck'].includes(c.zone)).slice(0, 4);
    expect(cards).toHaveLength(4);
    cards.forEach((card, i) => {
      card.zone = 'attack_area';
      if (i < 3) {
        state.abilityRuntime!.cardState[card.instanceId] = {
          active: i !== 1,
          faceDown: i === 1,
          playedRound: 1,
          playedAtSequence: [98, 42, 87][i]!,
        };
      } else {
        // Missing playedAtSequence -> attackOrder must be omitted
        state.abilityRuntime!.cardState[card.instanceId] = {
          active: true,
          faceDown: false,
          playedRound: 1,
        };
      }
    });

    const before = JSON.stringify(state);
    for (const viewer of ['p1', 'p2']) {
      const read = () =>
        session.projectToClientState(viewer).view.cards.filter((c) => c.controllerPlayerId === 'p1' && c.zone === 'attack_area');
      const result = read();
      expect(result.map((c) => c.attackOrder)).toEqual([3, 1, 2, undefined]);
      expect(result[1]).not.toHaveProperty('playedAtSequence');
      if (viewer === 'p2') expect(result[1]).not.toHaveProperty('definitionId');
      expect(read()).toEqual(result);
    }
    expect(JSON.stringify(state)).toBe(before);
  });

  it('marks isNoblePhantasm only from authoritative visible face (hiding face-down/private) and distinguishes zero power', () => {
    const session = rules.createMatchSession({
      seed: 20260904,
      humanPlayerIds: ['p1', 'p2'],
      startingServantIds: [
        'servant.artoriac',
        'servant.drake',
        'servant.achilles',
        'servant.artoria-alt',
        'servant.ereshkigal',
        'servant.tomoe',
        'servant.kintoki',
      ],
    });
    const state = session.state;
    const drakeNp = state.cards.find((c) => c.definitionId === 'servant.drake.skill.sc-drake-2')!;
    const owner = drakeNp.ownerPlayerId;
    const other = owner === 'p1' ? 'p2' : 'p1';
    const read = (viewer: string, instanceId = drakeNp.instanceId) =>
      session.getPlayerView(viewer).cards.find((c) => c.instanceId === instanceId);

    // In private skill zone: owner sees isNoblePhantasm, opponent does not
    expect(read(owner)?.isNoblePhantasm).toBe(true);
    expect(read(other)?.isNoblePhantasm).toBeUndefined();

    // Face-down in attack_area: owner sees isNoblePhantasm, opponent still does NOT
    drakeNp.zone = 'attack_area';
    drakeNp.visibility = { scope: 'owner_only', ownerPlayerId: owner };
    state.abilityRuntime!.cardState[drakeNp.instanceId] = { active: false, faceDown: true, playedRound: 1 };
    expect(read(owner)?.isNoblePhantasm).toBe(true);
    expect(read(other)?.isNoblePhantasm).toBeUndefined();

    // Face-up public in attack_area: both owner and opponent see isNoblePhantasm
    drakeNp.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[drakeNp.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    expect(read(owner)?.isNoblePhantasm).toBe(true);
    expect(read(other)?.isNoblePhantasm).toBe(true);

    // Zero-power card (basic.luck / 0-power card) preserves currentPower: 0 (distinct from undefined)
    const zeroCard = state.cards.find((c) => c.ownerPlayerId === owner && c.zone === 'hand' && state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower === 0);
    if (zeroCard) {
      expect(read(owner, zeroCard.instanceId)?.currentPower).toBe(0);
    }
  });

  it('tracks public source -> response window -> resolve_response -> settlement with distinct source vs response cards, stable opaque IDs, terminal chain_node_updated, and checkpoint rollback', () => {
    const session = rules.createMatchSession({
      seed: 20261215,
      preserveRosterOrder: true,
      // Original checkpoint starts at visual sequence 0, not a different master's opening effect.
      startingMasterIds: ['master.celenike','master.shirou-emiya','master.goredolf','master.dan','master.iliya','master.kiritsugu','master.fou'],
      startingServantIds: ['servant.sasaki','servant.brynhildr','servant.atalanta','servant.euryale','servant.hassan','servant.stheno','servant.arthur'],
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
      restorePackKind: 'production_executable',
    });
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;

    state.players[0]!.servantCardId = 'servant.okita-alt';
    state.players[0]!.mana = 12;
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'miyama_town';
    state.cards = [
      // P1 active Okita Alter S1 triggers on_card_played response window when P1 plays a card
      {
        instanceId: 'okita-s1',
        definitionId: 'servant.okita-alt.skill.sc-okita-alt-1',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'attack_area',
        visibility: { scope: 'public' },
      },
      {
        instanceId: 'p1-play-1',
        definitionId: 'basic.strength.3',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'hand',
        visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
      },
      {
        instanceId: 'p1-play-2',
        definitionId: 'basic.agility.2',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'hand',
        visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
      },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    state.abilityRuntime!.cardState['okita-s1'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 2 };
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };
    state.modeState = {
      actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'pending' } } },
    };

    const cpBefore = session.getClientProjection('p1').replay.at(-1)!.id;

    // P1 stages and confirms 2 public attacks -> opens Okita S1 on_card_played response window
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-play-1' }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-play-2' }).ok).toBe(true);
    const confirmRes = session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' });
    expect(confirmRes.ok, JSON.stringify(confirmRes.rejection)).toBe(true);

    // Check P1 & P2 projections while response window is open (and verify direct dispatchPlayerAction().view reflects activeChain)
    const p1Open = session.projectToClientState('p1');
    const p2Open = session.projectToClientState('p2');
    const p1OpenRepeat = session.projectToClientState('p1');

    // Query idempotence & opaque chainId/nodeId stability
    expect(confirmRes.view.activeChain).toEqual(p1Open.view.activeChain);
    expect(p1Open.view.activeChain).toEqual(p1OpenRepeat.view.activeChain);
    expect(p1Open.view.activeChain).toBeDefined();
    const chain1 = p1Open.view.activeChain!;
    expect(chain1.chainId).toMatch(/^chain:\d+$/);
    expect(chain1.chainId).not.toContain('okita');
    expect(chain1.chainId).not.toContain('p1-play');
    expect(p2Open.view.activeChain?.chainId).toBe(chain1.chainId);

    // Creation order: root action node first, then response node(s) with parentNodeId === root.nodeId
    const rootNode = chain1.nodes[0]!;
    const respNode = chain1.nodes[1]!;
    expect(rootNode.kind).toBe('action');
    expect(rootNode.status).toBe('resolved');
    expect(respNode.kind).toBe('response');
    expect(respNode.status).toBe('waiting');
    expect(respNode.parentNodeId).toBe(rootNode.nodeId);
    expect(chain1.resolvingNodeId).toBe(respNode.nodeId);

    // Response window sourceCardInstanceId (triggering card) is distinct from responding card (okita-s1)
    expect(p1Open.view.responseWindow?.sourceCardInstanceId).toBe('p1-play-1');
    expect(p1Open.view.responseWindow?.chainId).toBe(chain1.chainId);
    expect(p1Open.view.responseWindow?.nodeId).toBe(respNode.nodeId);
    expect(p1Open.view.responseWindow?.parentNodeId).toBe(rootNode.nodeId);

    const respWindow = p1Open.interactionWindows.find((w) => w.kind === 'response')!;
    expect(respWindow.sourceCardInstanceId).toBe('p1-play-1');
    expect(respWindow.chainId).toBe(chain1.chainId);
    expect(respWindow.nodeId).toBe(respNode.nodeId);
    expect(respWindow.parentNodeId).toBe(rootNode.nodeId);

    const resolveAction = respWindow.legalActions.find((a) => a.type === 'resolve_response')!;
    expect(resolveAction).toBeDefined();
    expect(resolveAction.type === 'resolve_response' && resolveAction.cardInstanceId).toBe('okita-s1');

    // Privacy check for P2 on P1's waiting response node: P2 sees same opaque nodeId/parentNodeId & public trigger source,
    // but NO windowId, NO actorPlayerId, NO abilityId, and NO interactionWindows
    const p2RespNode = p2Open.view.activeChain!.nodes[1]!;
    expect(p2RespNode.nodeId).toBe(respNode.nodeId);
    expect(p2RespNode.parentNodeId).toBe(rootNode.nodeId);
    expect(p2RespNode.status).toBe('waiting');
    expect(p2RespNode.sourceCardInstanceId).toBeUndefined();
    expect(p2RespNode.effectOutcome).toBeUndefined();
    expect(p2RespNode.affectedLocationIds).toBeUndefined();
    expect(p2RespNode.windowId).toBeUndefined();
    expect(p2RespNode.actorPlayerId).toBeUndefined();
    expect(p2RespNode.abilityId).toBeUndefined();
    expect(p2Open.interactionWindows).toHaveLength(0);

    // Save non-initial checkpoint right after confirm (B1: visualEventSeq must restore to exact saved value, not logs.length)
    const cpAfterConfirm = session.getClientProjection('p1').replay.at(-1)!.id;
    const seqAtCpAfterConfirm = session.getClientProjection('p1').latestVisualEventSeq!;
    expect(seqAtCpAfterConfirm).toBeGreaterThan(0);

    // Path 1: Decline first response window -> must emit 'declined' WITHOUT marking root action 'negated'
    const declineRes = session.dispatchPlayerAction('p1', { type: 'decline_this_window', windowId: respWindow.id });
    expect(declineRes.ok).toBe(true);
    expect(session.getClientProjection('p1').latestVisualEventSeq).toBe(seqAtCpAfterConfirm + 1);

    const p2AfterDecline = session.projectToClientState('p2');
    const declinedEv = (p2AfterDecline.recentVisualEvents ?? []).find(
      (ev) => ev.kind === 'chain_node_updated' && ev.nodeId === respNode.nodeId,
    );
    // A private decline publishes no terminal payload to opponents.
    expect(declinedEv).toBeUndefined();
    const p1DeclinedEv = (session.projectToClientState('p1').recentVisualEvents ?? []).find(
      (ev) => ev.kind === 'chain_node_updated' && ev.nodeId === respNode.nodeId,
    );
    expect(p1DeclinedEv?.actorPlayerId).toBe('p1');
    const rootEv = (session.projectToClientState('p1').recentVisualEvents ?? []).find(
      (ev) => ev.kind === 'chain_node_updated' && ev.nodeId === rootNode.nodeId,
    );
    expect(rootEv?.resolutionStatus).toBe('resolved');

    // Path 2 (F3: deterministic, no conditional branch): resolve the 2nd response window (for p1-play-2)
    const nextRespWindow = session.projectToClientState('p1').interactionWindows.find((w) => w.kind === 'response');
    expect(nextRespWindow).toBeDefined();
    expect(nextRespWindow!.sourceCardInstanceId).toBe('p1-play-2');
    const nextResolve = nextRespWindow!.legalActions.find((a) => a.type === 'resolve_response');
    expect(nextResolve).toBeDefined();
    const responder = state.cards.find(c=>c.instanceId==='okita-s1')!;
    responder.visibility = {scope:'owner_only',ownerPlayerId:'p1'};
    const invalidResponse = { type:'resolve_response' as const, windowId:session.getPlayerView('p1').responseWindow!.id, cardInstanceId:'okita-s1', abilityId:'private-invalid-response-ability' };
    expect(session.dispatchPlayerAction('p1',invalidResponse).ok).toBe(false);
    const rejected = session.projectToClientState('p2').logs.slice().reverse().find(e=>e.type==='dispatch_rejected');
    expect(rejected?.payload?.command).toEqual({type:'resolve_response',privateSelection:'redacted'});
    expect(JSON.stringify(rejected)).not.toContain(invalidResponse.cardInstanceId);
    expect(JSON.stringify(rejected)).not.toContain(invalidResponse.abilityId);
    state.cards.find(c=>c.instanceId==='okita-s1')!.visibility = {scope:'public'};
    const res2 = session.dispatchPlayerAction('p1', nextResolve!);
    expect(res2.ok, JSON.stringify(res2.rejection)).toBe(true);
    const pendingDec = session.getPlayerView('p1').pendingDecision;
    if (pendingDec) {
      const pick = session.dispatchPlayerAction('p1', {
        type: 'choose_target',
        decisionId: pendingDec.id,
        selectedIds: [pendingDec.candidates[0]!],
      });
      expect(pick.ok, JSON.stringify(pick.rejection)).toBe(true);
    }
    const p2Closed = session.projectToClientState('p2');
    expect(p2Closed.view.activeChain).toBeUndefined();
    const resolvedRespEv = (session.projectToClientState('p1').recentVisualEvents ?? []).find(
      (ev) => ev.kind === 'chain_node_updated' && ev.nodeId === nextRespWindow!.nodeId && ev.resolutionStatus === 'resolved',
    );
    expect(resolvedRespEv).toBeDefined();
    expect(resolvedRespEv!.chainId).toBe(chain1.chainId);
    expect(p2Closed.recentVisualEvents?.some(e=>e.kind==='chain_node_updated' && e.nodeId===nextRespWindow!.nodeId)).toBe(false);
    expect(resolvedRespEv!.cardInstanceId).toBe('p1-play-2');
    expect(resolvedRespEv!.responseCardInstanceId).toBe('okita-s1');
    expect(resolvedRespEv!.cardInstanceId).not.toBe(resolvedRespEv!.responseCardInstanceId);

    // B1: Restore to non-initial checkpoint (saved at seq=2) -> latestVisualEventSeq MUST return to exact 2 (not logs.length)
    expect(session.restoreToCheckpoint(cpAfterConfirm)).toBe(true);
    const afterMidRestore = session.projectToClientState('p1');
    expect(afterMidRestore.latestVisualEventSeq).toBe(seqAtCpAfterConfirm);
    expect(afterMidRestore.view.activeChain?.chainId).toBe(chain1.chainId);
    expect(afterMidRestore.view.activeChain?.resolvingNodeId).toBe(respNode.nodeId);

    // Checkpoint rollback to cpBefore clears activeChain, chainSeq, and visual events
    expect(session.restoreToCheckpoint(cpBefore)).toBe(true);
    const afterRestore = session.projectToClientState('p1');
    expect(afterRestore.view.activeChain).toBeUndefined();
    expect(afterRestore.recentVisualEvents).toEqual([]);
    expect(afterRestore.latestVisualEventSeq).toBe(0);
  });

  it('omits sourceCardInstanceId on responseWindow, activeChain, and chain_node_updated when triggering card is face-down/hidden from opponent', () => {
    const session = rules.createMatchSession({
      seed: 20261216,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
      restorePackKind: 'production_executable',
    });
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;

    state.players[0]!.servantCardId = 'servant.okita-alt';
    state.players[0]!.mana = 12;
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'miyama_town';
    state.cards = [
      {
        instanceId: 'okita-s1',
        definitionId: 'servant.okita-alt.skill.sc-okita-alt-1',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'attack_area',
        visibility: { scope: 'public' },
      },
      {
        instanceId: 'p1-dark-1',
        definitionId: 'basic.strength.3',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'hand',
        visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
      },
      {
        instanceId: 'p1-dark-2',
        definitionId: 'basic.agility.2',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'hand',
        visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
      },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    state.abilityRuntime!.cardState['okita-s1'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 2 };
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };
    state.modeState = {
      actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'pending' } } },
    };

    // Play p1-dark-1 face-down and p1-dark-2 face-up (ordinary play allows 1 face-down + 1 face-up)
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-dark-1', faceDown: true }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-dark-2', faceDown: false }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' }).ok).toBe(true);

    const p2Proj = session.projectToClientState('p2');
    // For opponent P2, face-down card ID 'p1-dark-1' must NEVER leak in activeChain or recentVisualEvents
    if (p2Proj.view.activeChain) {
      expect(p2Proj.view.activeChain.currentResolvingCardId).not.toBe('p1-dark-1');
      for (const node of p2Proj.view.activeChain.nodes) {
        expect(node.sourceCardInstanceId).not.toBe('p1-dark-1');
        expect(node.responseCardInstanceId).not.toBe('p1-dark-1');
      }
    }
    for (const ev of p2Proj.recentVisualEvents ?? []) {
      expect(ev.cardInstanceId).not.toBe('p1-dark-1');
      expect(ev.responseCardInstanceId).not.toBe('p1-dark-1');
    }
  });

  it('B2: closes ALL resolving ancestor nodes and emits terminal chain_node_updated events across two consecutive nested pendingDecisions', () => {
    const session = rules.createMatchSession({
      seed: 20261217,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
      restorePackKind: 'production_executable',
    });
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.servantCardId = 'servant.hokusai';
    state.players[0]!.mana = 12;
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'miyama_town';
    state.cards = [
      {
        instanceId: 'hok-s1',
        definitionId: 'servant.hokusai.skill.sc-hokusai-1',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'skill',
        visibility: { scope: 'public' },
      },
      {
        instanceId: 'hok-s2',
        definitionId: 'servant.hokusai.skill.sc-hokusai-2',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'attack_area',
        visibility: { scope: 'public' },
      },
      {
        instanceId: 'hok-s4',
        definitionId: 'servant.hokusai.skill.sc-hokusai-4',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'hand',
        visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
      },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    state.abilityRuntime!.cardState['hok-s2'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 7 };
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };
    state.modeState = {
      actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'complete' } } },
    };

    const swapAbilityId = basePack.cards['servant.hokusai.skill.sc-hokusai-1']!.abilities.find((a) => a.kind === 'phase_action')!.id;
    // Step 1: activate_ability opens decision 1 (n1: action resolving -> n2: decision waiting)
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'hok-s1', abilityId: swapAbilityId }).ok).toBe(true);
    const d1 = session.getPlayerView('p1').pendingDecision!;
    expect(d1).toBeDefined();

    // Step 2: choose target 1 opens decision 2 (n1: resolving -> n2: resolving -> n3: waiting)
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d1.id, selectedIds: ['hok-s2'] }).ok).toBe(true);
    const midChain = session.getPlayerView('p1').activeChain!;
    expect(midChain.nodes.map((n) => [n.nodeId, n.kind, n.status])).toEqual([
      ['chain:1:n1', 'action', 'resolving'],
      ['chain:1:n2', 'decision', 'resolving'],
      ['chain:1:n3', 'decision', 'waiting'],
    ]);

    // Step 3: choose target 2 finishes the chain -> ALL 3 nodes (n1, n2, n3) must be 'resolved' (zero 'resolving' left!)
    const d2 = session.getPlayerView('p1').pendingDecision!;
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d2.id, selectedIds: ['hok-s4'] }).ok).toBe(true);

    expect(session.getPlayerView('p1').activeChain).toBeUndefined();
    const internalChain = state.abilityRuntime!.resolutionChain!;
    expect(internalChain.closed).toBe(true);
    expect(internalChain.nodes.every((n) => n.status === 'resolved')).toBe(true);

    const p1ChainEvs = (session.projectToClientState('p1').recentVisualEvents ?? []).filter(
      (ev) => ev.kind === 'chain_node_updated',
    );
    expect(p1ChainEvs.map((e) => [e.nodeId, e.resolutionStatus])).toEqual([
      ['chain:1:n3', 'resolved'],
      ['chain:1:n2', 'resolved'],
      ['chain:1:n1', 'resolved'],
    ]);
  });

  it('B3: public trigger source does NOT authorize hidden responding card abilityId or windowId on activeChain or chain_node_updated', () => {
    const session = rules.createMatchSession({
      seed: 20261218,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
      restorePackKind: 'production_executable',
    });
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'miyama_town';
    state.cards = [
      {
        instanceId: 'pub-trigger',
        definitionId: 'basic.strength.3',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'attack_area',
        visibility: { scope: 'public' },
      },
      {
        instanceId: 'secret-resp',
        definitionId: 'servant.okita-alt.skill.sc-okita-alt-1',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'hand',
        visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
      },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    state.abilityRuntime!.cardState['pub-trigger'] = { active: true, faceDown: false, playedRound: 1 };
    // Simulate a resolved response node where trigger source is public, responding card is still private/hidden
    state.abilityRuntime!.resolutionChain = {
      chainId: 'chain:9',
      nextNodeSeq: 2,
      resolvingNodeId: 'chain:9:n2',
      nodes: [
        { nodeId: 'chain:9:n1', kind: 'action', status: 'resolved', actorPlayerId: 'p1', sourceCardInstanceId: 'pub-trigger' },
        {
          nodeId: 'chain:9:n2',
          parentNodeId: 'chain:9:n1',
          kind: 'response',
          status: 'resolved',
          actorPlayerId: 'p1',
          sourceCardInstanceId: 'pub-trigger',
          responseCardInstanceId: 'secret-resp',
          abilityId: 'sc-okita-alt-1.alter-ego-transform',
          windowId: 'play-9:p1:sc-okita-alt-1.alter-ego-transform',
        },
      ],
    };

    const p2View = session.getPlayerView('p2');
    const p2Node = p2View.activeChain!.nodes[1]!;
    expect(p2Node.sourceCardInstanceId).toBe('pub-trigger');
    expect(p2Node.responseCardInstanceId).toBeUndefined();
    expect(p2Node.abilityId).toBeUndefined();
    expect(p2Node.windowId).toBeUndefined();

    // Also verify chain_node_updated redaction for non-owner when trigger is public but responding card is hidden
    (session as unknown as {
      emitVisualEvent: (ev: Record<string, unknown>) => void;
    }).emitVisualEvent({
      kind: 'chain_node_updated',
      chainId: 'chain:9',
      nodeId: 'chain:9:n2',
      parentNodeId: 'chain:9:n1',
      resolutionStatus: 'resolved',
      actorPlayerId: 'p1',
      cardInstanceId: 'pub-trigger',
      responseCardInstanceId: 'secret-resp',
      abilityId: 'sc-okita-alt-1.alter-ego-transform',
      _nodeKind: 'response',
      _publicCardIds: ['pub-trigger'],
      visibility: 'public',
    });

    const p2Ev = (session.projectToClientState('p2').recentVisualEvents ?? []).find(
      (ev) => ev.kind === 'chain_node_updated' && ev.nodeId === 'chain:9:n2',
    )!;
    expect(p2Ev.cardInstanceId).toBe('pub-trigger');
    expect(p2Ev.responseCardInstanceId).toBeUndefined();
    expect(p2Ev.abilityId).toBeUndefined();
    expect('_nodeKind' in p2Ev).toBe(false);

    // Owner P1 still sees their own responseCardInstanceId & abilityId
    const p1Ev = (session.projectToClientState('p1').recentVisualEvents ?? []).find(
      (ev) => ev.kind === 'chain_node_updated' && ev.nodeId === 'chain:9:n2',
    )!;
    expect(p1Ev.responseCardInstanceId).toBe('secret-resp');
    expect(p1Ev.abilityId).toBe('sc-okita-alt-1.alter-ego-transform');
  });
});
