import { describe, expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { initializeActionTurns, projectAbilityState } from '../../src/ability/interpreter';
import { activate, active, finishOpening } from '../acceptance/seven-roster-test-helpers';
import { applyTimedGlobalResourceSuppression, installRulerSealMovementLock } from '../../src/core/rule-overrides';
import { installStatus } from '../../src/ability/status';
import { USE_CATEGORY_RULE, USE_STANCE } from '../../src/ability/skill-copy-stance';

const SEATS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];

function makeSession(startingServantIds: string[], playOpening = false) {
  const m = afterKiritsuguSetup(createMatchSession({
    seed: 20261213,
    humanPlayerIds: SEATS,
    startingServantIds,
  }));
  if (playOpening) finishOpening(m);
  const s = m.state;
  s.round = { roundNumber: 2, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };
  for (const p of s.players) {
    p.mana = 15;
    p.locationId = p.id === 'p1' || p.id === 'p2' ? 'shinto' : 'miyama_town';
  }
  return { m, s };
}

function tokensOf(s: ReturnType<typeof makeSession>['s'], targetPlayerId: string, viewerId = targetPlayerId) {
  const view = projectAbilityState(s, viewerId);
  return view.players.find((p) => p.id === targetPlayerId)?.tokens ?? [];
}

describe('P0 player-active-effects Buff/Debuff bar projections', () => {
  it('A-class: Ozymandias Temple projects cost +3 and movement lock only to non-exempt opponents at same battlefield', () => {
    const { s } = makeSession([
      'servant.ozymandias', 'servant.saber', 'servant.gil', 'servant.jeanne',
      'servant.cu', 'servant.medea', 'servant.medusa',
    ]);
    const ozy = s.players.find((p) => p.servantCardId === 'servant.ozymandias')!;
    const oppSame = s.players.find((p) => p.id !== ozy.id && p.locationId === ozy.locationId)!;
    const oppRemote = s.players.find((p) => p.id !== ozy.id && p.locationId !== ozy.locationId)!;

    const temple = s.cards.find((c) => c.controllerPlayerId === ozy.id && c.definitionId === 'servant.ozymandias.skill.sc-ozymandias-1')!;
    temple.zone = 'field';
    temple.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[temple.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: 2,
      boardLocationId: ozy.locationId,
    };

    const oppTokens = tokensOf(s, oppSame.id, oppSame.id);
    expect(oppTokens).toContainEqual(expect.objectContaining({
      id: 'aura.ozymandias.temple_cost',
      labelZh: '特殊/宝具魔耗 +3',
      tone: 'debuff',
      visibility: 'public',
    }));
    expect(oppTokens).toContainEqual(expect.objectContaining({
      id: 'aura.ozymandias.temple_lock',
      labelZh: '禁止移动进出',
      tone: 'debuff',
      visibility: 'public',
    }));

    // Caster himself & remote opponent must NOT receive the red debuffs
    const ozyTokens = tokensOf(s, ozy.id, ozy.id);
    expect(ozyTokens.some((t) => t.id === 'aura.ozymandias.temple_cost')).toBe(false);
    expect(ozyTokens.some((t) => t.id === 'aura.ozymandias.temple_lock')).toBe(false);
    const remoteTokens = tokensOf(s, oppRemote.id, oppRemote.id);
    expect(remoteTokens.some((t) => t.id === 'aura.ozymandias.temple_cost')).toBe(false);
    expect(remoteTokens.some((t) => t.id === 'aura.ozymandias.temple_lock')).toBe(false);
  });

  it('A-class: Ereshkigal Netherworld Protection projects 局势/事件修正 ×-1 to non-exempt players at battlefield only', () => {
    const { s } = makeSession([
      'servant.ereshkigal', 'servant.saber', 'servant.gil', 'servant.jeanne',
      'servant.cu', 'servant.medea', 'servant.medusa',
    ]);
    const eresh = s.players.find((p) => p.servantCardId === 'servant.ereshkigal')!;
    const oppSame = s.players.find((p) => p.id !== eresh.id && p.locationId === eresh.locationId)!;
    const oppRemote = s.players.find((p) => p.id !== eresh.id && p.locationId !== eresh.locationId)!;

    const nw = s.cards.find((c) => c.controllerPlayerId === eresh.id && c.definitionId === 'servant.ereshkigal.skill.sc-ereshkigal-2')!;
    nw.zone = 'field';
    nw.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[nw.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: 2,
      boardLocationId: eresh.locationId,
    };
    (s.modeState as Record<string, unknown>).reversedModifierLocations = [
      { locationId: eresh.locationId, sourceCardId: nw.instanceId, sourceControllerId: eresh.id },
    ];
    // Install Ereshkigal's exemption ongoing effect
    s.abilityRuntime!.ongoingEffects.push({
      id: 'test-eresh-exempt',
      sourceCardId: nw.instanceId,
      abilityId: 'sc-ereshkigal-2.exempt',
      controllerId: eresh.id,
      starts: 'immediate',
      duration: 'this_round',
      startRound: 2,
      expiresAtRound: 3,
      cleanup: 'expire_after_duration',
      publicZones: [],
      sourceMustRemainActive: false,
      ruleModifiers: [{
        sourceCardId: nw.instanceId,
        controllerId: eresh.id,
        definition: { rule: 'netherworld_protection', operation: 'ignore' },
      }],
    });

    expect(tokensOf(s, oppSame.id)).toContainEqual(expect.objectContaining({
      id: 'aura.ereshkigal.netherworld_reverse',
      labelZh: '局势/事件修正 ×-1',
      tone: 'debuff',
      visibility: 'public',
    }));
    expect(tokensOf(s, eresh.id).some((t) => t.id === 'aura.ereshkigal.netherworld_reverse')).toBe(false);
    expect(tokensOf(s, oppRemote.id).some((t) => t.id === 'aura.ereshkigal.netherworld_reverse')).toBe(false);
  });

  it('A-class: Sitonai global suppression, Benkei category ban, and Sasaki silence project exact Chinese debuffs', () => {
    const { m, s } = makeSession([
      'servant.sitonai', 'servant.benkei', 'servant.sasaki', 'servant.saber',
      'servant.gil', 'servant.jeanne', 'servant.cu',
    ], true);
    const benkei = s.players.find((p) => p.servantCardId === 'servant.benkei')!;
    const sasaki = s.players.find((p) => p.servantCardId === 'servant.sasaki')!;
    const victim = s.players.find((p) => p.servantCardId === 'servant.saber')!;
    victim.locationId = sasaki.locationId;

    applyTimedGlobalResourceSuppression(s, 'normal_card_draw', 'src-sitonai', 'sitonai-freeze', benkei.id);
    applyTimedGlobalResourceSuppression(s, 'mana_gain', 'src-sitonai', 'sitonai-freeze', benkei.id);

    const benkeiCard = s.cards.find((c) => c.controllerPlayerId === benkei.id && c.definitionId === 'servant.benkei.skill.sc-benkei-2')!;
    s.abilityRuntime!.ongoingEffects.push({
      id: 'benkei-np-ban',
      sourceCardId: benkeiCard.instanceId,
      abilityId: USE_STANCE,
      controllerId: benkei.id,
      starts: 'immediate',
      duration: 'this_round',
      startRound: 2,
      expiresAtRound: 3,
      cleanup: 'expire_after_duration',
      publicZones: [],
      sourceMustRemainActive: false,
      ruleModifiers: [{
        sourceCardId: benkeiCard.instanceId,
        controllerId: benkei.id,
        definition: { rule: USE_CATEGORY_RULE, operation: 'forbid', value: 'np' },
      }],
    });

    const sasakiCard = s.cards.find((c) => c.controllerPlayerId === sasaki.id && c.definitionId === 'servant.sasaki.skill.sc-sasaki-2')!;
    // Exercise the same validated declaration as a real turn, rather than
    // giving an inactive skill a synthetic ongoing-effect receipt.
    s.round.prioritySeat = sasaki.seat;
    initializeActionTurns(s);
    expect(tokensOf(s, victim.id).some((t) => t.id === 'aura.sasaki.silence')).toBe(false);
    active(m, sasakiCard.instanceId);
    activate(m, sasaki.id, sasakiCard.instanceId, 'sc-sasaki-2.same-battlefield-silence');

    const victimTokens = tokensOf(s, victim.id);
    expect(victimTokens).toContainEqual(expect.objectContaining({ id: 'aura.sitonai.forbid_draw', labelZh: '禁止抽牌', tone: 'debuff' }));
    expect(victimTokens).toContainEqual(expect.objectContaining({ id: 'aura.sitonai.forbid_mana', labelZh: '禁止获魔', tone: 'debuff' }));
    expect(victimTokens).toContainEqual(expect.objectContaining({ id: 'aura.benkei.forbid_np', labelZh: '禁宝具', tone: 'debuff' }));
    expect(victimTokens).toContainEqual(expect.objectContaining({ id: 'aura.sasaki.silence', labelZh: '禁行动/战斗能力', tone: 'debuff' }));

    // Benkei himself is not banned from NP; Sasaki himself is not silenced
    expect(tokensOf(s, benkei.id).some((t) => t.id === 'aura.benkei.forbid_np')).toBe(false);
    expect(tokensOf(s, sasaki.id).some((t) => t.id === 'aura.sasaki.silence')).toBe(false);
  });

  it('B-class & Chinese localization: translates all status IDs and enforces owner_only privacy before reveal', () => {
    const { s } = makeSession([
      'servant.suzuka', 'servant.robin', 'servant.tomoe', 'servant.saber',
      'servant.gil', 'servant.jeanne', 'servant.cu',
    ]);
    const suzuka = s.players.find((p) => p.servantCardId === 'servant.suzuka')!;
    const other = s.players.find((p) => p.id !== suzuka.id)!;

    // Suzuka wisdom counter while unrevealed -> owner_only!
    s.abilityRuntime!.structuredPlayerFlagsByPlayer ??= {};
    s.abilityRuntime!.structuredPlayerFlagsByPlayer[suzuka.id] = { 'servant.suzuka:wisdom': 2 };

    expect(tokensOf(s, suzuka.id, suzuka.id)).toContainEqual(expect.objectContaining({
      id: 'mark.suzuka.wisdom',
      labelZh: '才智',
      stacks: 2,
      visibility: 'owner_only',
    }));
    // Opponent and spectator MUST NOT see owner_only token before reveal
    expect(tokensOf(s, suzuka.id, other.id).some((t) => t.id === 'mark.suzuka.wisdom')).toBe(false);
    expect(tokensOf(s, suzuka.id, 'spectator').some((t) => t.id === 'mark.suzuka.wisdom')).toBe(false);

    // After reveal -> public!
    s.abilityRuntime!.revealedServants.push(suzuka.id);
    expect(tokensOf(s, suzuka.id, other.id)).toContainEqual(expect.objectContaining({
      id: 'mark.suzuka.wisdom',
      labelZh: '才智',
      visibility: 'public',
    }));

    // Existing raw English statuses must be 100% localized in Chinese with accurate tone
    installStatus(s, { id: 'poisoned', controllerId: other.id, targetPlayerId: suzuka.id, duration: 'this_round', sourceCardId: 'src-1', sourceAbilityId: 'ab-1' });
    installStatus(s, { id: 'inferno_fire', controllerId: other.id, targetPlayerId: suzuka.id, duration: 'this_round', sourceCardId: 'src-2', sourceAbilityId: 'ab-2' });
    s.abilityRuntime!.playerStatusKeysByPlayer ??= {};
    s.abilityRuntime!.playerStatusKeysByPlayer[suzuka.id] = ['tracked', 'unknown_english_key_xyz'];

    const localized = tokensOf(s, suzuka.id, suzuka.id);
    expect(localized).toContainEqual(expect.objectContaining({ id: 'poisoned', labelZh: '中毒', tone: 'debuff' }));
    expect(localized).toContainEqual(expect.objectContaining({ id: 'inferno_fire', labelZh: '无间业火·地利付费', tone: 'debuff' }));
    expect(localized).toContainEqual(expect.objectContaining({ id: 'tracked', labelZh: '跟踪', tone: 'debuff' }));
    expect(localized).toContainEqual(expect.objectContaining({ id: 'unknown_english_key_xyz', labelZh: '持续状态' }));

    // Every single projected labelZh must contain Chinese characters and never equal a raw English key
    for (const tk of localized) {
      expect(tk.labelZh).toMatch(/[\u4e00-\u9fff]/);
      expect(tk.labelZh).not.toBe('unknown_english_key_xyz');
    }
  });

  it('C-class & D-class: movement lock, defeat immunity, Orion basic power buff, and terrain multiplier project cleanly', () => {
    const { s } = makeSession([
      'servant.orion', 'servant.saber', 'servant.gil', 'servant.jeanne',
      'servant.cu', 'servant.medea', 'servant.medusa',
    ]);
    const p1 = s.players[0]!;
    installRulerSealMovementLock(s, p1.id);
    s.abilityRuntime!.effectDefeatImmunityRoundByPlayer = { [p1.id]: 2 };
    s.abilityRuntime!.postActivationBasicPowerBuffs = [{
      round: 2,
      controllerId: p1.id,
      sourceCardId: 'src-ori',
      abilityId: 'ori-s1',
      activatedAtSequence: 1,
      basicPowerBonus: 2,
      sameAttributeTotalPowerBonus: 3,
      minSameAttributeAttacks: 2,
    }];
    s.abilityRuntime!.ongoingEffects.push({
      id: 'terrain-x2',
      sourceCardId: 'src-gil',
      abilityId: 'gil-terrain',
      controllerId: p1.id,
      starts: 'immediate',
      duration: 'this_round',
      startRound: 2,
      expiresAtRound: 3,
      cleanup: 'expire_after_duration',
      publicZones: [],
      sourceMustRemainActive: false,
      ruleModifiers: [{
        sourceCardId: 'src-gil',
        controllerId: p1.id,
        definition: { rule: 'terrain.multiplier', operation: 'multiply', value: 2 },
      }],
    });

    const p1Tokens = tokensOf(s, p1.id);
    expect(p1Tokens).toContainEqual(expect.objectContaining({ id: 'guard.movement_locked', labelZh: '无法移动', tone: 'debuff' }));
    expect(p1Tokens).toContainEqual(expect.objectContaining({ id: 'guard.immune_defeat', labelZh: '无视败北', tone: 'buff' }));
    expect(p1Tokens).toContainEqual(expect.objectContaining({ id: 'mod.orion.basic_power', labelZh: '基础攻击 +2威', tone: 'buff' }));
    expect(p1Tokens).toContainEqual(expect.objectContaining({ id: 'mod.terrain_multiplier', labelZh: '地利 ×2', tone: 'buff' }));
  });
});
