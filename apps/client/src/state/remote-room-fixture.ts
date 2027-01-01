import { griefInspection, publishedNativeGrief } from './olga-grief-lane';
import { applyProjectedAttributes } from './projected-attributes';
import { caulesThunderFace } from './caules-thunder-face';
import { projectedSionTrainingCover, projectedSionTrainingPreview, projectedSionTrainingTitle, withSionTrainingDetails } from './sion-training-display';
import { genericRulerSealInspection } from './ruler-seal-inspection';
import { publicMasterRules } from './public-master-rules';
import { attackIds, cardKeywords } from './table-projection';
import { projectCurrentBoardEvents } from './current-event-placements';
import { canShowGrantedAscension, reservedAscensionIdentity } from './ascension-access';
import { buildMasterSpecialDeckView } from './master-special-deck';
import {inspectableSituation,situationFixture} from './situation-projection';
import contentLibrary from '../../../../data/generated/fd-playtest-v1.content-library.json';
import type { MatchRoomProjection } from '@fd/rules/match-room';
import { inspectableTemporaryAttack } from './temporary-attack-face';
import { copiedSkillFace } from './copied-skill-face';
import { resolvePrintedAttackFace, resolveCardImageUrl, resolveEntityImageUrl, resolveServantOverviewImageUrl, withBaseAssetUrl, MOON_CELL_BACKGROUND_URL } from './fd-asset-registry';
import type { ClientAvailableAction, InspectableCard, PlaytestClientFixture } from './playtest-fixture-loader';

type PublishedCardFace = {
  id: string; name: string; cardType: string; printedText?: string;
  printedCost?: number | string; printedValue?: number | string;
  attributes?: string[];
};
const ruleFaces: Readonly<Record<string, {cardType:string; name:string; initialPlacement?:string} | undefined>> = contentLibrary.rules.cards;
const publishedFaces = new Map<string, PublishedCardFace>(
  (contentLibrary.cards as PublishedCardFace[]).map(card => [card.id, card]),
);
type RemoteMatch = NonNullable<MatchRoomProjection['match']>;
function usesPublishedFaces(match: RemoteMatch): boolean {
  return match.contentPack?.id === contentLibrary.pack.id &&
    match.contentPack.version === contentLibrary.pack.version &&
    match.contentPack.definitionHash === contentLibrary.rules.definitionHash;
}

// Runtime's exact, registered production identities from before the shared
// Basic classification. All numeric faces resolved below were Basic in these
// two packs. This table is for display only; offers come from the room.
const legacyNumericAttackPackHashes = new Set([
  'b5bc7f600b2903060ab037f9e9fb551c74a8b356b7e5884823b7f7889cf81478',
  '0a9ba8c8d5a4eca8cf8456c4fcbe01016110bf9aa2e4c5690f82cfe935990d5c',
]);
type NumericAttackCatalog = 'current' | 'legacy' | 'unknown';
function numericAttackCatalog(match: RemoteMatch, hasMatchingCatalog: boolean): NumericAttackCatalog {
  const identity = match.contentPack;
  if (identity?.id === 'fd-playtest-v1' && identity.version === 1 &&
      legacyNumericAttackPackHashes.has(identity.definitionHash)) return 'legacy';
  return hasMatchingCatalog ? 'current' : 'unknown';
}

function numericAttackSummary(face: NonNullable<ReturnType<typeof resolvePrintedAttackFace>>, catalog: NumericAttackCatalog): string {
  const category = catalog === 'legacy' && !face.isBasic ? '基础攻击（本房旧规则）'
    : catalog !== 'unknown' && face.isBasic ? '基础攻击' : '攻击牌';
  return `${category} · ${face.attribute} · 基础威力 ${face.power}`;
}

const locationLabels: Record<string, string> = {
  magic_workshop: '魔术工房',
  miyama_town: '深山町',
  shinto: '新都',
  recon: '侦察',
  moon_holy_grail: '盈月大圣杯',
};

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

function cardTypeLabel(zone: string): string {
  if (zone === 'hand') return '手牌';
  if (zone === 'skill') return '技能牌';
  if (zone === 'definition_side_hand') return '御主侧手牌';
  if (zone === 'definition_side_discard') return '御主侧弃牌';
  if (zone === 'field') return '场上牌';
  if (zone === 'attack_area') return '攻击区';
  if (zone === 'discard') return '弃牌';
  if (zone === 'definition_side_hand') return '御主侧手牌';
  if (zone === 'definition_side_discard') return '御主侧弃牌';
  return zone;
}

function removedGoldenImpact(card: {zone: string; definitionId?: string}): boolean {
  return card.zone === 'removed_from_game' && (card.definitionId === 'servant.kintoki.skill.sc-kintoki-1' || card.definitionId === 'servant.kintoki.skill.sc-kintoki-2');
}

function inspectableFromProjection(card: NonNullable<MatchRoomProjection['match']>['view']['cards'][number], viewerId: string | undefined, hasMatchingCatalog: boolean, attackCatalog: NumericAttackCatalog): InspectableCard {
  const visible = !!card.definitionId && (card.ownerPlayerId === viewerId || !card.faceDown);
  const temporary = visible ? card.temporaryAttack : undefined;
  const seal = visible && !card.faceDown ? card.commandSpell : undefined;
  const ascension = visible && !card.faceDown && (card.ownerPlayerId === viewerId || card.publiclyVisible === true) ? card.masterAscension : undefined;
  const publicFace = visible && card.publiclyVisible === true && !card.faceDown;
  const privateCard = card.ownerPlayerId === viewerId && !publicFace;
  const grantedPeek = visible && !publicFace && !privateCard;
  const faceDefinitionId=visible?card.effectiveDefinitionId??card.definitionId:undefined;
  const basic = visible && !temporary ? resolvePrintedAttackFace(faceDefinitionId!) : undefined;
  // A catalog entry can describe a definition the server already revealed. It
  // never discovers instances or supplies an identity for an opaque card.
  const published = visible && !temporary && !basic && hasMatchingCatalog
    ? publishedFaces.get(faceDefinitionId!) : undefined;
  // A matching rule-only support definition can describe an already authorized
  // entity, but cannot publish a face or replace an actual temporary attack.
  const supportFace = visible && !temporary && !published && hasMatchingCatalog
    ? (contentLibrary.rules.cards as Readonly<Record<string, {
        id: string; name: string; cardType: string; abilities: readonly { printedClause?: string }[];
      } | undefined>>)[faceDefinitionId!] : undefined;
  const support = supportFace?.id === faceDefinitionId && supportFace?.cardType === 'master_skill' ? supportFace : undefined;
  const namedBasic = visible && hasMatchingCatalog && ['basic.surveil','basic.luck','basic.preparation','card.luck'].includes(faceDefinitionId!)
    ? contentLibrary.rules.cards[faceDefinitionId as 'basic.surveil' | 'basic.luck' | 'basic.preparation' | 'card.luck'] : undefined;
  const face: InspectableCard = {
    instanceId: card.instanceId,
    definitionId: visible ? card.definitionId! : card.instanceId,
    name: visible ? seal?.name ?? card.effectiveName ?? basic?.name ?? namedBasic?.name ?? published?.name ?? support?.name ?? card.definitionId! : '暗置卡',
    ...(basic ? { imageUrl: basic.imageUrl, power: basic.power, cost: basic.cost, keywords: [basic.attribute] } : {}),
    ...(namedBasic ? {
      imageUrl: resolveCardImageUrl({definitionId:namedBasic.id,cardType:namedBasic.cardType}),
      power:namedBasic.cardFace.basePower, cost:namedBasic.cardFace.cost,
    } : {}),
    ...(published && !seal ? {
      imageUrl: resolveCardImageUrl({ definitionId: published.id, cardType: published.cardType }),
      ...(published.printedCost !== undefined ? { cost: published.printedCost } : {}),
      ...(published.printedValue !== undefined ? { power: published.printedValue } : {}),
    } : {}),
    ...(visible && (published?.attributes?.length || card.isNoblePhantasm) ? {
      keywords: cardKeywords(published?.attributes ?? (basic ? [basic.attribute] : []), card.isNoblePhantasm, card.faceDown),
    } : {}),
    ...(ascension ? {
      name: ascension.name,
      masterSkillKind: 'ascension',
      imageUrl: resolveCardImageUrl({ definitionId: card.definitionId!, cardType: 'master_ascension' }),
    } : {}),
    cardType: seal ? '令咒' : ascension ? '升华技' : visible && card.ownerPlayerId === viewerId && removedGoldenImpact(card) ? '已移除 · 不可用' : cardTypeLabel(card.zone),
    cardRole: !seal && (card.zone === 'hand' || card.zone === 'field' || card.zone === 'attack_area') ? 'combat_card' : 'skill_effect',
    zone: card.zone,
    ...(card.boardLocationId ? { boardLocationId: card.boardLocationId } : {}),
    ...(visible && privateCard && card.faceDown && card.zone === 'skill' ? { ownFaceDownSkill: true as const } : {}),
    ownerLabel: card.ownerPlayerId === viewerId ? '你' : card.ownerPlayerId,
    visibility: (privateCard ? '仅本人' : grantedPeek ? '获准查看' : visible ? '公开' : '暗置') satisfies import('./playtest-fixture-loader').InspectableCardVisibility,
    rulesSummaryZh: visible ? [
      seal?.rulesText || (ascension && published?.printedText) || ascension?.printedText || (basic ? numericAttackSummary(basic, attackCatalog) : published?.printedText) ||
        (namedBasic && !temporary ? [...new Set(namedBasic.abilities.map(ability => ability.printedClause).filter(Boolean))].join('\n') : undefined),
      support?.abilities.map(ability => ability.printedClause?.trim()).filter(Boolean).filter((clause, index, clauses) => clauses.indexOf(clause) === index).join('\n'),
      card.grantedRulesText,
    ].filter(Boolean).join('\n') || '此版本未提供卡牌说明。' : '暗置信息，仅后端持有。',
    revealPolicy: privateCard ? '仅本人可见' : grantedPeek ? '仅获授权的玩家可见' : '公开或暗置投影',
    ...(!seal && card.currentManaCost !== undefined ? { currentManaCost: card.currentManaCost } : {}),
    ...(visible && card.ownerPlayerId===viewerId && card.cremationAdditionalManaCost!==undefined ? {cremationAdditionalManaCost:card.cremationAdditionalManaCost} : {}),
    ...(visible && !seal && card.currentPower !== undefined ? {
      currentPower: card.currentPower,
      ...(card.powerBreakdown?.length ? { powerBreakdown: card.powerBreakdown } : {}),
    } : {}),
    ...(card.requiredAdditionalPlay !== undefined ? { requiredAdditionalPlay: card.requiredAdditionalPlay } : {}),
    ...(card.playLifecycle ? { playLifecycle: card.playLifecycle } : {}),
    ...(card.exhaustedReasonZh ? { exhaustedReasonZh: card.exhaustedReasonZh } : {}),
    ...(card.abilityUsageStates ? { abilityUsageStates: card.abilityUsageStates } : {}),
    ...(card.ownerKnownExposure ? { ownerKnownExposure: card.ownerKnownExposure } : {}),
    ...(card.tokens !== undefined ? { tokens: card.tokens } : {}),
    ...(card.residual ? { residual: card.residual } : {}),
    ...(card.removedForCounterKey ? { removedForCounterKey: card.removedForCounterKey } : {}),
    ...(temporary ? inspectableTemporaryAttack(temporary) : {}),
    ...projectedSionTrainingCover(card, visible),
    ...genericRulerSealInspection(card,viewerId),
    ...caulesThunderFace(card,visible,hasMatchingCatalog),
    ...copiedSkillFace(card,visible,hasMatchingCatalog),
    // The original opens on the field and closes back to the skill zone.
    // Use only the server-authorized identity and its projected zone.
    ...(visible && !temporary && hasMatchingCatalog && !card.faceDown && card.definitionId==='master.ryuunosuke.skill.s2' ? {
      imageUrl:resolveCardImageUrl({definitionId:card.zone==='field' ? card.definitionId : card.definitionId+'.closed'}),
    } : {}),
    ...(seal && hasMatchingCatalog && card.definitionId==='master.ryuunosuke.command-spell' ? {
      imageUrl:resolveCardImageUrl({definitionId:card.definitionId,cardType:'command_spell'}),
    } : {}),
  };
  if (hasMatchingCatalog && publishedNativeGrief(card)) face.rulesSummaryZh = griefInspection(card, face.rulesSummaryZh);
  return applyProjectedAttributes(face, card);
}

/** A viewer-specific discard grant is not a public card publication. Keep this
 * outside the generic card map so journal and other card zones cannot acquire it. */
export function projectOpponentDiscardInspection(projection: Pick<MatchRoomProjection, 'viewer' | 'match' | 'seats'>) {
  const { match, viewer } = projection;
  if (!match || viewer.role === 'spectator' || !viewer.playerId) return;
  const grant = match.zones?.find(zone => zone.id === 'opponent_discard');
  if (!grant || (grant.status !== 'enabled' && grant.status !== 'empty')) return;

  const allowed = new Set(grant.cardIds);
  const hasMatchingCatalog = usesPublishedFaces(match);
  const attackCatalog = numericAttackCatalog(match, hasMatchingCatalog);
  const groups = new Map<string, { ownerId: string; label: string; cards: Pick<InspectableCard, 'instanceId' | 'name' | 'imageUrl'>[] }>();
  for (const card of match.view.cards) {
    if (!allowed.delete(card.instanceId) || card.zone !== 'discard' || !card.ownerPlayerId ||
        card.ownerPlayerId === viewer.playerId || !card.definitionId || card.faceDown) continue;
    const { instanceId, name, imageUrl } = inspectableFromProjection(card, viewer.playerId, hasMatchingCatalog, attackCatalog);
    const seat = projection.seats.find(candidate => candidate.playerId === card.ownerPlayerId);
    const group = groups.get(card.ownerPlayerId) ?? {
      ownerId: card.ownerPlayerId, label: seat ? `玩家 ${seat.seat}` : '对手', cards: [],
    };
    group.cards.push({ instanceId, name, ...(imageUrl ? { imageUrl } : {}) });
    groups.set(group.ownerId, group);
  }
  return { groups: [...groups.values()] };
}

/** Live bottom-card knowledge is an explicit private audience grant, never a
 * general inspectable-card publication. A matching same-view face is required. */
export function projectPrivateDeckBottomInspection(projection: Pick<MatchRoomProjection, 'viewer' | 'match' | 'seats'>) {
  const { match, viewer } = projection;
  if (!match || (viewer.role !== 'player' && viewer.role !== 'host') || !viewer.playerId || !viewer.clientId || !Array.isArray(match.view.privateDeckBottoms)) return [];
  const players = match.view.players.filter(player => player.id === viewer.playerId);
  const seats = projection.seats.filter(seat => seat.playerId === viewer.playerId || seat.clientId === viewer.clientId);
  // Fail closed if room ownership and the match player projection disagree.
  if (players.length !== 1 || seats.length !== 1 || seats[0]!.playerId !== viewer.playerId ||
      seats[0]!.seat !== players[0]!.seat || seats[0]!.controller !== 'human' || seats[0]!.clientId !== viewer.clientId) return [];
  const hasMatchingCatalog = usesPublishedFaces(match);
  const attackCatalog = numericAttackCatalog(match, hasMatchingCatalog);
  const rows: Array<{ playerId: string; label: string; card: InspectableCard }> = [];
  const visited = new Set<string>();
  for (const grant of match.view.privateDeckBottoms) {
    if (visited.has(grant.playerId)) continue;
    const player = match.view.players.find(p => p.id === grant.playerId);
    const faces = match.view.cards.filter(card => card.instanceId === grant.cardInstanceId);
    const card = faces.length === 1 ? faces[0] : undefined;
    // Zone and owner are consistency checks only: neither grants permission.
    if (!player || player.deckCount === 0 || !card?.definitionId || card.faceDown ||
        card.zone !== 'deck' || card.ownerPlayerId !== grant.playerId || card.publiclyVisible === true) continue;
    visited.add(grant.playerId);
    rows.push({ playerId: player.id, label: player.id === viewer.playerId ? '你' : (projection.seats.find(seat => seat.playerId === player.id)?.displayName ?? ('玩家 '+player.seat)),
      card: inspectableFromProjection(card, viewer.playerId, hasMatchingCatalog, attackCatalog) });
  }
  return rows;
}

export const OWN_SERVANT_OVERVIEW_PREFIX = 'self-servant-overview:';

/** A presentation-only view of the current owner's printed overview. No card instance is published. */
export function projectOwnServantOverviewInspection(projection: Pick<MatchRoomProjection, 'viewer' | 'match' | 'seats'>): InspectableCard | undefined {
  const { match, viewer } = projection;
  const own = match?.ownServantOverview;
  if (!match || !own || (viewer.role !== 'player' && viewer.role !== 'host') || !viewer.playerId || !viewer.clientId || own.playerId !== viewer.playerId) return;
  const players = match.view.players.filter(player => player.id === viewer.playerId);
  const seats = projection.seats.filter(seat => seat.playerId === viewer.playerId || seat.clientId === viewer.clientId);
  const player = players[0];
  if (players.length !== 1 || seats.length !== 1 || !player || seats[0]!.playerId !== viewer.playerId ||
      seats[0]!.seat !== player.seat || seats[0]!.controller !== 'human' || seats[0]!.clientId !== viewer.clientId ||
      player.servantDead || (player.servantPackage && player.servantPackage.id !== own.servantId)) return;
  const imageUrl = resolveServantOverviewImageUrl(own.servantId);
  if (!imageUrl || !own.name) return;
  return { instanceId: `${OWN_SERVANT_OVERVIEW_PREFIX}${viewer.playerId}:${own.servantId}`,
    definitionId: `${own.servantId}.overview`, name: own.name, cardType: '从者初始卡', cardRole: 'public_state',
    ownerLabel: '我', visibility: '仅本人', rulesSummaryZh: '从者初始卡面，仅供检视印刷信息；不是可打出、发动或选择的技能牌。', imageUrl };
}

const BASIC_DECK_LABEL_ZH: Readonly<Record<string, string>> = {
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

function resolveServantStartingDeck(
  servantId: string | undefined,
  hasMatchingCatalog: boolean,
): Array<{ definitionId: string; labelZh: string; count: number }> | undefined {
  if (!servantId || !hasMatchingCatalog) return undefined;
  const rawDeck = (contentLibrary.rules.decks as Record<string, readonly string[] | undefined>)[servantId];
  if (!rawDeck?.length) return undefined;
  const counts = new Map<string, { definitionId: string; labelZh: string; count: number }>();
  for (const defId of rawDeck) {
    const labelZh = BASIC_DECK_LABEL_ZH[defId] ?? ruleFaces[defId]?.name ?? publishedFaces.get(defId)?.name ?? defId;
    const prev = counts.get(labelZh);
    if (prev) prev.count += 1;
    else counts.set(labelZh, { definitionId: defId, labelZh, count: 1 });
  }
  return [...counts.values()];
}

export function projectRemoteRoomFixture(
  projection: MatchRoomProjection,
  syncLabel = '远程同步',
): PlaytestClientFixture | null {
  const match = projection.match;
  if (!match) return null;
  const viewerId = projection.viewer.role === 'spectator' ? undefined : projection.viewer.playerId;
  const hasMatchingCatalog = usesPublishedFaces(match);
  const attackCatalog = numericAttackCatalog(match, hasMatchingCatalog);
  const masterName = (id:string) => (hasMatchingCatalog && contentLibrary.masters.find(m=>m.id===id)?.name) || id;
  const withheld = new Set<string>();
  const currentDeckChoices = new Set(viewerId ? match.view.pendingDecision?.candidates : []);
  const visibleCards = match.view.cards.filter(card => {
    // Physical deck faces are private data. Only the *current* authorized
    // decision may consume them through the ordinary table card map; live
    // bottom inspections have their own view, never a journal lookup.
    if (card.zone === 'deck' && !currentDeckChoices.has(card.instanceId)) return false;
    const reserved = card.masterAscension || reservedAscensionIdentity(card.definitionId, card.instanceId);
    if (reserved && !canShowGrantedAscension(card, viewerId)) {
      withheld.add(card.instanceId);
      return false;
    }
    return true;
  });
  const ownSkillCards = viewerId ? visibleCards.filter(card => card.ownerPlayerId === viewerId &&
    (card.zone === 'skill' || (hasMatchingCatalog && (removedGoldenImpact(card) || publishedNativeGrief(card))) ||
      // This active master card has no physical battlefield slot. Keep its one
      // authorized face in the same owner's inspectable lane when it opens.
      (hasMatchingCatalog && card.definitionId==='master.ryuunosuke.skill.s2' &&
        card.zone==='field' && !card.boardLocationId && card.controllerPlayerId===viewerId &&
        card.publiclyVisible===true && card.faceDown!==true)) &&
    !card.masterAscension && !card.temporaryAttack) : [];
  const knownKind = (definitionId: string | undefined) =>
    hasMatchingCatalog && definitionId ? ruleFaces[definitionId]?.cardType ?? publishedFaces.get(definitionId)?.cardType : undefined;
  const visibleKind = (card: typeof ownSkillCards[number]) => card.commandSpell ? 'command_spell' : knownKind(card.definitionId);
  const skillIdsOf = (cardType: string) => ownSkillCards
    .filter(card => visibleKind(card) === cardType).map(card => card.instanceId);
  const unknownSkillIds = ownSkillCards.filter(card => !['servant_skill','master_skill','command_spell']
    .includes(visibleKind(card) ?? '')).map(card => card.instanceId);
  const actionAllowed = (action: RemoteMatch['view']['legalActions'][number]) =>
    !('cardInstanceId' in action && typeof action.cardInstanceId === 'string' && (withheld.has(action.cardInstanceId) ||
      (reservedAscensionIdentity(undefined, action.cardInstanceId) &&
        !visibleCards.some(card => card.instanceId === action.cardInstanceId && canShowGrantedAscension(card, viewerId)))));
  const cards = visibleCards.map((card) => inspectableFromProjection(card, viewerId, hasMatchingCatalog, attackCatalog));
  const {cards:boardEventCards,battleEvents} = projectCurrentBoardEvents(match.currentEventPlacements);
  cards.push(...boardEventCards);
  const publicMasterIds = new Map<string,string>();
  for (const player of match.view.players) {
    if (!player.masterCardId.startsWith('master.')) continue;
    const master = hasMatchingCatalog ? contentLibrary.masters.find(m => m.id === player.masterCardId) : undefined;
    const instanceId = 'public-' + player.id + '-master';
    const label = master?.name ?? player.masterCardId;
    const publicSkills = (master?.skillCardIds ?? []).flatMap(id => {
      const face = ruleFaces[id];
      return face ? [{...face, id, printedText:publishedFaces.get(id)?.printedText}] : [];
    });
    publicMasterIds.set(player.id,instanceId);
    cards.push({
      instanceId,definitionId:player.masterCardId,name:label,cardType:'御主主卡',cardRole:'public_state',
      ownerLabel:player.id===viewerId?'你':'玩家 '+player.seat,visibility:'公开',revealPolicy:'始终公开',
      rulesSummaryZh:publicMasterRules(publicSkills,label+'的公开御主资料。'),
      ...(master?{imageUrl:resolveEntityImageUrl('master',master.id)}:{}),
    });
  }
  if (match.currentSituation) cards.push(inspectableSituation(match.currentSituation));
  const cardByInstance = new Map(cards.map(card => [card.instanceId, card]));
  const rulesById: Readonly<Record<string, { abilities: { id: string; printedClause?: string }[] } | undefined>>
    = contentLibrary.rules.cards;
  const SION_TRAINING_SCHOOL_LABEL: Readonly<Record<string, string>> = {
    'sion.s1.train-library': '图书馆',
    'sion.s1.train-class-ex': '食堂',
    'sion.s1.train-moon': '食堂',
    'sion.s1.release-cafeteria': '食堂',
    'sion.s1.train-gym': '体育馆',
    'sion.s1.release-gym': '体育馆',
  };
  const activationLabel = (instanceId: string, abilityId: string) => {
    const card = cardByInstance.get(instanceId);
    if (!card || card.name === '暗置卡') return '发动技能';
    const school = SION_TRAINING_SCHOOL_LABEL[abilityId];
    const title = card.name !== card.definitionId
      ? `发动「${card.name}${school ? ` · ${school}` : ''}」`
      : '发动技能';
    if (abilityId === 'musashi.granted-mastery') return title + ' · 极意（花费2魔力打出）';
    if (abilityId === 'musashi.granted-peak') return title + ' · 登峰（花费2魔力，基本威力翻倍）';
    const clause = hasMatchingCatalog
      ? rulesById[card.definitionId]?.abilities.find(ability => ability.id === abilityId)?.printedClause
      : undefined;
    // Several choices may share a command-spell card. Keep them distinguishable without showing IDs.
    const description = clause?.trim().replace(/^(?:被动\/)?(?:回合开始|准备|前哨|行动|战斗|清理)阶段[：:]\s*/, '');
    return description ? `${title}：${description}` : title;
  };
  const publicCardIds = cards
    .filter((card) => card.visibility !== '仅本人' && card.visibility !== '获准查看')
    .map((card) => card.instanceId);
  const playerLocations = new Map(match.view.players.map((player) => [player.id, player.locationId]));
  const derivedSelfSkillIds: string[] = [];
  for (const refCard of match.view.derivedReferenceCards ?? []) {
    const refId = `derived-ref-${refCard.ownerPlayerId}-${refCard.definitionId}`;
    const seat = projection.seats.find((s) => s.playerId === refCard.ownerPlayerId);
    const ownerName = refCard.ownerPlayerId === viewerId ? '你' : (seat?.displayName ?? refCard.ownerPlayerId);
    const face = (refCard.cardFace ?? {}) as { cost?: number | string; basePower?: number | string; attributes?: string[] };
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
      ...(typeof face.cost === 'number' || typeof face.cost === 'string' ? { cost: face.cost } : {}),
      ...(typeof face.basePower === 'number' || typeof face.basePower === 'string' ? { power: face.basePower } : {}),
      playKind: 'ability_only',
    });
    if (refCard.ownerPlayerId === viewerId) {
      derivedSelfSkillIds.push(refId);
    }
  }
  const activePhaseIndex = phaseOrder.indexOf(match.phase);
  const exposedIntelByPlayer = match.view.exposedIntelByPlayer
    ? Object.fromEntries(
        Object.entries(match.view.exposedIntelByPlayer).map(([playerId, entries]) => [
          playerId,
          entries.map((entry) => {
            const basic = resolvePrintedAttackFace(entry.definitionId);
            return {
              ...entry,
              ...(basic
                ? {
                    name: basic.name,
                    imageUrl: basic.imageUrl,
                    cost: basic.cost,
                    power: basic.power,
                    rulesSummaryZh: numericAttackSummary(basic, attackCatalog),
                  }
                : {}),
            };
          }),
        ]),
      )
    : undefined;
  return {
    ...(match.view.actionTurn ? { actionTurn: match.view.actionTurn } : {}),
    match: {
      round: match.round,
      phase: `${phaseLabels[match.phase] ?? match.phase} · ${syncLabel}`,
      priorityPlayerId: match.priorityPlayerId,
    },
    phaseTrack: phaseOrder.map((phaseId, index) => ({
      id: phaseId,
      label: phaseLabels[phaseId] ?? phaseId,
      status: index < activePhaseIndex ? 'done' : index === activePhaseIndex ? 'current' : 'upcoming',
    })),
    players: match.view.players.map((player) => {
      const seat = projection.seats.find((candidate) => candidate.playerId === player.id);
      return {
        id: player.id,
        seat: player.seat,
        name: player.id === viewerId ? '你' : seat?.displayName ?? `玩家 ${player.seat}`,
        masterName: masterName(player.masterCardId),
        masterImageUrl: resolveEntityImageUrl('master',player.masterCardId),
        ...(player.servantPackage ? {servantImageUrl:resolveEntityImageUrl('servant',player.servantPackage.id)} : {}),
        servantName: player.servantDead ? '从者已退场' : (player.servantPackage?.name ?? '真名未公开'),
        ...(player.servantDead ? { servantDead: true } : {}),
        ...(player.servantPackage?.class ? { servantClass: player.servantPackage.class } : {}),
        ...(typeof player.servantPackage?.publicInformation?.gender === 'string'
          ? { servantGender: player.servantPackage.publicInformation.gender }
          : {}),
        location: player.locationId ? locationLabels[player.locationId] ?? player.locationId : '未部署',
        vp: player.vp,
        ...(player.pseudoVp ? { pseudoVp: player.pseudoVp } : {}),
        mana: player.mana,
        ...(player.manaCap !== undefined ? { manaCap: player.manaCap } : {}),
        totalPower: player.totalPower,
        ...(player.effectDefeated ? { effectDefeated: true } : {}),
        ...(player.eliminated ? { eliminated: true } : {}),
        commandSpells: player.commandSpells ?? 3,
        isSelf: player.id === viewerId,
        servantRevealed: Boolean(player.servantPackage),
        ...(() => {
          const startingDeck = resolveServantStartingDeck(player.servantPackage?.id, hasMatchingCatalog);
          return startingDeck ? { servantStartingDeck: startingDeck } : {};
        })(),
        publicMasterCardId: publicMasterIds.get(player.id),
        publicMasterSkillIds: match.view.cards.filter(card => hasMatchingCatalog && card.ownerPlayerId === player.id &&
          (card.zone === 'skill' || publishedNativeGrief(card)) && card.publiclyVisible === true && !card.faceDown && !!card.definitionId && !card.masterAscension &&
          ['master_skill','command_spell'].includes(knownKind(card.definitionId) ?? '')).map(card => card.instanceId),
        publicAscensionSkillIds: visibleCards.filter(card => card.ownerPlayerId === player.id &&
          card.publiclyVisible === true && canShowGrantedAscension(card, undefined)).map(card => card.instanceId),
        publicRevealedCardIds: visibleCards.filter(card => {
          if (publishedNativeGrief(card)) return false;
          if (card.zone === 'skill') {
            // Runtime grants the public face. A history receipt alone never
            // opens a card and is not a prerequisite for a live public face.
            return card.ownerPlayerId === player.id && card.publiclyVisible === true &&
              !card.faceDown && !!card.definitionId && !card.masterAscension &&
              (!hasMatchingCatalog || knownKind(card.definitionId) === 'servant_skill');
          }
          if (cardByInstance.get(card.instanceId)?.visibility === '获准查看') return false;
          return card.zone === 'hand'
            ? card.ownerPlayerId === player.id && !!card.definitionId && card.publiclyVisible === true
            : (card.controllerPlayerId ?? card.ownerPlayerId) === player.id && ['field', 'attack_area'].includes(card.zone);
        }).map(card => card.instanceId),
        attackAreaCardIds: attackIds(match.view.cards, player.id),
        handCount: player.handCount,
        ...(typeof player.deckCount === 'number' && Number.isFinite(player.deckCount) ? { deckCount: player.deckCount } : {}),
        ...(player.tokens !== undefined ? { tokens: player.tokens } : {}),
        ...(match.view.battlePowerBreakdownsByPlayer?.[player.id]
          ? { battlePowerBreakdown: match.view.battlePowerBreakdownsByPlayer[player.id] }
          : {}),
      };
    }),
    locations: [
      ...(match.view.boardLocations?.moon_holy_grail || match.view.terrainSlots?.moon_holy_grail ? [{
        id:'moon_holy_grail', imageUrl:withBaseAssetUrl(MOON_CELL_BACKGROUND_URL), name:'月之圣杯', subtitle:'独立战场 · 公开事件', mapArea:'MOON CELL',
        occupants:occupants(playerLocations,'moon_holy_grail'),
        ...(match.view.terrainSlots?.moon_holy_grail ? {
          terrainSlots:match.view.terrainSlots.moon_holy_grail.bonuses,
          terrainOccupants:match.view.terrainSlots.moon_holy_grail.occupants,
        } : {}),
        contestVp: match.view.boardLocations?.moon_holy_grail?.printedVp?.competition ?? 3,
      }] : []),
      { id: 'magic_workshop', imageUrl: withBaseAssetUrl('/assets/fd/locations/workshop.png'), name: '魔术工房', subtitle: '远程同步', occupants: occupants(playerLocations, 'magic_workshop'), mapArea: 'A2', capacityLabel: '1', workshopManaSlots: [2, 1, 1, 1], moveCostToNext: 1 },
      { id: 'miyama_town', imageUrl: withBaseAssetUrl('/assets/fd/locations/miyama.png'), name: '深山町', subtitle: '远程同步', occupants: occupants(playerLocations, 'miyama_town'), mapArea: 'B2', terrainSlots: match.view.terrainSlots?.miyama_town?.bonuses ?? [3, 1], terrainOccupants: match.view.terrainSlots?.miyama_town?.occupants, contestVp: match.view.boardLocations?.miyama_town?.printedVp?.competition ?? 2, moveCostToNext: 2 },
      { id: 'recon', imageUrl: withBaseAssetUrl('/assets/fd/locations/recon.png'), name: '侦察', subtitle: '远程同步', occupants: occupants(playerLocations, 'recon'), mapArea: 'G', capacityLabel: '1', reconVp: match.view.boardLocations?.recon?.printedVp?.recon ?? 2 },
      { id: 'shinto', imageUrl: withBaseAssetUrl('/assets/fd/locations/shinto.png'), name: '新都', subtitle: '远程同步', occupants: occupants(playerLocations, 'shinto'), mapArea: 'B3', terrainSlots: match.view.terrainSlots?.shinto?.bonuses ?? [3, 1], terrainOccupants: match.view.terrainSlots?.shinto?.occupants, contestVp: match.view.boardLocations?.shinto?.printedVp?.competition ?? 3, moveCostToNext: 2 },
    ],
    self: {
      masterName: masterName(match.view.players.find((player) => player.id === viewerId)?.masterCardId ?? '观战'),
      masterImageUrl: resolveEntityImageUrl('master',match.view.players.find(player=>player.id===viewerId)?.masterCardId ?? ''),
      servantName: (() => {
        const self = match.view.players.find((player) => player.id === viewerId);
        return self?.servantDead ? '从者已退场' : (self?.servantPackage?.name ?? '远程房间');
      })(),
      deck: (() => {
        const selfPlayer = match.view.players.find((player) => player.id === viewerId);
        const ownDeck = viewerId && match.ownDeckComposition?.playerId === viewerId ? match.ownDeckComposition : undefined;
        return {
          ...(typeof selfPlayer?.deckCount === 'number' && Number.isFinite(selfPlayer.deckCount) ? { remaining: selfPlayer.deckCount } : {}),
          ...(typeof selfPlayer?.initialDeckSize === 'number' && Number.isSafeInteger(selfPlayer.initialDeckSize) && selfPlayer.initialDeckSize >= 0
            ? { size:selfPlayer.initialDeckSize } : {}),
          attributeCounts: ownDeck?.attributeCounts ?? { strength: 0, agility: 0, magecraft: 0, special: 0 },
          entries: [],
          ...(ownDeck ? { currentSize: ownDeck.currentSize, currentEntries: ownDeck.entries } : {}),
        };
      })(),
      hand: match.view.cards.filter((card) => card.ownerPlayerId === viewerId && card.zone === 'hand').map((card) => card.instanceId),
      stagedAttackArea: match.view.stagedAttacks?.find((entry) => entry.playerId === viewerId)?.cards.map((card) => card.cardInstanceId) ?? [],
      stagedAttackEntries: match.view.stagedAttacks?.find((entry) => entry.playerId === viewerId)?.cards.map((card) => ({ cardInstanceId: card.cardInstanceId, faceDown: Boolean(card.faceDown), ...(card.slotKind ? { slotKind: card.slotKind } : {}), ...(card.cremationMode ? {cremationMode:card.cremationMode}:{}) })) ?? [],
      attackArea: attackIds(match.view.cards, viewerId),
      discard: match.view.cards.filter((card) => card.ownerPlayerId === viewerId && card.zone === 'discard').map((card) => card.instanceId),
      skills: [
        ...skillIdsOf('servant_skill'),
        ...derivedSelfSkillIds,
      ],
      unclassifiedSkills: unknownSkillIds,
      masterSkills: skillIdsOf('master_skill'),
      commandSpells: skillIdsOf('command_spell'),
      ...(viewerId && match.ownAscensionPreview ? { ownAscensionPreview: {
        ...match.ownAscensionPreview,
        ...(hasMatchingCatalog ? { imageUrl: resolveCardImageUrl({ definitionId: match.ownAscensionPreview.definitionId }) } : {}),
      } } : {}),
      ascensionSkills: visibleCards.filter(card => card.ownerPlayerId === viewerId && canShowGrantedAscension(card, viewerId)).map(card => card.instanceId),
      ...(() => {
        const selfPlayer = match.view.players.find((player) => player.id === viewerId);
        const selfMasterId = selfPlayer?.masterCardId;
        const projectedSpecialDecks =
          (match.view as { specialDecks?: import('./master-special-deck').ProjectedSpecialDeckSummaryLike[] })
            .specialDecks ??
          (selfPlayer as { specialDecks?: import('./master-special-deck').ProjectedSpecialDeckSummaryLike[] } | undefined)
            ?.specialDecks;
        const specialDeck = buildMasterSpecialDeckView({
          masterId: selfMasterId,
          viewerId,
          visibleCards,
          projectedSpecialDecks,
          exactIndependentDeckRemaining: viewerId ? match.zones.find(zone => zone.id === 'independent_deck')?.count : undefined,
        });
        return specialDeck ? { masterSpecialDeck: specialDeck } : {};
      })(),
    },
    cards: withSionTrainingDetails(cards),
    publicCardIds,
    availableActions: match.view.legalActions.filter(actionAllowed).map((action, index): ClientAvailableAction => ({
      actionId: `${action.type}:${index}`,
      kind: action.type === 'deploy_player' ? 'deploy' : action.type === 'normal_move' ? 'move' : action.type === 'play_card' || action.type === 'stage_attack_card' || action.type === 'activate_ability' ? 'play_card'
        : action.type === 'confirm_staged_attack' || action.type === 'cancel_staged_attack' || action.type === 'undo_last_action' ? 'pass'
          : 'respond',
      ownerPlayerId: viewerId ?? '',
      label: action.type === 'deploy_player' ? `部署至 ${locationLabels[action.locationId] ?? action.locationId}${action.terrainBid !== undefined ? ` · ${action.terrainBid} 战果` : ''}` : action.type === 'normal_move' ? `常规移动至 ${locationLabels[action.locationId] ?? action.locationId} · ${action.manaCost} 魔力`
        : action.type === 'skip_normal_move' ? '不进行常规移动'
        : action.type === 'complete_empty_regular_play' ? '不出牌 · 完成常规出牌'
        : action.type === 'stage_attack_card' ? action.faceDown ? '加入待确认盖放' : '加入待确认攻击'
        : action.type === 'play_card' ? (action.faceDown ? '暗置打出' : '打出此牌')
        : action.type === 'confirm_staged_attack' ? '确认打出攻击区'
          : action.type === 'cancel_staged_attack' ? '取消待确认攻击'
          : action.type === 'undo_last_action' ? (action.labelZh ?? (action.mode === 'cancel_decision' ? '取消本次发动' : '撤回上一步'))
            : action.type === 'use_ruler_seal_binding' ? (() => {
                const targetPlayer = match.view.players.find((p) => p.id === action.boundPlayerId);
                const seat = action.boundSeat ?? targetPlayer?.seat;
                const master = targetPlayer?.masterCardId ? masterName(targetPlayer.masterCardId) : undefined;
                return seat !== undefined ? `使用裁决者令咒（${seat}号位${master ? ` · ${master}` : ''}）` : '使用裁决者令咒';
              })()
            : action.type === 'activate_ability' ? activationLabel(action.cardInstanceId, action.abilityId)
            : action.type === 'choose_target' ? '确认选择'
            : action.type === 'resolve_response' && action.abilityId === 'chaldeas.swap-before-resolve' ? '与牌堆底调换'
              : action.type === 'decline_this_window' && match.pendingReveal ? '保留揭示牌'
              : action.type === 'resolve_response' ? '发动响应'
              : action.type === 'decline_this_window' ? '放弃响应' : String((action as { type: string }).type),
      sourceCardInstanceId: 'cardInstanceId' in action ? action.cardInstanceId : undefined,
      targetId: 'candidates' in action ? action.candidates[0] : undefined,
      targetCandidates: 'candidates' in action ? action.candidates : undefined,
      minTargets: 'min' in action ? action.min : undefined,
      maxTargets: 'max' in action ? action.max : undefined,
      backendCommand: action.type === 'choose_target'
        ? { type: 'choose_target', decisionId: action.decisionId, selectedIds: [] }
        : action.type === 'use_ruler_seal_binding'
          ? { type: 'use_ruler_seal_binding', bindingId: action.bindingId }
          : action.type === 'undo_last_action'
            ? { type: 'undo_last_action' }
            : action,
    })),
    ...(match.view.activeChain ? { activeChain: match.view.activeChain } : {}),
    interactionWindows: match.interactionWindows.map((window) => ({
      ...(window.chainId ? { chainId: window.chainId, nodeId: window.nodeId, parentNodeId: window.parentNodeId } : {}),
      id: window.id,
      kind: window.kind,
      title: projectedSionTrainingTitle(window, match.view.pendingDecision, viewerId),
      controllerId: window.controllerId,
      sourceCardInstanceId: window.sourceCardInstanceId,
      openingTrainingPreview: projectedSionTrainingPreview(window, match.view.pendingDecision, viewerId, hasMatchingCatalog),
      ...(window.sourceCardInstanceId && window.abilityId ? { abilityId:window.abilityId } : {}),
      ...(window.abilityId === 'caren.s3.bind-opponent' && window.controllerId === viewerId
        ? { publicSeats:Object.fromEntries(match.view.players.map(p=>[p.id,p.seat])) } : {}),
      sourceLabel: window.sourceLabel,
      min: window.min,
      max: window.max,
      currentMana: window.currentMana,
      playBudget: match.view.pendingDecision?.id === window.id ? match.view.pendingDecision.playBudget : undefined,
      variableCosts: window.variableCosts,
      candidates: window.candidates?.map(c=>c.kind === 'location' ? {...c,label:locationLabels[c.locationId ?? c.id] ?? c.label} : c),
      ...(window.targetPurpose ? { targetPurpose: window.targetPurpose } : {}),
      actions: window.legalActions.filter(actionAllowed).map((action, index) => ({
        actionId: `${window.id}:${index}`,
        kind: action.type === 'play_card' || action.type === 'stage_attack_card' || action.type === 'activate_ability' ? 'play_card'
          : action.type === 'confirm_staged_attack' || action.type === 'cancel_staged_attack' || action.type === 'undo_last_action' ? 'pass'
            : 'respond',
        ownerPlayerId: window.controllerId,
        label: action.type === 'stage_attack_card' ? (action.faceDown ? '加入待确认盖放' : '加入待确认攻击')
          : action.type === 'play_card' ? (action.faceDown ? '暗置打出' : '打出此牌')
          : action.type === 'confirm_staged_attack' ? '确认打出攻击区'
            : action.type === 'cancel_staged_attack' ? '取消待确认攻击'
            : action.type === 'undo_last_action' ? (action.labelZh ?? (action.mode === 'cancel_decision' ? '取消本次发动' : '撤回上一步'))
              : action.type === 'use_ruler_seal_binding' ? (() => {
                  const targetPlayer = match.view.players.find((p) => p.id === action.boundPlayerId);
                  const seat = action.boundSeat ?? targetPlayer?.seat;
                  const master = targetPlayer?.masterCardId ? masterName(targetPlayer.masterCardId) : undefined;
                  return seat !== undefined ? `使用裁决者令咒（${seat}号位${master ? ` · ${master}` : ''}）` : '使用裁决者令咒';
                })()
            : action.type === 'activate_ability' ? activationLabel(action.cardInstanceId, action.abilityId)
              : action.type === 'choose_target' ? '确认选择'
              : action.type === 'resolve_response' && action.abilityId === 'chaldeas.swap-before-resolve' ? '与牌堆底调换'
                : action.type === 'decline_this_window' && match.pendingReveal ? '保留揭示牌'
              : action.type === 'resolve_response' ? '发动响应'
              : action.type === 'decline_this_window' ? '放弃响应' : String((action as { type: string }).type),
        targetId: 'candidates' in action ? action.candidates[0] : undefined,
        targetCandidates: 'candidates' in action ? action.candidates : undefined,
        minTargets: 'min' in action ? action.min : undefined,
        maxTargets: 'max' in action ? action.max : undefined,
        backendCommand: action.type === 'choose_target'
          ? { type: 'choose_target', decisionId: action.decisionId, selectedIds: [] }
          : action.type === 'use_ruler_seal_binding'
            ? { type: 'use_ruler_seal_binding', bindingId: action.bindingId }
            : action.type === 'undo_last_action'
              ? { type: 'undo_last_action' }
              : action,
      })),
    })),
    directives: match.directives,
    zones: match.zones,
    ...(match.pendingReveal ? { pendingReveal: match.pendingReveal } : {}),
    ...(match.view.lastHandReveal ? { lastHandReveal: match.view.lastHandReveal } : {}),
    ...(match.view.abilityStates ? { abilityStates: match.view.abilityStates } : {}),
    ...(match.view.knownServantClassByPlayer ? {knownServantClassByPlayer:match.view.knownServantClassByPlayer} : {}),
    ...(exposedIntelByPlayer ? { exposedIntelByPlayer } : {}),
    ...(match.view.playSummary ? { playSummary: match.view.playSummary } : {}),
    ...(match.view.playDiagnostics?.length ? { playDiagnostics: match.view.playDiagnostics } : {}),
    ...(match.view.battlePowerBreakdownsByPlayer ? { battlePowerBreakdownsByPlayer: match.view.battlePowerBreakdownsByPlayer } : {}),
    ...(match.view.derivedReferenceCards ? { derivedReferenceCards: match.view.derivedReferenceCards } : {}),
    ...(match.latestVisualEventSeq !== undefined ? { latestVisualEventSeq: match.latestVisualEventSeq } : {}),
    ...(match.recentVisualEvents ? { recentVisualEvents: match.recentVisualEvents } : {}),
    logs: match.logs.map((entry) => ({ id: entry.id, type: entry.type, message: entry.message })),
    replay: match.replay.map((entry) => ({
      id: entry.id,
      round: entry.round,
      phase: phaseLabels[entry.phase] ?? entry.phase,
      revision: entry.revision,
      label: entry.label,
    })),
    battleEvents,
    ...(match.peekedHiddenEvents?.length ? {
      peekedHiddenEvents: match.peekedHiddenEvents.map((row) => ({
        ...row,
        imageUrl: resolveCardImageUrl({ definitionId: row.definitionId, cardType: 'event' }),
      })),
    } : {}),
    ...(match.currentSituation ? {situation:situationFixture(match.currentSituation)} : {}),
    finalRanking: match.finalRanking,
    ...(match.outcome ? { outcome: match.outcome } : {}),
    backendRejection: match.rejection ? `${match.rejection.code}: ${match.rejection.message}` : undefined,
  };
}

function occupants(playerLocations: Map<string, string | undefined>, locationId: string): string[] {
  return [...playerLocations.entries()]
    .filter(([, playerLocation]) => playerLocation === locationId)
    .map(([playerId]) => playerId);
}

const deckAttributeLabels: Record<string, string> = {
  strength: '力量',
  agility: '敏捷',
  magecraft: '魔术',
  luck: '幸运',
  special: '特殊',
};

export function deckEntryLabel(entry: {
  label?: string;
  cardId?: string;
  attribute: string;
  printedValue?: string | number;
}): string {
  return (
    entry.label ??
    (entry.cardId
      ? ruleFaces[entry.cardId]?.name ?? entry.cardId
      : `${deckAttributeLabels[entry.attribute] ?? entry.attribute}攻击 ${entry.printedValue ?? ''}`.trim())
  );
}
