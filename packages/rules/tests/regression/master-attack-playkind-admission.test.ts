import { expect, it } from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { createMatchSession } from '../../src/match-session';
import { finishOpening, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const TARGET_CARDS = [
  ['master.caules.skill.s3', 'master.caules', 6],
  ['master.darnic.skill.ascension', 'master.darnic', 9],
  ['master.caren.skill.ascension', 'master.caren', 7],
  ['master.celenike.skill.ascension', 'master.celenike', 9],
  ['master.taiga.skill.ascension', 'master.taiga', 8],
  ['master.alice.skill.ascension', 'master.alice', 1],
  ['master.sion.skill.new-chaldea.battle-continuation', 'master.sion', 5],
  ['master.sion.skill.new-chaldea.independent-action', 'master.sion', 6],
  ['master.sion.skill.new-chaldea.riding', 'master.sion', 0],
  ['master.sion.skill.new-chaldea.concealment', 'master.sion', 4],
  ['master.sion.skill.new-chaldea.berserker', 'master.sion', 9],
  ['master.sion.skill.new-chaldea.magic-resistance-saber', 'master.sion', 3],
] as const;

it.each(TARGET_CARDS)(
  '%s plays from production pack via stage_attack_card + confirm_staged_attack into attack_area',
  (definitionId, masterId, expectedPower) => {
    const compiled = (library.rules.cards as Record<string, { playKind?: string; destinationZone?: string }>)[definitionId];
    expect(compiled).toMatchObject({ playKind: 'attack', destinationZone: 'attack_area' });

    const masters = [masterId, ...referenceSevenMasters.filter((id) => id !== masterId).slice(0, 6)];
    const session = createMatchSession({
      seed: 20261223,
      preserveRosterOrder: true,
      humanPlayerIds: humans,
      startingMasterIds: masters,
      startingServantIds: referenceSevenServants,
    });
    finishOpening(session);

    const state = session.state;
    const actor = state.players.find((p) => p.masterCardId === masterId)!;
    actor.mana = 20;
    actor.locationId = 'shinto';
    state.round.roundNumber = 2;
    state.round.activePhase = 'action';
    state.round.prioritySeat = actor.seat;
    state.currentSituationModifiers = [];
    state.eventPlacements = [];
    initializeActionTurns(state);
    expect(session.dispatchPlayerAction(actor.id, { type: 'skip_normal_move' }).ok).toBe(true);

    let skill = state.cards.find((c) => c.ownerPlayerId === actor.id && c.definitionId === definitionId);
    if (!skill) {
      skill = {
        instanceId: `${actor.id}-${definitionId}`,
        definitionId,
        ownerPlayerId: actor.id,
        controllerPlayerId: actor.id,
        zone: 'skill',
        visibility: { scope: 'owner_only', ownerPlayerId: actor.id },
      };
      state.cards.push(skill);
    } else {
      skill.zone = 'skill';
    }
    state.abilityRuntime!.cardState[skill.instanceId] = { active: false, faceDown: false, playedRound: 0 };

    const handBasic = state.cards.find(
      (c) => c.controllerPlayerId === actor.id && c.zone === 'hand' && library.rules.cards[c.definitionId as keyof typeof library.rules.cards]?.cardType === 'basic_attack',
    )!;
    expect(handBasic).toBeDefined();

    const attacksBefore = state.abilityRuntime!.playCounters.attacksDeclaredByPlayer[actor.id] ?? 0;
    const stageSkill = session.dispatchPlayerAction(actor.id, {
      type: 'stage_attack_card',
      cardInstanceId: skill.instanceId,
      faceDown: false,
    });
    expect(stageSkill.ok, JSON.stringify(stageSkill.rejection)).toBe(true);

    const stageHand = session.dispatchPlayerAction(actor.id, {
      type: 'stage_attack_card',
      cardInstanceId: handBasic.instanceId,
      faceDown: false,
    });
    expect(stageHand.ok, JSON.stringify(stageHand.rejection)).toBe(true);

    const confirm = session.dispatchPlayerAction(actor.id, { type: 'confirm_staged_attack' });
    expect(confirm.ok, JSON.stringify(confirm.rejection)).toBe(true);

    const played = state.cards.find((c) => c.instanceId === skill!.instanceId)!;
    expect(played.zone).toBe('attack_area');
    expect(state.abilityRuntime!.cardState[played.instanceId]?.active).toBe(true);
    expect(state.abilityRuntime!.playCounters.attacksDeclaredByPlayer[actor.id]).toBe(attacksBefore + 2);
    expect(session.getClientProjection(actor.id).view.cards.find((c) => c.instanceId === played.instanceId)?.currentPower).toBe(expectedPower);
  },
);
