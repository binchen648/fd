import { describe, expect, it } from 'vitest';
import type { AbilityCommand } from '@fd/rules/ability-client';
import type { AiDecisionInput } from '@fd/rules/ai';
import { createTutorialAiPolicy } from './tutorial-ai';
import {
  createTutorialScene1Session,
  createTutorialScene2ClimaxSession,
  dispatchTutorialHumanCommand,
  isTutorialMatchEnded,
  runTutorialAiUntilHumanTurn,
  TUTORIAL_EXCALIBUR_DEF_ID,
  TUTORIAL_HUMAN_PLAYER_ID,
  TUTORIAL_SCENE1_RED_EVENT_ID,
  TUTORIAL_SCENE1_SITUATION_ID,
  TUTORIAL_SCENE2_SITUATION_ID,
  TUTORIAL_STRENGTH_DEF_IDS,
  verifyTutorialSnapshotRoundTrip,
} from './tutorial-scenarios';

function advanceHumanCleanlyOneStep(
  session: ReturnType<typeof createTutorialScene1Session>,
): boolean {
  const clientState = session.projectToClientState(TUTORIAL_HUMAN_PLAYER_ID);
  const pendingDirective = clientState.directives.find((d) => d.status === 'pending');
  if (
    pendingDirective &&
    (!pendingDirective.controllerId || pendingDirective.controllerId === TUTORIAL_HUMAN_PLAYER_ID)
  ) {
    return session.consumeDirective(pendingDirective.id);
  }
  const next = pickCleanCleanupAction(session);
  const res = dispatchTutorialHumanCommand(session, next);
  expect(res.ok, `failed ${next.type}: ${res.rejection?.message ?? ''}`).toBe(true);
  return res.ok;
}

function pickCleanCleanupAction(
  session: ReturnType<typeof createTutorialScene1Session>,
): AbilityCommand | { type: 'pass_turn' } {
  const view = session.getPlayerView(TUTORIAL_HUMAN_PLAYER_ID);
  const acts = view.legalActions;
  const decline = acts.find((a) => a.type === 'decline_this_window');
  if (decline) return decline;
  const choose = acts.find((a) => a.type === 'choose_target');
  if (choose && view.pendingDecision) {
    const selectedIds =
      view.pendingDecision.min === 0
        ? []
        : view.pendingDecision.candidates.slice(0, view.pendingDecision.min);
    return {
      type: 'choose_target',
      decisionId: view.pendingDecision.id,
      selectedIds,
    };
  }
  const mandatoryResp = acts.find(
    (a): a is Extract<AbilityCommand, { type: 'resolve_response' }> => a.type === 'resolve_response',
  );
  if (mandatoryResp) return mandatoryResp;
  const confirmStaged = acts.find(
    (a): a is Extract<AbilityCommand, { type: 'confirm_staged_attack' }> =>
      a.type === 'confirm_staged_attack',
  );
  if (confirmStaged) return confirmStaged;
  return { type: 'pass_turn' };
}

function getHumanLegalActions(session: ReturnType<typeof createTutorialScene1Session>) {
  return session.getPlayerView(TUTORIAL_HUMAN_PLAYER_ID).legalActions;
}

describe('Tutorial Step 1 — Deterministic Real MatchSession Scenarios (Zero UI)', () => {
  it('Scene 1 (Round 1): runs full preparation -> outpost -> action -> battle -> VP scoring under situation.furious and passes snapshot restore', () => {
    const session = createTutorialScene1Session();
    const p1 = session.state.players.find((p) => p.id === TUTORIAL_HUMAN_PLAYER_ID)!;

    // 1. Deterministic R1 setup: Shirou + Saber, Seat 1, Furious (+2 mana on top of Shirou's 2 = 4)
    expect(session.state.round.roundNumber).toBe(1);
    expect(['preparation', 'advance']).toContain(session.state.round.activePhase);
    expect(session.state.currentSituationCardId).toBe(TUTORIAL_SCENE1_SITUATION_ID);
    expect(p1.seat).toBe(1);
    expect(p1.masterCardId).toBe('master.shirou-emiya');
    expect(p1.servantCardId).toBe('servant.saber');
    expect(p1.mana).toBe(4);
    expect(
      session.state.eventPlacements.some(
        (e) => e.locationId === 'miyama_town' && e.eventCardId === TUTORIAL_SCENE1_RED_EVENT_ID,
      ),
    ).toBe(true);

    // Snapshot & restore round-trip must succeed cleanly
    const { restored } = verifyTutorialSnapshotRoundTrip(session);
    expect(restored.state.round.roundNumber).toBe(1);
    expect(restored.state.currentSituationCardId).toBe(TUTORIAL_SCENE1_SITUATION_ID);

    // Pass preparation phase -> enter advance (outpost)
    if (session.state.round.activePhase === 'preparation') {
      expect(dispatchTutorialHumanCommand(session, { type: 'pass_turn' }).ok).toBe(true);
      runTutorialAiUntilHumanTurn(session);
    }
    expect(session.state.round.activePhase).toBe('advance');

    // 2. Outpost: p1 deploys first to Miyama Town (+3 terrain)
    const deployMiyama = getHumanLegalActions(session).find(
      (a): a is Extract<AbilityCommand, { type: 'deploy_player' }> =>
        a.type === 'deploy_player' && a.locationId === 'miyama_town',
    );
    expect(deployMiyama).toBeDefined();
    expect(dispatchTutorialHumanCommand(session, deployMiyama!).ok).toBe(true);
    runTutorialAiUntilHumanTurn(session);

    // Confirm p1 got Miyama Town and gentle AI provided a sparring partner without stealing +3 seat
    expect(session.state.round.activePhase).toBe('action');
    const miyamaPlayers = session.state.players.filter((p) => p.locationId === 'miyama_town');
    expect(miyamaPlayers.length).toBeGreaterThanOrEqual(2);

    // 3. Action phase: skip normal move, then stage & confirm a face-up Strength attack card
    const skipMove = getHumanLegalActions(session).find((a) => a.type === 'skip_normal_move');
    if (skipMove) {
      expect(dispatchTutorialHumanCommand(session, skipMove).ok).toBe(true);
      runTutorialAiUntilHumanTurn(session);
    }

    const strengthPlay = getHumanLegalActions(session).find(
      (a): a is Extract<AbilityCommand, { type: 'stage_attack_card' | 'play_card' }> => {
        if (a.type !== 'stage_attack_card' && a.type !== 'play_card') return false;
        if ('faceDown' in a && a.faceDown) return false;
        const card = session.state.cards.find((c) => c.instanceId === a.cardInstanceId);
        return Boolean(card && TUTORIAL_STRENGTH_DEF_IDS.has(card.definitionId));
      },
    );
    expect(strengthPlay).toBeDefined();
    expect(dispatchTutorialHumanCommand(session, strengthPlay!).ok).toBe(true);

    // FD regular attack batch stages 2 cards (Slot A + Slot B): add a 0-mana face-down card if needed
    if (!getHumanLegalActions(session).some((a) => a.type === 'confirm_staged_attack')) {
      const slotB = getHumanLegalActions(session).find(
        (a): a is Extract<AbilityCommand, { type: 'stage_attack_card' }> =>
          a.type === 'stage_attack_card' && a.faceDown === true,
      );
      expect(slotB).toBeDefined();
      expect(dispatchTutorialHumanCommand(session, slotB!).ok).toBe(true);
    }

    const confirmStaged = getHumanLegalActions(session).find(
      (a): a is Extract<AbilityCommand, { type: 'confirm_staged_attack' }> =>
        a.type === 'confirm_staged_attack',
    );
    expect(confirmStaged).toBeDefined();
    expect(dispatchTutorialHumanCommand(session, confirmStaged!).ok).toBe(true);
    runTutorialAiUntilHumanTurn(session);

    // End action phase and resolve any optional windows through R1 battle & scoring
    for (let guard = 0; guard < 80; guard++) {
      if (session.state.round.roundNumber >= 2) break;
      const acts = getHumanLegalActions(session);
      if (acts.length === 0) {
        const res = runTutorialAiUntilHumanTurn(session);
        if (session.state.round.roundNumber >= 2) break;
        if (getHumanLegalActions(session).length === 0) {
          const passRes = session.passPriority(TUTORIAL_HUMAN_PLAYER_ID);
          if (!passRes.ok) {
            if (passRes.rejection?.code === 'battle_settling') {
              session.stepAiOnce(true);
              continue;
            }
            if (!res.pausedForHuman) break;
          }
        }
        continue;
      }
      advanceHumanCleanlyOneStep(session);
      runTutorialAiUntilHumanTurn(session);
    }

    // 4. Verify R1 battle settled with p1 winning Miyama Town and earning VP
    const r1MiyamaBattle = session.battleHistory.find((b) => b.battlefieldId === 'miyama_town');
    expect(r1MiyamaBattle).toBeDefined();
    expect(r1MiyamaBattle!.winnerPlayerIds).toContain(TUTORIAL_HUMAN_PLAYER_ID);
    const p1After = session.state.players.find((p) => p.id === TUTORIAL_HUMAN_PLAYER_ID)!;
    expect(p1After.vp).toBeGreaterThan(0);
    // Verify no AI spent any command spells across the entire completed R1 round
    expect(session.logs.filter((entry) => entry.type === 'command_spell')).toHaveLength(0);
  }, 20_000);

  it('Scene 2 (Round 11 Climax — Heavens Cup): constructs real R11 state deterministically, enforces climax board rules, and lets Saber win via Excalibur', () => {
    const session = createTutorialScene2ClimaxSession();
    const p1 = session.state.players.find((p) => p.id === TUTORIAL_HUMAN_PLAYER_ID)!;

    // 1. Verify Round 11 Climax situation: Heavens Cup + snapshot restore contract
    expect(session.state.round.roundNumber).toBe(11);
    expect(['preparation', 'advance']).toContain(session.state.round.activePhase);
    expect(session.state.currentSituationCardId).toBe(TUTORIAL_SCENE2_SITUATION_ID);
    expect(p1.status).toBe('active');
    const { restored } = verifyTutorialSnapshotRoundTrip(session);
    expect(restored.state.round.roundNumber).toBe(11);
    expect(restored.state.currentSituationCardId).toBe(TUTORIAL_SCENE2_SITUATION_ID);

    if (session.state.round.activePhase === 'preparation') {
      expect(dispatchTutorialHumanCommand(session, { type: 'pass_turn' }).ok).toBe(true);
      runTutorialAiUntilHumanTurn(session);
    }
    expect(session.state.round.activePhase).toBe('advance');

    // 2. Verify Heavens Cup board mutations:
    //    - Shinto & Recon closed (cannot deploy there)
    //    - Magic Workshop capped at 1 player (if an earlier AI took the sole seat, magic_workshop is full & excluded)
    //    - Miyama Town has >= 3 public events (1 base + 2 extra from Heavens Cup)
    const deployActions = getHumanLegalActions(session).filter(
      (a): a is Extract<AbilityCommand, { type: 'deploy_player' }> => a.type === 'deploy_player',
    );
    const deployLocs = deployActions.map((a) => a.locationId);
    expect(deployLocs).not.toContain('shinto');
    expect(deployLocs).not.toContain('recon');
    expect(deployLocs).toContain('miyama_town');
    const workshopOccupants = session.state.players.filter(
      (p) => p.status === 'active' && p.locationId === 'magic_workshop',
    );
    expect(workshopOccupants.length).toBeLessThanOrEqual(1);
    if (workshopOccupants.length === 1) {
      expect(deployLocs).not.toContain('magic_workshop');
    } else {
      expect(deployLocs).toContain('magic_workshop');
    }

    const miyamaPublicEvents = session.state.eventPlacements.filter(
      (e) => e.locationId === 'miyama_town' && e.visibility.scope === 'public',
    );
    expect(miyamaPublicEvents.length).toBeGreaterThanOrEqual(3);

    // 3. Outpost: p1 deploys to Miyama Town; gentle AI follows to Miyama Town for final battle
    const deployMiyama = deployActions.find((a) => a.locationId === 'miyama_town')!;
    expect(dispatchTutorialHumanCommand(session, deployMiyama).ok).toBe(true);
    runTutorialAiUntilHumanTurn(session);
    expect(session.state.round.activePhase).toBe('action');

    // 4. Action phase: skip normal move, then play Excalibur (servant.saber.skill.sc-saber-np)
    const skipMove = getHumanLegalActions(session).find((a) => a.type === 'skip_normal_move');
    if (skipMove) {
      expect(dispatchTutorialHumanCommand(session, skipMove).ok).toBe(true);
      runTutorialAiUntilHumanTurn(session);
    }

    const excaliburCard = session.state.cards.find(
      (c) =>
        c.ownerPlayerId === TUTORIAL_HUMAN_PLAYER_ID &&
        c.definitionId === TUTORIAL_EXCALIBUR_DEF_ID,
    );
    expect(excaliburCard).toBeDefined();

    const playExcalibur = getHumanLegalActions(session).find(
      (a): a is Extract<AbilityCommand, { type: 'stage_attack_card' | 'play_card' }> =>
        (a.type === 'stage_attack_card' || a.type === 'play_card') &&
        a.cardInstanceId === excaliburCard!.instanceId &&
        !('faceDown' in a && a.faceDown),
    );
    expect(playExcalibur).toBeDefined();
    expect(dispatchTutorialHumanCommand(session, playExcalibur!).ok).toBe(true);

    // Complete 2-card staging batch if confirm_staged_attack requires Slot B
    if (!getHumanLegalActions(session).some((a) => a.type === 'confirm_staged_attack')) {
      const slotB = getHumanLegalActions(session).find(
        (a): a is Extract<AbilityCommand, { type: 'stage_attack_card' }> =>
          a.type === 'stage_attack_card' && a.faceDown === true,
      );
      expect(slotB).toBeDefined();
      expect(dispatchTutorialHumanCommand(session, slotB!).ok).toBe(true);
    }

    const confirmStaged = getHumanLegalActions(session).find(
      (a): a is Extract<AbilityCommand, { type: 'confirm_staged_attack' }> =>
        a.type === 'confirm_staged_attack',
    );
    expect(confirmStaged).toBeDefined();
    expect(dispatchTutorialHumanCommand(session, confirmStaged!).ok).toBe(true);
    runTutorialAiUntilHumanTurn(session);

    // 5. Advance through action -> battle (activate Excalibur climax +4!) -> official victory outcome
    let activatedExcaliburBattleAbility = false;
    for (let guard = 0; guard < 80; guard++) {
      if (isTutorialMatchEnded(session)) break;
      const acts = getHumanLegalActions(session);
      if (acts.length === 0) {
        const res = runTutorialAiUntilHumanTurn(session);
        if (isTutorialMatchEnded(session)) break;
        if (getHumanLegalActions(session).length === 0) {
          const passRes = session.passPriority(TUTORIAL_HUMAN_PLAYER_ID);
          if (!passRes.ok) {
            if (passRes.rejection?.code === 'battle_settling') {
              session.stepAiOnce(true);
              continue;
            }
            if (!res.pausedForHuman) break;
          }
        }
        continue;
      }
      const excaliburBattleAct = acts.find(
        (a): a is Extract<AbilityCommand, { type: 'activate_ability' }> =>
          a.type === 'activate_ability' &&
          a.cardInstanceId === excaliburCard!.instanceId &&
          a.abilityId === 'sc-saber-np.excalibur',
      );
      if (excaliburBattleAct) {
        expect(dispatchTutorialHumanCommand(session, excaliburBattleAct).ok).toBe(true);
        activatedExcaliburBattleAbility = true;
        runTutorialAiUntilHumanTurn(session);
        continue;
      }
      advanceHumanCleanlyOneStep(session);
      runTutorialAiUntilHumanTurn(session);
    }

    expect(activatedExcaliburBattleAbility).toBe(true);
    expect(isTutorialMatchEnded(session)).toBe(true);
    const r11Battles = session.battleHistory.filter((b) => b.battlefieldId === 'miyama_town');
    const r11Battle = r11Battles[r11Battles.length - 1];
    expect(r11Battle).toBeDefined();
    expect(r11Battle!.winnerPlayerIds).toContain(TUTORIAL_HUMAN_PLAYER_ID);
    const finalClientState = session.projectToClientState(TUTORIAL_HUMAN_PLAYER_ID);
    expect(finalClientState.outcome?.kind).toBe('winner');
    if (finalClientState.outcome?.kind === 'winner') {
      expect(finalClientState.outcome.winnerPlayerId).toBe(TUTORIAL_HUMAN_PLAYER_ID);
      expect(finalClientState.outcome.reason).toBe('saber_excalibur');
    }
    expect(finalClientState.finalRanking[0]?.playerId).toBe(TUTORIAL_HUMAN_PLAYER_ID);
    expect(finalClientState.finalRanking[0]?.rank).toBe(1);
  }, 45_000);

  it('Gentle tutorial AI policy never steals Miyama Town +3 before p1 and declines optional responses instead of burning command spells', () => {
    const policy = createTutorialAiPolicy({ mode: 'scene1', humanPlayerId: TUTORIAL_HUMAN_PLAYER_ID });

    // 1. Even when miyama_town is listed first and an AI acts BEFORE p1 deploys, AI yields Miyama Town +3
    const deployDecision = policy.decide({
      playerId: 'p2',
      seat: 2,
      seed: 5,
      config: { difficulty: 'novice' },
      memory: { knownThreats: {} },
      matchView: { round: 1, phase: 'advance' } as AiDecisionInput['matchView'],
      view: {
        players: [
          { id: 'p1', seat: 1, status: 'active' },
          { id: 'p2', seat: 2, status: 'active' },
        ],
        legalActions: [
          { type: 'deploy_player', locationId: 'miyama_town' },
          { type: 'deploy_player', locationId: 'shinto' },
          { type: 'deploy_player', locationId: 'magic_workshop' },
        ],
      } as unknown as AiDecisionInput['view'],
    });
    expect(deployDecision.command).toEqual({ type: 'deploy_player', locationId: 'shinto' });

    // 2. When an optional response window opens alongside command-spell abilities, AI declines cleanly
    const responseDecision = policy.decide({
      playerId: 'p2',
      seat: 2,
      seed: 5,
      config: { difficulty: 'novice' },
      memory: { knownThreats: {} },
      matchView: { round: 1, phase: 'battle' } as AiDecisionInput['matchView'],
      view: {
        players: [
          { id: 'p1', seat: 1, status: 'active', locationId: 'miyama_town' },
          { id: 'p2', seat: 2, status: 'active', locationId: 'miyama_town' },
        ],
        legalActions: [
          { type: 'activate_ability', cardInstanceId: 'p2-command-spell-1', abilityId: 'seal.boost' },
          { type: 'resolve_response', windowId: 'win-1', cardInstanceId: 'c-1', abilityId: 'ab-1' },
          { type: 'decline_this_window', windowId: 'win-1' },
        ],
      } as unknown as AiDecisionInput['view'],
    });
    expect(responseDecision.command).toEqual({ type: 'decline_this_window', windowId: 'win-1' });
  });
});
