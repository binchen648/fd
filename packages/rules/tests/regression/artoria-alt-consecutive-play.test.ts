import { describe, expect, it } from 'vitest';
import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import {
  advanceAbilityPhase,
  initializeActionTurns,
  projectAbilityState,
} from '../../src/ability/interpreter';
import { createMatchSession } from '../../src/match-session';
import { situationById } from '../../src/core/match-situations';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';

const ARTORIA_ALT = 'servant.artoria-alt';
const EXCALIBUR_MORGAN = 'servant.artoria-alt.skill.sc-artoria-alt-1';

function createArtoriaAltSession() {
  const humans = Array.from({ length: 7 }, (_, i) => `p${i + 1}`);
  const session = createMatchSession({
    seed: 20261222,
    startingMasterIds: referenceSevenMasters,
    startingServantIds: [
      ARTORIA_ALT,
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
  // The consecutive-play contract needs an ordinary, non-Noble-forbidding situation.
  // This fixture advances phases directly; the selected situation stays in scope.
  const situation = situationById.get('situation.calm_before_storm')!;
  s.currentSituationCardId = situation.id;
  s.currentSituationModifiers = situation.battleModifiers;
  delete s.currentSituationColorToken;
  refreshDerivedCardPlayForbids(s);
  const alter = s.players.find((p) => p.servantCardId === ARTORIA_ALT)!;
  const peer = s.players.find((p) => p.id !== alter.id)!;
  return { session, s, alter, peer };
}

function playExcaliburWithBasic(session: ReturnType<typeof createMatchSession>, playerId: string, cardId: string) {
  const s = session.state;
  const partner = s.cards.find(
    (c) =>
      c.ownerPlayerId === playerId &&
      c.instanceId !== cardId &&
      ['hand', 'deck'].includes(c.zone) &&
      s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack',
  )!;
  partner.zone = 'hand';
  partner.visibility = { scope: 'owner_only', ownerPlayerId: playerId };
  expect(session.dispatchPlayerAction(playerId, { type: 'skip_normal_move' }).ok).toBe(true);
  expect(session.dispatchPlayerAction(playerId, { type: 'stage_attack_card', cardInstanceId: cardId }).ok).toBe(true);
  expect(session.dispatchPlayerAction(playerId, { type: 'stage_attack_card', cardInstanceId: partner.instanceId }).ok).toBe(true);
  expect(session.dispatchPlayerAction(playerId, { type: 'confirm_staged_attack' }).ok).toBe(true);
}

describe('servant.artoria-alt consecutive play projection & live power (Gate B)', () => {
  it('projects consecutive play streak on card & player tokens across rounds and adds +3*streak live power on activation', () => {
    const { session, s, alter, peer } = createArtoriaAltSession();
    advanceAbilityPhase(s, 'action');
    s.round.prioritySeat = alter.seat;
    for (const p of s.players) {
      p.locationId = p.id === alter.id || p.id === peer.id ? 'shinto' : 'miyama_town';
      p.mana = 20;
    }
    initializeActionTurns(s);

    const excalibur = s.cards.find((c) => c.ownerPlayerId === alter.id && c.definitionId === EXCALIBUR_MORGAN)!;
    playExcaliburWithBasic(session, alter.id, excalibur.instanceId);

    // Round 1: streak = 1 projected publicly on both card.tokens and player.tokens.
    const r1PeerView = projectAbilityState(s, peer.id);
    const r1Card = r1PeerView.cards.find((c) => c.instanceId === excalibur.instanceId)!;
    const r1CardToken = r1Card.tokens?.find((t) => t.id === 'mark.artoria_alt.consecutive_play');
    expect(r1CardToken?.labelZh).toBe('连打 1 回合');
    expect(r1CardToken?.stacks).toBe(1);
    const r1PlayerToken = r1PeerView.players
      .find((p) => p.id === alter.id)
      ?.tokens?.find((t) => t.id === 'mark.artoria_alt.consecutive_play');
    expect(r1PlayerToken?.labelZh).toBe('风王铁锤 连打 1 回合');

    // Move to Round 2 action phase (simulate end-of-round return of non-residual skill card to skill zone):
    // skill card shows owner-only next-streak hint, NOT leaked to peer.
    advanceAbilityPhase(s, 'round_end');
    const liveExcalibur = s.cards.find((c) => c.instanceId === excalibur.instanceId)!;
    liveExcalibur.zone = 'skill';
    s.abilityRuntime!.cardState[excalibur.instanceId]!.active = false;
    advanceAbilityPhase(s, 'round_start', 2);
    advanceAbilityPhase(s, 'action', 2);
    s.round.prioritySeat = alter.seat;
    alter.mana = 20;
    initializeActionTurns(s);

    const r2PreOwnerView = projectAbilityState(s, alter.id);
    const r2PreOwnerCard = r2PreOwnerView.cards.find((c) => c.instanceId === excalibur.instanceId)!;
    expect(r2PreOwnerCard.tokens?.find((t) => t.id === 'mark.artoria_alt.consecutive_play.next')?.labelZh).toBe(
      '连打预备 2 回合',
    );
    const r2PrePeerView = projectAbilityState(s, peer.id);
    const r2PrePeerCard = r2PrePeerView.cards.find((c) => c.instanceId === excalibur.instanceId);
    expect(r2PrePeerCard?.tokens?.some((t) => t.id === 'mark.artoria_alt.consecutive_play.next')).toBeFalsy();

    // Round 2: play again -> streak becomes 2, activating chain-of-wind-king adds +6 live power!
    playExcaliburWithBasic(session, alter.id, excalibur.instanceId);
    const r2BeforeActView = projectAbilityState(s, alter.id);
    const r2CardBefore = r2BeforeActView.cards.find((c) => c.instanceId === excalibur.instanceId)!;
    expect(r2CardBefore.tokens?.find((t) => t.id === 'mark.artoria_alt.consecutive_play')?.labelZh).toBe('连打 2 回合');
    const powerBefore = r2CardBefore.currentPower ?? 0;

    const actRes = session.dispatchPlayerAction(alter.id, {
      type: 'activate_ability',
      cardInstanceId: excalibur.instanceId,
      abilityId: 'sc-artoria-alt-1.chain-of-wind-king',
    });
    expect(actRes.ok, JSON.stringify(actRes.rejection)).toBe(true);

    const r2AfterActView = projectAbilityState(s, alter.id);
    const r2CardAfter = r2AfterActView.cards.find((c) => c.instanceId === excalibur.instanceId)!;
    expect(r2CardAfter.currentPower).toBe(powerBefore + 6);
  });
});
