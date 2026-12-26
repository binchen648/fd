import { describe, expect, it } from 'vitest';
import {
  advanceAbilityPhase,
  dispatchAbilityCommand,
  processAbilityEvent,
  settleRyuunosukeBlasphemerBattle,
} from '../../src/ability/interpreter';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import {
  ALTERA,
  ALTERA_PLACEMENT,
  ALTERA_SWORD,
  ALTERA_TEAR,
  isCivilizationRuinBattlefield,
} from '../../src/ability/altera-tear';
import { fantasyTreeWinnerEvidence } from '../../src/ability/alien-climax-evidence';
import { fairyRoundTableBattleRecipients, FAIRY_ROUND_TABLE } from '../../src/ability/event-fairy-round-table';
import { IDLE_REST } from '../../src/ability/event-reward-routing';
import { WITCH_RANK_EVENT } from '../../src/ability/event-witch-rank';
import { SHUTEN_DELIRIUM } from '../../src/ability/loader';
import { ALIEN_CLIMAX_IDS, ALIEN_GOD_MASTER } from '../../src/ability/olga-olive-branch';
import { startingAlienExpansionDecision } from '../../src/ability/starting-alien-god';
import { GRAVITY_CHOICE } from '../../src/ability/uolga-gravity-unlock';
import { resolveBattlefield } from '../../src/core/combat-resolver';
import { stepGameLoop } from '../../src/core/game-loop';
import { climaxSituations, nonClimaxSituations } from '../../src/core/match-situations';
import { MatchSession } from '../../src/match-session';
import type { AbilityEvent } from '../../src/ability/types';
import {
  createPostOpeningSession,
  humans,
  player,
  referenceSevenMasters,
  referenceSevenServants,
} from '../acceptance/seven-roster-test-helpers';

function createCleanSession(options?: {
  startingMasterIds?: string[];
  startingServantIds?: string[];
  eventPoolId?: string;
}) {
  const session = createPostOpeningSession({
    seed: 20261226,
    eventPoolId: options?.eventPoolId ?? 'event-set.moon_holy_grail',
    humanPlayerIds: humans,
    preserveRosterOrder: true,
    startingMasterIds: options?.startingMasterIds ?? [...referenceSevenMasters],
    startingServantIds: options?.startingServantIds ?? [...referenceSevenServants],
  });
  const s = session.state;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [], terrainAssignments: {} });
  return session;
}

describe('Solo battle vs contested battle gate (§12.4.5)', () => {
  it('1. Altera Tear enters attack_area at solo battle start and converts to Civilization Ruins after battle', () => {
    const otherServants = referenceSevenServants.filter((sv) => sv !== ALTERA).slice(0, 6);
    const session = createCleanSession({ startingServantIds: [ALTERA, ...otherServants] });
    const s = session.state;
    const r = s.abilityRuntime!;
    for (const p of s.players) {
      p.locationId = p.id === 'p1' ? 'miyama_town' : 'recon';
    }

    const sword = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === ALTERA_SWORD)!;
    const tear = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === ALTERA_TEAR)!;
    sword.zone = 'attack_area';
    sword.visibility = { scope: 'public' };
    r.cardState[sword.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    s.round.activePhase = 'battle';
    s.round.prioritySeat = player(session, 'p1').seat;

    expect(
      session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: sword.instanceId,
        abilityId: ALTERA_PLACEMENT,
      }).ok,
    ).toBe(true);

    // Move to Round 2 action then battle with p1 alone at miyama_town
    sword.zone = 'skill';
    r.cardState[sword.instanceId]!.active = false;
    advanceAbilityPhase(s, 'action', 2);
    player(session, 'p1').locationId = 'miyama_town';
    for (const p of s.players) {
      if (p.id !== 'p1') p.locationId = 'recon';
    }

    advanceAbilityPhase(s, 'battle');
    const enteredTear = s.cards.find((c) => c.instanceId === tear.instanceId)!;
    expect(enteredTear.zone).toBe('attack_area');

    const resolved = resolveBattlefield(s, { battlefieldId: 'miyama_town' });
    const result = resolved.nextState.battleResults.at(-1)!;
    expect(result.winnerPlayerIds).toEqual(['p1']);
    expect(result.participantBreakdowns[0]!.effectivePower).toBeGreaterThanOrEqual(15);

    const battleId = 'battle-phase:2:battle:miyama_town:1';
    const resultId = `${battleId}:result`;
    resolved.nextState.abilityRuntime!.trustedBattleResultSnapshots ??= {};
    resolved.nextState.abilityRuntime!.trustedBattleResultSnapshots[resultId] = {
      battlePhaseResolutionId: 'battle-phase:2',
      battleId,
      resultId,
      battlefieldId: 'miyama_town',
      battleParticipantIds: ['p1'],
      winners: ['p1'],
      loserIds: [],
    };
    const terminalId = 'battle-phase:2:after_battle_ended';
    const terminal: AbilityEvent = {
      id: terminalId,
      type: 'after_battle_ended',
      battlePhaseResolutionId: 'battle-phase:2',
      resultIds: [resultId],
      battleIds: [battleId],
      battleParticipantIds: ['p1'],
      battleOutcomes: [{ battlefieldId: 'miyama_town', participantPlayerIds: ['p1'], winnerPlayerIds: ['p1'] }],
    };
    resolved.nextState.abilityRuntime!.pendingBattleTerminalEvent = terminal;
    processAbilityEvent(resolved.nextState, terminal);

    expect(resolved.nextState.cards.find((c) => c.instanceId === tear.instanceId)?.zone).toBe('removed_from_game');
    expect(isCivilizationRuinBattlefield(resolved.nextState, 'miyama_town')).toBe(true);
  });

  it('2. Witch on the Holy Night reveals and grants mana to a solo bottom-ranked participant at battle start', () => {
    const session = createCleanSession({ eventPoolId: 'event-set.witch_on_the_holy_night' });
    const s = session.state;
    const p1 = player(session, 'p1');
    p1.locationId = 'shinto';
    p1.vp = 0;
    p1.mana = 4;
    for (const p of s.players) {
      if (p.id !== 'p1') {
        p.locationId = 'recon';
        p.vp = 10;
      }
    }
    s.eventPlacements = [
      {
        eventCardId: WITCH_RANK_EVENT,
        locationId: 'shinto',
        visibility: { scope: 'hidden_until_trigger' },
        battleModifiers: [],
        ruleInstanceId: 'witch-solo-fixture',
      },
    ];

    advanceAbilityPhase(s, 'battle');
    expect(s.eventPlacements[0]!.visibility.scope).toBe('public');
    expect(player(session, 'p1').mana).toBe(7);
  });

  it('3. Idle Rest grants mana after a solo battle when face-down attack cards were played', () => {
    const session = createCleanSession();
    const s = session.state;
    const r = s.abilityRuntime!;
    const p1 = player(session, 'p1');
    p1.locationId = 'miyama_town';
    p1.mana = 3;
    for (const p of s.players) {
      if (p.id !== 'p1') p.locationId = 'recon';
    }
    s.eventPlacements = [
      {
        eventCardId: IDLE_REST,
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        battleModifiers: [],
        ruleInstanceId: 'idle-rest-solo-fixture',
      },
    ];
    const basic = s.cards.find(
      (c) => c.ownerPlayerId === 'p1' && r.pack.cards[c.definitionId]?.cardType === 'basic_attack',
    )!;
    basic.zone = 'attack_area';
    basic.visibility = { scope: 'private', allowedPlayerIds: ['p1'] };
    r.cardState[basic.instanceId] = { active: true, faceDown: true, playedRound: 1, boardLocationId: 'miyama_town' };
    r.attackPlayFacts = [
      {
        round: 1,
        playerId: 'p1',
        instanceId: basic.instanceId,
        definitionId: basic.definitionId,
        faceDown: true,
        slotKind: 'normal',
      },
    ];
    s.round.activePhase = 'battle';
    const resolved = resolveBattlefield(s, { battlefieldId: 'miyama_town' }).nextState;
    const battleId = 'battle-phase:1:battle:miyama_town:1';
    const resultId = `${battleId}:result`;
    resolved.abilityRuntime!.pendingBattleTerminalEvent = {
      id: 'battle-phase:1:after_battle_ended',
      type: 'after_battle_ended',
      battlePhaseResolutionId: 'battle-phase:1',
      resultIds: [resultId],
      battleIds: [battleId],
      battleOutcomes: [{ battlefieldId: 'miyama_town', participantPlayerIds: ['p1'] }],
    };
    processAbilityEvent(resolved, {
      id: resultId,
      resultId,
      type: 'after_battle_result_determined',
      battlePhaseResolutionId: 'battle-phase:1',
      battleId,
      battlefieldId: 'miyama_town',
      battleParticipantIds: ['p1'],
      battleResult: { winners: ['p1'], loserIds: [] },
    });

    expect(resolved.players.find((p) => p.id === 'p1')!.mana).toBe(5);
  });

  it('4. Fairy Round Table rewards an Alien God solo battle participant', () => {
    const session = createCleanSession();
    const s = session.state;
    const alien = player(session, 'p1');
    alien.masterCardId = ALIEN_GOD_MASTER;
    alien.locationId = 'miyama_town';
    s.eventPlacements = [
      {
        eventCardId: FAIRY_ROUND_TABLE.id,
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        battleModifiers: [],
        ruleInstanceId: 'fairy-solo-fixture',
      },
    ];
    const battle = resolveBattlefield(s, {
      battlefieldId: 'miyama_town',
      participants: [{ playerId: alien.id, totalPower: 10 }],
    }).nextState.battleResults.at(-1)!;

    expect(fairyRoundTableBattleRecipients(s, battle)).toEqual([
      { playerId: alien.id, placementId: 'fairy-solo-fixture' },
    ]);
  });

  it('5. Shuten sc-shuten-2 applies per-game limit to active basic attacks even in a solo battle', () => {
    const otherServants = referenceSevenServants.filter((sv) => sv !== 'servant.shuten').slice(0, 6);
    const session = createCleanSession({ startingServantIds: ['servant.shuten', ...otherServants] });
    const s = session.state;
    const r = s.abilityRuntime!;
    const p1 = player(session, 'p1');
    p1.locationId = 'miyama_town';
    for (const p of s.players) {
      if (p.id !== 'p1') p.locationId = 'recon';
    }

    const shuten2 = s.cards.find(
      (c) => c.ownerPlayerId === 'p1' && c.definitionId === 'servant.shuten.skill.sc-shuten-2',
    )!;
    const basic = s.cards.find(
      (c) => c.ownerPlayerId === 'p1' && r.pack.cards[c.definitionId]?.cardType === 'basic_attack',
    )!;
    shuten2.zone = 'attack_area';
    shuten2.visibility = { scope: 'public' };
    r.cardState[shuten2.instanceId] = { active: true, faceDown: false, playedRound: 1, boardLocationId: 'miyama_town' };
    basic.zone = 'attack_area';
    basic.visibility = { scope: 'public' };
    r.cardState[basic.instanceId] = { active: true, faceDown: false, playedRound: 1, boardLocationId: 'miyama_town' };

    advanceAbilityPhase(s, 'battle');
    expect(
      s.abilityRuntime!.ongoingEffects.some((o) =>
        o.ruleModifiers.some((m) => m.definition.rule === SHUTEN_DELIRIUM),
      ),
    ).toBe(true);
  });

  it('6. Ryuunosuke Blasphemer settles against a solo opponent remaining at that battlefield', () => {
    const otherMasters = referenceSevenMasters.filter((m) => m !== 'master.ryuunosuke').slice(0, 6);
    const otherServants = referenceSevenServants.filter((sv) => sv !== 'servant.shakespeare').slice(0, 6);
    const session = createCleanSession({
      startingMasterIds: ['master.ryuunosuke', ...otherMasters],
      startingServantIds: ['servant.shakespeare', ...otherServants],
    });
    const s = session.state;
    const r = s.abilityRuntime!;
    const p1 = player(session, 'p1');
    const p2 = player(session, 'p2');
    p1.locationId = 'miyama_town';
    p2.locationId = 'miyama_town';
    p2.vp = 5;
    for (const p of s.players) {
      if (p.id !== 'p1' && p.id !== 'p2') p.locationId = 'recon';
    }
    advanceAbilityPhase(s, 'action');
    s.round.prioritySeat = p1.seat;
    const unlock = s.cards.find(
      (c) => c.ownerPlayerId === p1.id && c.definitionId === 'servant.shakespeare.skill.sc-shakespeare-2',
    )!;
    expect(
      session.dispatchPlayerAction(p1.id, {
        type: 'activate_ability',
        cardInstanceId: unlock.instanceId,
        abilityId: 'sc-shakespeare-2.role-reversal',
      }).ok,
    ).toBe(true);
    player(session, 'p1').mana = 12;
    const source = s.cards.find(
      (c) => c.ownerPlayerId === p1.id && c.definitionId === 'master.ryuunosuke.skill.ascension',
    )!;
    const skipMove = session.getPlayerView(p1.id).legalActions.find((a) => a.type === 'skip_normal_move');
    if (skipMove) expect(session.dispatchPlayerAction(p1.id, skipMove).ok).toBe(true);
    expect(
      session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: source.instanceId }).ok,
    ).toBe(true);
    const pair = session
      .getPlayerView(p1.id)
      .legalActions.find((a) => a.type === 'stage_attack_card' && a.faceDown === true);
    if (pair?.type === 'stage_attack_card') {
      expect(session.dispatchPlayerAction(p1.id, pair).ok).toBe(true);
    }
    expect(session.dispatchPlayerAction(p1.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    const row = listEventRuleCandidates(session.state, r.pack, ['event_deck']).find((e) => {
      const x = r.pack.eventCatalog?.[e.eventCardId]?.printedReward;
      return typeof x === 'number' && x > 0 && x <= 6;
    })!;
    const printed = r.pack.eventCatalog![row.eventCardId]!.printedReward!;
    moveEventRuleCandidates(session.state, r.pack, [row.token], 'event_battlefield', {
      locationId: 'miyama_town',
      visibility: 'public',
    });

    const cmd = session
      .getPlayerView(p1.id)
      .legalActions.find(
        (a) => a.type === 'activate_ability' && a.abilityId === 'ryuunosuke.ascension.blasphemer',
      );
    expect(cmd?.type).toBe('activate_ability');
    if (cmd?.type !== 'activate_ability') throw new Error('Expected blasphemer action');
    expect(session.dispatchPlayerAction(p1.id, cmd).ok).toBe(true);
    const d = session.getPlayerView(p1.id).pendingDecision!;
    expect(
      session.dispatchPlayerAction(p1.id, {
        type: 'choose_target',
        decisionId: d.id,
        selectedIds: d.candidates,
      }).ok,
    ).toBe(true);

    // Move p1 away so only p2 remains at miyama_town during battle
    session.state.players.find((p) => p.id === p1.id)!.locationId = 'shinto';
    session.state.round.activePhase = 'battle';
    const out = resolveBattlefield(session.state, { battlefieldId: 'miyama_town' }).nextState;
    expect(out.players.find((p) => p.id === p2.id)!.vp).toBe(5 - printed);
  });

  it('7. U-Olga Head of State triggers Expansion on a solo battle win', () => {
    const session = createCleanSession();
    const s = session.state;
    const p1 = player(session, 'p1');
    const r = s.abilityRuntime!;
    p1.masterCardId = ALIEN_GOD_MASTER;
    s.startingAlienGod = { playerId: p1.id, expandedBattleIds: [] };
    s.round.roundNumber = 6;
    s.round.activePhase = 'battle';
    s.currentSituationCardId = nonClimaxSituations[0]!.id;
    s.situationDeck = climaxSituations.map((x) => x.id);
    const phase = 'battle-phase:6';
    const battleId = `${phase}:battle:miyama_town:1`;
    const resultId = `${battleId}:result`;
    (r.trustedBattleResultSnapshots ??= {})[resultId] = {
      battlePhaseResolutionId: phase,
      battleId,
      resultId,
      battlefieldId: 'miyama_town',
      battleParticipantIds: [p1.id],
      winners: [p1.id],
      loserIds: [],
    };

    const decision = startingAlienExpansionDecision(s);
    expect(decision).toBeDefined();
    expect(decision!.candidates).toEqual(ALIEN_CLIMAX_IDS);
  });

  it('8. U-Olga Gravity Circle counts solo battle wins for X expansions', async () => {
    const session = createCleanSession();
    const s = session.state;
    const p1 = player(session, 'p1');
    const r = s.abilityRuntime!;
    p1.masterCardId = ALIEN_GOD_MASTER;
    s.round.roundNumber = 4;
    s.round.activePhase = 'action';
    s.currentSituationCardId = nonClimaxSituations[0]!.id;
    s.situationDeck = climaxSituations.map((x) => x.id);

    const ascensionId = 'master.u-olga-marie.skill.ascension';
    const sourceId = `master-ascension:${p1.id}:${ascensionId}`;
    s.cards.push({
      instanceId: sourceId,
      definitionId: ascensionId,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      zone: 'skill',
      visibility: { scope: 'public' },
      generatedBy: ALIEN_GOD_MASTER,
    });
    r.events.push({
      type: 'card_created',
      cardInstanceId: sourceId,
      sourceCardId: ALIEN_GOD_MASTER,
      playerId: p1.id,
      toZone: 'skill',
      movedCount: 1,
    });
    const phase = 'battle-phase:2';
    const battleId = `${phase}:battle:miyama_town:1`;
    const resultId = `${battleId}:result`;
    (r.trustedBattleResultSnapshots ??= {})[resultId] = {
      battlePhaseResolutionId: phase,
      battleId,
      resultId,
      battlefieldId: 'miyama_town',
      battleParticipantIds: [p1.id],
      winners: [p1.id],
      loserIds: [],
    };

    const { gravityDecision } = await import('../../src/ability/uolga-gravity-unlock');
    const decision = gravityDecision(s, p1.id);
    expect(decision?.target.id).toBe(GRAVITY_CHOICE);
  });

  it('9. Fantasy Tree grants direct victory on a Round 11 solo battle win', () => {
    const session = createCleanSession();
    const s = session.state;
    const actor = player(session, 'p1');
    actor.masterCardId = ALIEN_GOD_MASTER;
    actor.locationId = 'miyama_town';
    for (const p of s.players) {
      if (p.id !== actor.id) p.locationId = 'shinto';
    }
    s.round = { ...s.round, roundNumber: 11, activePhase: 'battle' };
    s.currentSituationCardId = ALIEN_CLIMAX_IDS[2];
    const actual = resolveBattlefield(s, {
      battlefieldId: 'miyama_town',
      participants: [{ playerId: actor.id, totalPower: 20 }],
    }).nextState;
    actual.round.activePhase = 'round_end';
    const battleId = 'battle-phase:11:battle:miyama_town:1';
    processAbilityEvent(actual, {
      id: `${battleId}:result`,
      resultId: `${battleId}:result`,
      type: 'after_battle_result_determined',
      battlePhaseResolutionId: 'battle-phase:11',
      battleId,
      battlefieldId: 'miyama_town',
      battleParticipantIds: [actor.id],
      battleResult: { winners: [actor.id], loserIds: [] },
    });

    expect(fantasyTreeWinnerEvidence(actual)).toEqual({
      winnerPlayerId: actor.id,
      resultId: `${battleId}:result`,
    });
  });

  it('10. NP Douman recognizes a solo battle participant as having fought (not unengaged) at battle end', () => {
    const session = createCleanSession();
    const s = session.state;
    const r = s.abilityRuntime!;
    const p1 = player(session, 'p1');
    const p2 = player(session, 'p2');
    p1.locationId = 'miyama_town';
    p2.locationId = 'miyama_town';
    p1.vp = 5;
    p2.vp = 2; // Lower VP than p1, so Douman only steals from p2 if p2 "did not fight"
    const doumanDef = 'master.u-olga-marie.skill.np-douman';
    const doumanId = `${p1.id}-${doumanDef}`;
    s.cards.push({
      instanceId: doumanId,
      definitionId: doumanDef,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      zone: 'attack_area',
      visibility: { scope: 'public' },
    });
    r.cardState[doumanId] = { active: true, faceDown: false, playedRound: 1, boardLocationId: 'miyama_town' };
    r.abilityUsage[`uolga:gravity:douman:${s.round.roundNumber}:${doumanId}:${p1.id}`] = 1;

    const phase = `battle-phase:${s.round.roundNumber}`;
    const battleId = `${phase}:battle:shinto:1`;
    const resultId = `${battleId}:result`;
    (r.trustedBattleResultSnapshots ??= {})[resultId] = {
      battlePhaseResolutionId: phase,
      battleId,
      resultId,
      battlefieldId: 'shinto',
      battleParticipantIds: [p2.id],
      winners: [p2.id],
      loserIds: [],
    };
    s.round.activePhase = 'battle';
    const terminal: AbilityEvent = {
      id: `${phase}:after_battle_ended`,
      type: 'after_battle_ended',
      battlePhaseResolutionId: phase,
      resultIds: [resultId],
      battleIds: [battleId],
      battleParticipantIds: [p2.id],
      battleOutcomes: [{ battlefieldId: 'shinto', participantPlayerIds: [p2.id], winnerPlayerIds: [p2.id] }],
    };
    r.pendingBattleTerminalEvent = terminal;
    processAbilityEvent(s, terminal);

    expect(p2.vp).toBe(2);
    expect(p1.vp).toBe(5);
  });

  it('11. Controls: solo battle yields 0 competition VP, while an opponent with Defeat still counts as contested (competition VP > 0)', () => {
    const session = createCleanSession();
    const s = session.state;
    const p1 = player(session, 'p1');
    const p2 = player(session, 'p2');
    p1.locationId = 'miyama_town';
    p2.locationId = 'miyama_town';
    for (const p of s.players) {
      if (p.id !== 'p1' && p.id !== 'p2') p.locationId = 'recon';
    }
    s.eventPlacements = [
      {
        eventCardId: 'event.moon_holy_grail.noble_bloom',
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        battleModifiers: [],
      },
    ];
    // True solo -> 0 competition VP
    p2.locationId = 'recon';
    const soloResolved = resolveBattlefield(s, {
      battlefieldId: 'miyama_town',
      participants: [{ playerId: 'p1', totalPower: 5 }],
    }).nextState;
    expect(soloResolved.battleResults.at(-1)!.competitionVpPool).toBe(0);

    // Opponent present at miyama_town but assigned Defeat -> still contested, competitionVpPool === 2
    p2.locationId = 'miyama_town';
    s.abilityRuntime!.pendingPreBattleDefeats = [
      {
        id: 'defeat-p2-control',
        round: s.round.roundNumber,
        battlefieldId: 'miyama_town',
        sourceCardId: 'control-source',
        abilityId: 'control-ability',
        controllerId: 'p1',
        targetPlayerIds: ['p2'],
      },
    ];
    const defeatedOpponentResolved = resolveBattlefield(s, {
      battlefieldId: 'miyama_town',
      participants: [
        { playerId: 'p1', totalPower: 5 },
        { playerId: 'p2', totalPower: 20 },
      ],
    }).nextState;
    const contestedResult = defeatedOpponentResolved.battleResults.at(-1)!;
    expect(contestedResult.winnerPlayerIds).toEqual(['p1']);
    expect(contestedResult.excludedPlayerIds).toContain('p2');
    expect(contestedResult.competitionVpPool).toBe(2);
  });

  it('12. Offline core/game-loop runBattlePhase resolves a solo battlefield and awards event VP without competition VP', () => {
    const session = createCleanSession();
    const s = session.state;
    const p1 = player(session, 'p1');
    p1.locationId = 'miyama_town';
    p1.vp = 0;
    for (const p of s.players) {
      if (p.id !== 'p1') p.locationId = 'recon';
    }
    s.battleDeclarations = [];
    s.abilityRuntime = undefined;
    s.battleResults = [];
    s.eventPlacements = [
      {
        eventCardId: 'event.moon_holy_grail.turning_point',
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        vpReward: 2,
        battleModifiers: [],
      },
    ];
    s.round.activePhase = 'battle';
    const next = stepGameLoop(s).nextState;
    expect(next.log).toContainEqual(
      expect.objectContaining({
        type: 'battle_resolved',
        message: 'battlefield:miyama_town',
      }),
    );
    expect(next.players.find((p) => p.id === 'p1')!.vp).toBeGreaterThan(0);
  });
});
