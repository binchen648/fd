import { griefInspection, OLGA_GRIEF_FACE, publishedNativeGrief } from './olga-grief-lane';
import { applyProjectedAttributes } from './projected-attributes';
import { caulesThunderFace } from './caules-thunder-face';
import { projectedSionTrainingCover, projectedSionTrainingPreview, projectedSionTrainingTitle, withSionTrainingDetails } from './sion-training-display';
import { genericRulerSealInspection } from './ruler-seal-inspection';
import { publicMasterRules } from './public-master-rules';
import { attackIds, cardKeywords } from './table-projection';
import { projectCurrentBoardEvents } from './current-event-placements';
import { canShowGrantedAscension, reservedAscensionIdentity } from './ascension-access';
import {inspectableSituation,situationFixture} from './situation-projection';
import { buildMasterSpecialDeckView } from './master-special-deck';
import {
  type LegalAction,
} from '@fd/rules/ability-client';
import {
  createMatchSession,
  type MatchSession,
} from '@fd/rules/match-session';
import type { GameState as RulesGameState } from '@fd/rules/schema/game';

import contentLibrary from '../../../../data/generated/fd-playtest-v1.content-library.json';

import type {
  ClientAvailableAction,
  InspectableCard,
  PlaytestClientFixture,
  ServantDeckView,
} from './playtest-fixture-loader';
import { inspectableTemporaryAttack } from './temporary-attack-face';
import { copiedSkillFace } from './copied-skill-face';
import { resolveCardImageUrl, resolveEntityImageUrl, resolvePrintedAttackFace, withBaseAssetUrl, MOON_CELL_BACKGROUND_URL } from './fd-asset-registry';
import { classifyCardPlay } from '@fd/rules/ability-interpreter';

type ExecutableCard = {
  id: string;
  name: string;
  cardType: string;
  initialPlacement?: string;
  printedText?: string;
  cardFace?: {
    cost?: unknown;
    basePower?: unknown;
    attributes?: string[];
  };
  playTiming?: { phase?: string };
  abilities?: Array<{
    printedClause?: string;
    effects?: Array<{ type?: string; rule?: string; face?: string }>;
    targets?: Array<{
      id?: string;
      type?: string;
      scope?: { zone?: string };
      count?: { min?: number; max?: number };
      constraints?: Array<{ type?: string; locationKind?: string }>;
    }>;
  }>;
};

type ExecutableCharacter = {
  id: string;
  name: string;
  class?: string;
  kind: 'master' | 'servant';
  cardIds: string[];
  excludedCards?: Array<{
    id: string;
    name: string;
    reason?: string;
  }>;
};

const executableRules = (contentLibrary as unknown as {
  rules: {
    cards: Record<string, ExecutableCard>;
    characters: Record<string, ExecutableCharacter>;
    decks: Record<string, string[]>;
  };
}).rules;

function executableCard(cardId: string): ExecutableCard {
  const card = executableRules.cards[cardId];
  if (!card) throw new Error(`Executable pack is missing client-visible card ${cardId}`);
  return card;
}



const attributeLabels: Record<string, string> = {
  strength: '力量',
  agility: '敏捷',
  magecraft: '魔术',
  magic: '魔术',
  special: '特殊',
  noble_phantasm: '宝具',
};

const namedBasicAttackIds = new Set([
  'basic.preparation',
  'basic.surveil',
  'basic.luck',
  'card.luck',
]);



const locationLabels = {
  miyama_town: '深山町',
  shinto: '新都',
  magic_workshop: '魔术工房',
  recon: '侦察',
  moon_holy_grail: '盈月大圣杯',
} as const;

const phaseLabels: Record<string, string> = {
  round_start: '回合开始',
  preparation: '准备阶段',
  advance: '前哨阶段',
  action: '行动阶段',
  battle: '战斗阶段',
  cleanup: '清理阶段',
  round_end: '回合结束',
};

const phaseOrder = ['round_start', 'preparation', 'advance', 'action', 'battle', 'cleanup', 'round_end'];

function cardTypeLabel(cardType: string): string {
  return {
    servant_skill: '从者技能',
    master_skill: '御主技能',
    command_spell: '令咒',
    servant_attack: '从者攻击牌',
    basic_attack: '基础攻击牌',
    master_deck_card: '御主牌库牌',
    servant_deck_card: '从者牌库牌',
  }[cardType] ?? cardType;
}

function formatPrintedScalar(value: unknown, expression?: string): number | string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'number' || typeof value === 'string') return value;
  if (typeof value === 'object') {
    const printedExpression = (value as { printedExpression?: unknown }).printedExpression;
    if (typeof printedExpression === 'number' || typeof printedExpression === 'string') return printedExpression;
    const formula = (value as { formula?: unknown }).formula;
    if (typeof formula === 'number' || typeof formula === 'string') return formula;
    // Printed X is supplied by the display record in the same production bundle.
    // Do not stringify the Runtime expression AST as "[object Object]".
    return expression || '动态值';
  }
  return String(value);
}

function systemTargetNotes(card: ExecutableCard): string[] {
  const notes: string[] = [];
  for (const ability of card.abilities ?? []) {
    for (const target of ability.targets ?? []) {
      if (target.type === 'location') {
        const constraints = target.constraints ?? [];
        const anyLocation = constraints.some((constraint) => constraint.type === 'any_enabled_location');
        const excludesWorkshop = constraints.some((constraint) =>
          constraint.type === 'not_location_kind' && constraint.locationKind === 'workshop',
        );
        if (anyLocation && excludesWorkshop) {
          notes.push('系统目标窗口：可选择除魔术工房外的地点；“移动至”不会包含当前所在地。');
        }
      }
      if (target.type === 'card_instance' && target.scope?.zone === 'deck') {
        const min = target.count?.min ?? 1;
        const max = target.count?.max ?? min;
        notes.push(`系统目标窗口：从自己的牌库中选择 ${min === max ? min : `${min}-${max}`} 张牌。`);
      }
    }
  }
  return [...new Set(notes)];
}

function inspectableFromRaw(
  card: ExecutableCard,
  instanceId: string,
  ownerLabel: string,
  visibility: string,
  runtimeOnly = false,
): InspectableCard {
  const compiledCard = runtimeOnly ? card : executableCard(card.id);
  const displayCard = runtimeOnly ? undefined : contentLibrary.cards.find(entry => entry.id === compiledCard.id);
  const targetNotes = systemTargetNotes(compiledCard);
  const clauses = compiledCard.abilities
    ?.map((ability) => ability.printedClause)
    .filter((clause): clause is string => Boolean(clause))
    ?? [];
  const printedText = displayCard?.printedText || compiledCard.printedText || [...new Set(clauses)].join('\n');
  return {
    instanceId,
    definitionId: compiledCard.id,
    name: compiledCard.name,
    cardType: cardTypeLabel(compiledCard.cardType),
    cardRole: compiledCard.cardType.includes('skill') || compiledCard.cardType === 'command_spell' ? 'skill_effect' : 'combat_card',
    ownerLabel,
    visibility,
    rulesSummaryZh: [printedText || '规则说明待录入。', ...targetNotes].join('\n'),
    imageUrl: resolveCardImageUrl({ definitionId: compiledCard.id, cardType: compiledCard.cardType }),
    ...(compiledCard.cardType !== 'command_spell' ? {
      cost: formatPrintedScalar(compiledCard.cardFace?.cost),
      power: formatPrintedScalar(compiledCard.cardFace?.basePower, displayCard && 'printedValueExpression' in displayCard ? displayCard.printedValueExpression : undefined),
    } : {}),
    effectTiming: compiledCard.playTiming?.phase ? phaseLabels[compiledCard.playTiming.phase] ?? compiledCard.playTiming.phase : undefined,
    revealPolicy: visibility === '公开' ? '公开' : '仅本人可见',
    keywords: compiledCard.cardFace?.attributes,
  };
}

function inspectableMainCard(
  archive: ExecutableCharacter,
  instanceId: string,
  ownerLabel: string,
  cardType: string,
): InspectableCard {
  return {
    instanceId,
    definitionId: archive.id,
    name: archive.name,
    cardType,
    cardRole: 'public_state',
    ownerLabel,
    visibility: '公开',
    rulesSummaryZh: cardType === '御主主卡'
      ? publicMasterRules(archive.cardIds.map(id=>executableCard(id)), `${archive.name} 的主卡公开信息。`)
      : `${archive.name} 的主卡公开信息。技能牌由后端可执行内容包生成并投影。`,
    imageUrl: resolveCardImageUrl({ definitionId: archive.id, cardType: cardType.includes('御主') ? 'master_overview' : 'servant_overview' }),
    revealPolicy: '始终公开',
  };
}

function inspectableServantDeckGuide(
  archive: ExecutableCharacter,
  deck: ServantDeckView,
  instanceId: string,
  ownerLabel: string,
): InspectableCard {
  const entries = deck.entries.map((entry) => {
    const label = deckEntryLabel(entry);
    return `${label}×${entry.copies}`;
  });
  return {
    instanceId,
    definitionId: `${archive.id}.overview`,
    name: `${archive.name}牌库构成`,
    cardType: '从者牌库说明',
    cardRole: 'public_state',
    ownerLabel,
    visibility: '仅本人',
    rulesSummaryZh: `从者卡牌组第一张图。初始牌库构成：${entries.join('、')}。`,
    imageUrl: resolveCardImageUrl({ definitionId: `${archive.id}.overview`, cardType: 'servant_overview' }),
    revealPolicy: '本人可见',
    keywords: ['牌库构成'],
  };
}



function normalizeDeckAttribute(attribute: string | undefined): keyof ServantDeckView['attributeCounts'] | undefined {
  if (!attribute) return undefined;
  if (attribute === '力量' || attribute === 'strength') return 'strength';
  if (attribute === '敏捷' || attribute === '迅捷' || attribute === 'agility') return 'agility';
  if (attribute === '魔术' || attribute === 'magic' || attribute === 'magecraft') return 'magecraft';
  if (attribute === '特殊' || attribute === 'special') return 'special';
  return undefined;
}

function addDeckEntry(
  grouped: Map<string, { entryType: 'basic' | 'named'; attribute: keyof ServantDeckView['attributeCounts']; printedValue?: number | string; cardId?: string; copies: number }>,
  attributeCounts: ServantDeckView['attributeCounts'],
  entry: { entryType: 'basic' | 'named'; attribute: keyof ServantDeckView['attributeCounts']; printedValue?: number | string; cardId?: string; copies: number },
): void {
  attributeCounts[entry.attribute] += entry.copies;
  const key = entry.entryType === 'named' ? entry.cardId! : `${entry.attribute}:${entry.printedValue ?? ''}`;
  const existing = grouped.get(key);
  if (existing) existing.copies += entry.copies;
  else grouped.set(key, { ...entry });
}

function buildStartingServantDeckView(character: ExecutableCharacter): ServantDeckView {
  const definitionIds = executableRules.decks[character.id];
  if (!definitionIds || definitionIds.length !== 12) {
    throw new Error(`Executable pack deck ${character.id} must contain exactly 12 cards`);
  }
  const attributeCounts: ServantDeckView['attributeCounts'] = { strength: 0, agility: 0, magecraft: 0, special: 0 };
  const grouped = new Map<string, { entryType: 'basic' | 'named'; attribute: keyof ServantDeckView['attributeCounts']; printedValue?: number | string; cardId?: string; copies: number }>();
  for (const definitionId of definitionIds) {
    const card = executableCard(definitionId);
    const isNamedBasic = namedBasicAttackIds.has(card.id);
    const isNamedDeckCard = card.cardType === 'servant_deck_card' || card.cardType === 'master_deck_card';
    // Keep bespoke named cards in their existing deck bucket; only the printed numeric attack catalog has changed.
    const showPrintedNumericFace = isNamedDeckCard && resolvePrintedAttackFace(definitionId)?.isBasic === false;
    const attribute = isNamedDeckCard && !showPrintedNumericFace ? 'special' : normalizeDeckAttribute(card.cardFace?.attributes?.[0]);
    if (!attribute) throw new Error(`Executable deck card ${definitionId} has no supported attack attribute`);
    addDeckEntry(grouped, attributeCounts, {
      entryType: isNamedBasic || isNamedDeckCard ? 'named' : 'basic',
      attribute,
      printedValue: isNamedBasic || (isNamedDeckCard && !showPrintedNumericFace) ? undefined : formatPrintedScalar(card.cardFace?.basePower),
      cardId: isNamedBasic || isNamedDeckCard ? definitionId : undefined,
      copies: 1,
    });
  }
  return {
    size: definitionIds.length,
    attributeCounts,
    entries: [...grouped.values()],
  };
}

function buildServantDeckView(
  state: RulesGameState,
  rawCards: MatchSession['rawCards'],
  playerId: string,
): ServantDeckView {
  const deckCards = state.cards.filter((card) => {
    const cardType = rawCards.get(card.definitionId)?.cardType;
    return card.ownerPlayerId === playerId && ['deck','hand','discard','attack_area','field','looked_cards'].includes(card.zone) && (cardType === 'basic_attack' || cardType === 'servant_deck_card' || cardType === 'master_deck_card');
  });
  const attributeCounts: ServantDeckView['attributeCounts'] = { strength: 0, agility: 0, magecraft: 0, special: 0 };
  const grouped = new Map<string, { entryType: 'basic' | 'named'; attribute: keyof ServantDeckView['attributeCounts']; printedValue?: number | string; cardId?: string; copies: number }>();
  for (const card of deckCards) {
    const raw = rawCards.get(card.definitionId);
    const isNamedBasic = namedBasicAttackIds.has(card.definitionId);
    const isNamedDeckCard = raw?.cardType === 'servant_deck_card' || raw?.cardType === 'master_deck_card';
    const cardAttributes = Array.isArray(raw?.cardFace?.attributes) ? raw.cardFace.attributes : [];
    const showPrintedNumericFace = isNamedDeckCard && resolvePrintedAttackFace(card.definitionId)?.isBasic === false;
    const attribute = isNamedDeckCard && !showPrintedNumericFace ? 'special' : normalizeDeckAttribute(cardAttributes[0]);
    if (!attribute) continue;
    const printedValue = formatPrintedScalar(raw?.cardFace?.basePower);
    addDeckEntry(grouped, attributeCounts, {
      entryType: isNamedBasic || isNamedDeckCard ? 'named' : 'basic',
      attribute,
      printedValue: isNamedBasic || (isNamedDeckCard && !showPrintedNumericFace) ? undefined : printedValue,
      cardId: isNamedBasic || isNamedDeckCard ? card.definitionId : undefined,
      copies: 1,
    });
  }
  return {
    size: deckCards.length,
    attributeCounts,
    entries: [...grouped.values()],
  };
}

export function deckEntryLabel(entry: ServantDeckView['entries'][number]): string {
  return entry.label ?? (entry.cardId
    ? executableRules.cards[entry.cardId]?.name ?? entry.cardId
    : `${attributeLabels[entry.attribute] ?? entry.attribute}攻击 ${entry.printedValue ?? ''}`.trim());
}

function actionLabel(action: LegalAction, rawCards?: MatchSession['rawCards'], state?: RulesGameState): string {
  if (action.type === 'decline_this_window' && (state as RulesGameState & { modeState?: { matchReveal?: unknown } })?.modeState?.matchReveal) return '保留揭示牌';
  if (action.type === 'normal_move') return `常规移动至 ${locationLabels[action.locationId as keyof typeof locationLabels] ?? action.locationId} · ${action.manaCost} 魔力`;
  if (action.type === 'skip_normal_move') return '不进行常规移动';
  if (action.type === 'complete_empty_regular_play') return '不出牌 · 完成常规出牌';
  if (action.type === 'deploy_player') return `部署到 ${locationLabels[action.locationId as keyof typeof locationLabels] ?? action.locationId}${action.terrainBid !== undefined ? ` · 支付 ${action.terrainBid} 战果` : ''}`;
  if (action.type === 'stage_attack_card') return action.faceDown ? '加入待确认盖放' : '加入待确认攻击';
  if (action.type === 'confirm_staged_attack') return '确认打出攻击区';
  if (action.type === 'cancel_staged_attack') return '取消待确认攻击';
  if (action.type === 'undo_last_action') return action.labelZh ?? (action.mode === 'cancel_decision' ? '取消本次发动' : '撤回上一步');
  if (action.type === 'play_card') return action.faceDown ? '盖放此牌' : '打出此牌';
  if (action.type === 'use_ruler_seal_binding') {
    const targetPlayer = state?.players.find((p) => p.id === action.boundPlayerId);
    const seat = action.boundSeat ?? targetPlayer?.seat;
    const master = targetPlayer?.masterCardId ? executableRules.cards[targetPlayer.masterCardId]?.name : undefined;
    return seat !== undefined ? `使用裁决者令咒（${seat}号位${master ? ` · ${master}` : ''}）` : '使用裁决者令咒';
  }
  if (action.type === 'activate_ability') {
    const SION_TRAINING_SCHOOL_LABEL: Readonly<Record<string, string>> = {
      'sion.s1.train-library': '图书馆',
      'sion.s1.train-class-ex': '食堂',
      'sion.s1.train-moon': '食堂',
      'sion.s1.release-cafeteria': '食堂',
      'sion.s1.train-gym': '体育馆',
      'sion.s1.release-gym': '体育馆',
    };
    const sourceCard = state?.cards.find((card) => card.instanceId === action.cardInstanceId);
    const defId = sourceCard?.definitionId ?? '';
    const cardName = rawCards?.get(defId)?.name ?? state?.abilityRuntime?.pack.cards[defId]?.name;
    const clause = state?.abilityRuntime?.pack.cards[defId]?.abilities
      .find((candidate) => candidate.id === action.abilityId)?.printedClause?.trim();
    const school = SION_TRAINING_SCHOOL_LABEL[action.abilityId];
    const title = cardName ? `发动「${cardName}${school ? ` · ${school}` : ''}」` : '发动技能';
    const description = clause
      ?.replace(/^【真名解放】\s*(?:<[^>]+>\s*)?/, '')
      .replace(/^(?:<[^>]+>\s*)?(?:被动\/)?(?:回合开始|准备|前哨|行动|战斗|清理)阶段(?:开始时|结束时)?[：:]\s*/, '')
      .split(/\r?\n/)[0]
      ?.trim();
    return description ? `${title}：${description}` : title;
  }
  if (action.type === 'choose_target') return '选择目标';
  if (action.type === 'resolve_response') {
    if (action.abilityId === 'chaldeas.swap-before-resolve') return '与牌堆底调换';
    const sourceCard = state?.cards.find((card) => card.instanceId === action.cardInstanceId);
    const defId = sourceCard?.definitionId ?? '';
    const cardName = rawCards?.get(defId)?.name ?? state?.abilityRuntime?.pack.cards[defId]?.name;
    return cardName ? `发动响应：${cardName}` : '发动响应';
  }
  return '放弃响应';
}

function mapLegalAction(action: LegalAction, index: number, ownerPlayerId: string, rawCards?: MatchSession['rawCards'], state?: RulesGameState): ClientAvailableAction {
  const backendCommand = action.type === 'choose_target'
    ? { type: 'choose_target' as const, decisionId: action.decisionId, selectedIds: action.candidates.slice(0, action.min) }
    : action.type === 'use_ruler_seal_binding'
      ? { type: 'use_ruler_seal_binding' as const, bindingId: action.bindingId }
      : action.type === 'undo_last_action'
        ? { type: 'undo_last_action' as const }
        : action;
  const sourceCard = 'cardInstanceId' in action
    ? state?.cards.find((card) => card.instanceId === action.cardInstanceId)
    : undefined;
  const sourceDefinition = sourceCard ? rawCards?.get(sourceCard.definitionId) : undefined;
  const ability = action.type === 'activate_ability' && state
    ? state.abilityRuntime?.pack.cards[sourceCard?.definitionId ?? '']?.abilities.find((candidate) => candidate.id === action.abilityId)
    : undefined;
  return {
    actionId: `${action.type}:${index}`,
    kind: action.type === 'normal_move' ? 'move' : action.type === 'deploy_player'
      ? 'deploy'
      : action.type === 'confirm_staged_attack' || action.type === 'cancel_staged_attack' || action.type === 'undo_last_action'
        ? 'pass'
      : action.type === 'play_card' || action.type === 'stage_attack_card' || action.type === 'activate_ability'
        ? 'play_card'
        : 'respond',
    ownerPlayerId,
    label: actionLabel(action, rawCards, state),
    sourceCardInstanceId: 'cardInstanceId' in action ? action.cardInstanceId : undefined,
    sourceCardName: sourceDefinition?.name,
    sourceCardType: sourceDefinition ? cardTypeLabel(sourceDefinition.cardType) : undefined,
    abilityId: action.type === 'activate_ability' ? action.abilityId : undefined,
    abilityLabel: ability?.printedClause,
    effectTiming: typeof sourceDefinition?.playTiming?.phase === 'string'
      ? phaseLabels[sourceDefinition.playTiming.phase as keyof typeof phaseLabels] ?? sourceDefinition.playTiming.phase
      : undefined,
    targetId: 'candidates' in action ? action.candidates[0] : undefined,
    targetCandidates: 'candidates' in action ? action.candidates : undefined,
    minTargets: 'min' in action ? action.min : undefined,
    maxTargets: 'max' in action ? action.max : undefined,
    responseWindowId: 'windowId' in action ? action.windowId : undefined,
    backendCommand,
  };
}

export function createSevenAuthoringMatchSession(startingMasterIds?: readonly string[]): MatchSession {
  const session = createMatchSession({ humanPlayerId: 'p1', ...(startingMasterIds ? { startingMasterIds } : {}) });
  session.runUntilHumanInputOrRoundEnd();
  return session;
}

export function projectSevenAuthoringSessionFixture(session: MatchSession, viewerId = 'p1'): PlaytestClientFixture {
  const projected = session.projectToClientState(viewerId);
  const { state, pairings, rawCards } = session;
  const currentPlayerId = projected.priorityPlayerId;
  const currentView = projected.view;
  const cards: InspectableCard[] = [];
  const projectedCards = new Map(currentView.cards.map(card => [card.instanceId, card]));
  const projectedPlayers = new Map(currentView.players.map(player => [player.id, player]));
  const currentMaster = (pairing: (typeof pairings)[number]) => {
    const id = projectedPlayers.get(pairing.playerId)?.masterCardId;
    const master = id ? executableRules.characters[id] : undefined;
    return master?.kind === 'master' ? master : pairing.master;
  };
  const privateBottomIds=new Set(currentView.privateDeckBottoms?.map(row=>row.cardInstanceId)??[]);
  const currentDeckChoices=new Set(currentView.pendingDecision?.candidates??[]);
  const visiblePhysicalCards = state.cards.filter(card => {
    // Explicit bottom grants stay in the separate private panel, even in the
    // developer sandbox. Independent current decision candidates remain usable.
    if (privateBottomIds.has(card.instanceId) && !currentDeckChoices.has(card.instanceId)) return false;
    const def = state.abilityRuntime?.pack.cards[card.definitionId];
    if (reservedAscensionIdentity(card.definitionId, card.instanceId) ||
        (card.zone === 'outside_game' && def?.cardType === 'master_skill')) {
      return canShowGrantedAscension(projectedCards.get(card.instanceId), viewerId);
    }
    return !state.abilityRuntime?.cardState[card.instanceId]?.temporaryAttack || projectedCards.has(card.instanceId);
  });
  const isPublicMasterReference = (card: ExecutableCard) =>
    (card.cardType === 'master_skill' || card.cardType === 'command_spell') &&
    card.id !== OLGA_GRIEF_FACE && card.initialPlacement !== 'outside_game' && !reservedAscensionIdentity(card.id);
  const publicCardIds: string[] = [];
  const currentSituation = projected.currentSituation;

  for (const pairing of pairings) {
    const ownerLabel = `玩家 ${pairing.seat}`;
    const masterMainId = `public-${pairing.playerId}-master`;
    cards.push(inspectableMainCard(currentMaster(pairing), masterMainId, ownerLabel, '御主主卡'));
    publicCardIds.push(masterMainId);

    const masterCards = currentMaster(pairing).cardIds.map(executableCard);
    for (const masterCard of masterCards.filter(isPublicMasterReference)) {
      const publicSkillId = `public-${pairing.playerId}-${masterCard.id}`;
      cards.push(inspectableFromRaw(masterCard, publicSkillId, `${ownerLabel} · ${currentMaster(pairing).name}`, '公开'));
      publicCardIds.push(publicSkillId);
    }
  }

  for (const cardState of visiblePhysicalCards) {
    const projectedCard = projectedCards.get(cardState.instanceId);
    // Current face comes only from this viewer's authorized runtime projection; the physical original stays authoritative.
    const faceDefinitionId=projectedCard?.definitionId ? projectedCard.effectiveDefinitionId??cardState.definitionId : cardState.definitionId;
    const rawCard = rawCards.get(faceDefinitionId);
    const runtimeDefinition = state.abilityRuntime?.pack.cards[faceDefinitionId];
    const face = projectedCard?.temporaryAttack;
    if (!rawCard && !runtimeDefinition && !face) continue;
    const pairing = pairings.find((candidate) => candidate.playerId === cardState.ownerPlayerId);
    const ownerLabel = cardState.ownerPlayerId === viewerId
      ? `你 · ${pairing?.servant.name ?? pairing?.master.name ?? cardState.ownerPlayerId}`
      : `玩家 ${pairing?.seat ?? '?'} · ${projectedPlayers.get(cardState.ownerPlayerId)?.servantPackage?.name ?? pairing?.master.name ?? cardState.ownerPlayerId}`;
    const publicNow = ['hand','skill'].includes(cardState.zone)
      ? !!projectedCard?.definitionId && projectedCard.publiclyVisible === true && !projectedCard.faceDown
      : cardState.visibility.scope === 'public';
    const grantedPeek = !publicNow && cardState.ownerPlayerId !== viewerId
      && Boolean(projectedCard?.definitionId && !projectedCard.faceDown);
    if (!publicNow && !grantedPeek && cardState.ownerPlayerId !== viewerId) continue;
    const visibility: import('./playtest-fixture-loader').InspectableCardVisibility =
      publicNow ? '公开' : grantedPeek ? '获准查看' : '仅本人';
    if (face) {
      cards.push({
        instanceId: cardState.instanceId,
        definitionId: cardState.definitionId,
        ownerLabel,
        visibility,
        cardType: '攻击区',
        cardRole: 'combat_card',
        zone: cardState.zone,
        ...(projectedCard?.boardLocationId ? { boardLocationId: projectedCard.boardLocationId } : {}),
        ...inspectableTemporaryAttack(face),
      });
    } else if (rawCard || runtimeDefinition) {
      cards.push({
        ...inspectableFromRaw((rawCard ?? runtimeDefinition) as ExecutableCard, cardState.instanceId, ownerLabel, visibility, !rawCard),
        definitionId:cardState.definitionId,
        zone: cardState.zone,
        ...(projectedCard?.boardLocationId ? { boardLocationId: projectedCard.boardLocationId } : {}),
      });
    }
    const inspectable = cards[cards.length - 1]!;
    if(projectedCard?.caulesThunderVariant)Object.assign(inspectable,caulesThunderFace(projectedCard,
      Boolean(projectedCard.definitionId),projected.contentPack?.id===contentLibrary.pack.id &&
      projected.contentPack.version===contentLibrary.pack.version && projected.contentPack.definitionHash===contentLibrary.rules.definitionHash));
    Object.assign(inspectable, projectedSionTrainingCover(projectedCard, Boolean(projectedCard?.definitionId)));
    if (projectedCard && publishedNativeGrief(projectedCard)) inspectable.rulesSummaryZh = griefInspection(projectedCard, inspectable.rulesSummaryZh);
    const genericSeal = genericRulerSealInspection(projectedCard,viewerId);
    if (genericSeal) Object.assign(inspectable,genericSeal);
    if (projectedCard?.definitionId && projectedCard.currentPower !== undefined &&
        (face || inspectable.power !== undefined || projectedCard.powerBreakdown?.length ||
          runtimeDefinition && classifyCardPlay(runtimeDefinition).playKind === 'attack')) {
      inspectable.currentPower = projectedCard.currentPower;
      if (projectedCard.powerBreakdown?.length) inspectable.powerBreakdown = projectedCard.powerBreakdown;
    }
    if (!face) {
    if (runtimeDefinition) Object.assign(inspectable, {
      playKind: classifyCardPlay(runtimeDefinition).playKind,
    });
    if (projectedCard) {
      Object.assign(cards[cards.length - 1]!, {
        ...(projectedCard.masterAscension ? {
          name: projectedCard.masterAscension.name,
          rulesSummaryZh: projectedCard.masterAscension.printedText,
          masterSkillKind: 'ascension',
          cardType: '升华技',
          imageUrl: resolveCardImageUrl({ definitionId: projectedCard.definitionId!, cardType: 'master_ascension' }),
        } : {}),
        keywords: cardKeywords(cards[cards.length - 1]!.keywords, projectedCard.isNoblePhantasm, projectedCard.faceDown),
        requiredAdditionalPlay: Boolean(projectedCard.requiredAdditionalPlay),
        ...(cards[cards.length - 1]!.cost !== undefined && projectedCard.currentManaCost !== undefined ? { currentManaCost: projectedCard.currentManaCost } : {}),
        ...(projectedCard.ownerPlayerId===viewerId && projectedCard.cremationAdditionalManaCost!==undefined ? {cremationAdditionalManaCost:projectedCard.cremationAdditionalManaCost}:{}),
        ...(cards[cards.length - 1]!.cost !== undefined && projectedCard.currentManaCost !== undefined && projectedCard.currentManaCost !== null ? { cost: projectedCard.currentManaCost } : {}),
        ...(projectedCard.playLifecycle ? { playLifecycle: projectedCard.playLifecycle } : {}),
        ...(projectedCard.exhaustedReasonZh ? { exhaustedReasonZh: projectedCard.exhaustedReasonZh } : {}),
        ...(projectedCard.abilityUsageStates ? { abilityUsageStates: projectedCard.abilityUsageStates } : {}),
        ...(projectedCard.ownerKnownExposure ? { ownerKnownExposure: projectedCard.ownerKnownExposure } : {}),
        ...(projectedCard.tokens !== undefined ? { tokens: projectedCard.tokens } : {}),
        ...(projectedCard.residual ? { residual: projectedCard.residual } : {}),
        ...(projectedCard.removedForCounterKey ? { removedForCounterKey: projectedCard.removedForCounterKey } : {}),
      });
    }
    }
    if (projectedCard) {
      Object.assign(cards[cards.length - 1]!, {
        ...(projectedCard.playLifecycle ? { playLifecycle: projectedCard.playLifecycle } : {}),
        ...(projectedCard.exhaustedReasonZh ? { exhaustedReasonZh: projectedCard.exhaustedReasonZh } : {}),
        ...(projectedCard.abilityUsageStates?.length ? { abilityUsageStates: projectedCard.abilityUsageStates } : {}),
        ...(projectedCard.ownerKnownExposure ? { ownerKnownExposure: projectedCard.ownerKnownExposure } : {}),
        ...(projectedCard.tokens?.length ? { tokens: projectedCard.tokens } : {}),
        ...(projectedCard.residual ? { residual: projectedCard.residual } : {}),
        ...(projectedCard.removedForCounterKey ? { removedForCounterKey: projectedCard.removedForCounterKey } : {}),
      });
      Object.assign(cards[cards.length - 1]!,copiedSkillFace(projectedCard,Boolean(projectedCard.definitionId)&&
        (projectedCard.ownerPlayerId===viewerId||!projectedCard.faceDown),projected.contentPack?.id===contentLibrary.pack.id &&
        projected.contentPack.version===contentLibrary.pack.version && projected.contentPack.definitionHash===contentLibrary.rules.definitionHash));
      cards[cards.length - 1] = applyProjectedAttributes(cards[cards.length - 1]!, projectedCard);
    }
    if (publicNow) publicCardIds.push(cardState.instanceId);
  }

  const {cards:boardEventCards,battleEvents} = projectCurrentBoardEvents(projected.currentEventPlacements);
  cards.push(...boardEventCards);
  publicCardIds.push(...boardEventCards.filter(card=>card.visibility==='公开').map(card=>card.instanceId));

  if (currentSituation) {
    const card = inspectableSituation(currentSituation);
    cards.push(card);
    publicCardIds.push(card.instanceId);
  }

  const players = state.players.map((player) => {
    const pairing = pairings.find((candidate) => candidate.playerId === player.id)!;
    const publicMasterSkillIds = currentMaster(pairing).cardIds
      .map(executableCard)
      .filter(isPublicMasterReference)
      .map((card) => `public-${player.id}-${card.id}`);
    publicMasterSkillIds.push(...currentView.cards.filter(c => c.ownerPlayerId === player.id && publishedNativeGrief(c)).map(c => c.instanceId));
    const publicAscensionSkillIds = currentView.cards.filter(card => card.ownerPlayerId === player.id && card.masterAscension && card.publiclyVisible && !card.faceDown).map(card => card.instanceId);
    const publicRevealedCardIds = visiblePhysicalCards
      .filter(card => {
        if (publishedNativeGrief(projectedCards.get(card.instanceId))) return false;
        if (card.zone === 'hand' || card.zone === 'skill') {
          const projectedCard=projectedCards.get(card.instanceId);
          const servantSkill = card.zone === 'hand' ||
            state.abilityRuntime?.pack.cards[card.definitionId]?.cardType === 'servant_skill';
          return servantSkill && card.ownerPlayerId === player.id &&
            !!projectedCard?.definitionId && projectedCard.publiclyVisible === true && !projectedCard.faceDown;
        }
        return (['field', 'attack_area'].includes(card.zone) ? card.controllerPlayerId : card.ownerPlayerId) === player.id &&
          card.visibility.scope === 'public';
      })
      .map((card) => card.instanceId);
    const attackAreaCardIds = attackIds(currentView.cards, player.id);
    const projectedPlayer = currentView.players.find(candidate => candidate.id === player.id);
    const battlePowerBreakdown = currentView.battlePowerBreakdownsByPlayer?.[player.id];
    return {
      id: player.id,
      seat: player.seat,
      name: player.id === viewerId ? '你' : `玩家 ${player.seat}`,
      masterName: currentMaster(pairing).name,
      servantName: projectedPlayer?.servantDead ? '从者已退场' : pairing.servant.name,
      ...(projectedPlayer?.servantDead ? { servantDead: true } : {}),
      ...(projectedPlayer?.servantPackage?.class ? { servantClass: projectedPlayer.servantPackage.class } : {}),
      ...(typeof projectedPlayer?.servantPackage?.publicInformation?.gender === 'string'
        ? { servantGender: projectedPlayer.servantPackage.publicInformation.gender }
        : {}),
      location: player.locationId ? locationLabels[player.locationId] : '未部署',
      vp: player.vp,
      mana: player.mana,
      totalPower: projectedPlayer?.totalPower,
      ...(projectedPlayer?.effectDefeated ? { effectDefeated: true } : {}),
      ...(projectedPlayer?.eliminated || player.status === 'eliminated' ? { eliminated: true } : {}),
      commandSpells: (player as { commandSpells?: number }).commandSpells ?? 3,
      ...(typeof projectedPlayer?.handCount === 'number' ? { handCount: projectedPlayer.handCount } : {}),
      ...(typeof projectedPlayer?.deckCount === 'number' ? { deckCount: projectedPlayer.deckCount } : {}),
      isSelf: player.id === viewerId,
      masterImageUrl: resolveEntityImageUrl('master', currentMaster(pairing).id),
      ...(projectedPlayer?.servantDead ? {} : { servantImageUrl: resolveEntityImageUrl('servant', pairing.servant.id) }),
      servantRevealed: Boolean(projectedPlayer?.servantPackage),
      ...(() => {
        const revealedId = projectedPlayer?.servantPackage?.id;
        const rawDeck = revealedId
          ? (contentLibrary.rules.decks as Record<string, readonly string[] | undefined>)[revealedId]
          : undefined;
        if (!rawDeck?.length) return {};
        const counts = new Map<string, { definitionId: string; labelZh: string; count: number }>();
        for (const defId of rawDeck) {
          const compiled = (contentLibrary.rules.cards as Record<string, { name?: string } | undefined>)[defId];
          const labelZh = compiled?.name ?? defId;
          const prev = counts.get(labelZh);
          if (prev) prev.count += 1;
          else counts.set(labelZh, { definitionId: defId, labelZh, count: 1 });
        }
        return { servantStartingDeck: [...counts.values()] };
      })(),
      publicMasterCardId: `public-${player.id}-master`,
      publicMasterSkillIds,
      publicAscensionSkillIds,
      publicRevealedCardIds,
      attackAreaCardIds,
      ...(projectedPlayer?.tokens !== undefined ? { tokens: projectedPlayer.tokens } : {}),
      ...(battlePowerBreakdown ? { battlePowerBreakdown } : {}),
    };
  });

  const modeState = (state as unknown as {
    modeState?: {
      closedLocations?: string[];
      deploymentLimitOnly?: Record<string, number>;
      terrainAssignments?: Partial<Record<keyof typeof locationLabels, string[]>>;
    };
  }).modeState;
  const occupants = (locationId: keyof typeof locationLabels) => {
    const assigned = (modeState?.terrainAssignments?.[locationId] ?? [])
      .filter((playerId) => state.players.some((player) => player.id === playerId && player.locationId === locationId));
    const assignedSet = new Set(assigned);
    return assigned.concat(state.players
      .filter((player) => player.locationId === locationId && !assignedSet.has(player.id))
      .map((player) => player.id));
  };
  const latestBattle = projected.battleBreakdowns[projected.battleBreakdowns.length - 1];
  const latestWinnerIds = latestBattle?.winnerPlayerIds ?? (latestBattle?.winnerPlayerId ? [latestBattle.winnerPlayerId] : []);
  const latestWinnerNames = latestWinnerIds
    .map((playerId) => players.find((player) => player.id === playerId)?.name)
    .filter((name): name is string => typeof name === 'string');
  const latestEventHits = latestBattle?.participantBreakdowns.flatMap((participant) =>
    participant.modifiers
      .filter((modifier) => modifier.source === 'event')
      .map((modifier) => ({ label: modifier.label, value: modifier.value })),
  ) ?? [];
  const closedLocations = new Set(modeState?.closedLocations ?? []);
  const workshopDeployLimit = modeState?.deploymentLimitOnly?.magic_workshop;
  const selfPairing = pairings.find((pairing) => pairing.playerId === viewerId) ?? pairings[0]!;
  const selfDeckView = buildStartingServantDeckView(selfPairing.servant);
  const currentDeckView = buildServantDeckView(state, rawCards, viewerId);
  selfDeckView.size = currentView.players.find(p=>p.id===viewerId)?.initialDeckSize ?? selfDeckView.size;
  selfDeckView.currentSize = currentDeckView.size;
  selfDeckView.entries = currentDeckView.entries;
  selfDeckView.attributeCounts = currentDeckView.attributeCounts;
  selfDeckView.remaining = state.cards.filter((card) => card.ownerPlayerId === viewerId && card.zone === 'deck').length;
  selfDeckView.handCount = state.cards.filter((card) => card.ownerPlayerId === viewerId && card.zone === 'hand').length;
  selfDeckView.discardCount = state.cards.filter((card) => card.ownerPlayerId === viewerId && card.zone === 'discard').length;
  selfDeckView.removedCount = state.cards.filter((card) => card.ownerPlayerId === viewerId && card.zone === 'removed_from_game').length;
  selfDeckView.currentEntries = currentDeckView.entries;
  const servantDeckGuideCardId = `self-${viewerId}-${selfPairing.servant.id}-deck-guide`;
  cards.push(inspectableServantDeckGuide(
    selfPairing.servant,
    selfDeckView,
    servantDeckGuideCardId,
    `你 · ${selfPairing.servant.name}`,
  ));

  const derivedSelfSkillIds: string[] = [];
  for (const refCard of currentView.derivedReferenceCards ?? []) {
    const refId = `derived-ref-${refCard.ownerPlayerId}-${refCard.definitionId}`;
    const ownerPlayer = players.find((p) => p.id === refCard.ownerPlayerId);
    const ownerName = refCard.ownerPlayerId === viewerId ? '你' : (ownerPlayer?.name ?? refCard.ownerPlayerId);
    const face = (refCard.cardFace ?? {}) as { cost?: unknown; basePower?: unknown; attributes?: string[] };
    cards.push({
      instanceId: refId,
      definitionId: refCard.definitionId,
      name: refCard.name,
      cardType: '衍生说明',
      cardRole: 'skill_effect',
      ownerLabel: ownerName,
      visibility: refCard.ownerPlayerId === viewerId ? '仅本人' : '公开',
      rulesSummaryZh: refCard.printedText,
      imageUrl: resolveCardImageUrl({ definitionId: refCard.definitionId, cardType: refCard.cardType }),
      ...(face.attributes?.length ? { keywords: face.attributes } : {}),
      ...(formatPrintedScalar(face.cost) !== undefined ? { cost: formatPrintedScalar(face.cost) } : {}),
      ...(formatPrintedScalar(face.basePower) !== undefined ? { power: formatPrintedScalar(face.basePower) } : {}),
      playKind: 'ability_only',
    });
    if (refCard.ownerPlayerId === viewerId) {
      derivedSelfSkillIds.push(refId);
    }
  }

  const exposedIntelByPlayer = currentView.exposedIntelByPlayer
    ? Object.fromEntries(
        Object.entries(currentView.exposedIntelByPlayer).map(([playerId, entries]) => [
          playerId,
          entries.map((entry) => {
            const rawCard = rawCards.get(entry.definitionId);
            const runtimeDef = state.abilityRuntime?.pack.cards[entry.definitionId];
            const cardName = rawCard?.name ?? runtimeDef?.name;
            const cardType = rawCard?.cardType ?? runtimeDef?.cardType;
            const cost = rawCard ? formatPrintedScalar(rawCard.cardFace?.cost) : formatPrintedScalar(runtimeDef?.cardFace?.cost);
            const power = rawCard ? formatPrintedScalar(rawCard.cardFace?.basePower) : formatPrintedScalar(runtimeDef?.cardFace?.basePower);
            const rulesSummaryZh = (rawCard as { printedText?: string } | undefined)?.printedText
              ?? runtimeDef?.abilities.map((a) => a.printedClause).filter(Boolean).join('\n')
              ?? undefined;
            return {
              ...entry,
              ...(cardName ? { name: cardName } : {}),
              ...(cardType ? { cardType, imageUrl: resolveCardImageUrl({ definitionId: entry.definitionId, cardType }) } : {}),
              ...(rulesSummaryZh ? { rulesSummaryZh } : {}),
              ...(cost !== undefined ? { cost } : {}),
              ...(power !== undefined ? { power } : {}),
            };
          }),
        ]),
      )
    : undefined;

  return {
    match: {
      round: state.round.roundNumber,
      phase: phaseLabels[state.round.activePhase] ?? state.round.activePhase,
      priorityPlayerId: projected.pendingReveal ? projected.priorityPlayerId : currentPlayerId,
    },
    phaseTrack: phaseOrder.map((phaseId) => {
      const currentIndex = phaseOrder.indexOf(state.round.activePhase);
      const stepIndex = phaseOrder.indexOf(phaseId);
      return {
        id: phaseId,
        label: phaseLabels[phaseId] ?? phaseId,
        status: stepIndex < currentIndex ? 'done' as const : stepIndex === currentIndex ? 'current' as const : 'upcoming' as const,
      };
    }),
    players,
    locations: [
      ...(currentView.terrainSlots?.moon_holy_grail ? [{
        id:'moon_holy_grail', imageUrl:withBaseAssetUrl(MOON_CELL_BACKGROUND_URL), name:'月之圣杯',subtitle:'独立战场 · 公开事件',mapArea:'MOON CELL',
        occupants:occupants('moon_holy_grail'),terrainSlots:currentView.terrainSlots.moon_holy_grail.bonuses,
        terrainOccupants:currentView.terrainSlots.moon_holy_grail.occupants,
        contestVp: currentView.boardLocations?.moon_holy_grail?.printedVp?.competition ?? 3,
      }] : []),
      {
        id: 'magic_workshop',
        name: '魔术工房',
        subtitle: workshopDeployLimit === 1 ? '非战场 · 仅限一人部署' : '非战场 · 后端状态',
        occupants: occupants('magic_workshop'),
        imageUrl: withBaseAssetUrl('/assets/fd/locations/workshop.png'),
        mapArea: 'A2',
        capacityLabel: workshopDeployLimit === 1 ? '部署 1' : '4',
        workshopManaSlots: [2, 1, 1, 1],
        moveCostToNext: 1,
      },
      {
        id: 'miyama_town',
        name: '深山町',
        subtitle: '战场 · 公开事件',
        occupants: occupants('miyama_town'),
        imageUrl: withBaseAssetUrl('/assets/fd/locations/miyama.png'),
        mapArea: 'B2',
        terrainSlots: currentView.terrainSlots?.miyama_town?.bonuses ?? [3, 1],
        terrainOccupants: currentView.terrainSlots?.miyama_town?.occupants,
        contestVp: 2,
        moveCostToNext: 2,
      },
      {
        id: 'recon',
        name: '侦察',
        subtitle: closedLocations.has('recon') ? '非战场 · 当前局势禁止进入' : '非战场 · 容量 1',
        occupants: occupants('recon'),
        imageUrl: withBaseAssetUrl('/assets/fd/locations/recon.png'),
        mapArea: 'G',
        capacityLabel: '1',
        reconVp: 2,
      },
      {
        id: 'shinto',
        name: '新都',
        subtitle: closedLocations.has('shinto') ? '战场 · 当前局势关闭' : '战场 · 暗置后展示',
        occupants: occupants('shinto'),
        imageUrl: withBaseAssetUrl('/assets/fd/locations/shinto.png'),
        mapArea: 'B3',
        terrainSlots: currentView.terrainSlots?.shinto?.bonuses ?? [3, 1],
        terrainOccupants: currentView.terrainSlots?.shinto?.occupants,
        contestVp: 3,
        moveCostToNext: 2,
      },
    ],
    battleEvents,
    situation: currentSituation ? situationFixture(currentSituation) : undefined,
    self: {
      ...(projected.ownAscensionPreview ? { ownAscensionPreview: {
        ...projected.ownAscensionPreview, imageUrl: resolveCardImageUrl({ definitionId: projected.ownAscensionPreview.definitionId }),
      } } : {}),
      masterName: currentMaster(selfPairing).name,
      servantName: currentView.players.find((p) => p.id === viewerId)?.servantDead ? '从者已退场' : selfPairing.servant.name,
      deck: selfDeckView,
      hand: visiblePhysicalCards.filter((card) => card.ownerPlayerId === viewerId && card.zone === 'hand').map((card) => card.instanceId),
      stagedAttackArea: projected.view.stagedAttacks?.find((entry) => entry.playerId === viewerId)?.cards.map((card) => card.cardInstanceId) ?? [],
      stagedAttackEntries: projected.view.stagedAttacks?.find((entry) => entry.playerId === viewerId)?.cards.map((card) => ({ cardInstanceId: card.cardInstanceId, faceDown: Boolean(card.faceDown), ...(card.slotKind ? { slotKind: card.slotKind } : {}), ...(card.cremationMode ? {cremationMode:card.cremationMode}:{}) })) ?? [],
      attackArea: attackIds(projected.view.cards, viewerId),
      discard: visiblePhysicalCards.filter((card) => card.ownerPlayerId === viewerId && card.zone === 'discard').map((card) => card.instanceId),
      skills: [
        ...visiblePhysicalCards.filter((card) => card.ownerPlayerId === viewerId && card.zone === 'skill' &&
          state.abilityRuntime?.pack.cards[card.definitionId]?.cardType === 'servant_skill' &&
          !projectedCards.get(card.instanceId)?.temporaryAttack).map((card) => card.instanceId),
        ...derivedSelfSkillIds,
      ],
      masterSkills: visiblePhysicalCards.filter((card) => card.ownerPlayerId === viewerId && (card.zone === 'skill' || publishedNativeGrief(projectedCards.get(card.instanceId))) && state.abilityRuntime?.pack.cards[card.definitionId]?.cardType === 'master_skill' &&
        !projectedCards.get(card.instanceId)?.temporaryAttack && !projectedCards.get(card.instanceId)?.masterAscension).map((card) => card.instanceId),
      commandSpells: visiblePhysicalCards.filter((card) => card.ownerPlayerId === viewerId && card.zone === 'skill' && state.abilityRuntime?.pack.cards[card.definitionId]?.cardType === 'command_spell' &&
        !projectedCards.get(card.instanceId)?.temporaryAttack).map((card) => card.instanceId),
      ascensionSkills: currentView.cards.filter(card => card.ownerPlayerId === viewerId && canShowGrantedAscension(card, viewerId)).map(card => card.instanceId),
      masterImageUrl: resolveEntityImageUrl('master', currentMaster(selfPairing).id),
      ...(currentView.players.find((p) => p.id === viewerId)?.servantDead ? {} : { servantImageUrl: resolveEntityImageUrl('servant', selfPairing.servant.id) }),
      servantDeckGuideCardId,
      ...(() => {
        const specialDeck = buildMasterSpecialDeckView({
          masterId: currentMaster(selfPairing).id,
          viewerId,
          visibleCards: visiblePhysicalCards,
          exactSideDeckRemaining: state.cards.filter(
            (c) => c.ownerPlayerId === viewerId && c.zone === 'definition_side_deck',
          ).length,
          exactIndependentDeckRemaining: state.cards.filter(
            (c) => c.ownerPlayerId === viewerId && c.zone === 'independent_deck',
          ).length,
        });
        return specialDeck ? { masterSpecialDeck: specialDeck } : {};
      })(),
    },
    cards: withSionTrainingDetails(cards),
    publicCardIds,
    powerPreview: latestBattle
      ? {
          title: `最近战斗：${locationLabels[latestBattle.battlefieldId]}`,
          total: latestBattle.margin,
          terms: [
            { label: latestWinnerNames.length ? `${latestWinnerNames.join(' / ')}胜出` : '无胜者', value: latestBattle.margin },
            ...latestEventHits,
          ],
        }
      : undefined,
    ...(currentView.actionTurn ? { actionTurn: currentView.actionTurn } : {}),
    availableActions: currentView.legalActions.map((action, index) => mapLegalAction(action, index, viewerId, rawCards, state)),
    ...(projected.view.activeChain ? { activeChain: projected.view.activeChain } : {}),
    interactionWindows: projected.interactionWindows.map((window) => ({
      ...(window.chainId ? { chainId: window.chainId, nodeId: window.nodeId, parentNodeId: window.parentNodeId } : {}),
      id: window.id,
      kind: window.kind,
      title: projectedSionTrainingTitle(window, currentView.pendingDecision, viewerId),
      controllerId: window.controllerId,
      sourceCardInstanceId: window.sourceCardInstanceId,
      openingTrainingPreview: projectedSionTrainingPreview(window, currentView.pendingDecision, viewerId, projected.contentPack?.id === contentLibrary.pack.id && projected.contentPack.version === contentLibrary.pack.version && projected.contentPack.definitionHash === contentLibrary.rules.definitionHash),
      ...(window.sourceCardInstanceId && window.abilityId ? { abilityId:window.abilityId } : {}),
      ...(window.abilityId === 'caren.s3.bind-opponent' && window.controllerId === viewerId
        ? { publicSeats:Object.fromEntries(currentView.players.map(p=>[p.id,p.seat])) } : {}),
      sourceLabel: window.sourceLabel,
      min: window.min,
      max: window.max,
      currentMana: window.currentMana,
      playBudget: currentView.pendingDecision?.id === window.id ? currentView.pendingDecision.playBudget : undefined,
      variableCosts: window.variableCosts,
      candidates: window.candidates,
      ...(window.targetPurpose ? { targetPurpose: window.targetPurpose } : {}),
      actions: window.legalActions.map((action, index) => mapLegalAction(action, index, window.controllerId, rawCards, state)),
    })),
    directives: projected.directives.map((directive) => ({
      id: directive.id,
      controllerId: directive.controllerId,
      kind: directive.kind,
      status: directive.status,
      label: directive.label,
      payload: directive.payload,
    })),
    ...(projected.pendingReveal ? { pendingReveal: projected.pendingReveal } : {}),
    ...(currentView.lastHandReveal ? { lastHandReveal: currentView.lastHandReveal } : {}),
    ...(currentView.abilityStates ? { abilityStates: currentView.abilityStates } : {}),
    ...(currentView.knownServantClassByPlayer ? {knownServantClassByPlayer:currentView.knownServantClassByPlayer} : {}),
    ...(exposedIntelByPlayer ? { exposedIntelByPlayer } : {}),
    ...(currentView.playSummary ? { playSummary: currentView.playSummary } : {}),
    ...(currentView.playDiagnostics?.length ? { playDiagnostics: currentView.playDiagnostics } : {}),
    ...(currentView.battlePowerBreakdownsByPlayer ? { battlePowerBreakdownsByPlayer: currentView.battlePowerBreakdownsByPlayer } : {}),
    ...(currentView.derivedReferenceCards ? { derivedReferenceCards: currentView.derivedReferenceCards } : {}),
    ...(projected.latestVisualEventSeq !== undefined ? { latestVisualEventSeq: projected.latestVisualEventSeq } : {}),
    ...(projected.recentVisualEvents ? { recentVisualEvents: projected.recentVisualEvents } : {}),
    ...(projected.peekedHiddenEvents?.length ? {
      peekedHiddenEvents: projected.peekedHiddenEvents.map((row) => ({
        ...row,
        imageUrl: resolveCardImageUrl({ definitionId: row.definitionId, cardType: 'event' }),
      })),
    } : {}),
    zones: projected.zones.map((zone) => ({
      id: zone.id,
      label: zone.label,
      cardIds: zone.cardIds,
      count: zone.count,
      status: zone.status,
      ...(zone.bottomCard ? { bottomCard: zone.bottomCard } : {}),
    })),
    logs: projected.logs.map((entry) => ({ id: entry.id, type: entry.type, message: entry.message })),
    replay: projected.replay.map((entry) => ({
      id: entry.id,
      round: entry.round,
      phase: phaseLabels[entry.phase] ?? entry.phase,
      revision: entry.revision,
      label: entry.label,
    })),
    finalRanking: projected.finalRanking,
    ...(projected.outcome ? { outcome: projected.outcome } : {}),
    backendRejection: projected.rejection ? `${projected.rejection.code}: ${projected.rejection.message}` : undefined,
    optionalAbilityReminder: currentView.responseWindow
      ? `存在响应窗口：${currentView.responseWindow.id}`
      : currentView.pendingDecision
        ? `存在待选目标：${currentView.pendingDecision.id}`
        : '当前桌面连接本地 MatchSession；点击动作会提交后端并继续半自动推进。',
  };
}

export function loadSevenAuthoringSmokeFixture(): PlaytestClientFixture {
  return projectSevenAuthoringSessionFixture(createSevenAuthoringMatchSession());
}
