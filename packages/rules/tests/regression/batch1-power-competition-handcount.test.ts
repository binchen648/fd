import { describe, expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession } from '../../src/match-session';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { projectCurrentPlayerPowerBreakdowns, resolveBattlefield } from '../../src/core/combat-resolver';
import { grantMana } from '../../src/core/rule-overrides';

const seats = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
const servants = Object.entries(pack.rules.decks)
  .filter(([, deck]) => deck.length === 12)
  .slice(0, 7)
  .map(([id]) => id);

function settlePrompts(session: MatchSession): void {
  for (let i = 0; i < 40; i++) {
    const r = session.state.abilityRuntime!;
    const d = r.pendingDecision;
    const w = r.responseWindows[0];
    if (!d && !w) break;
    const res = d
      ? session.dispatchPlayerAction(d.controllerId, {
          type: 'choose_target',
          decisionId: d.id,
          selectedIds: d.candidates.slice(0, d.min),
        })
      : session.dispatchPlayerAction(w.controllerId, {
          type: 'decline_this_window',
          windowId: w.id,
        });
    expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
  }
}

describe('Batch 1 gates: #3 power conservation & labels, #7 solo competition VP, #4 Fujino face-down limit', () => {
  it('#3: power breakdown conserves basePower + sum(modifiers) === effectivePower and uses unambiguous participant-relative labels', () => {
    const masters = [
      'master.kayneth',
      'master.shinji',
      'master.kiritsugu',
      'master.maiya',
      'master.gatou',
      'master.irisviel',
      'master.bazett',
    ];
    const session = new MatchSession({
      seed: 2026122401,
      startingMasterIds: masters,
      startingServantIds: servants,
      humanPlayerIds: seats,
    });
    settlePrompts(session);

    const p1 = session.state.players[0]!;
    const p2 = session.state.players[1]!;
    p1.locationId = 'recon';
    p2.locationId = 'recon';

    const r = session.state.abilityRuntime!;
    const p1Spell = session.state.cards.find(
      c => c.ownerPlayerId === p1.id && c.definitionId.endsWith('.command-spell'),
    )!;
    const p2Skill = session.state.cards.find(
      c => c.ownerPlayerId === p2.id && c.zone === 'skill',
    )!;
    const p1Attack = session.state.cards.find(
      c => c.ownerPlayerId === p1.id && c.zone === 'hand',
    )!;
    p1Attack.zone = 'attack_area';
    p1Attack.visibility = { scope: 'public' };
    r.cardState[p1Attack.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: session.state.round.roundNumber,
    };

    // Activate real Command Spell +2 power, plus self buff +1 and opponent debuff -20 (triggers 0 floor).
    advanceAbilityPhase(session.state, 'action', session.state.round.roundNumber);
    session.state.round.prioritySeat = p1.seat;
    const csAct = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: p1Spell.instanceId,
      abilityId: 'command-spell.power-victory',
    });
    expect(csAct.ok, JSON.stringify(csAct.rejection)).toBe(true);

    const rt = session.state.abilityRuntime!;
    const p1Card = session.state.cards.find(c => c.instanceId === p1Attack.instanceId)!;
    const p2Card = session.state.cards.find(c => c.instanceId === p2Skill.instanceId)!;
    p1Card.zone = 'attack_area';
    p1Card.visibility = { scope: 'public' };
    rt.cardState[p1Card.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: session.state.round.roundNumber,
    };
    p2Card.zone = 'attack_area';
    p2Card.visibility = { scope: 'public' };
    rt.cardState[p2Card.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: session.state.round.roundNumber,
    };

    rt.ongoingEffects.push(
      {
        id: 'test-self-buff',
        sourceCardId: p1Card.instanceId,
        controllerId: p1.id,
        abilityId: 'test.self-buff',
        startRound: session.state.round.roundNumber,
        expiresAtRound: session.state.round.roundNumber + 1,
        publicZones: ['field', 'attack_area'],
        ruleModifiers: [
          {
            sourceCardId: p1Card.instanceId,
            controllerId: p1.id,
            definition: {
              type: 'power_modifier',
              rule: 'battle.totalPower',
              operation: 'add',
              value: 1,
              scope: { subject: 'controller' },
            },
          },
        ],
      },
      {
        id: 'test-other-debuff',
        sourceCardId: p2Card.instanceId,
        controllerId: p2.id,
        abilityId: 'test.other-debuff',
        startRound: session.state.round.roundNumber,
        expiresAtRound: session.state.round.roundNumber + 1,
        publicZones: ['field', 'attack_area'],
        ruleModifiers: [
          {
            sourceCardId: p2Card.instanceId,
            controllerId: p2.id,
            definition: {
              type: 'power_modifier',
              rule: 'battle.totalPower',
              operation: 'add',
              value: -20,
              scope: { subject: 'all_players' },
            },
          },
        ],
      },
    );

    const breakdowns = projectCurrentPlayerPowerBreakdowns(session.state, [p1.id]);
    const bd = breakdowns[p1.id]!;
    expect(bd).toBeDefined();
    expect(bd.modifiers.some(m => m.label === 'total_power.command_spell' && m.value === 2)).toBe(true);
    expect(bd.modifiers.some(m => m.label === 'total_power.self_buff' && m.value === 1)).toBe(true);
    expect(bd.modifiers.some(m => m.label === 'total_power.other_debuff' && m.value === -20)).toBe(true);
    // Never leaks opponent card definitionId/instanceId in label.
    expect(bd.modifiers.every(m => !m.label.includes(p2Skill.definitionId) && !m.label.includes(p2Skill.instanceId))).toBe(true);
    const sumModifiers = bd.modifiers.reduce((sum, m) => sum + m.value, 0);
    expect(bd.totalModifier).toBe(sumModifiers);
    expect(Math.max(0, bd.basePower + sumModifiers)).toBe(bd.effectivePower);
    expect(bd.effectivePower).toBe(0);
  });

  it('Artoria Caster sc-artoriac-3: dynamic X basePower is evaluated before situation +2 instead of overwriting it back to X', () => {
    const masters = [
      'master.kayneth',
      'master.shinji',
      'master.kiritsugu',
      'master.maiya',
      'master.gatou',
      'master.irisviel',
      'master.bazett',
    ];
    const customServants = [
      'servant.artoriac',
      ...servants.filter(id => id !== 'servant.artoriac').slice(0, 6),
    ];
    const session = new MatchSession({
      seed: 2026122404,
      startingMasterIds: masters,
      startingServantIds: customServants,
      humanPlayerIds: seats,
    });
    settlePrompts(session);

    const artoria = session.state.players.find(p => p.servantCardId === 'servant.artoriac')!;
    const pid = artoria.id;
    artoria.locationId = 'shinto';
    session.state.currentSituationCardId = 'situation.perfect_flow';
    session.state.currentSituationModifiers = [
      { sourceId: 'situation.perfect_flow', targetTag: '魔术', value: 2 },
    ];

    const star = session.state.cards.find(
      c => c.ownerPlayerId === pid && c.definitionId === 'servant.artoriac.skill.sc-artoriac-3',
    )!;
    expect(star).toBeDefined();
    star.zone = 'attack_area';
    star.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[star.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: session.state.round.roundNumber,
    };

    // 0 luck in discard + 《完美的流动》 (+2 for 魔术): must be 0 + 2 = 2, NOT overwritten back to 0!
    const view0 = session.getPlayerView(pid);
    const starView0 = view0.cards.find(c => c.instanceId === star.instanceId)!;
    expect(starView0.currentPower).toBe(2);

    // Add 1 luck card to discard: X = 5 + situation (+2) = 7!
    session.state.cards.push({
      instanceId: 'test-artoriac-luck-1',
      definitionId: 'card.luck',
      ownerPlayerId: pid,
      controllerPlayerId: pid,
      zone: 'discard',
      visibility: { scope: 'public' },
    });
    const view1 = session.getPlayerView(pid);
    const starView1 = view1.cards.find(c => c.instanceId === star.instanceId)!;
    expect(starView1.currentPower).toBe(7);

    // Static guard: no card in the pack may overwrite cardFace.basePower via card.currentPower/attack.currentPower set.
    const violations: string[] = [];
    for (const [cardId, card] of Object.entries(pack.rules.cards)) {
      for (const ability of card.abilities ?? []) {
        for (const mod of ability.ruleModifiers ?? []) {
          if (
            mod.operation === 'set' &&
            (mod.rule === 'card.currentPower' || mod.rule === 'attack.currentPower') &&
            JSON.stringify(mod).includes('cardFace.basePower')
          ) {
            violations.push(`${cardId}/${ability.id} uses operation=set on ${mod.rule} with cardFace.basePower`);
          }
        }
      }
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('#7: solo Musashi at Shinto does not receive competitionVpPool or trigger contest win, while solo Don Quixote still reads location_competition_vp', () => {
    const masters = [
      'master.kayneth',
      'master.shinji',
      'master.kiritsugu',
      'master.maiya',
      'master.gatou',
      'master.irisviel',
      'master.bazett',
    ];
    const customServants = [
      'servant.musashi',
      'servant.donquixote',
      ...servants.filter(id => id !== 'servant.musashi' && id !== 'servant.donquixote').slice(0, 5),
    ];
    const session = new MatchSession({
      seed: 2026122402,
      startingMasterIds: masters,
      startingServantIds: customServants,
      humanPlayerIds: seats,
    });
    settlePrompts(session);

    const musashi = session.state.players.find(p => p.servantCardId === 'servant.musashi')!;
    const donquixote = session.state.players.find(p => p.servantCardId === 'servant.donquixote')!;
    for (const p of session.state.players) p.locationId = 'recon';
    musashi.locationId = 'shinto';
    donquixote.locationId = 'miyama_town';

    // Don Quixote S1 (向风车的冲锋): solo at battlefield explicitly reads location_competition_vp.
    const dqS1 = session.state.cards.find(
      c => c.ownerPlayerId === donquixote.id && c.definitionId === 'servant.donquixote.skill.sc-donquixote-1',
    )!;
    session.state.abilityRuntime!.cardState[dqS1.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: session.state.round.roundNumber,
    };
    dqS1.zone = 'attack_area';
    dqS1.visibility = { scope: 'public' };
    advanceAbilityPhase(session.state, 'action', session.state.round.roundNumber);
    session.state.round.prioritySeat = donquixote.seat;
    const dqVpBefore = donquixote.vp;
    const dqAct = session.dispatchPlayerAction(donquixote.id, {
      type: 'activate_ability',
      cardInstanceId: dqS1.instanceId,
      abilityId: 'sc-donquixote-1.charge',
    });
    expect(dqAct.ok, JSON.stringify(dqAct.rejection)).toBe(true);
    const dqAfter = session.state.players.find(p => p.id === donquixote.id)!;
    expect(dqAfter.vp - dqVpBefore).toBe(2);

    // Resolve Shinto with Musashi alone: competitionVpPool must be 0.
    session.state.round.activePhase = 'battle';
    const res = resolveBattlefield(session.state, {
      battlefieldId: 'shinto',
      revealHiddenEvents: true,
    });
    const shintoResult = res.nextState.battleResults.find(b => b.battlefieldId === 'shinto')!;
    expect(shintoResult).toBeDefined();
    expect(shintoResult.competitionVpPool).toBe(0);
    expect(shintoResult.vpAdjustments?.some(a => a.source === 'competition_vp')).not.toBe(true);
  });

  it('#4: Fujino cannot stage 5 face-down cards in one round and cannot play all-face-down on a battlefield', () => {
    const masters = [
      'master.fujino',
      'master.kayneth',
      'master.shinji',
      'master.kiritsugu',
      'master.maiya',
      'master.gatou',
      'master.irisviel',
    ];
    const session = new MatchSession({
      seed: 2026122403,
      startingMasterIds: masters,
      startingServantIds: servants,
      humanPlayerIds: seats,
    });
    settlePrompts(session);

    const fujino = session.state.players.find(p => p.masterCardId === 'master.fujino')!;
    const pid = fujino.id;
    fujino.locationId = 'shinto';
    grantMana(session.state, pid, 12, { source: 'generic' });

    // Move 5 attack cards from deck into Fujino's hand.
    const extraHand = session.state.cards
      .filter(c => c.ownerPlayerId === pid && c.zone === 'deck')
      .slice(0, 5);
    for (const c of extraHand) c.zone = 'hand';

    advanceAbilityPhase(session.state, 'action', session.state.round.roundNumber);
    session.state.round.prioritySeat = fujino.seat;
    session.state.modeState = {
      ...session.state.modeState,
      cardPlayForbids: [],
      closedLocations: [],
      actionTurns: {
        version: 1,
        round: session.state.round.roundNumber,
        byPlayer: { [pid]: { movement: 'skipped', regularPlay: 'pending' } },
      },
    };

    const handCards = session.state.cards.filter(c => c.controllerPlayerId === pid && c.zone === 'hand');
    expect(handCards.length).toBeGreaterThanOrEqual(5);

    // Staging 1st face-down card on a battlefield cannot be confirmed alone without a face-up card.
    const first = session.dispatchPlayerAction(pid, {
      type: 'stage_attack_card',
      cardInstanceId: handCards[0]!.instanceId,
      faceDown: true,
    });
    expect(first.ok, JSON.stringify(first.rejection)).toBe(true);
    expect(first.view.legalActions.some(a => a.type === 'confirm_staged_attack')).toBe(false);

    // Staging a 2nd face-down card is blocked on battlefield (regularAttackPlan requires at least 1 face-up).
    const secondDark = session.dispatchPlayerAction(pid, {
      type: 'stage_attack_card',
      cardInstanceId: handCards[1]!.instanceId,
      faceDown: true,
    });
    expect(secondDark.ok).toBe(false);

    // Even with a 1st face-up + 2nd face-down, staging a 3rd/4th/5th face-down card is rejected by attack_play_limit_reached.
    const secondFaceUp = session.dispatchPlayerAction(pid, {
      type: 'stage_attack_card',
      cardInstanceId: handCards[1]!.instanceId,
    });
    expect(secondFaceUp.ok, JSON.stringify(secondFaceUp.rejection)).toBe(true);
    const thirdDark = session.dispatchPlayerAction(pid, {
      type: 'stage_attack_card',
      cardInstanceId: handCards[2]!.instanceId,
      faceDown: true,
    });
    expect(thirdDark.ok).toBe(false);
    expect(thirdDark.rejection?.code).toBe('attack_play_limit_reached');
  });
});
