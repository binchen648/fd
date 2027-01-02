import type { ProjectedVisualEvent } from '@fd/rules/match-session';
import type { InspectableCard } from '../../../state/playtest-fixture-loader';
import { confirmedEffect, visibleEffectFace } from '../TableEffectCues';
import { isTerminal, orderedVisuals } from '../table-visual-stream';
import type { F06ATraceableLogEntry } from './f06a-types';

export const journalLabels = {
  action: '行动', ability: '能力与被动', resource: '资源', battle: '战斗', exception: '取消与受阻',
};
export type JournalCategory = keyof typeof journalLabels;
export type JournalContext = {
  cardsById: ReadonlyMap<string, InspectableCard>;
  locationLabelById: ReadonlyMap<string, string>;
  playerLabelById: ReadonlyMap<string, string>;
};
type Ref = { id: string; label: string };

export function publicFace(context: JournalContext, id: unknown) {
  const card = typeof id === 'string' ? visibleEffectFace(context.cardsById.get(id)) : undefined;
  return card?.visibility === '公开' && card.instanceId === id ? card : undefined;
}

export function knownRefs(ids: readonly unknown[], labels: ReadonlyMap<string,string>): Ref[] {
  return [...new Set(ids)].flatMap(id => {
    if (typeof id !== 'string') return [];
    const label = labels.get(id);
    return label ? [{ id, label }] : [];
  });
}

const phases = new Map(Object.entries({
  round_start:'回合开始', preparation:'准备', advance:'前哨', action:'行动',
  battle:'战斗', cleanup:'清理', round_end:'回合结束',
}));
export const phaseTitle = (phase?: string) => phase && phases.get(phase);

// Never parse log.message: it often contains raw instance ids, hidden choices or internal codes.
const actionNames = new Map(Object.entries({
  play_card:'提交出牌', confirm_staged_attack:'提交攻击', activate_ability:'提交发动请求',
  resolve_response:'提交响应', decline_this_window:'放弃响应', choose_target:'提交选择',
  use_command_spell:'提交令咒', deploy_player:'提交部署', move_player:'提交移动',
  stage_attack_card:'准备出牌', unstage_attack_card:'撤回备选牌',
}));
const records = new Map(Object.entries({
  session_start:'对局开始', round_start:'回合开始', round_end:'回合结束', round_restarted:'重新开始本回合',
  phase_started:'阶段开始', player_deployed:'完成部署', player_moved:'完成移动', deployment_location_chosen:'选定部署地点',
  deployment_bid_paid:'支付竞价', player_passed:'结束行动', ai_passed:'结束行动', human_auto_passed:'无可用行动',
  priority_changed:'行动权交接', paused:'等待下一步', ai_decision:'人机选择行动', replay_restored:'恢复对局',
  event_deck_recycled:'洗回事件牌', event_deck_empty:'事件牌库已空', event_drawn:'抽取事件牌',
  event_placed:'放置事件牌', event_revealed:'揭示事件牌', situation_applied:'局势生效',
  situation_pre_discard:'烧毁起始局势牌', rani_situation_burned:'占星术：烧毁并更换一张局势牌', round_cards_discarded:'清理局势与事件牌',
  attached_card_returned:'附属牌返回', attack_area_skill_closed:'关闭技能牌',
  attack_area_card_discarded:'攻击牌进入弃牌堆', temporary_remove_returned:'移出的牌返回',
  workshop_deployment_mana_awarded:'工房部署补给', player_deck_recycled:'弃牌洗回牌库',
  battle_decisions_completed:'完成战斗选择', battle_resolved:'战斗结束', battle_scored:'战斗计分',
  battle_post_scoring_barrier_open:'进入战后处理', battle_result_event_dispatched:'战果已公布',
  battle_first_loss_event_dispatched:'本回合首次战败', battle_terminal_event_dispatched:'战后处理',
  standard_round_end_resolved:'回合结算', final_scoring:'最终计分', elimination_batch_resolved:'淘汰结算',
  directive_consumed:'完成裁定', directive_recorded:'记录裁定', ability_activated:'能力发动',
  passive_triggered:'被动触发', ability_negated:'能力被抵消', play_public:'明置出牌', play_hidden:'暗置出牌',
  recon_vp:'侦察战果', location_vp:'地点战果', effect_vp:'效果战果',
}));
export function describeLog(type: string, payload: Record<string, unknown>, commandType?: string): {
  category: JournalCategory; message: string;
} {
  if (type === 'dispatch_rejected') return {category:'exception', message:'操作未获准'};
  if (type === 'dispatch_ok') return {
    category: commandType === 'decline_this_window' ? 'exception'
      : ['activate_ability','resolve_response','use_command_spell'].includes(commandType ?? '') ? 'ability' : 'action',
    message: actionNames.get(commandType ?? '') ?? '提交行动',
  };
  if (type === 'cards_drawn') {
    const n = Array.isArray(payload.drawn) ? payload.drawn.length : payload.drawCount;
    return { category:'resource', message: typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? '抽牌 ' + n + ' 张' : '抽牌' };
  }
  const category = type === 'ability_negated' ? 'exception'
    : /^(ability_|passive_|trigger_|effect_)/.test(type) ? 'ability'
    : /^(battle_|elimination_|final_scoring|standard_round_end)/.test(type) ? 'battle'
    : /(_vp$|^deployment_bid_paid$|^workshop_deployment_mana_awarded$|^player_deck_recycled$)/.test(type) ? 'resource'
    : 'action';
  return { category, message: records.get(type) ?? '对局进展' };
}

// This stream has no round or session log cursor. Never join it to a command by order.
export function recentJournalEffects(events: readonly ProjectedVisualEvent[], ctx: JournalContext, covered: ReadonlySet<string> = new Set()): F06ATraceableLogEntry[] {
  const seen = new Set<string>();
  const rows: F06ATraceableLogEntry[] = [];
  const ordered = orderedVisuals(events).reverse();
  const terminals = ordered.filter(isTerminal);
  // One action can echo its decision's exact outcome. Group only that direct,
  // single-child lineage, never two sibling actions or unrelated lookalikes.
  const keyOf = (chain: string, node: string) => JSON.stringify([chain, node]);
  const children = new Map<string, Set<string>>();
  const latest = new Map<string, typeof terminals[number]>();
  for (const t of terminals) {
    const key = keyOf(t.chainId!,t.nodeId!);
    if (latest.has(key)) continue;
    latest.set(key,t);
    if (!t.parentNodeId) continue;
    const parent = keyOf(t.chainId!,t.parentNodeId);
    if (!children.has(parent)) children.set(parent,new Set());
    children.get(parent)!.add(t.nodeId!);
  }
  const signature = (t: typeof terminals[number]) => JSON.stringify([
    t.resolutionStatus, t.effectOutcome, t.actorPlayerId, t.cardInstanceId, t.abilityId, t.abilityCategory,
    t.targetCardInstanceIds, t.affectedLocationIds, t.targetPlayerIds, t.negatedByNodeId,
  ]);
  const grouped = new Set<string>();
  for (const t of latest.values()) {
    if (!t.parentNodeId || t.responseCardInstanceId || !t.cardInstanceId || !confirmedEffect(t)) continue;
    const parentKey = keyOf(t.chainId!,t.parentNodeId);
    const parent = latest.get(parentKey);
    if (!parent || parent.responseCardInstanceId || children.get(parentKey)?.size !== 1 ||
        parent.seq <= t.seq || signature(parent) !== signature(t)) continue;
    grouped.add(keyOf(t.chainId!,t.nodeId!));
  }
  for (const ev of ordered) {
    let message: string;
    let abilityNumber: number|undefined;
    let category: JournalCategory;
    let sourceCard: InspectableCard | undefined;
    let affectedCards: InspectableCard[] = [];
    let locations: Ref[] = [];
    let targets: Ref[] = [];
    if (isTerminal(ev)) {
      const key = keyOf(ev.chainId!,ev.nodeId!);
      if (ev.resolutionStatus==='declined' || covered.has(ev.nodeId!) || seen.has(key) || grouped.has(key)) continue;
      seen.add(key);
      const outcome = confirmedEffect(ev);
      message = ev.resolutionStatus === 'cancelled' ? '行动中止'
        : outcome === 'blocked' ? '效果被抵抗' : outcome === 'partial' ? '部分效果被抵抗'
        : outcome === 'applied' ? '效果生效' : outcome === 'no_change' ? '未产生变化' : '处理完毕';
      category = ev.resolutionStatus !== 'resolved' || outcome === 'partial' ? 'exception' : 'ability';
      sourceCard = publicFace(ctx, ev.responseCardInstanceId ?? ev.cardInstanceId);
      if (ev.visibility!=='owner_only' && sourceCard && outcome && outcome!=='no_change' &&
          Number.isSafeInteger(ev.publicAbilityNumber) && Number(ev.publicAbilityNumber)>0) abilityNumber=ev.publicAbilityNumber;
      if (outcome && outcome !== 'no_change') {
        affectedCards = [...new Set(ev.targetCardInstanceIds ?? [])].flatMap(id => publicFace(ctx,id) ?? []);
        locations = knownRefs(ev.affectedLocationIds ?? [],ctx.locationLabelById);
        targets = knownRefs(ev.targetPlayerIds ?? [],ctx.playerLabelById);
      }
    } else if (ev.kind==='skill_effect_feedback' && ev.visibility!=='owner_only' && ev.attackCardRoutes?.length) {
      sourceCard=publicFace(ctx,ev.cardInstanceId);
      if (!sourceCard) continue;
      const routes=ev.attackCardRoutes.flatMap(route=>{
        const deck=ctx.playerLabelById.get(route.deckPlayerId);
        const recipient=ctx.playerLabelById.get(route.destinationPlayerId);
        if (!deck || !recipient || !Number.isSafeInteger(route.count) || route.count<=0) return [];
        const dest=route.destination==='attack_area' ? '攻击区' : route.destination==='discard' ? '弃牌堆' : undefined;
        return dest ? [deck+' 牌库 '+route.count+' 张 → '+recipient+' '+dest] : [];
      });
      if (!routes.length) continue;
      category='ability';
      message=routes.join(' · ');
      locations=knownRefs([ev.locationId],ctx.locationLabelById);
    } else if (ev.kind === 'hand_all_dark_fallback' && ev.visibility !== 'owner_only') {
      category = 'action';
      message = ev.summaryZh || '因事件牌限制该玩家无法全部明置打牌';
      locations = knownRefs([ev.locationId], ctx.locationLabelById);
    } else if (ev.kind === 'resource_delta' && ev.resource && typeof ev.delta === 'number' && Number.isFinite(ev.delta) && ev.delta !== 0) {
      const label = ({MANA:'魔力', VP:'战果', POWER:'威力'})[ev.resource];
      if (!label) continue;
      category = 'resource';
      message = label + (ev.delta > 0 ? ' +' : ' ') + ev.delta;
      locations = knownRefs([ev.locationId],ctx.locationLabelById);
      targets = knownRefs(ev.targetPlayerIds ?? [],ctx.playerLabelById).filter(t => t.id !== ev.actorPlayerId);
    } else continue;
    const actor = knownRefs([ev.actorPlayerId],ctx.playerLabelById)[0];
    const involved=[...targets,...locations].map(ref=>ref.label).concat(affectedCards.map(c=>'《'+c.name+'》'));
    // A missing ordinal cannot identify an ability. Announce only the confirmed outcome.
    const resistance=isTerminal(ev) && ev.visibility!=='owner_only' && sourceCard && actor &&
      ['blocked','partial'].includes(confirmedEffect(ev) ?? '') ? message : undefined;
    const visualSpeech=sourceCard && actor && (abilityNumber || ev.kind==='skill_effect_feedback')
      ? [abilityNumber ? actor.label+' · 《'+sourceCard.name+'》（第'+abilityNumber+'项）' : '《'+sourceCard.name+'》',
          message,involved.length ? '涉及 '+involved.join('、') : ''].filter(Boolean).join(' · ') : resistance;
    rows.push({id:'recent:' + ev.seq, visualSeq:ev.seq, visualSpeech, type:ev.kind, category, message, actorPlayerId:actor?.id, actorLabel:actor?.label,
      sourceCard, affectedCards, locations, targets});
  }
  return rows;
}
