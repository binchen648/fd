import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';
import { createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

describe('A-TABLE-P1-ENHANCEMENTS: special ascensions, node effectOutcome, VFX targets, card transitions & initialDeckSize', () => {
  it('1. Special ascension usage receipts: synthetic receipt deduplication and viewer filtering', () => {
    const session = rules.createMatchSession({
      seed: 20261215,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
      restorePackKind: 'production_executable',
    });
    const state = session.state;
    const fouId = state.players[0]!.id;
    const oppId = state.players[1]!.id;
    state.players[0]!.masterCardId = 'master.fou';
    const ascId = `master-ascension:${fouId}:master.fou.skill.ascension`;

    // Grant Fou's ascension card (unlock must NOT emit master_ascension_used)
    state.cards.push({
      instanceId: ascId,
      definitionId: 'master.fou.skill.ascension',
      ownerPlayerId: fouId,
      controllerPlayerId: fouId,
      zone: 'skill',
      visibility: { scope: 'owner_only', ownerPlayerId: fouId },
      generatedBy: 'master.fou',
    });
    const p1AfterUnlock = session.projectToClientState(fouId);
    expect((p1AfterUnlock.recentVisualEvents ?? []).filter((e) => e.kind === 'master_ascension_used')).toHaveLength(0);

    // Deduplication check: calling recordMasterAscensionUsage twice at same revision emits only ONCE
    rules.recordMasterAscensionUsage(state, ascId, fouId, 'fou.force-of-providence');
    rules.recordMasterAscensionUsage(state, ascId, fouId, 'fou.force-of-providence');
    (session as unknown as { flushCardMovementVisuals: (s: typeof state) => void }).flushCardMovementVisuals(state);

    const p1Proj = session.projectToClientState(fouId);
    const p2Proj = session.projectToClientState(oppId);
    const specProj = session.projectToClientState('spectator');

    const p1AscEvents = (p1Proj.recentVisualEvents ?? []).filter((e) => e.kind === 'master_ascension_used');
    expect(p1AscEvents).toHaveLength(1);
    expect(p1AscEvents[0]).toMatchObject({
      kind: 'master_ascension_used',
      actorPlayerId: fouId,
      cardInstanceId: ascId,
      abilityId: 'fou.force-of-providence',
    });
    // Opponent and spectator MUST NOT receive private master_ascension_used receipt
    expect((p2Proj.recentVisualEvents ?? []).filter((e) => e.kind === 'master_ascension_used')).toHaveLength(0);
    expect((specProj.recentVisualEvents ?? []).filter((e) => e.kind === 'master_ascension_used')).toHaveLength(0);
    // Logs must not leak private receipt
    expect(p2Proj.logs.some((l) => JSON.stringify(l).includes('master_ascension_used'))).toBe(false);
  });

  it('2. Node-level effectOutcome (F1): distinguishes all 4 cases — blocked, partial (+1 VP), blocked (0 mana delta), and no_change (play/pay only)', () => {
    const session = rules.createMatchSession({
      seed: 20261216,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
      restorePackKind: 'production_executable',
    });
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.mana = 12;
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'miyama_town';
    state.cards = [
      { instanceId: 'p1-c1', definitionId: 'basic.strength.3', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'p1-c2', definitionId: 'basic.agility.2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'pending' } } } };

    // Case D: Pure ordinary card play (no extra effect) -> effectOutcome: 'no_change', resolutionStatus: 'resolved'
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-c1' }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-c2' }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' }).ok).toBe(true);

    const playEv = (session.projectToClientState('p1').recentVisualEvents ?? []).find(
      (ev) => ev.kind === 'chain_node_updated' && ev.nodeId === 'chain:1:n1',
    )!;
    expect(playEv.effectOutcome).toBe('no_change');
    expect(playEv.resolutionStatus).toBe('resolved');

    // Direct node-level classification checks via updateResolutionChainAfterCommand for Cases A, B, C:
    const updateChain = (session as unknown as {
      updateResolutionChainAfterCommand: (
        playerId: string,
        command: rules.AbilityCommand,
        newEvents: readonly rules.SafeEvent[],
        snapshot: {
          beforeDecisionId: string | undefined;
          beforeResponseWindow: undefined;
          beforeResponseIds: Set<string>;
          beforePublicCardIds: Set<string>;
        },
      ) => { terminalNodes: Array<{ status: string; effectOutcome?: string }> } | undefined;
    }).updateResolutionChainAfterCommand.bind(session);

    const snap = {
      beforeDecisionId: undefined,
      beforeResponseWindow: undefined,
      beforeResponseIds: new Set<string>(),
      beforePublicCardIds: new Set<string>(['p1-c1']),
    };
    const actCmd: rules.AbilityCommand = { type: 'activate_ability', cardInstanceId: 'p1-c1', abilityId: 'test.ab' };

    // Case A: Full immunity (ability_immunity_triggered + wrapper effect_resolved only) -> blocked + negated
    const resA = updateChain('p1', actCmd, [
      { type: 'ability_immunity_triggered', playerId: 'p2', sourceCardId: 'p1-c1', abilityId: 'test.ab' },
      { type: 'effect_resolved', playerId: 'p1', sourceCardId: 'p1-c1', abilityId: 'test.ab' },
    ], snap)!;
    expect(resA.terminalNodes[0]).toMatchObject({ effectOutcome: 'blocked', status: 'negated' });

    // Case B: Immunity on one target BUT still +1 VP -> partial + resolved (NOT negated!)
    const resB = updateChain('p1', actCmd, [
      { type: 'ability_immunity_triggered', playerId: 'p2', sourceCardId: 'p1-c1', abilityId: 'test.ab' },
      { type: 'victory_points_adjusted', playerId: 'p1', sourceCardId: 'p1-c1', abilityId: 'test.ab', delta: 1, before:0, after:1 },
    ], snap)!;
    expect(resB.terminalNodes[0]).toMatchObject({ effectOutcome: 'partial', status: 'resolved' });

    // Case C: Immunity AND mana delta is 0 -> blocked + negated (delta === 0 is NOT applied effect!)
    const resC = updateChain('p1', actCmd, [
      { type: 'ability_immunity_triggered', playerId: 'p2', sourceCardId: 'p1-c1', abilityId: 'test.ab' },
      { type: 'mana_adjusted', playerId: 'p2', sourceCardId: 'p1-c1', abilityId: 'test.ab', delta: 0, before:12, after:12, requestedDelta:2 },
    ], snap)!;
    expect(resC.terminalNodes[0]).toMatchObject({ effectOutcome: 'blocked', status: 'negated' });
    const zero = updateChain('p1', actCmd, [
      { type:'mana_adjusted', playerId:'p1', sourceCardId:'p1-c1', abilityId:'test.ab', before:9,after:6,delta:-3,details:{reason:'cost'} },
      { type:'mana_adjusted', playerId:'p1', sourceCardId:'p1-c1', abilityId:'other-ability', before:0,after:2,delta:2 },
      { type:'mana_adjusted', playerId:'p1', sourceCardId:'p1-c1', abilityId:'test.ab', before:5,after:5,delta:2,requestedDelta:2 },
      { type: 'ability_resolution_feedback', sourceCardId: 'p1-c1', abilityId: 'test.ab', details: { powerDelta: '0', costDelta: '0' } },
      { type: 'card_moved', cardInstanceId: 'other-physical-target', sourceCardId: 'p1-c2', abilityId: 'test.ab' },
    ], snap)!;
    expect(zero.terminalNodes[0]).toMatchObject({ effectOutcome: 'no_change' });
    expect(zero.terminalNodes[0]).not.toHaveProperty('targetCardInstanceIds');
    const created = updateChain('p1', actCmd, [
      { type: 'visual_card_transition_committed', playerId: 'p1', visibility: 'p1', cardInstanceId: 'created', sourceCardId: 'p1-c1', abilityId: 'test.ab', fromZone: 'outside_game', toZone: 'hand', details: { transitionKind:'generate' } },
    ], snap)!;
    expect(created.terminalNodes[0]).toMatchObject({ effectOutcome: 'applied' });
  });

  it('3. Precise VFX targets (P1): projects committed targetCardInstanceIds & abilityCategory with strict per-viewer redaction (never leaking candidates or private cards)', () => {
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
      { instanceId: 'hok-s1', definitionId: 'servant.hokusai.skill.sc-hokusai-1', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'public' } },
      { instanceId: 'hok-s2', definitionId: 'servant.hokusai.skill.sc-hokusai-2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'hok-s4', definitionId: 'servant.hokusai.skill.sc-hokusai-4', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    state.abilityRuntime!.cardState['hok-s2'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 7 };
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'complete' } } } };

    const swapAbilityId = basePack.cards['servant.hokusai.skill.sc-hokusai-1']!.abilities.find((a) => a.kind === 'phase_action')!.id;
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'hok-s1', abilityId: swapAbilityId }).ok).toBe(true);

    // While waiting on decision, pending candidates MUST NOT appear in targetCardInstanceIds
    const openChain = session.getPlayerView('p1').activeChain!;
    expect(openChain.nodes[0]!.targetCardInstanceIds).toBeUndefined();
    expect(openChain.nodes[0]!.abilityCategory).toBe('skill');

    const d1 = session.getPlayerView('p1').pendingDecision!;
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d1.id, selectedIds: ['hok-s2'] }).ok).toBe(true);
    const d2 = session.getPlayerView('p1').pendingDecision!;
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d2.id, selectedIds: ['hok-s4'] }).ok).toBe(true);

    // A private decision subtree is owner-only, even if one selected card was already public.
    const p1NodeEvs = (session.projectToClientState('p1').recentVisualEvents ?? []).filter((e) => e.kind === 'chain_node_updated');
    const p2NodeEvs = (session.projectToClientState('p2').recentVisualEvents ?? []).filter((e) => e.kind === 'chain_node_updated');
    expect(p1NodeEvs.some((e) => e.targetCardInstanceIds?.includes('hok-s2'))).toBe(true);
    expect(p2NodeEvs.some((e) => e.targetCardInstanceIds?.includes('hok-s2'))).toBe(false);

    // Privacy check (F3): a private/owner_only card in targetCardInstanceIds MUST be stripped for P2 in both activeChain and chain_node_updated
    state.cards.push({
      instanceId: 'p1-secret-hand',
      definitionId: 'basic.magic.2',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'hand',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
    });
    state.abilityRuntime!.resolutionChain = {
      chainId: 'chain:77',
      nextNodeSeq: 1,
      resolvingNodeId: 'chain:77:n1',
      nodes: [
        {
          nodeId: 'chain:77:n1',
          kind: 'action',
          status: 'resolving',
          actorPlayerId: 'p1',
          sourceCardInstanceId: 'hok-s1',
          abilityCategory: 'skill',
          targetCardInstanceIds: ['hok-s2', 'p1-secret-hand'],
        },
      ],
    };
    const p1SecTargets = session.getPlayerView('p1').activeChain?.nodes[0]?.targetCardInstanceIds;
    const p2SecTargets = session.getPlayerView('p2').activeChain?.nodes[0]?.targetCardInstanceIds;
    expect(p1SecTargets).toEqual(['hok-s2', 'p1-secret-hand']);
    expect(p2SecTargets).toEqual(['hok-s2']);
  });

  it('4. Mixed card transitions (draw + generate + transfer + residual_retain) & initialDeckSize immutability', () => {
    const session = rules.createMatchSession({
      seed: 20261218,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
      restorePackKind: 'production_executable',
    });
    const state = session.state;
    const p1InitSize = session.getPlayerView('p1').players.find((p) => p.id === 'p1')?.initialDeckSize;
    expect(p1InitSize).toBeGreaterThan(0);

    const seqBeforeBatch = session.projectToClientState('p1').latestVisualEventSeq ?? 0;

    // 1) Simulate real draw receipt + generated card receipt + public transfer receipt in the same batch
    const deckCard = state.cards.find((c) => c.ownerPlayerId === 'p1' && c.zone === 'deck')!;
    deckCard.zone = 'hand';
    deckCard.visibility = { scope: 'owner_only', ownerPlayerId: 'p1' };
    state.cards.push({
      instanceId: 'gen-card-1',
      definitionId: 'basic.strength.1',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'hand',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
      generatedBy: 'test-source',
    });
    state.abilityRuntime!.events.push(
      { type: 'visual_deck_draw_committed', playerId: 'p1', visibility: 'p1', cardInstanceId: deckCard.instanceId },
      { type: 'visual_card_transition_committed', playerId: 'p1', visibility: 'p1', cardInstanceId: 'gen-card-1', fromZone: 'outside_game', toZone: 'hand', details: { transitionKind: 'generate' } },
    );
    // Add a public residual card in attack_area to verify residual_retain does NOT emit discard
    const resCard = {
      instanceId: 'p1-residual-1',
      definitionId: 'servant.okita-alt.skill.sc-okita-alt-1',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'attack_area',
      visibility: { scope: 'public' as const },
    };
    state.cards.push(resCard);
    state.abilityRuntime!.cardState['p1-residual-1'] = { active: true, faceDown: false, playedRound: state.round.roundNumber, residualUntilBattleLoss: true };
    state.abilityRuntime!.events.push({
      type: 'visual_card_transition_committed',
      playerId: 'p1',
      visibility: 'public',
      cardInstanceId: 'p1-residual-1',
      fromZone: 'skill',
      toZone: 'attack_area',
      details: { transitionKind: 'transfer' },
    });

    (session as unknown as { flushCardMovementVisuals: (s: typeof state) => void }).flushCardMovementVisuals(state);
    (session as unknown as { discardRoundAttackAreaCards: () => void }).discardRoundAttackAreaCards();

    const p1Evs = (session.projectToClientState('p1').recentVisualEvents ?? []).filter((e) => e.seq > seqBeforeBatch);
    const p2Evs = (session.projectToClientState('p2').recentVisualEvents ?? []).filter((e) => e.seq > seqBeforeBatch);

    // Only the REAL drawn card emits cards_drawn (generated card must NOT emit cards_drawn!)
    expect(p1Evs.filter((e) => e.kind === 'cards_drawn')).toHaveLength(1);
    expect(p2Evs.filter((e) => e.kind === 'cards_drawn')).toHaveLength(1);

    // Owner P1 sees draw, generate, transfer, and residual_retain
    expect(p1Evs.some((e) => e.kind === 'card_zone_transition' && e.transitionKind === 'draw' && e.cardInstanceId === deckCard.instanceId)).toBe(true);
    expect(p1Evs.some((e) => e.kind === 'card_zone_transition' && e.transitionKind === 'generate' && e.cardInstanceId === 'gen-card-1')).toBe(true);
    expect(p1Evs.some((e) => e.kind === 'card_zone_transition' && e.transitionKind === 'transfer' && e.cardInstanceId === 'p1-residual-1')).toBe(true);
    expect(p1Evs.some((e) => e.kind === 'card_zone_transition' && e.transitionKind === 'residual_retain' && e.cardInstanceId === 'p1-residual-1' && e.toZone === 'attack_area')).toBe(true);
    // Residual card MUST NOT fly to discard
    expect(p1Evs.some((e) => e.kind === 'card_zone_transition' && e.cardInstanceId === 'p1-residual-1' && e.toZone === 'discard')).toBe(false);

    // Opponent P2 MUST NOT receive private drawn/generated card IDs, but DOES see public transfer & residual_retain
    expect(p2Evs.some((e) => e.cardInstanceId === deckCard.instanceId)).toBe(false);
    expect(p2Evs.some((e) => e.cardInstanceId === 'gen-card-1')).toBe(false);
    expect(p2Evs.some((e) => e.kind === 'card_zone_transition' && e.transitionKind === 'transfer' && e.cardInstanceId === 'p1-residual-1')).toBe(true);
    expect(p2Evs.some((e) => e.kind === 'card_zone_transition' && e.transitionKind === 'residual_retain' && e.cardInstanceId === 'p1-residual-1')).toBe(true);

    // Optional initialDeckSize stays constant despite drawing and adding cards
    expect(session.getPlayerView('p1').players.find((p) => p.id === 'p1')?.initialDeckSize).toBe(p1InitSize);
  });
});

describe('Fou VFX through the real elimination choice',()=>{
  it.each([true,false])('projects only an actual rescue, never unlock or decline (accept: %s)',accept=>{
    const session=createPostOpeningSession({preserveRosterOrder:true,humanPlayerIds:humans,
      startingMasterIds:['master.fou',...referenceSevenMasters.slice(1)],
      startingServantIds:['servant.shakespeare',...referenceSevenServants.slice(1)]});
    const state=session.state;
    const owner=state.players[0]!, other=state.players[1]!, observer=state.players[2]!;
    const shakespeare=state.cards.find(c=>c.ownerPlayerId===owner.id && c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
    expect(shakespeare).toBeDefined();
    owner.mana=12; owner.locationId='miyama_town';
    state.round.activePhase='action';state.round.prioritySeat=owner.seat;
    state.eventPlacements=[]; state.currentSituationModifiers=[];
    state.modeState={...state.modeState,closedLocations:[],cardPlayForbids:[],
      actionTurns:{version:1,round:state.round.roundNumber,byPlayer:{[owner.id]:{movement:'skipped',regularPlay:'pending'}}}};
    const unlock=session.dispatchPlayerAction(owner.id,{
      type:'activate_ability',cardInstanceId:shakespeare.instanceId,abilityId:'sc-shakespeare-2.role-reversal',
    });
    expect(unlock.ok,JSON.stringify(unlock.rejection)).toBe(true);
    const used=(viewer:string)=>(session.projectToClientState(viewer).recentVisualEvents??[]).filter(e=>e.kind==='master_ascension_used');
    expect(used(owner.id)).toHaveLength(0);
    const source=session.state.cards.find(c=>c.definitionId==='master.fou.skill.ascension' && c.ownerPlayerId===owner.id)!;
    expect(source).toBeDefined();

    // Bounded round-end setup; the resolver creates the canonical choice, and
    // dispatchPlayerAction commits it via submitFouRescue/commitFouRescueChoice.
    const late=session.state;
    late.round.roundNumber=8;late.round.activePhase='round_end';
    late.players.forEach((p,i)=>p.vp=[20,2,18,16,14,8,4][i]!);
    (session as unknown as {finalizeStandardRoundEnd():void}).finalizeStandardRoundEnd();
    const pick=session.getPlayerView(owner.id).pendingDecision!;
    expect(pick.candidates).toContain(other.id);
    expect(session.getPlayerView(observer.id).pendingDecision).toBeUndefined();
    expect(used(owner.id)).toHaveLength(0);
    const result=session.dispatchPlayerAction(owner.id,{
      type:'choose_target',decisionId:pick.id,selectedIds:accept?[other.id]:[],
    });
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);

    expect(used(owner.id)).toHaveLength(accept?1:0);
    if(accept) expect(used(owner.id)[0]).toMatchObject({
      actorPlayerId:owner.id,cardInstanceId:source.instanceId,abilityId:'fou.force-of-providence',
    });
    expect(session.state.players.find(p=>p.id===other.id)).toMatchObject(
      accept?{status:'active',vp:20}:{status:'eliminated',vp:2});
    expect(used(other.id)).toHaveLength(0);
    expect(used(observer.id)).toHaveLength(0);
    expect(used('spectator')).toHaveLength(0);
    expect(result.events.some(e=>e.type==='master_ascension_used')).toBe(false);
    expect(session.projectToClientState(observer.id).logs.some(l=>JSON.stringify(l).includes('master_ascension_used'))).toBe(false);
  });
});
