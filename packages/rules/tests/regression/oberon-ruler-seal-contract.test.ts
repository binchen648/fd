import { describe, expect, it } from 'vitest';
import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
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
});
