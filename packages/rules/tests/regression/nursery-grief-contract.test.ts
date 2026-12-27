import { describe, expect, it } from 'vitest';
import { automationTargetMinimum } from '../../src/ai/staged-play-continuation';
import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import {
  advanceAbilityPhase,
  initializeActionTurns,
  processAbilityEvent,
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
  it('preserves human Grief cancellation while the projected AI completes the confirmed staged play instead of repeating it', () => {
    const { session, s, nursery, peer } = createNurserySession();
    advanceAbilityPhase(s, 'action');
    s.round.prioritySeat = nursery.seat;
    for (const p of s.players) {
      p.locationId = p.id === nursery.id || p.id === peer.id ? 'shinto' : 'miyama_town';
      p.mana = 20;
    }
    initializeActionTurns(s);
    const jabberwock = s.cards.find(c => c.ownerPlayerId === nursery.id && c.definitionId === NURSERY_JABBERWOCK)!;
    const basics = s.cards.filter(c => c.ownerPlayerId === nursery.id && ['hand','deck'].includes(c.zone) &&
      s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack');
    expect(basics.length).toBeGreaterThanOrEqual(2);
    for (const c of basics.slice(0,2)) {
      c.zone = 'hand';
      c.visibility = { scope:'owner_only',ownerPlayerId:nursery.id };
    }
    expect(session.dispatchPlayerAction(nursery.id,{type:'skip_normal_move'}).ok).toBe(true);
    expect(session.dispatchPlayerAction(nursery.id,{type:'stage_attack_card',cardInstanceId:jabberwock.instanceId}).ok).toBe(true);
    expect(session.dispatchPlayerAction(nursery.id,{type:'stage_attack_card',cardInstanceId:basics[0]!.instanceId}).ok).toBe(true);
    expect(session.dispatchPlayerAction(nursery.id,{type:'confirm_staged_attack'}).ok).toBe(true);
    const view = session.projectToClientState(nursery.id).view;
    const offer = view.legalActions.find(a=>a.type==='choose_target')!;
    expect(offer.min).toBe(0);
    expect(automationTargetMinimum(view,offer,nursery.id)).toBe(1);
    expect(automationTargetMinimum({...view,stagedAttacks:[]},offer,nursery.id)).toBe(0);
    expect(session.dispatchPlayerAction(nursery.id,{type:'choose_target',decisionId:offer.decisionId,selectedIds:[]}).ok).toBe(true);
    expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(session.projectToClientState(nursery.id).view.legalActions.some(a=>a.type==='cancel_staged_attack')).toBe(true);
    expect(session.dispatchPlayerAction(nursery.id,{type:'confirm_staged_attack'}).ok).toBe(true);
    const ai = session as unknown as { executeProjectedAiDecision(playerId:string,allowHuman:boolean):{acted:boolean;actionType?:string} };
    expect(ai.executeProjectedAiDecision(nursery.id,true)).toMatchObject({acted:true,actionType:'choose_target'});
    expect(s.abilityRuntime!.pendingDecision?.target.id).toBe('nursery_grief_recipient');
    expect(ai.executeProjectedAiDecision(nursery.id,true)).toMatchObject({acted:true,actionType:'choose_target'});
    expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(s.cards.find(c=>c.instanceId===jabberwock.instanceId)?.zone).toBe('attack_area');
    expect(session.projectToClientState(nursery.id).view.stagedAttacks?.length??0).toBe(0);
  });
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

  it('closes Jabberwock only on matching basic attack (including alias basic.strength.2 <-> card.cardb1) and clears Grief buffs', () => {
    const { session, s, nursery, peer } = createNurserySession();
    advanceAbilityPhase(s, 'action');
    s.round.prioritySeat = nursery.seat;
    for (const p of s.players) {
      p.locationId = p.id === nursery.id || p.id === peer.id ? 'shinto' : 'miyama_town';
      p.mana = 20;
    }
    initializeActionTurns(s);

    const jabberwock = s.cards.find((c) => c.ownerPlayerId === nursery.id && c.definitionId === NURSERY_JABBERWOCK)!;
    const str2 = s.cards.find((c) => c.ownerPlayerId === nursery.id && c.definitionId === 'card.cardb1')!;
    const partner = s.cards.find(
      (c) =>
        c.ownerPlayerId === nursery.id &&
        c.instanceId !== str2.instanceId &&
        ['hand', 'deck'].includes(c.zone) &&
        s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack',
    )!;
    for (const c of [str2, partner]) {
      c.zone = 'hand';
      c.visibility = { scope: 'owner_only', ownerPlayerId: nursery.id };
    }

    expect(session.dispatchPlayerAction(nursery.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(nursery.id, { type: 'stage_attack_card', cardInstanceId: jabberwock.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(nursery.id, { type: 'stage_attack_card', cardInstanceId: partner.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(nursery.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    const d1 = s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(nursery.id, { type: 'choose_target', decisionId: d1.id, selectedIds: [str2.instanceId] }).ok).toBe(true);
    const d2 = s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(nursery.id, { type: 'choose_target', decisionId: d2.id, selectedIds: [peer.id] }).ok).toBe(true);

    // Put a non-matching same-attribute basic (card.cardb2 = 力量攻击3) in peer's attack_area -> must NOT close Jabberwock.
    const peerNonMatchId = 'test-peer-str3';
    s.cards.push({
      instanceId: peerNonMatchId,
      definitionId: 'card.cardb2',
      ownerPlayerId: peer.id,
      controllerPlayerId: peer.id,
      zone: 'attack_area',
      visibility: { scope: 'public' },
    });
    const r = s.abilityRuntime!;
    r.cardState[peerNonMatchId] = { active: true, faceDown: false, playedRound: s.round.roundNumber, playedAtSequence: ++r.sequence };

    const terminalId = `battle-phase:${s.round.roundNumber}:after_battle_ended`;
    const terminalEvent = {
      id: terminalId,
      type: 'after_battle_ended' as const,
      battlePhaseResolutionId: `battle-phase:${s.round.roundNumber}`,
      battleParticipantIds: [nursery.id, peer.id],
      battleOutcomes: [{ battlefieldId: 'shinto', participantPlayerIds: [nursery.id, peer.id], winnerPlayerIds: [nursery.id], loserPlayerIds: [peer.id] }],
    };
    r.pendingBattleTerminalEvent = terminalEvent;
    r.battleTerminalRefundEventId = terminalId;
    processAbilityEvent(s, terminalEvent);

    const jabAfterNonMatch = s.cards.find((c) => c.instanceId === jabberwock.instanceId)!;
    expect(jabAfterNonMatch.zone).toBe('attack_area');
    expect(s.abilityRuntime!.cardState[jabberwock.instanceId]?.active).toBe(true);

    // Now in round 2, peer controls alias 'basic.strength.2' (same as 'card.cardb1' 力量攻击2) -> MUST close Jabberwock and clear Grief buffs!
    advanceAbilityPhase(s, 'round_end');
    advanceAbilityPhase(s, 'round_start', 2);
    const r2 = s.abilityRuntime!;
    const peerAliasMatchId = 'test-peer-str2-alias';
    s.cards.push({
      instanceId: peerAliasMatchId,
      definitionId: 'basic.strength.2',
      ownerPlayerId: peer.id,
      controllerPlayerId: peer.id,
      zone: 'attack_area',
      visibility: { scope: 'public' },
    });
    r2.cardState[peerAliasMatchId] = { active: true, faceDown: false, playedRound: 2, playedAtSequence: ++r2.sequence };

    const terminalId2 = 'battle-phase:2:after_battle_ended';
    const terminalEvent2 = {
      id: terminalId2,
      type: 'after_battle_ended' as const,
      battlePhaseResolutionId: 'battle-phase:2',
      battleParticipantIds: [nursery.id, peer.id],
      battleOutcomes: [{ battlefieldId: 'shinto', participantPlayerIds: [nursery.id, peer.id], winnerPlayerIds: [nursery.id], loserPlayerIds: [peer.id] }],
    };
    r2.pendingBattleTerminalEvent = terminalEvent2;
    r2.battleTerminalRefundEventId = terminalId2;
    processAbilityEvent(s, terminalEvent2);

    const jabAfterMatch = s.cards.find((c) => c.instanceId === jabberwock.instanceId)!;
    expect(jabAfterMatch.zone).toBe('skill');
    expect(s.abilityRuntime!.cardState[jabberwock.instanceId]?.active).toBe(false);

    // Grief buffs on BOTH peer and Nursery must disappear once Jabberwock closes.
    const postCloseView = projectAbilityState(s, peer.id);
    expect(
      postCloseView.players.find((p) => p.id === peer.id)?.tokens?.some((t) => t.id.startsWith('mark.nursery.grief.')),
    ).toBeFalsy();
    expect(
      postCloseView.players.find((p) => p.id === nursery.id)?.tokens?.some((t) => t.id.startsWith('mark.nursery.grief.')),
    ).toBeFalsy();
  });
});
