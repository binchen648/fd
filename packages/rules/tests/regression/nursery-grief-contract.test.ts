import { describe, expect, it } from 'vitest';
import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import {
  advanceAbilityPhase,
  initializeActionTurns,
  projectAbilityState,
} from '../../src/ability/interpreter';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

const NURSERY_SERVANT = 'servant.nursery';
const NURSERY_JABBERWOCK = 'servant.nursery.skill.sc-nursery-3';

function createNurserySession() {
  const humans = Array.from({ length: 7 }, (_, i) => `p${i + 1}`);
  const session = createMatchSession({
    seed: 20261221,
    startingMasterIds: referenceSevenMasters,
    startingServantIds: [
      NURSERY_SERVANT,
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
  const nursery = s.players.find((p) => p.servantCardId === NURSERY_SERVANT)!;
  const peer = s.players.find((p) => p.id !== nursery.id)!;
  return { session, s, nursery, peer };
}

describe('servant.nursery Jabberwock Grief contract (Gate B)', () => {
  it('shows Chinese two-step Grief window titles, projects Grief buff on BOTH opponent and Nursery, preserves full printedText, and survives restore', () => {
    const { session, s, nursery, peer } = createNurserySession();
    advanceAbilityPhase(s, 'action');
    s.round.prioritySeat = nursery.seat;
    for (const p of s.players) {
      p.locationId = p.id === nursery.id || p.id === peer.id ? 'shinto' : 'miyama_town';
      p.mana = 20;
    }
    initializeActionTurns(s);

    const jabberwock = s.cards.find((c) => c.ownerPlayerId === nursery.id && c.definitionId === NURSERY_JABBERWOCK)!;
    const basics = s.cards.filter(
      (c) =>
        c.ownerPlayerId === nursery.id &&
        ['hand', 'deck'].includes(c.zone) &&
        s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack',
    );
    expect(basics.length).toBeGreaterThanOrEqual(2);
    const partner = basics[0]!;
    const griefCard = basics[1]!;
    for (const c of [partner, griefCard]) {
      c.zone = 'hand';
      c.visibility = { scope: 'owner_only', ownerPlayerId: nursery.id };
    }
    const griefName = s.abilityRuntime!.pack.cards[griefCard.definitionId]!.name;

    expect(session.dispatchPlayerAction(nursery.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(nursery.id, { type: 'stage_attack_card', cardInstanceId: jabberwock.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(nursery.id, { type: 'stage_attack_card', cardInstanceId: partner.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(nursery.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    // Step 1: Choose Grief basic attack from hand.
    const d1 = s.abilityRuntime!.pendingDecision!;
    expect(d1.target.id).toBe('nursery_grief_basic_attack');
    const win1 = session.projectToClientState(nursery.id).interactionWindows.find((w) => w.id === d1.id);
    expect(win1?.title).toBe('炸脖龙：选择一张手中的基础攻击作为【殇】');
    expect(session.dispatchPlayerAction(nursery.id, { type: 'choose_target', decisionId: d1.id, selectedIds: [griefCard.instanceId] }).ok).toBe(true);

    // Step 2: Choose same-location opponent to shuffle Grief into.
    const d2 = s.abilityRuntime!.pendingDecision!;
    expect(d2.target.id).toBe('nursery_grief_recipient');
    const win2 = session.projectToClientState(nursery.id).interactionWindows.find((w) => w.id === d2.id);
    expect(win2?.title).toBe('炸脖龙：选择一名同地点对手将【殇】洗入其牌库');
    expect(session.dispatchPlayerAction(nursery.id, { type: 'choose_target', decisionId: d2.id, selectedIds: [peer.id] }).ok).toBe(true);

    // Grief card is now in peer's deck and owned by peer.
    const liveGrief = s.cards.find((c) => c.instanceId === griefCard.instanceId)!;
    const liveJabberwock = s.cards.find((c) => c.instanceId === jabberwock.instanceId)!;
    expect(liveGrief.ownerPlayerId).toBe(peer.id);
    expect(liveGrief.controllerPlayerId).toBe(peer.id);
    expect(liveGrief.zone).toBe('deck');
    expect(liveJabberwock.zone).toBe('attack_area');

    // Both peer's and Nursery's Buff bars publicly display exact Grief card name.
    const peerView = projectAbilityState(s, peer.id);
    const peerGriefToken = peerView.players
      .find((p) => p.id === peer.id)
      ?.tokens?.find((t) => t.id === `mark.nursery.grief.recipient.${jabberwock.instanceId}`);
    expect(peerGriefToken?.labelZh).toBe(`殇：${griefName}`);
    expect(peerGriefToken?.tone).toBe('debuff');
    expect(peerGriefToken?.summaryZh).toContain(griefName);

    const nurseryGriefToken = peerView.players
      .find((p) => p.id === nursery.id)
      ?.tokens?.find((t) => t.id === `mark.nursery.grief.source.${jabberwock.instanceId}`);
    expect(nurseryGriefToken?.labelZh).toBe(`殇：${griefName}`);

    // Unrelated third player at another location must NOT get the recipient Grief buff.
    const bystander = s.players.find((p) => p.id !== nursery.id && p.id !== peer.id)!;
    expect(
      peerView.players
        .find((p) => p.id === bystander.id)
        ?.tokens?.some((t) => t.id.startsWith('mark.nursery.grief.')),
    ).toBeFalsy();

    // Save/restore preserves Grief buff on both players.
    const restored = restoreMatchSession(session.serializeSession());
    const restoredView = projectAbilityState(restored.state, peer.id);
    expect(
      restoredView.players
        .find((p) => p.id === peer.id)
        ?.tokens?.find((t) => t.id === `mark.nursery.grief.recipient.${jabberwock.instanceId}`)?.labelZh,
    ).toBe(`殇：${griefName}`);

    // Revealed servantPackage includes the full 2-line printedText (including 【殇】 play requirement).
    s.abilityRuntime!.revealedServants.push(nursery.id);
    const revealedView = projectAbilityState(s, peer.id);
    const jabberwockSkill = revealedView.players
      .find((p) => p.id === nursery.id)
      ?.servantPackage?.skillCards.find((c) => c.id === NURSERY_JABBERWOCK);
    expect(jabberwockSkill?.printedText).toContain('作为【殇】展示后洗入一名与你位于同一地点的对手的牌库中才可打出此牌');
    expect(jabberwockSkill?.printedText).toContain('残留：你的战斗阶段结束时');
  });
});
