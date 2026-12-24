import { describe, expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession } from '../../src/match-session';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { grantMana, spendMana } from '../../src/core/rule-overrides';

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

function finalizeCurrentRoundEnd(session: MatchSession): void {
  session.state.round.activePhase = 'cleanup';
  session.runUntilHumanInputOrRoundEnd();
  settlePrompts(session);
}

describe('master_skill attack classification & Beast/Amakusa round-end cleanup', () => {
  it('static guard: every admitted playable master_skill with printed cost & basePower must classify as attack_area', () => {
    const violations: string[] = [];
    for (const [cardId, card] of Object.entries(pack.rules.cards)) {
      if (card.cardType !== 'master_skill') continue;
      if ((card.playTiming as { mode?: string } | undefined)?.mode === 'ability_only') continue;
      const face = card.cardFace as { cost?: unknown; basePower?: unknown } | undefined;
      const hasPrintedAttackFace =
        typeof face?.cost === 'number' && typeof face?.basePower === 'number';
      if (!hasPrintedAttackFace) continue;

      if (card.playKind !== 'attack' || card.destinationZone !== 'attack_area') {
        violations.push(
          `${cardId} classified as {playKind:${card.playKind}, destinationZone:${card.destinationZone}} — ` +
            'master_skill with printed attack face must declare playTiming.role = "regular_attack" so it enters attack_area and consumes regular attack quota instead of landing in field with unlimited plays.',
        );
      }
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('Sion Ascension (new-chaldea) skills enter attack_area, consume regular attack quota, and berserker stays playable below 8 mana', () => {
    const masters = [
      'master.sion',
      'master.kayneth',
      'master.shinji',
      'master.kiritsugu',
      'master.maiya',
      'master.gatou',
      'master.irisviel',
    ];
    const session = new MatchSession({
      seed: 20261224,
      startingMasterIds: masters,
      startingServantIds: servants,
      humanPlayerIds: seats,
    });
    settlePrompts(session);

    const sion = session.state.players.find(p => p.masterCardId === 'master.sion')!;
    const pid = sion.id;
    const newChaldeaIds = [
      'master.sion.skill.new-chaldea.battle-continuation',
      'master.sion.skill.new-chaldea.independent-action',
      'master.sion.skill.new-chaldea.riding',
      'master.sion.skill.new-chaldea.concealment',
      'master.sion.skill.new-chaldea.berserker',
      'master.sion.skill.new-chaldea.magic-resistance-saber',
    ];

    for (const defId of newChaldeaIds) {
      const compiled = pack.rules.cards[defId as keyof typeof pack.rules.cards];
      expect(compiled.playKind, defId).toBe('attack');
      expect(compiled.destinationZone, defId).toBe('attack_area');
      session.state.cards.push({
        instanceId: `test-${defId}`,
        definitionId: defId,
        ownerPlayerId: pid,
        controllerPlayerId: pid,
        zone: 'skill',
        visibility: { scope: 'owner_only', visibleTo: [pid] },
      });
    }

    // Set mana to 5 (< 8) to verify 狂战士 (cost 1, ignores <8 mana skill-zone gate) is playable
    // while other 8-mana skills remain gated, and playing 狂战士 consumes regular attack quota.
    spendMana(session.state, pid, sion.mana);
    grantMana(session.state, pid, 5, { source: 'generic' });
    sion.locationId = 'recon';
    advanceAbilityPhase(session.state, 'action', session.state.round.roundNumber);
    session.state.round.prioritySeat = sion.seat;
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

    const berserkerId = 'test-master.sion.skill.new-chaldea.berserker';
    const viewBefore = session.getPlayerView(pid);
    expect(
      viewBefore.legalActions.some(
        a => a.type === 'stage_attack_card' && a.cardInstanceId === berserkerId && !a.faceDown,
      ),
    ).toBe(true);
    expect(
      viewBefore.legalActions.some(
        a => a.type === 'play_card' && a.cardInstanceId === berserkerId,
      ),
    ).toBe(false);

    const stage = session.dispatchPlayerAction(pid, {
      type: 'stage_attack_card',
      cardInstanceId: berserkerId,
    });
    expect(stage.ok, JSON.stringify(stage.rejection)).toBe(true);
    if (!stage.view.legalActions.some(a => a.type === 'confirm_staged_attack')) {
      const filler = stage.view.legalActions.find(
        a => a.type === 'stage_attack_card' && a.faceDown === true,
      );
      expect(filler, JSON.stringify(stage.view.legalActions)).toBeDefined();
      const stage2 = session.dispatchPlayerAction(pid, filler!);
      expect(stage2.ok, JSON.stringify(stage2.rejection)).toBe(true);
    }
    const confirm = session.dispatchPlayerAction(pid, { type: 'confirm_staged_attack' });
    expect(confirm.ok, JSON.stringify(confirm.rejection)).toBe(true);

    const berserkerCard = session.state.cards.find(c => c.instanceId === berserkerId)!;
    expect(berserkerCard.zone).toBe('attack_area');

    // Raise mana to 12 and confirm Sion CANNOT play another new-chaldea skill in the same round.
    grantMana(session.state, pid, 12, { source: 'generic' });
    const viewAfter = session.getPlayerView(pid);
    for (const defId of newChaldeaIds) {
      expect(
        viewAfter.legalActions.some(
          a =>
            (a.type === 'play_card' || a.type === 'stage_attack_card') &&
            a.cardInstanceId === `test-${defId}`,
        ),
        `${defId} must not remain playable after regular attack quota is consumed`,
      ).toBe(false);
    }
  });

  it('Nero Chaos s4 (监视/无惧) & s16 (999之兽/绝望) return to definition_side_discard at round end while active Emperor (s11) stays until retired', () => {
    const masters = [
      'master.chaos',
      'master.kayneth',
      'master.shinji',
      'master.kiritsugu',
      'master.maiya',
      'master.gatou',
      'master.irisviel',
    ];
    const session = new MatchSession({
      seed: 20261225,
      startingMasterIds: masters,
      startingServantIds: servants,
      humanPlayerIds: seats,
    });
    settlePrompts(session);

    const chaos = session.state.players.find(p => p.masterCardId === 'master.chaos')!;
    const pid = chaos.id;
    const own = (defId: string) =>
      session.state.cards.find(c => c.ownerPlayerId === pid && c.definitionId === defId)!;

    // Ensure s11 (皇兽) and a payment Beast (s2) are in Beast side hand so chaos.s1.play-beast can play s11 genuinely.
    const s11 = own('master.chaos.skill.s11');
    const s2Pay = own('master.chaos.skill.s2');
    s11.zone = 'definition_side_hand';
    s2Pay.zone = 'definition_side_hand';
    grantMana(session.state, pid, 12, { source: 'generic' });
    advanceAbilityPhase(session.state, 'advance', session.state.round.roundNumber);
    session.state.round.prioritySeat = chaos.seat;
    const playEmperor = session.dispatchPlayerAction(pid, {
      type: 'activate_ability',
      cardInstanceId: own('master.chaos.skill.s1').instanceId,
      abilityId: 'chaos.s1.play-beast',
    });
    expect(playEmperor.ok, JSON.stringify(playEmperor.rejection)).toBe(true);
    let decision = session.state.abilityRuntime!.pendingDecision!;
    expect(decision, 'beast play selection decision').toBeDefined();
    expect(
      session.dispatchPlayerAction(pid, {
        type: 'choose_target',
        decisionId: decision.id,
        selectedIds: [s11.instanceId],
      }).ok,
    ).toBe(true);
    decision = session.state.abilityRuntime!.pendingDecision!;
    expect(decision, 'emperor payment decision').toBeDefined();
    expect(
      session.dispatchPlayerAction(pid, {
        type: 'choose_target',
        decisionId: decision.id,
        selectedIds: [s2Pay.instanceId],
      }).ok,
    ).toBe(true);
    expect(own('master.chaos.skill.s11').zone).toBe('attack_area');

    // Place s4 (监视/无惧) and s16 (999之兽/绝望) into attack_area as active Beasts.
    const s4 = own('master.chaos.skill.s4');
    const s16 = own('master.chaos.skill.s16');
    for (const c of [s4, s16]) {
      c.zone = 'attack_area';
      c.visibility = { scope: 'public' };
      session.state.abilityRuntime!.cardState[c.instanceId] = {
        active: true,
        faceDown: false,
        playedRound: session.state.round.roundNumber,
      };
    }

    // Residual projection before round end: s4 & s16 must NOT be marked residual, active Emperor s11 MUST be residual.
    const viewBefore = session.getPlayerView(pid);
    expect(viewBefore.cards.find(c => c.instanceId === s4.instanceId)?.residual).toBeUndefined();
    expect(viewBefore.cards.find(c => c.instanceId === s16.instanceId)?.residual).toBeUndefined();
    expect(viewBefore.cards.find(c => c.instanceId === s11.instanceId)?.residual?.isResidual).toBe(true);

    finalizeCurrentRoundEnd(session);

    // s4 and s16 must return to Beast discard (definition_side_discard); active Emperor s11 stays in attack_area.
    expect(own('master.chaos.skill.s4').zone).toBe('definition_side_discard');
    expect(session.state.abilityRuntime!.cardState[s4.instanceId]?.active).toBe(false);
    expect(own('master.chaos.skill.s16').zone).toBe('definition_side_discard');
    expect(session.state.abilityRuntime!.cardState[s16.instanceId]?.active).toBe(false);
    expect(own('master.chaos.skill.s11').zone).toBe('attack_area');
    expect(session.state.abilityRuntime!.cardState[s11.instanceId]?.active).toBe(true);

    // Once Emperor's seal is retired (removed), s11 must also NOT project residual and must return to definition_side_discard at round end.
    const seal = session.state.cards.find(
      c => c.ownerPlayerId === pid && c.generatedBy === s11.instanceId,
    );
    expect(seal).toBeDefined();
    seal!.zone = 'removed_from_game';
    const viewRetired = session.getPlayerView(pid);
    expect(viewRetired.cards.find(c => c.instanceId === s11.instanceId)?.residual).toBeUndefined();

    finalizeCurrentRoundEnd(session);
    expect(own('master.chaos.skill.s11').zone).toBe('definition_side_discard');
    expect(session.state.abilityRuntime!.cardState[s11.instanceId]?.active).toBe(false);
  });

  it('Amakusa S2 (sc-amakusa-2, 双腕·零次集束) does not project residualMeta and is removed at round end', () => {
    const masters = [
      'master.kayneth',
      'master.shinji',
      'master.kiritsugu',
      'master.maiya',
      'master.gatou',
      'master.irisviel',
      'master.bazett',
    ];
    const amakusaServants = [
      'servant.amakusa',
      ...servants.filter(id => id !== 'servant.amakusa').slice(0, 6),
    ];
    const session = new MatchSession({
      seed: 20261226,
      startingMasterIds: masters,
      startingServantIds: amakusaServants,
      humanPlayerIds: seats,
    });
    settlePrompts(session);

    const amakusa = session.state.players.find(p => p.servantCardId === 'servant.amakusa')!;
    const pid = amakusa.id;
    const s2 = session.state.cards.find(
      c => c.ownerPlayerId === pid && c.definitionId === 'servant.amakusa.skill.sc-amakusa-2',
    )!;
    expect(s2).toBeDefined();

    s2.zone = 'attack_area';
    s2.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[s2.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: session.state.round.roundNumber,
      removeAtRoundEnd: true,
    };

    const viewBefore = session.getPlayerView(pid);
    expect(viewBefore.cards.find(c => c.instanceId === s2.instanceId)?.residual).toBeUndefined();

    finalizeCurrentRoundEnd(session);

    expect(s2.zone).toBe('removed_from_game');
    expect(session.state.abilityRuntime!.cardState[s2.instanceId]?.active).toBe(false);
  });
});
