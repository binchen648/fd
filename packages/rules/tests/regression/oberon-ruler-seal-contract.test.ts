import { describe, expect, it } from 'vitest';
import { finishOpening, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import {
  advanceAbilityPhase,
  initializeActionTurns,
} from '../../src/ability/interpreter';
import { createMatchSession } from '../../src/match-session';

const OBERON = 'servant.oberon';
const OBERON_NP = 'servant.oberon.skill.sc-oberon-1';
const OBERON_RULER = 'servant.oberon.skill.sc-oberon-3';

function createOberonSession() {
  const humans = Array.from({ length: 7 }, (_, i) => `p${i + 1}`);
  const session = createMatchSession({
    seed: 20261223,
    startingMasterIds: referenceSevenMasters,
    startingServantIds: [
      OBERON,
      'servant.orion',
      'servant.hassanser',
      'servant.leonidas',
      'servant.scathach',
      'servant.nobunaga',
      'servant.edison',
    ],
    humanPlayerIds: humans,
  });
  afterKiritsuguSetup(session);
  for (let i = 0; i < 12 && session.state.round.activePhase === 'round_start'; i++) {
    const w = session.state.abilityRuntime!.responseWindows[0];
    if (!w) break;
    expect(session.dispatchPlayerAction(w.controllerId, { type: 'decline_this_window', windowId: w.id }).ok).toBe(true);
  }
  const s = session.state;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  const oberon = s.players.find((p) => p.servantCardId === OBERON)!;
  const targets = s.players.filter((p) => p.id !== oberon.id).slice(0, 2);
  return { session, s, oberon, targets };
}

describe('servant.oberon sc-oberon-1 reveal & Ruler Seal option 1 override (Gate B)', () => {
  it('reveals Oberon when playing sc-oberon-1, switches Ruler Seal option 1 label to Avenger, and adds card.x-avenger to Oberon attack area', () => {
    const { session, s, oberon, targets } = createOberonSession();
    advanceAbilityPhase(s, 'action');
    s.round.prioritySeat = oberon.seat;
    for (const p of s.players) {
      p.locationId = p.id === oberon.id ? 'shinto' : 'miyama_town';
      p.mana = 20;
    }
    initializeActionTurns(s);

    const np = s.cards.find((c) => c.ownerPlayerId === oberon.id && c.definitionId === OBERON_NP)!;
    const rulerSkill = s.cards.find((c) => c.ownerPlayerId === oberon.id && c.definitionId === OBERON_RULER)!;

    // Play both sc-oberon-1 (【真名解放】) and sc-oberon-3 (裁决者).
    expect(session.dispatchPlayerAction(oberon.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(oberon.id, { type: 'stage_attack_card', cardInstanceId: np.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(oberon.id, { type: 'stage_attack_card', cardInstanceId: rulerSkill.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(oberon.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    // Playing sc-oberon-1 must trigger True Name Reveal.
    expect(s.abilityRuntime!.revealedServants).toContain(oberon.id);

    // Grant Ruler Seal bindings to 2 opponents.
    const grantRes = session.dispatchPlayerAction(oberon.id, {
      type: 'activate_ability',
      cardInstanceId: rulerSkill.instanceId,
      abilityId: 'sc-oberon-3.ruler-binding',
    });
    expect(grantRes.ok, JSON.stringify(grantRes.rejection)).toBe(true);
    const bindDecision = s.abilityRuntime!.pendingDecision!;
    expect(
      session.dispatchPlayerAction(oberon.id, {
        type: 'choose_target',
        decisionId: bindDecision.id,
        selectedIds: targets.map((t) => t.id),
      }).ok,
    ).toBe(true);

    // Open direct Ruler Seal use window on the first bound opponent.
    const binding = s.abilityRuntime!.rulerSealBindings.find(
      (b) => b.issuerPlayerId === oberon.id && b.boundPlayerId === targets[0]!.id && !b.spent,
    )!;
    expect(binding).toBeDefined();
    const useRes = session.dispatchPlayerAction(oberon.id, {
      type: 'use_ruler_seal_binding',
      bindingId: binding.id,
    });
    expect(useRes.ok, JSON.stringify(useRes.rejection)).toBe(true);

    // Option 1 label must reflect Oberon's override (NOT hardcoded move), and Option 3 reflects no VP reward.
    const clientState = session.projectToClientState(oberon.id);
    const win = clientState.interactionWindows.find((w) => w.id === s.abilityRuntime!.pendingDecision!.id)!;
    expect(win.candidates?.find((c) => c.id === 'move')?.label).toBe('将一张游戏外的【复仇者】加入攻击');
    expect(win.candidates?.find((c) => c.id === 'free_play_reward')?.label).toContain('无法通过裁决者令咒获得战果');

    // Choose option 1 ('move') -> adds card.x-avenger to Oberon's OWN attack_area (not the bound player's).
    const pickRes = session.dispatchPlayerAction(oberon.id, {
      type: 'choose_target',
      decisionId: win.id,
      selectedIds: ['move'],
    });
    expect(pickRes.ok, JSON.stringify(pickRes.rejection)).toBe(true);

    const avenger = s.cards.find((c) => c.definitionId === 'card.x-avenger' && c.zone === 'attack_area');
    expect(avenger).toBeDefined();
    expect(avenger!.ownerPlayerId).toBe(oberon.id);
    expect(avenger!.controllerPlayerId).toBe(oberon.id);
  });

  it('requires clicking avenger.other-attacks-power-plus-1 in battle phase before granting +1 power to other attacks', async () => {
    const { calculateCardPower } = await import('../../src/ability/interpreter');
    const session = createMatchSession({
      seed: 20261221,
      preserveRosterOrder: true,
      humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
      startingMasterIds: [
        'master.kiritsugu', 'master.kayneth', 'master.shinji', 'master.waver',
        'master.maiya', 'master.irisviel', 'master.olga-marie',
      ],
      startingServantIds: [
        'servant.oberon', 'servant.boudica', 'servant.diarmuid', 'servant.anastasia',
        'servant.angra', 'servant.enkidu', 'servant.gil',
      ],
    });
    finishOpening(session);
    const s = session.state;
    const p1 = s.players[0]!;
    const round = s.round.roundNumber;
    p1.locationId = 'miyama_town';
    s.round.activePhase = 'action';
    s.round.prioritySeat = p1.seat;

    const avenger = {
      instanceId: 'test-avenger-' + p1.id,
      definitionId: 'card.x-avenger',
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      zone: 'attack_area' as const,
      visibility: { scope: 'public' as const },
    };
    const otherAttack = {
      instanceId: 'test-other-attack-' + p1.id,
      definitionId: 'basic.strength.1',
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      zone: 'attack_area' as const,
      visibility: { scope: 'public' as const },
    };
    s.cards.push(otherAttack);
    s.abilityRuntime!.cardState[otherAttack.instanceId] = { active: true, faceDown: false, playedRound: round };
    s.round.activePhase = 'battle';
    const baselinePower = calculateCardPower(s, otherAttack.instanceId).value;
    s.round.activePhase = 'action';

    s.cards.push(avenger);
    s.abilityRuntime!.cardState[avenger.instanceId] = { active: true, faceDown: false, playedRound: round };

    // Not offered in action phase
    expect(
      session.projectToClientState(p1.id).view.legalActions.some(
        (a) => a.type === 'activate_ability' && a.abilityId === 'avenger.other-attacks-power-plus-1',
      ),
    ).toBe(false);

    // Advance to battle phase: before activating, otherAttack has baseline power only (no +1 yet)
    s.round.activePhase = 'battle';
    const powerBefore = calculateCardPower(s, otherAttack.instanceId).value;
    expect(powerBefore).toBe(baselinePower);

    const legalBattle = session.projectToClientState(p1.id).view.legalActions;
    expect(
      legalBattle.some(
        (a) =>
          a.type === 'activate_ability' &&
          a.cardInstanceId === avenger.instanceId &&
          a.abilityId === 'avenger.other-attacks-power-plus-1',
      ),
    ).toBe(true);

    const actRes = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: avenger.instanceId,
      abilityId: 'avenger.other-attacks-power-plus-1',
    });
    expect(actRes.ok, JSON.stringify(actRes.rejection)).toBe(true);

    expect(calculateCardPower(s, otherAttack.instanceId).value).toBe(powerBefore + 1);
    expect(calculateCardPower(s, avenger.instanceId).value).toBe(0);

    // Once per round limit enforced
    const secondRes = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: avenger.instanceId,
      abilityId: 'avenger.other-attacks-power-plus-1',
    });
    expect(secondRes.ok).toBe(false);
  });

  it('moves card.x-avenger to discard (never skill zone) when closed via silent-hellfire-residual or round-end cleanup after close', async () => {
    const { advanceAbilityPhase } = await import('../../src/ability/interpreter');
    const session = createMatchSession({
      seed: 20261231,
      preserveRosterOrder: true,
      humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
      startingMasterIds: [
        'master.kiritsugu', 'master.kayneth', 'master.shinji', 'master.waver',
        'master.maiya', 'master.irisviel', 'master.olga-marie',
      ],
      startingServantIds: [
        'servant.oberon', 'servant.boudica', 'servant.diarmuid', 'servant.anastasia',
        'servant.angra', 'servant.enkidu', 'servant.gil',
      ],
    });
    finishOpening(session);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    const round = s.round.roundNumber;
    for (const pl of s.players) pl.locationId = pl.id === p1.id || pl.id === p2.id ? 'miyama_town' : 'recon';

    // 1) Real battle win triggers avenger.silent-hellfire-residual (close_source_card) -> MUST move to discard, never skill
    const avengerWin = {
      instanceId: 'test-avenger-win-' + p1.id,
      definitionId: 'card.x-avenger',
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      zone: 'attack_area' as const,
      visibility: { scope: 'public' as const },
    };
    const p1Strong = {
      instanceId: 'test-p1-strong',
      definitionId: 'basic.strength.5',
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      zone: 'attack_area' as const,
      visibility: { scope: 'public' as const },
    };
    const p2Weak = {
      instanceId: 'test-p2-weak',
      definitionId: 'basic.strength.1',
      ownerPlayerId: p2.id,
      controllerPlayerId: p2.id,
      zone: 'attack_area' as const,
      visibility: { scope: 'public' as const },
    };
    s.cards.push(avengerWin, p1Strong, p2Weak);
    s.abilityRuntime!.cardState[avengerWin.instanceId] = { active: true, faceDown: false, playedRound: round };
    s.abilityRuntime!.cardState[p1Strong.instanceId] = { active: true, faceDown: false, playedRound: round };
    s.abilityRuntime!.cardState[p2Weak.instanceId] = { active: true, faceDown: false, playedRound: round };
    advanceAbilityPhase(s, 'battle', round);
    s.round.prioritySeat = p1.seat;
    for (let i = 0; i < 12 && session.state.round.activePhase === 'battle'; i += 1) {
      const prio = session.state.players.find(pl => pl.seat === session.state.round.prioritySeat);
      if (!prio || !session.passPriority(prio.id).ok) break;
    }
    expect(session.state.cards.find(c => c.instanceId === avengerWin.instanceId)?.zone).toBe('discard');
    expect(session.state.abilityRuntime!.cardState[avengerWin.instanceId]?.active).toBe(false);

    // 2) An inactive/closed card.x-avenger still in attack_area MUST move to discard at round end,
    //    while an active residual card.x-avenger stays in attack_area across rounds.
    const avengerClosed = {
      instanceId: 'test-avenger-closed-' + p1.id,
      definitionId: 'card.x-avenger',
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      zone: 'attack_area' as const,
      visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id },
    };
    const avengerActive = {
      instanceId: 'test-avenger-active-' + p1.id,
      definitionId: 'card.x-avenger',
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      zone: 'attack_area' as const,
      visibility: { scope: 'public' as const },
    };
    session.state.cards.push(avengerClosed, avengerActive);
    session.state.abilityRuntime!.cardState[avengerClosed.instanceId] = { active: false, faceDown: true, playedRound: session.state.round.roundNumber };
    session.state.abilityRuntime!.cardState[avengerActive.instanceId] = { active: true, faceDown: false, playedRound: session.state.round.roundNumber };
    (session as unknown as { discardRoundAttackAreaCards(): void }).discardRoundAttackAreaCards();
    expect(avengerClosed.zone).toBe('discard');
    expect(avengerActive.zone).toBe('attack_area');
  });
});
