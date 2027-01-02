import {manaGainForbidSource, isAcceptedSourceLocationManaGainForbidAbility} from './source-location-castle';
import {publicImpact} from '../projection/public-impact';
import { ROMULUS_DISARM, ROMULUS_ROME, disarmedByRomulus, hasRome } from './romulus-state';
import { getLocationById } from '../core/map-engine';
import {
  isLocationResourceGainForbidden,
  movementLockedByPersistentRule,
  rulerSealMovementLocked,
  timedResourceSuppressed,
} from '../core/rule-overrides';
import {
  ivanBeastFormMovementLocked,
  ivanBeastFormMovementLockedPublicly,
} from './ivan-mandricardo';
import type { GameState } from '../schema/game';
type LocationId = Parameters<typeof getLocationById>[2];
import { alicePhantom, presentInExactField } from './alice-play-and-loss';
import { currentAmakusaRole, isCurrentAmakusaVassal } from './amakusa-linked-copy';
import { brynBond } from './brynhildr-bond';
import { activeDefeatSources, GRIEF_CARD, RETURN_SILENCE, hasEffectDefeat, immuneToEffectDefeat } from './effect-defeat';
import { hasRoundStartPlayerDefeatAssignment } from './round-start-player-defeat';
import { CREATION_DESTRUCTION } from './event-creation-destruction';
import { hasLiveFaceUpCardsPerRoundLimit } from './face-up-cards-per-round';
import { effectiveTengenFaces, hasWheel, wheelCount } from './musashi-wheels';
import { nitocrisBuriedEventsOf } from './nitocris-egyptian-magic';
import { powerEchoState } from './power-echoes';
import { reactionCounterValue } from './reaction-counter-capability';
import { dueRoundPlayBonuses } from './round-play-bonus';
import { liveRoundTotalPowerAdjustment } from './outer-god-life';
import { USE_CATEGORY_RULE, USE_STANCE } from './skill-copy-stance';
import { classifyAcceptedSkillUseForbidModifier } from './skill-use-forbid';
import { hasPlayerStatus, statusesOf } from './status';
import type { OngoingEffect, PlayerId, ProjectedToken, RuleNode, TokenIconKey } from './types';

export interface PlayerActiveEffectHooks {
  liveOngoing: (s: GameState) => OngoingEffect[];
  heldRulerSealCount: (s: GameState, playerId: PlayerId) => number;
  structuredCounterValue: (s: GameState, playerId: PlayerId, key: string) => number;
  isProtectedFromOpponentEffects: (s: GameState, protectedPlayerId: PlayerId, sourceControllerId: PlayerId) => boolean;
  morganAvalonActive: (s: GameState, playerId: PlayerId) => boolean;
  molayIsForeigner: (s: GameState, playerId: PlayerId) => boolean;
  molayFridayActive: (s: GameState, playerId: PlayerId) => boolean;
  sasakiSilenceApplies: (s: GameState, playerId: PlayerId) => boolean;
  inferTokenIconKey: (id: string, tone: ProjectedToken['tone']) => TokenIconKey;
}

interface LocalizedStatusMeta {
  labelZh: string;
  tone: ProjectedToken['tone'];
  iconKey: TokenIconKey;
  summaryZh?: string;
}

/**
 * Authoritative Chinese localization table for all runtime status IDs and playerStatusKeysByPlayer keys.
 * Guarantees no raw English status key leaks to the frontend V3PlayerStatusRail.
 */
const STATUS_LOCALIZATION_ZH: Record<string, LocalizedStatusMeta> = {
  [ROMULUS_DISARM]: {iconKey:'curse',labelZh:'裁军',tone:'debuff',summaryZh:'不能打出攻击或使用非令咒能力；离场、来源关闭或回合末解除。'},
  [ROMULUS_ROME]: {iconKey:'star',labelZh:'罗马',tone:'buff',summaryZh:'罗马身份持续至游戏结束。'},
  poisoned: { labelZh: '中毒', tone: 'debuff', iconKey: 'curse', summaryZh: '处于【中毒】状态' },
  inferno_fire: {
    labelZh: '无间业火·地利付费',
    tone: 'debuff',
    iconKey: 'flame',
    summaryZh: '部署于此战场前需支付战果以保留地利位置',
  },
  tracked: { labelZh: '跟踪', tone: 'debuff', iconKey: 'curse', summaryZh: '被【跟踪】：回合结束时失去战果' },
  'hassanhf.tracked': { labelZh: '跟踪', tone: 'debuff', iconKey: 'curse', summaryZh: '被【跟踪】：回合结束时失去战果' },
  carmilla_blood_stolen: {
    labelZh: '拷问锁定',
    tone: 'debuff',
    iconKey: 'curse',
    summaryZh: '曾被【吸血】偷取魔力：下回合前哨可被指定部署',
  },
  blood_stolen: {
    labelZh: '拷问锁定',
    tone: 'debuff',
    iconKey: 'curse',
    summaryZh: '曾被【吸血】偷取魔力：下回合前哨可被指定部署',
  },
  infected: { labelZh: '病毒感染', tone: 'debuff', iconKey: 'curse', summaryZh: '技能区存在被【感染】禁用的牌' },
  melt_virus: { labelZh: '病毒感染', tone: 'debuff', iconKey: 'curse', summaryZh: '技能区存在被【感染】禁用的牌' },
  foreigner: { labelZh: '降临者', tone: 'neutral', iconKey: 'star', summaryZh: '当前处于降临者职阶形态' },
  persuaded: { labelZh: '被劝诱', tone: 'neutral', iconKey: 'curse', summaryZh: '下回合将创造并激活临时的【领域外生命】' },
  tempted: { labelZh: '被劝诱', tone: 'neutral', iconKey: 'curse', summaryZh: '下回合将创造并激活临时的【领域外生命】' },
  berserker: { labelZh: '狂战士·止境', tone: 'buff', iconKey: 'flame', summaryZh: '本回合成为【狂战士】形态' },
  bajiquan: { labelZh: '八极', tone: 'buff', iconKey: 'power', summaryZh: '【八极】生效中' },
  eight_extremes: { labelZh: '八极', tone: 'buff', iconKey: 'power', summaryZh: '【八极】生效中' },
  hidden_true_name: { labelZh: '真名隐藏', tone: 'neutral', iconKey: 'shield', summaryZh: '从者真名处于隐藏状态' },
};

const WHEEL_NAMES_ZH: Record<'earth' | 'wind' | 'water' | 'fire' | 'void', string> = {
  earth: '地',
  wind: '风',
  water: '水',
  fire: '火',
  void: '空',
};

function node(value: unknown): RuleNode {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as RuleNode) : {};
}

function nodes(value: unknown): RuleNode[] {
  return Array.isArray(value) ? value.map(node) : [];
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function isBattlefieldLoc(s: GameState, locationId: string | undefined): boolean {
  if (!locationId) return false;
  return Boolean(getLocationById(s.map, s.locationConfig, locationId as LocationId)?.tags.includes('battlefield'));
}

function sameBattlefieldLoc(s: GameState, a: string | undefined, b: string | undefined): boolean {
  return Boolean(a && a === b && isBattlefieldLoc(s, a));
}

function isCardActive(s: GameState, cardId: string): boolean {
  const cs = s.abilityRuntime?.cardState[cardId];
  return cs?.active === true && cs.faceDown !== true;
}

function matchesScopeSubject(
  s: GameState,
  subject: string,
  controllerId: PlayerId,
  sourceLocation: string | undefined,
  targetPlayerId: PlayerId,
  targetLocation: string | undefined,
): boolean {
  if (subject === 'all_players') return true;
  if (subject === 'controller' || subject === 'self') return targetPlayerId === controllerId;
  if (!sourceLocation || !targetLocation) return false;
  if (subject === 'players_at_same_location') return targetLocation === sourceLocation;
  if (subject === 'opponents_at_same_location') return targetPlayerId !== controllerId && targetLocation === sourceLocation;
  if (subject === 'players_at_same_battlefield') return sameBattlefieldLoc(s, targetLocation, sourceLocation);
  if (
    subject === 'opponents_at_same_battlefield' ||
    subject === 'engaged_opponents_same_battlefield' ||
    subject === 'opponents_at_placed_location'
  ) {
    return targetPlayerId !== controllerId && sameBattlefieldLoc(s, targetLocation, sourceLocation);
  }
  return false;
}

function localizeStatusKey(rawKey: string, inferIcon: (id: string, tone: ProjectedToken['tone']) => TokenIconKey): LocalizedStatusMeta {
  const exact = STATUS_LOCALIZATION_ZH[rawKey];
  if (exact) return exact;
  const lower = rawKey.toLowerCase();
  for (const [k, meta] of Object.entries(STATUS_LOCALIZATION_ZH)) {
    if (lower.includes(k)) return meta;
  }
  // If the key already contains Chinese characters, keep it; otherwise never leak raw English IDs.
  const hasCjk = /[\u4e00-\u9fff]/.test(rawKey);
  return {
    labelZh: hasCjk ? rawKey : '持续状态',
    tone: 'neutral',
    iconKey: inferIcon(rawKey, 'neutral'),
    summaryZh: hasCjk ? rawKey : '持续生效中的状态效果',
  };
}

function describeManaCostAura(
  sourceDefId: string,
  delta: number,
  scope: RuleNode,
): { id: string; labelZh: string; summaryZh: string } {
  const sign = delta > 0 ? `+${delta}` : `${delta}`;
  if (sourceDefId === 'servant.ozymandias.skill.sc-ozymandias-1') {
    return {
      id: 'aura.ozymandias.temple_cost',
      labelZh: `特殊/宝具魔耗 ${sign}`,
      summaryZh: `光辉大复合神殿：此战场对手的特殊/宝具牌魔力消耗 ${sign}`,
    };
  }
  if (sourceDefId === 'servant.shuten.skill.sc-shuten-1') {
    return {
      id: 'aura.shuten.banquet_cost',
      labelZh: `手牌/技能魔耗 ${sign}`,
      summaryZh: `放荡之宴：此地点其他玩家手牌与技能魔力消耗 ${sign}`,
    };
  }
  if (sourceDefId === 'servant.euryale.skill.sc-euryale-2') {
    return {
      id: 'aura.euryale.siren_cost',
      labelZh: `攻击魔耗 ${sign}`,
      summaryZh: `塞壬之歌：同地点玩家手牌与技能区攻击魔力消耗 ${sign}`,
    };
  }
  if (sourceDefId === 'servant.molay.skill.sc-molay-2') {
    return {
      id: 'aura.molay.friday_cost',
      labelZh: `攻击魔耗 ${sign}`,
      summaryZh: `13号星期五：雅克攻击魔力消耗 ${sign}`,
    };
  }
  const constraints = nodes(scope.constraints);
  const attr = constraints.map((c) => str(c.attribute)).find(Boolean);
  const prefix = attr ? `${attr}魔耗` : '魔力消耗';
  return {
    id: `aura.mana_cost.${sourceDefId}.${delta}`,
    labelZh: `${prefix} ${sign}`,
    summaryZh: `持续效果：${prefix} ${sign}`,
  };
}

/**
 * Strictly read-only projection of a player's active Buffs / Debuffs / Marks / Auras
 * for V3PlayerStatusRail (`player.tokens`).
 *
 * Enforces owner_only visibility filtering when `viewerId` is provided and differs from `playerId`.
 */
export function projectPlayerActiveEffects(
  s: GameState,
  playerId: PlayerId,
  hooks: PlayerActiveEffectHooks,
  viewerId?: PlayerId,
  effectDefeated = hasEffectDefeat(s, playerId),
): ProjectedToken[] | undefined {
  const r = s.abilityRuntime;
  if (!r) return undefined;
  const targetPlayer = s.players.find((p) => p.id === playerId);
  if (!targetPlayer) return undefined;

  const tokens: ProjectedToken[] = [];
  const seen = new Set<string>();
  const push = (token: ProjectedToken) => {
    if (seen.has(token.id)) return;
    if (token.visibility === 'owner_only' && viewerId !== undefined && viewerId !== playerId) return;
    seen.add(token.id);
    tokens.push(token);
  };

  const amakusaRole = currentAmakusaRole(s,playerId);
  if (amakusaRole) push({
    id: 'amakusa.role.' + amakusaRole,
    labelZh: amakusaRole === 'leader' ? '红队领袖' : '神仆',
    ...(amakusaRole === 'leader' ? { relatedPlayerIds: s.players
      .filter(member => member.id !== playerId && isCurrentAmakusaVassal(s,playerId,member.id))
      .sort((a,b) => a.seat-b.seat)
      .map(member => member.id) } : {}),
    stacks: 1,
    tone: 'neutral',
    visibility: 'public',
    cleanup: 'manual',
  });

  const ongoing = hooks.liveOngoing(s);
  const currentRound = s.round.roundNumber;
  const targetLoc = targetPlayer.locationId;
  const isRevealed = r.revealedServants.includes(playerId);

  // ---------------------------------------------------------------------------
  // 1. Existing baseline counters, Ruler seals & aggregated round total power
  // ---------------------------------------------------------------------------
  const reaction = reactionCounterValue(s, playerId, 'xiangyu.reaction');
  // An empty reserve must not reveal the servant to other seats.
  if (reaction > 0 || (reaction === 0 && viewerId === playerId && targetPlayer?.servantCardId === 'servant.xiangyu')) {
    push({
      id: 'xiangyu.reaction',
      labelZh: '反应',
      stacks: reaction,
      tone: 'buff',
      visibility: reaction > 0 ? 'public' : 'owner_only',
      cleanup: 'permanent',
      summaryZh: `当前持有 ${reaction} 枚【反应】`,
      iconKey: 'reaction',
    });
  }

  const tameshigiriPower = hooks.structuredCounterValue(s, playerId, 'muramasa_tameshigiri_power');
  if (tameshigiriPower > 0) {
    push({
      id: 'muramasa.tameshigiri_power',
      labelZh: '试斩蓄力',
      stacks: tameshigiriPower,
      tone: 'buff',
      visibility: 'public',
      cleanup: 'permanent',
      summaryZh: `试斩已累计基础威力 +${tameshigiriPower}`,
      iconKey: 'power',
    });
  }

  const unspentSeals = hooks.heldRulerSealCount(s, playerId);
  if (unspentSeals > 0) {
    push({
      id: 'ruler.seal',
      labelZh: '裁决者令咒',
      stacks: unspentSeals,
      tone: 'neutral',
      visibility: 'public',
      cleanup: 'permanent',
      summaryZh: `持有 ${unspentSeals} 枚未消耗的【裁决者令咒】`,
      iconKey: 'ruler',
    });
  }

  const powerSources:string[]=[];
  let soulDragContribution = 0;
  let roundPowerBonus = liveRoundTotalPowerAdjustment(s, playerId);
  for (const o of ongoing) {
    for (const mod of o.ruleModifiers ?? []) {
      const def = mod.definition as { rule?: string; operation?: string; value?: unknown; scope?: { subject?: string } } | undefined;
      if (
        mod.controllerId === playerId &&
        def?.rule === 'battle.totalPower' &&
        def?.operation === 'add' &&
        typeof def?.value === 'number' &&
        Number.isFinite(def.value) &&
        (!def.scope || def.scope.subject === 'controller')
      ) {
        roundPowerBonus += def.value;
        const origin=publicImpact(s,o);
        if (origin && def.value && o.abilityId!=='trismegistus.soul-drag')
          powerSources.push('《'+origin.name+'》'+(def.value>0?'+':'')+def.value);
        if (o.abilityId === 'trismegistus.soul-drag' && mod.definition.id === 'soul_drag_power_bonus' &&
            s.cards.some(c => c.instanceId === o.sourceCardId && c.definitionId === GRIEF_CARD &&
              c.visibility.scope === 'public' && c.zone === 'field')) soulDragContribution += def.value;
      }
    }
  }
  if (roundPowerBonus !== 0 || soulDragContribution !== 0) {
    const sign = roundPowerBonus > 0 ? `+${roundPowerBonus}` : `${roundPowerBonus}`;
    push({
      id: 'round.total_power_bonus',
      labelZh: roundPowerBonus === 0 ? '合计威力' : roundPowerBonus > 0 ? '合计威力+' : '合计威力-',
      stacks: Math.abs(roundPowerBonus),
      tone: roundPowerBonus === 0 ? 'neutral' : roundPowerBonus > 0 ? 'buff' : 'debuff',
      visibility: 'public',
      cleanup: 'expire_at_round_end',
      expiresAtRound: currentRound,
      summaryZh: `本回合合计威力 ${sign}` + (powerSources.length?'；'+powerSources.join('、'):'') + (soulDragContribution ? `；《特里斯墨吉斯忒斯之殇》·魂离神引 +${soulDragContribution}` : ''),
      iconKey: 'power',
    });
  }

  // The same authoritative boolean drives the avatar and this rail. Never
  // infer an assignment from a battle result, zero power or zero reward.
  const assignedDefeats = r.effectDefeats?.filter(f => f.round === currentRound && f.targetPlayerIds.includes(playerId));
  const griefDefeat = assignedDefeats?.find(f => f.abilityId === RETURN_SILENCE && f.sourceDefinitionId === GRIEF_CARD);
  const playerAbilityDefeat = hasRoundStartPlayerDefeatAssignment(s,playerId) || assignedDefeats?.some(f => f.abilityId !== RETURN_SILENCE || f.sourceDefinitionId !== GRIEF_CARD);
  const creation = r.creationDestructionOutcome;
  const creationDefeat = creation?.round === currentRound && creation.targetPlayerIds.includes(playerId);
  const layers=effectDefeated ? activeDefeatSources(s,playerId) : [];
  const detail=layers.map(source=>(source.controllerSeat!==undefined?'玩家能力 P'+source.controllerSeat+' · ':'')+
    (source.name==='玩家能力'?source.name:'《'+source.name+'》')).join('、');
  if (effectDefeated && (playerAbilityDefeat || creationDefeat || (!griefDefeat && layers.length))) {
    // These are assigned-source categories, not new result receipts. The event
    // producer requires a public placement; generic ability facts do not prove
    // historical public disclosure of the source card. Keep those anonymous.
    const sources = [
      ...(playerAbilityDefeat ? ['玩家能力'] : []),
      ...(creationDefeat ? [`《${CREATION_DESTRUCTION.name}》`] : []),
      ...(griefDefeat ? ['《特里斯墨吉斯忒斯之殇》·归寂'] : []),
    ];
    push({ id: 'status.effect_defeat', ...(layers.length>1?{defeatLayers:layers.length}:{}), labelZh: '败北', stacks: 1, tone: 'debuff', visibility: 'public',
      cleanup: 'expire_at_round_end', expiresAtRound: currentRound, iconKey: 'curse',
      summaryZh: `本回合赋予来源：${detail||sources.join('、')}；当前处于【败北】状态${layers.length>1?'（'+layers.length+' 层）':''}，持续至本回合结束。` });
  } else if (griefDefeat) {
    // Keep the existing special neutral display for Return Silence only. A
    // simultaneous effective general assignment uses the single red token above.
    const ignored = immuneToEffectDefeat(s, playerId, alicePhantom(s, playerId) ? griefDefeat.battlefieldId : targetLoc ?? griefDefeat.battlefieldId);
    push({ id: 'olga.return_silence_defeat', ...(!ignored && layers.length>1?{defeatLayers:layers.length}:{}), labelZh: ignored ? '归寂·败北（已无视）' : '归寂·败北',
      stacks: 1, tone: ignored ? 'neutral' : 'debuff', visibility: 'public', cleanup: 'expire_at_round_end',
      expiresAtRound: currentRound, iconKey: 'curse',
      summaryZh: (!ignored && layers.length>1?'败北 '+layers.length+' 层 · ':'')+'《特里斯墨吉斯忒斯之殇》·归寂赋予败北，持续至本回合结束。' + (ignored ? '当前无视败北。' : '') });
  }

  // ---------------------------------------------------------------------------
  // 2. A-Class: Battlefield / Global Auras & Prohibitions (P0)
  // ---------------------------------------------------------------------------
  if (targetPlayer.status === 'active') {
    // A1. Continuous mana-cost auras (static while_active + ongoing)
    const checkManaCostModifier = (
      sourceId: string,
      sourceDefId: string,
      controllerId: PlayerId,
      modifier: RuleNode,
      cleanup: ProjectedToken['cleanup'],
    ) => {
      if (modifier.rule !== 'card.manaCost') return;
      const delta = Number(modifier.value);
      if (!Number.isFinite(delta) || delta === 0) return;
      const controller = s.players.find((p) => p.id === controllerId);
      if (!controller || controller.status !== 'active') return;
      const scope = node(modifier.scope);
      const sourceLoc = r.cardState[sourceId]?.boardLocationId ?? controller.locationId;
      const subject = str(scope.subject);
      const banquet = sourceDefId === 'servant.shuten.skill.sc-shuten-1' && subject === 'opponents_at_same_location';
      if (banquet ? controllerId === playerId || !sourceLoc || !presentInExactField(s,playerId,targetLoc,sourceLoc as LocationId)
        : !matchesScopeSubject(s, subject, controllerId, sourceLoc, playerId, targetLoc)) return;
      if (controllerId !== playerId && hooks.isProtectedFromOpponentEffects(s, playerId, controllerId)) return;
      // Siren's "all players" means all players at the source card's exact field.
      if (sourceDefId === 'servant.euryale.skill.sc-euryale-2' && subject === 'all_players' &&
          scope.location === 'source_location' &&
          (!sourceLoc || !presentInExactField(s, playerId, targetLoc, sourceLoc as LocationId))) return;
      const desc = describeManaCostAura(sourceDefId, delta, scope);
      push({
        id: desc.id,
        labelZh: desc.labelZh,
        stacks: Math.abs(delta),
        tone: delta > 0 ? 'debuff' : 'buff',
        visibility: 'public',
        cleanup,
        ...(cleanup === 'expire_at_round_end' ? { expiresAtRound: currentRound } : {}),
        summaryZh: desc.summaryZh,
        iconKey: 'mana',
      });
    };

    for (const source of s.cards) {
      if ((source.zone !== 'field' && source.zone !== 'attack_area') || !isCardActive(s, source.instanceId)) continue;
      const def = r.pack.cards[source.definitionId];
      if (!def) continue;
      for (const ability of def.abilities ?? []) {
        if ((ability.kind !== 'passive' && ability.kind !== 'residual') || ability.activation.trigger !== 'while_active') continue;
        for (const mod of ability.ruleModifiers ?? []) {
          checkManaCostModifier(
            source.instanceId,
            source.definitionId,
            source.controllerPlayerId,
            mod,
            source.definitionId === 'servant.shuten.skill.sc-shuten-1' || source.definitionId === 'servant.euryale.skill.sc-euryale-2'
              ? 'expire_at_round_end'
              : 'while_source_active',
          );
        }
      }
    }
    for (const o of ongoing) {
      const source = s.cards.find((c) => c.instanceId === o.sourceCardId);
      if (!source) continue;
      for (const mod of o.ruleModifiers ?? []) {
        checkManaCostModifier(
          o.sourceCardId,
          source.definitionId,
          mod.controllerId,
          mod.definition,
          o.duration === 'this_round' ? 'expire_at_round_end' : 'while_source_active',
        );
      }
    }

    // A2. Ereshkigal 《冥界佑护》: situation/event modifier reversal (exempts Ereshkigal herself)
    const reversedLocations = (s as GameState & { modeState?: { reversedModifierLocations?: unknown } }).modeState?.reversedModifierLocations;
    if (Array.isArray(reversedLocations) && targetLoc && isBattlefieldLoc(s, targetLoc)) {
      const hasNetherworldExemption = ongoing.some(
        (o) =>
          o.controllerId === playerId &&
          o.ruleModifiers.some(
            (m) => m.definition.rule === 'netherworld_protection' && m.definition.operation === 'ignore',
          ),
      );
      if (!hasNetherworldExemption) {
        const activeReversal = reversedLocations.some((entry) => {
          if (!entry || typeof entry !== 'object') return false;
          const candidate = entry as { locationId?: string; sourceCardId?: string; sourceControllerId?: string };
          if (candidate.locationId !== targetLoc) return false;
          if (candidate.sourceCardId) {
            const src = s.cards.find((c) => c.instanceId === candidate.sourceCardId);
            const cs = r.cardState[candidate.sourceCardId];
            if (
              !src ||
              !['field', 'attack_area'].includes(src.zone) ||
              !cs?.active ||
              cs.faceDown ||
              src.controllerPlayerId !== candidate.sourceControllerId ||
              cs.boardLocationId !== candidate.locationId
            ) {
              return false;
            }
          }
          return true;
        });
        if (activeReversal) {
          push({
            id: 'aura.ereshkigal.netherworld_reverse',
            labelZh: '局势/事件修正 ×-1',
            stacks: 1,
            tone: 'debuff',
            visibility: 'public',
            cleanup: 'expire_at_round_end',
            expiresAtRound: currentRound,
            summaryZh: '冥界佑护：此战场来自局势牌与事件牌的威力修正乘以 -1',
            iconKey: 'curse',
          });
        }
      }
    }

    // A3. Battlefield movement entry/exit locks (Ozymandias Temple & Achilles Heroic Duel)
    for (const o of ongoing) {
      for (const mod of o.ruleModifiers ?? []) {
        const def = mod.definition;
        if (def.operation !== 'forbid' || def.rule !== 'enter_or_leave_current_battlefield') continue;
        const controller = s.players.find((p) => p.id === mod.controllerId);
        if (!controller?.locationId || !isCardActive(s, mod.sourceCardId)) continue;
        if (targetLoc !== controller.locationId) continue;
        push({
          id: 'aura.achilles.duel_lock',
          labelZh: '英雄对决·禁进出',
          stacks: 1,
          tone: 'neutral',
          visibility: 'public',
          cleanup: 'expire_at_round_end',
          expiresAtRound: currentRound,
          summaryZh: '此战场封锁移动进出，且不受地利与外部从者/NPC影响',
          iconKey: 'seal',
        });
      }
    }
    for (const source of s.cards) {
      if (source.zone !== 'field' || !isCardActive(s, source.instanceId)) continue;
      const boardLoc = r.cardState[source.instanceId]?.boardLocationId;
      if (!boardLoc || targetLoc !== boardLoc) continue;
      const controller = s.players.find((p) => p.id === source.controllerPlayerId);
      if (!controller || controller.status !== 'active' || controller.locationId !== boardLoc) continue;
      if (playerId === controller.id || hooks.isProtectedFromOpponentEffects(s, playerId, controller.id)) continue;
      const def = r.pack.cards[source.definitionId];
      const hasLock = (def?.abilities ?? []).some(
        (a) =>
          a.kind === 'passive' &&
          a.activation.trigger === 'while_active' &&
          a.ruleModifiers.some(
            (m) =>
              m.operation === 'forbid' &&
              m.rule === 'enter_or_leave_current_battlefield' &&
              node(m.scope).subject === 'opponents_at_placed_location',
          ),
      );
      if (hasLock) {
        push({
          id: 'aura.ozymandias.temple_lock',
          labelZh: '禁止移动进出',
          stacks: 1,
          tone: 'debuff',
          visibility: 'public',
          cleanup: 'while_source_active',
          summaryZh: '光辉大复合神殿：施放者位于此处时，对手无法以移动进入或离开此地点',
          iconKey: 'seal',
        });
      }
    }

    // A4. Ozymandias 《热砂狮身兽》: residual active at battlefield drains opponent mana on entry
    for (const source of s.cards) {
      if (
        source.definitionId !== 'servant.ozymandias.skill.sc-ozymandias-2' ||
        !['field', 'attack_area'].includes(source.zone) ||
        !isCardActive(s, source.instanceId) ||
        source.controllerPlayerId === playerId
      ) {
        continue;
      }
      const controller = s.players.find((p) => p.id === source.controllerPlayerId);
      if (
        controller?.status === 'active' &&
        sameBattlefieldLoc(s, controller.locationId, targetLoc) &&
        !hooks.isProtectedFromOpponentEffects(s, playerId, controller.id)
      ) {
        push({
          id: 'aura.ozymandias.sphinx_drain',
          labelZh: '进场失2魔',
          stacks: 2,
          tone: 'debuff',
          visibility: 'public',
          cleanup: 'while_source_active',
          summaryZh: '热砂狮身兽：对手进入此战场时失去 2 点魔力',
          iconKey: 'mana',
        });
      }
    }

    // A5. Leonidas 《炎门守护者》: 1 face-up card per round limit
    if (hasLiveFaceUpCardsPerRoundLimit(s, playerId)) {
      push({
        id: 'aura.leonidas.face_up_limit',
        labelZh: '限打1张正面牌',
        stacks: 1,
        tone: 'debuff',
        visibility: 'public',
        cleanup: 'while_source_active',
        summaryZh: '炎门守护者：此战场所有玩家每回合仅可打出 1 张正面牌',
        iconKey: 'seal',
      });
    }

    // A6. Sitonai 《冻结吧，天上的诸力》: global timed draw / mana suppression
    if (timedResourceSuppressed(s, 'normal_card_draw', playerId)) {
      push({
        id: 'aura.sitonai.forbid_draw',
        labelZh: '禁止抽牌',
        stacks: 1,
        tone: 'debuff',
        visibility: 'public',
        cleanup: 'expire_at_round_end',
        expiresAtRound: currentRound,
        summaryZh: '冻结吧，天上的诸力：所有玩家不能抽牌',
        iconKey: 'seal',
      });
    }
    if (timedResourceSuppressed(s, 'mana_gain', playerId)) {
      push({
        id: 'aura.sitonai.forbid_mana',
        labelZh: '禁止获魔',
        stacks: 1,
        tone: 'debuff',
        visibility: 'public',
        cleanup: 'expire_at_round_end',
        expiresAtRound: currentRound,
        summaryZh: '冻结吧，天上的诸力（反转）：所有玩家不能获得魔力',
        iconKey: 'mana',
      });
    }

    // A7. Sasaki 《二之太刀》: same-battlefield opponent action/combat ability silence
    if (hooks.sasakiSilenceApplies(s, playerId)) {
      push({
        id: 'aura.sasaki.silence',
        labelZh: '禁行动/战斗能力',
        stacks: 1,
        tone: 'debuff',
        visibility: 'public',
        cleanup: 'expire_at_round_end',
        expiresAtRound: currentRound,
        summaryZh: '二之太刀：同战场对手本回合无法使用行动阶段与战斗阶段能力',
        iconKey: 'seal',
      });
    }

    // A8. Benkei 《仁王立姿》: global opponent category use ban (seal / np / copy)
    for (const o of ongoing) {
      if (o.abilityId !== USE_STANCE || o.controllerId === playerId || o.startRound !== currentRound) continue;
      if (hooks.isProtectedFromOpponentEffects(s, playerId, o.controllerId)) continue;
      for (const mod of o.ruleModifiers ?? []) {
        if (mod.definition.rule !== USE_CATEGORY_RULE || mod.definition.operation !== 'forbid') continue;
        const cat = str(mod.definition.value);
        if (cat === 'seal') {
          push({
            id: 'aura.benkei.forbid_seal',
            labelZh: '禁令咒',
            stacks: 1,
            tone: 'debuff',
            visibility: 'public',
            cleanup: 'expire_at_round_end',
            expiresAtRound: currentRound,
            summaryZh: '仁王立姿：本回合对手不可使用令咒',
            iconKey: 'seal',
          });
        } else if (cat === 'np') {
          push({
            id: 'aura.benkei.forbid_np',
            labelZh: '禁宝具',
            stacks: 1,
            tone: 'debuff',
            visibility: 'public',
            cleanup: 'expire_at_round_end',
            expiresAtRound: currentRound,
            summaryZh: '仁王立姿：本回合对手不可使用宝具',
            iconKey: 'seal',
          });
        } else if (cat === 'copy') {
          push({
            id: 'aura.benkei.forbid_copy',
            labelZh: '禁复制技能',
            stacks: 1,
            tone: 'debuff',
            visibility: 'public',
            cleanup: 'expire_at_round_end',
            expiresAtRound: currentRound,
            summaryZh: '仁王立姿：本回合对手不可使用【颉颃胜负】复制的技能',
            iconKey: 'seal',
          });
        }
      }
    }

    // A9. Ongoing & static card/skill/NP prohibitions (Achilles S2, Artoria Alt S2, Enkidu S2, Nursery S2, Helena S3)
    const originLabel = (origin: ReturnType<typeof publicImpact>) => origin
      ? (origin.controllerSeat !== undefined ? 'P' + origin.controllerSeat : '') + '《' + origin.name + '》 · '
      : '';
    const emitPlayForbid = (controllerId: PlayerId, m: RuleNode, cleanup: ProjectedToken['cleanup'], origin: ReturnType<typeof publicImpact>) => {
      if (m.operation !== 'forbid') return;
      const controller = s.players.find((p) => p.id === controllerId);
      if (!controller || controller.status !== 'active') return;
      if (controllerId !== playerId && hooks.isProtectedFromOpponentEffects(s, playerId, controllerId)) return;
      const scope = node(m.scope);
      const subject = str(scope.subject || scope.object);
      const selector = m.rule === 'skill_use' ? classifyAcceptedSkillUseForbidModifier(m) : undefined;
      if (selector === 'same_location_opponent_facedown_skill') {
        if (controllerId === playerId || !controller.locationId ||
            !presentInExactField(s, playerId, targetLoc, controller.locationId)) return;
      } else if (subject && !matchesScopeSubject(s, subject, controllerId, controller.locationId, playerId, targetLoc)) return;
      if (m.rule === 'use_skill_card') {
        push({
          id: 'aura.forbid_skill_card',
          labelZh: '禁止使用技能牌',
          stacks: 1,
          tone: 'debuff',
          visibility: 'public',
          cleanup,
          ...(cleanup === 'expire_at_round_end' ? { expiresAtRound: currentRound } : {}),
          summaryZh: originLabel(origin) + '本回合无法使用技能牌',
          iconKey: 'seal',
        });
      } else if (m.rule === 'play_card_attribute') {
        const attr = str(m.attribute ?? scope.attribute);
        if (attr) {
          push({
            id: `aura.forbid_attr.${attr}`,
            labelZh: `禁止使用${attr}`,
            stacks: 1,
            tone: 'debuff',
            visibility: 'public',
            cleanup,
            ...(cleanup === 'expire_at_round_end' ? { expiresAtRound: currentRound } : {}),
            summaryZh: originLabel(origin) + `禁止使用具有【${attr}】属性的牌`,
            iconKey: 'seal',
          });
        }
      } else if (m.rule === 'skill_use') {
        if (selector === 'same_location_true_name_off_attack') {
          push({
            id: 'aura.forbid_true_name_release',
            labelZh: '禁真名解放牌',
            stacks: 1,
            tone: 'debuff',
            visibility: 'public',
            cleanup,
            ...(cleanup === 'expire_at_round_end' ? { expiresAtRound: currentRound } : {}),
            summaryZh: originLabel(origin) + '同地点非攻击区且含【真名解放】的牌无法使用',
            iconKey: 'seal',
          });
        } else if (selector === 'same_location_opponent_facedown_skill') {
          push({
            id: 'aura.forbid_facedown_skill',
            labelZh: '禁暗置技能',
            stacks: 1,
            tone: 'debuff',
            visibility: 'public',
            cleanup,
            ...(cleanup === 'expire_at_round_end' ? { expiresAtRound: currentRound } : {}),
            summaryZh: originLabel(origin) + '同地点对手技能区内的暗置技能无法使用',
            iconKey: 'seal',
          });
        }
      }
    };

    for (const o of ongoing) {
      for (const mod of o.ruleModifiers ?? []) {
        emitPlayForbid(
          mod.controllerId,
          mod.definition,
          o.duration === 'this_round' ? 'expire_at_round_end' : 'while_source_active',
          mod.sourceCardId === o.sourceCardId && mod.controllerId === o.controllerId ? publicImpact(s,o) : undefined,
        );
      }
    }
    for (const source of s.cards) {
      if ((source.zone !== 'field' && source.zone !== 'attack_area') || !isCardActive(s, source.instanceId)) continue;
      const controller = s.players.find((p) => p.id === source.controllerPlayerId);
      if (!controller || controller.status !== 'active') continue;
      // Artoria Alter S2 《黑化诅咒》 requires controller mana < 8
      if (source.definitionId === 'servant.artoria-alt.skill.sc-artoria-alt-2' && controller.mana >= 8) continue;
      const def = r.pack.cards[source.definitionId];
      for (const ability of def?.abilities ?? []) {
        if ((ability.kind !== 'passive' && ability.kind !== 'residual') || ability.activation.trigger !== 'while_active') continue;
        for (const mod of ability.ruleModifiers ?? []) {
          emitPlayForbid(source.controllerPlayerId, mod, 'while_source_active',
            publicImpact(s,{sourceCardId:source.instanceId,controllerId:source.controllerPlayerId,abilityId:ability.id}));
        }
      }
    }

    // A10. Location resource gain forbidden (Skadi 《影之国》 & Hassanser 《静谧之舞》)
    if (isLocationResourceGainForbidden(s, playerId, 'mana')) {
      const atWorkshop = Boolean(targetLoc && getLocationById(s.map, s.locationConfig, targetLoc as LocationId)?.tags.includes('workshop'));
      if (atWorkshop && isLocationResourceGainForbidden(s, playerId, 'vp')) {
        push({
          id: 'aura.hassanser.workshop_forbid',
          labelZh: '工房禁战果/魔力',
          stacks: 1,
          tone: 'debuff',
          visibility: 'public',
          cleanup: 'expire_at_round_end',
          expiresAtRound: currentRound,
          summaryZh: '静谧之舞：本回合位于魔术工房时无法获得战果或魔力',
          iconKey: 'curse',
        });
      }
    }
    const castle = manaGainForbidSource(s, playerId);
    if (castle) {
      const ability = r.pack.cards[castle.definitionId]?.abilities.find(isAcceptedSourceLocationManaGainForbidAbility);
      const origin = ability && publicImpact(s, {
        sourceCardId: castle.instanceId, controllerId: castle.controllerPlayerId, abilityId: ability.id,
      });
      push({
        id: 'aura.skadi.forbid_mana',
        labelZh: '禁止获得魔力',
        stacks: 1,
        tone: 'debuff',
        visibility: 'public',
        cleanup: 'while_source_active',
        summaryZh: originLabel(origin) + '与施放者同地点时无法获得魔力',
        iconKey: 'mana',
      });
    }

    // A11. Anastasia 《血之城塞》 (when Territory Creation is active, same-location opponents lose non-skill Special text)
    for (const source of s.cards) {
      if (
        source.definitionId !== 'servant.anastasia.skill.sc-anastasia-2' ||
        !['field', 'attack_area'].includes(source.zone) ||
        !isCardActive(s, source.instanceId) ||
        source.controllerPlayerId === playerId
      ) {
        continue;
      }
      const controller = s.players.find((p) => p.id === source.controllerPlayerId);
      const hasTerritory = s.cards.some(
        (c) =>
          c.controllerPlayerId === source.controllerPlayerId &&
          c.definitionId === 'servant.anastasia.skill.sc-anastasia-1' &&
          ['field', 'attack_area'].includes(c.zone) &&
          isCardActive(s, c.instanceId),
      );
      if (
        hasTerritory &&
        controller?.status === 'active' &&
        controller.locationId &&
        controller.locationId === targetLoc &&
        !hooks.isProtectedFromOpponentEffects(s, playerId, controller.id)
      ) {
        push({
          id: 'aura.anastasia.suppress_special',
          labelZh: '非技能特殊失文字',
          stacks: 1,
          tone: 'debuff',
          visibility: 'public',
          cleanup: 'while_source_active',
          summaryZh: '残光、令人憎恶的血之城塞：同地点对手的非技能特殊攻击失去所有卡牌文字效果',
          iconKey: 'seal',
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 3. B-Class: High-Frequency Servant Marks, Counters & Forms (P0)
  // ---------------------------------------------------------------------------
  // Baobhan Sith 【分身】
  const echoes = powerEchoState(s)?.echoes ?? [];
  for (const echo of echoes) {
    if (echo.bodyId !== playerId) continue;
    push({
      id: `mark.baobhan.echo.${echo.id}`,
      labelZh: `分身（威${echo.power}）`,
      stacks: echo.power,
      tone: 'debuff',
      visibility: 'public',
      cleanup: 'manual',
      summaryZh: `芭万·希持有你的【分身】（锁定威力 ${echo.power}）`,
      iconKey: 'curse',
    });
  }

  // Brynhildr 【爱意 / 爱人】
  const ownBrynBond = brynBond(s, playerId);
  if (ownBrynBond?.targetId) {
    push({
      id: 'mark.brynhildr.bond',
      labelZh: '爱意',
      stacks: 1,
      tone: 'neutral',
      visibility: isRevealed ? 'public' : 'owner_only',
      cleanup: 'manual',
      summaryZh: `已与目标坠入【爱意】`,
      iconKey: 'star',
    });
  }
  for (const pl of s.players) {
    if (pl.id === playerId) continue;
    const bond = brynBond(s, pl.id);
    if (bond?.targetId === playerId && r.revealedServants.includes(pl.id)) {
      push({
        id: 'mark.brynhildr.lover',
        labelZh: '爱人',
        stacks: 1,
        tone: 'neutral',
        visibility: 'public',
        cleanup: 'manual',
        summaryZh: '被布伦希尔德选为【爱人】',
        iconKey: 'star',
      });
      break;
    }
  }

  // Suzuka 【才智】
  const divineLegacy = hooks.structuredCounterValue(s, playerId, 'lostbelt.divine-ocean.legacy');
  if (divineLegacy > 0) {
    push({
      id: 'lostbelt.divine-ocean.legacy', labelZh: '神之遗产', stacks: divineLegacy,
      tone: 'neutral', visibility: 'public', cleanup: 'permanent', iconKey: 'star',
      summaryZh: '神代巨神海洋：行动阶段按事件能力支付。每3个换1点合计威力（上限3），每4个换1点魔力。',
    });
  }

  const suzukaWisdom = hooks.structuredCounterValue(s, playerId, 'servant.suzuka:wisdom');
  if (suzukaWisdom > 0) {
    push({
      id: 'mark.suzuka.wisdom',
      labelZh: '才智',
      stacks: suzukaWisdom,
      tone: 'buff',
      visibility: isRevealed ? 'public' : 'owner_only',
      cleanup: 'permanent',
      summaryZh: `当前持有 ${suzukaWisdom} 点【才智】`,
      iconKey: 'star',
    });
  }

  // Musashi 【天元】 & 【六道五轮】
  const tengenFaces = effectiveTengenFaces(s, playerId);
  if (tengenFaces.length > 0) {
    const labelZh = tengenFaces.length >= 2 ? '天元·阴阳' : tengenFaces[0] === 'yin' ? '天元·阴' : '天元·阳';
    push({
      id: 'mark.musashi.tengen',
      labelZh,
      stacks: tengenFaces.length,
      tone: 'buff',
      visibility: 'public',
      cleanup: 'permanent',
      summaryZh:
        tengenFaces.length >= 2
          ? '天元同时处于【阴】和【阳】状态'
          : tengenFaces[0] === 'yin'
            ? '天元处于【阴】面：基本威力2的攻击获得极意'
            : '天元处于【阳】面：基本威力5的攻击获得登峰',
      iconKey: 'star',
    });
  }
  const musashiWheels = wheelCount(s, playerId);
  if (musashiWheels > 0) {
    const acquired = (['earth', 'wind', 'water', 'fire', 'void'] as const)
      .filter((w) => hasWheel(s, playerId, w))
      .map((w) => WHEEL_NAMES_ZH[w])
      .join('/');
    push({
      id: 'mark.musashi.wheels',
      labelZh: '五轮',
      stacks: musashiWheels,
      tone: 'buff',
      visibility: 'public',
      cleanup: 'permanent',
      summaryZh: `已获得六道五轮标记（${musashiWheels}/5）：${acquired}`,
      iconKey: 'star',
    });
  }

  // Morgan 【狂战士·止境】 & Molay 【降临者】
  if (hooks.morganAvalonActive(s, playerId)) {
    push({
      id: 'mark.morgan.berserker',
      labelZh: '狂战士·止境',
      stacks: 1,
      tone: 'buff',
      visibility: 'public',
      cleanup: 'expire_at_round_end',
      expiresAtRound: currentRound,
      summaryZh: '来自止境：本回合成为【狂战士】，魔术攻击与远隔操作获得宝具属性与 +3 威力',
      iconKey: 'flame',
    });
  }
  if (hooks.molayIsForeigner(s, playerId)) {
    const fridayActive = hooks.molayFridayActive(s, playerId);
    push({
      id: 'mark.molay.foreigner',
      labelZh: fridayActive ? '女性降临者' : '降临者',
      stacks: 1,
      tone: 'neutral',
      visibility: 'public',
      cleanup: fridayActive ? 'while_source_active' : 'expire_at_round_end',
      summaryZh: fridayActive ? '13号星期五：雅克当前处于【女性】【降临者】形态' : '当前处于【降临者】形态',
      iconKey: 'star',
    });
  }
  const molayTemptSource = s.cards.find(
    (c) =>
      c.definitionId === 'servant.molay.skill.sc-molay-3' &&
      c.ownerPlayerId === c.controllerPlayerId &&
      r.usedAbilities[JSON.stringify(['molay-tempted', c.instanceId, playerId])] === currentRound + 1,
  );
  if (molayTemptSource) {
    push({
      id: 'mark.molay.tempted',
      labelZh: '已被劝诱',
      stacks: 1,
      tone: 'neutral',
      visibility: 'public',
      cleanup: 'expire_at_round_end',
      expiresAtRound: currentRound,
      ...(molayTemptSource.visibility.scope === 'public' ? { sourceCardInstanceId: molayTemptSource.instanceId } : {}),
      summaryZh: '堕落的授职：下回合开始时创造并激活一张临时的【领域外生命】',
      iconKey: 'star',
    });
  }
  for (const source of s.cards) {
    if (source.definitionId !== 'servant.nursery.skill.sc-nursery-3' || source.zone !== 'attack_area') continue;
    const cs = r.cardState[source.instanceId];
    if (!cs?.active || cs.faceDown || cs.playedAtSequence === undefined) continue;
    const prefix = JSON.stringify(['nursery-grief-recipient', source.instanceId, cs.playedAtSequence]).slice(0, -1) + ',';
    for (const [key, value] of Object.entries(r.abilityUsage)) {
      if (value !== 1 || !key.startsWith(prefix)) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(key);
      } catch {
        continue;
      }
      if (!Array.isArray(parsed) || parsed.length !== 5) continue;
      const griefDefId = typeof parsed[3] === 'string' ? parsed[3] : '';
      const recipientId = typeof parsed[4] === 'string' ? parsed[4] : '';
      if (!griefDefId || !recipientId) continue;
      const BASIC_ZH_NAMES: Readonly<Record<string, string>> = {
        'basic.strength.2': '力量攻击2', 'card.cardb1': '力量攻击2',
        'basic.strength.3': '力量攻击3', 'card.cardb2': '力量攻击3',
        'basic.strength.4': '力量攻击4', 'card.cardb3': '力量攻击4',
        'basic.strength.5': '力量攻击5', 'card.cardb4': '力量攻击5',
        'basic.agility.2': '敏捷攻击2', 'card.cardq1': '敏捷攻击2',
        'basic.agility.3': '敏捷攻击3', 'card.cardq2': '敏捷攻击3',
        'basic.agility.4': '敏捷攻击4', 'card.cardq3': '敏捷攻击4',
        'basic.agility.5': '敏捷攻击5', 'card.cardq4': '敏捷攻击5',
        'basic.magecraft.2': '魔术攻击2', 'card.carda1': '魔术攻击2',
        'basic.magecraft.3': '魔术攻击3', 'card.carda2': '魔术攻击3',
        'basic.magecraft.4': '魔术攻击4', 'card.carda3': '魔术攻击4',
        'basic.magecraft.5': '魔术攻击5', 'card.carda4': '魔术攻击5',
        'basic.luck': '幸运', 'card.luck': '幸运', 'card.cardluck': '幸运',
        'basic.surveil': '急行', 'card.cardsurveil': '急行',
        'basic.preparation': '远隔操作', 'card.cardpreparation': '远隔操作',
      };
      const griefNameZh = BASIC_ZH_NAMES[griefDefId] ?? r.pack.cards[griefDefId]?.name ?? griefDefId;
      if (playerId === recipientId) {
        push({
          id: `mark.nursery.grief.recipient.${source.instanceId}`,
          labelZh: `殇：${griefNameZh}`,
          stacks: 1,
          tone: 'debuff',
          visibility: 'public',
          cleanup: 'while_source_active',
          summaryZh: `炸脖龙：童谣已将【${griefNameZh}】作为【殇】展示并洗入你的牌库（战斗结束时交战对手控制相同攻击将关闭炸脖龙）`,
          iconKey: 'seal',
        });
      }
      if (playerId === source.controllerPlayerId) {
        push({
          id: `mark.nursery.grief.source.${source.instanceId}`,
          labelZh: `殇：${griefNameZh}`,
          stacks: 1,
          tone: 'neutral',
          visibility: 'public',
          cleanup: 'while_source_active',
          summaryZh: `炸脖龙：当前【殇】为【${griefNameZh}】（已洗入对方牌库），战斗结束时交战对手控制相同攻击则关闭此牌`,
          iconKey: 'star',
        });
      }
    }
  }
  for (const source of s.cards) {
    if (
      source.definitionId !== 'servant.artoria-alt.skill.sc-artoria-alt-1' ||
      source.controllerPlayerId !== playerId ||
      source.zone !== 'attack_area'
    ) continue;
    const cs = r.cardState[source.instanceId];
    const streak = r.consecutivePlayRounds[source.instanceId] ?? 0;
    if (!cs?.active || cs.faceDown || streak < 1) continue;
    push({
      id: 'mark.artoria_alt.consecutive_play',
      labelZh: `风王铁锤 连打 ${streak} 回合`,
      stacks: streak,
      tone: 'buff',
      visibility: 'public',
      cleanup: 'while_source_active',
      summaryZh: `誓约胜利之剑：已连续打出 ${streak} 回合，行动阶段花费 4 点魔力发动风王铁锤可获得 +${streak * 3} 威力`,
      iconKey: 'power',
    });
  }

  const buriedEvents = nitocrisBuriedEventsOf(s, playerId);
  if (buriedEvents.length > 0) {
    const totalVp = buriedEvents.reduce((sum, row) => sum + (Number.isSafeInteger(row.printedVp) ? row.printedVp : 0), 0);
    const details = buriedEvents.map((row) => {
      const defId = row.placement.eventCardId;
      const nameZh = r.pack.cards[defId]?.name ?? defId;
      return `《${nameZh}》(${row.printedVp}战果)`;
    });
    push({
      id: 'nitocris.buried_events',
      labelZh: '已埋葬事件',
      stacks: buriedEvents.length,
      tone: 'buff',
      visibility: 'public',
      cleanup: 'permanent',
      summaryZh: `已【埋葬】${buriedEvents.length} 张事件牌：${details.join('、')}（合计 ${totalVp} 战果）`,
      iconKey: 'star',
    });
  }

  // ---------------------------------------------------------------------------
  // 4. C-Class: Cross-Phase Protections, Immunities & Warnings (P0)
  // ---------------------------------------------------------------------------
  // Movement lock (Ruler Seal / persistent rule)
  // Do not leak Ivan's unrevealed《魔兽外形》to opponents/spectators before it is publicly shown.
  const hasPublicMovementLock =
    rulerSealMovementLocked(s, playerId) ||
    ivanBeastFormMovementLockedPublicly(s, playerId) ||
    (movementLockedByPersistentRule(s, playerId) && !ivanBeastFormMovementLocked(s, playerId));
  const hasPrivateIvanMovementLock = !hasPublicMovementLock && ivanBeastFormMovementLocked(s, playerId);
  if (hasPublicMovementLock || hasPrivateIvanMovementLock) {
    push({
      id: 'guard.movement_locked',
      labelZh: '无法移动',
      stacks: 1,
      tone: 'debuff',
      visibility: hasPublicMovementLock ? 'public' : 'owner_only',
      cleanup: 'expire_at_round_end',
      expiresAtRound: currentRound,
      summaryZh: '本回合无法移动',
      iconKey: 'seal',
    });
  }

  // Defeat immunity (Carmilla / Nitocris / Suzuka / Ishtar / Napoleon)
  const defeatImmune =
    r.effectDefeatImmunityRoundByPlayer?.[playerId] === currentRound ||
    (targetLoc !== undefined && isBattlefieldLoc(s, targetLoc) && immuneToEffectDefeat(s, playerId, targetLoc));
  if (defeatImmune) {
    push({
      id: 'guard.immune_defeat',
      labelZh: '无视败北',
      stacks: 1,
      tone: 'buff',
      visibility: 'public',
      cleanup: 'expire_at_round_end',
      expiresAtRound: currentRound,
      summaryZh: '本回合无视【败北】效果',
      iconKey: 'shield',
    });
  }

  // Opponent ability immunity (Bedivere S2 / Siegfried S1)
  const hasOpponentAbilityImmunity = ongoing.some(
    (o) =>
      o.controllerId === playerId &&
      o.ruleModifiers.some(
        (m) => m.definition.rule === 'opponent_ability_effects' && m.definition.operation === 'ignore',
      ),
  );
  if (hasOpponentAbilityImmunity) {
    push({
      id: 'guard.opponent_ability_immunity',
      labelZh: '免受他能力影响',
      stacks: 1,
      tone: 'buff',
      visibility: 'public',
      cleanup: 'expire_at_round_end',
      expiresAtRound: currentRound,
      summaryZh: '不受其他玩家能力影响直至回合结束',
      iconKey: 'shield',
    });
  }

  // Opponent power reduction immunity (Altera S1 / Anastasia S3)
  const hasPowerReductionImmunity = ongoing.some(
    (o) =>
      o.controllerId === playerId &&
      o.ruleModifiers.some(
        (m) => m.definition.rule === 'opponent_power_reduction' && m.definition.operation === 'ignore',
      ),
  );
  if (hasPowerReductionImmunity) {
    push({
      id: 'guard.power_reduction_immunity',
      labelZh: '防减威',
      stacks: 1,
      tone: 'buff',
      visibility: 'public',
      cleanup: 'expire_at_round_end',
      expiresAtRound: currentRound,
      summaryZh: '威力不能被其他玩家的能力减少',
      iconKey: 'shield',
    });
  }

  // ---------------------------------------------------------------------------
  // 5. D-Class: High-Frequency Ongoing Numeric / Play / Terrain Modifiers (P0)
  // ---------------------------------------------------------------------------
  // Orion S1 post-activation basic attack power bonus
  const orionBuff = (r.postActivationBasicPowerBuffs ?? []).find(
    (b) => b.round === currentRound && b.controllerId === playerId && b.basicPowerBonus > 0,
  );
  if (orionBuff) {
    push({
      id: 'mod.orion.basic_power',
      labelZh: `基础攻击 +${orionBuff.basicPowerBonus}威`,
      stacks: orionBuff.basicPowerBonus,
      tone: 'buff',
      visibility: 'public',
      cleanup: 'expire_at_round_end',
      expiresAtRound: currentRound,
      summaryZh: `触及月亮的猎人：后续打出的基础攻击威力 +${orionBuff.basicPowerBonus}`,
      iconKey: 'power',
    });
  }

  // Round play bonuses (e.g. Caster Gil 《王之号炮》)
  const extraPlays = dueRoundPlayBonuses(s, playerId).length;
  if (extraPlays > 0) {
    push({
      id: 'mod.round_play_bonus',
      labelZh: `追加出牌 +${extraPlays}`,
      stacks: extraPlays,
      tone: 'buff',
      visibility: 'public',
      cleanup: 'expire_at_round_end',
      expiresAtRound: currentRound,
      summaryZh: `本回合常规出牌可额外追加打出 ${extraPlays} 张牌`,
      iconKey: 'star',
    });
  }

  // Barghest S3 《吞天食日》 play pool restriction
  if (r.restrictedActionTurnPlayByPlayer?.[playerId]?.round === currentRound) {
    push({
      id: 'mod.barghest.play_pool',
      labelZh: '吞天食日·出牌限制',
      stacks: 1,
      tone: 'neutral',
      visibility: 'public',
      cleanup: 'expire_at_round_end',
      expiresAtRound: currentRound,
      summaryZh: '本回合仅可打出吞天食日抽取的牌，或弃置其中特殊牌以减2费打出技能',
      iconKey: 'seal',
    });
  }

  // Terrain multiplier (Gil S2 / Robin S2 / Tomoe S2 / Vlad S1 / Nitocris S1 / Skadi S2)
  let maxTerrainMultiplier = 1;
  for (const o of ongoing) {
    if (o.controllerId !== playerId) continue;
    for (const mod of o.ruleModifiers ?? []) {
      if (mod.definition.rule !== 'terrain.multiplier') continue;
      const mult = Number(mod.definition.value ?? mod.definition.multiplier ?? 1);
      if (Number.isFinite(mult) && mult > maxTerrainMultiplier) maxTerrainMultiplier = mult;
    }
  }
  if (maxTerrainMultiplier > 1) {
    push({
      id: 'mod.terrain_multiplier',
      labelZh: `地利 ×${maxTerrainMultiplier}`,
      stacks: maxTerrainMultiplier,
      tone: 'buff',
      visibility: 'public',
      cleanup: 'expire_at_round_end',
      expiresAtRound: currentRound,
      summaryZh: `本回合地利变为 ${maxTerrainMultiplier} 倍`,
      iconKey: 'star',
    });
  }

  // ---------------------------------------------------------------------------
  // 6. Authoritative Statuses & Player Status Keys (100% Chinese localized)
  // ---------------------------------------------------------------------------
  for (const st of statusesOf(s)) {
    if (
      (st.targetPlayerId ?? st.sourceControllerId) !== playerId ||
      seen.has(st.id) ||
      (st.targetPlayerId !== undefined && !(st.id===ROMULUS_DISARM ? disarmedByRomulus(s,playerId) :
        st.id===ROMULUS_ROME ? hasRome(s,playerId) : hasPlayerStatus(s, playerId, st.id)))
    ) {
      continue;
    }
    const loc = localizeStatusKey(st.id, hooks.inferTokenIconKey);
    push({
      id: st.id,
      labelZh: loc.labelZh,
      stacks: st.stacks,
      tone: loc.tone,
      visibility: 'public',
      cleanup: st.id===ROMULUS_ROME?'permanent':st.expiresAtRound !== undefined ? 'expire_at_round_end' : 'while_source_active',
      ...(st.expiresAtRound !== undefined ? { expiresAtRound: st.expiresAtRound } : {}),
      ...(loc.summaryZh ? { summaryZh: loc.summaryZh } : {}),
      iconKey: loc.iconKey,
    });
  }

  for (const key of r.playerStatusKeysByPlayer?.[playerId] ?? []) {
    if (seen.has(key)) continue;
    const loc = localizeStatusKey(key, hooks.inferTokenIconKey);
    push({
      id: key,
      labelZh: loc.labelZh,
      stacks: 1,
      tone: loc.tone,
      visibility: 'public',
      cleanup: 'permanent',
      ...(loc.summaryZh ? { summaryZh: loc.summaryZh } : {}),
      iconKey: loc.iconKey,
    });
  }

  return tokens.length ? tokens : undefined;
}
