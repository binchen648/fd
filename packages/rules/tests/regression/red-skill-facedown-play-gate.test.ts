import { describe, expect, it } from 'vitest';
import { initializeActionTurns } from '../../src/ability/interpreter';
import { createPostOpeningSession, dispatch, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

describe('Red-back skill face-down play gate (isRedSkillCard)', () => {
  it.each([
    {
      label: 'master ascension attack (master.taiga.skill.ascension)',
      masterId: 'master.taiga',
      cardId: 'master.taiga.skill.ascension',
    },
    {
      label: 'master ascension attack (master.darnic.skill.ascension)',
      masterId: 'master.darnic',
      cardId: 'master.darnic.skill.ascension',
    },
    {
      label: 'master ascension attack (master.caren.skill.ascension)',
      masterId: 'master.caren',
      cardId: 'master.caren.skill.ascension',
    },
    {
      label: 'master added skill attack (master.caules.skill.s3)',
      masterId: 'master.caules',
      cardId: 'master.caules.skill.s3',
    },
    {
      label: 'master added skill attack (master.maiya.deck.support-shot)',
      masterId: 'master.maiya',
      cardId: 'master.maiya.deck.support-shot',
    },
    {
      label: 'master New Chaldea skill attack (master.sion.skill.new-chaldea.battle-continuation)',
      masterId: 'master.sion',
      cardId: 'master.sion.skill.new-chaldea.battle-continuation',
    },
  ])('rejects face-down staging and legal projection for $label', ({ masterId, cardId }) => {
    const m = createPostOpeningSession({
      seed: 20261225,
      humanPlayerIds: humans,
      preserveRosterOrder: true,
      startingMasterIds: [masterId, ...referenceSevenMasters.filter((id) => id !== masterId)].slice(0, 7),
      startingServantIds: [...referenceSevenServants].slice(0, 7),
    });
    const s = m.state;
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [] });
    Object.assign(s.round, { activePhase: 'action', prioritySeat: 1, startingSeat: 1 });
    for (const p of s.players) {
      p.locationId = 'shinto';
      p.mana = 12;
    }
    initializeActionTurns(s);
    dispatch(m, 'p1', { type: 'skip_normal_move' });

    let instance = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === cardId);
    if (!instance) {
      instance = {
        instanceId: `test-${cardId}`,
        definitionId: cardId,
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'skill',
        visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
      };
      s.cards.push(instance);
    } else {
      instance.zone = 'skill';
      instance.controllerPlayerId = 'p1';
      instance.visibility = { scope: 'owner_only', ownerPlayerId: 'p1' };
    }
    s.abilityRuntime!.cardState[instance.instanceId] = { active: false, faceDown: false, playedRound: 1 };

    const legalFaceDown = m.getPlayerView('p1').legalActions.some(
      (a) => a.type === 'stage_attack_card' && a.cardInstanceId === instance!.instanceId && a.faceDown === true,
    );
    expect(legalFaceDown).toBe(false);

    const directAttempt = m.dispatchPlayerAction('p1', {
      type: 'stage_attack_card',
      cardInstanceId: instance.instanceId,
      faceDown: true,
    });
    expect(directAttempt.ok).toBe(false);
    expect(instance.zone).toBe('skill');
  });
});
