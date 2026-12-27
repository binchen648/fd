export type DataSourceTag = 'PRODUCTION' | 'PROTOTYPE_FIXTURE' | 'PENDING_RUNTIME';

export interface V3RuntimeCapabilityEntry {
  field: string;
  source: DataSourceTag;
  runtimeStatus: 'PRODUCTION_PRESENT' | 'PARTIAL' | 'FIXTURE_ONLY' | 'PROPOSAL_REQUIRED' | 'UNVERIFIED';
  note: string;
}

/**
 * Runtime Capability Map (F01/F02 Boundary).
 * Keeps fixture-driven fields explicitly separated from production Runtime contracts
 * so A-track fields can drop in later without UI redesign.
 */
export const V3_RUNTIME_CAPABILITY_MAP: readonly V3RuntimeCapabilityEntry[] = [
  {
    field: 'round / phase / priorityPlayerId / revision',
    source: 'PRODUCTION',
    runtimeStatus: 'PRODUCTION_PRESENT',
    note: 'MatchClientState top-level fields (match-session.ts:2227-2229).',
  },
  {
    field: 'players[].{id, seat, vp, mana, commandSpells, masterCardId, locationId}',
    source: 'PRODUCTION',
    runtimeStatus: 'PRODUCTION_PRESENT',
    note: 'AbilityPlayerView.players[] (interpreter.ts:5402-5404).',
  },
  {
    field: 'view.cards[].{publiclyVisible, boardLocationId, faceDown, currentManaCost}',
    source: 'PRODUCTION',
    runtimeStatus: 'PARTIAL',
    note: 'Runtime projects these fields; remote-room-fixture.ts adapter upgrade pending.',
  },
  {
    field: 'enabledLocations[] & moon_holy_grail satellite state',
    source: 'PROTOTYPE_FIXTURE',
    runtimeStatus: 'PROPOSAL_REQUIRED',
    note: 'Requires RFC-01 top-level enabledLocations projection on MatchClientState.',
  },
  {
    field: 'battleEvents[] & activeSituation',
    source: 'PROTOTYPE_FIXTURE',
    runtimeStatus: 'FIXTURE_ONLY',
    note: 'Requires RFC-01 structured battleEvents[] with canViewFaceDownEvents redaction.',
  },
  {
    field: 'battleParticipants[].{totalPower, battleDefeated, isBattleParticipant}',
    source: 'PROTOTYPE_FIXTURE',
    runtimeStatus: 'PROPOSAL_REQUIRED',
    note: 'Requires RFC-02; totalPower and battleDefeated are strictly decoupled.',
  },
  {
    field: 'players[].status (eliminated) & spectator:${clientId}',
    source: 'PENDING_RUNTIME',
    runtimeStatus: 'UNVERIFIED',
    note: 'Implemented in PR-A branch; pending merge into origin/main.',
  },
  {
    field: 'servantSkill.isPassiveActive',
    source: 'PENDING_RUNTIME',
    runtimeStatus: 'PROPOSAL_REQUIRED',
    note: 'Forbidden to infer via keyword regex; buttons are driven solely by availableActions.',
  },
] as const;

export type V3ScenarioId = 'standard-4' | 'moon-cell-5' | 'seven-melee-shinto';

export type V3AbilityKind =
  | 'none'
  | 'auto_trigger'
  | 'optional_no_target'
  | 'optional_targeted'
  | 'mandatory_choice';

export interface V3CardAbilityMeta {
  kind: V3AbilityKind;
  label: string;
  effectSummary: string;
  /** Only populated when deterministically known from printed text; otherwise omit. */
  knownPowerDelta?: number;
  /** True when the ability has non-numeric or pending settlement effects. */
  hasPendingEffect?: boolean;
  /** Authoritative legal target location IDs (provided by fixture/Runtime, never guessed by UI). */
  legalTargetLocationIds?: string[];
}

export interface V3ProjectedCard {
  /** Opaque `hidden-field-N` when opponent face-down; never leaks definitionId. */
  instanceId: string;
  /** Redacted (`undefined`) when viewer has no permission to see face-down card. */
  definitionId?: string;
  ownerPlayerId: string;
  controllerPlayerId: string;
  zone: 'hand' | 'skill' | 'attack_area' | 'field' | 'event' | 'situation';
  boardLocationId?: string;
  publiclyVisible: boolean;
  faceDown: boolean;
  privatelyInspected?: boolean;
  /** Redacted (`undefined`) when opponent face-down. */
  name?: string;
  imageUrl?: string;
  cost?: number | string;
  power?: number | string;
  attribute?: string;
  rulesSummaryZh?: string;
  sourceLabel?: string;
  abilityMeta?: V3CardAbilityMeta;
  dataSource: DataSourceTag;
}

export interface V3ResolvedCardFace {
  canInspectFace: boolean;
  visibilityKind: 'public' | 'self_face_down' | 'opponent_face_down' | 'privately_revealed';
  displayName: string;
  displayImageUrl?: string;
  displayCost?: number | string;
  displayPower?: number | string;
  displayAttribute?: string;
  displayRulesZh: string;
  badgeText?: string;
}

/**
 * Single authoritative visibility resolver shared by PublicCardDisplay,
 * PublicActionTimeline, CombatSpotlight, and CardInspectorPortal.
 * Strictly prevents opponent face-down cards from leaking art, name, definitionId, or rules.
 */
export function resolveProjectedCardVisibility(
  card: V3ProjectedCard,
  viewerId: string,
): V3ResolvedCardFace {
  const isOwner = card.ownerPlayerId === viewerId;

  if (card.faceDown && !isOwner && !card.privatelyInspected) {
    return {
      canInspectFace: false,
      visibilityKind: 'opponent_face_down',
      displayName: '暗置牌',
      displayRulesZh: '暗置牌：隐藏信息受服务端投影保护，当前视角无查看权限。',
      badgeText: '暗置',
    };
  }

  if (card.faceDown && isOwner) {
    return {
      canInspectFace: true,
      visibilityKind: 'self_face_down',
      displayName: card.name ?? '暗置牌',
      displayImageUrl: card.imageUrl,
      displayCost: card.cost,
      displayPower: card.power,
      displayAttribute: card.attribute,
      displayRulesZh: card.rulesSummaryZh ?? '本牌处于暗置状态，仅你本人可见。',
      badgeText: '暗置·仅己见',
    };
  }

  if (card.faceDown && card.privatelyInspected) {
    return {
      canInspectFace: true,
      visibilityKind: 'privately_revealed',
      displayName: card.name ?? '已揭示牌',
      displayImageUrl: card.imageUrl,
      displayCost: card.cost,
      displayPower: card.power,
      displayAttribute: card.attribute,
      displayRulesZh: card.rulesSummaryZh ?? '经合法效果窥视揭示。',
      badgeText: '已揭示',
    };
  }

  return {
    canInspectFace: true,
    visibilityKind: 'public',
    displayName: card.name ?? '公开牌',
    displayImageUrl: card.imageUrl,
    displayCost: card.cost,
    displayPower: card.power,
    displayAttribute: card.attribute,
    displayRulesZh: card.rulesSummaryZh ?? '公开卡牌。',
  };
}

export type V3SkillActionState = 'locked' | 'phase_ability_ready' | 'playable_full';

export interface V3SkillCardView {
  card: V3ProjectedCard;
  /** Strictly derived from authoritative availableActions — never keyword regex. */
  actionState: V3SkillActionState;
  canPlayAsCard: boolean;
  canTriggerPhaseAbility: boolean;
  phaseAbilityLabel?: string;
}

export interface V3BattleParticipantView {
  playerId: string;
  isBattleParticipant: boolean;
  /** Known number or null when unprovided/hidden (never fabricated as 0). */
  totalPower: number | null;
  /** Strictly independent from totalPower and elimination. */
  battleDefeated: boolean;
  eligibleForWin: boolean;
  terrainBonus?: number;
}

export interface V3SeatView {
  id: string;
  seat: number;
  displayName: string;
  isSelf: boolean;
  isPriority: boolean;
  masterName: string;
  masterImageUrl: string;
  servantRevealed: boolean;
  /** Only populated when servantRevealed || isSelf. */
  servantName?: string;
  servantImageUrl?: string;
  vp: number;
  pseudoVp?: number;
  mana: number;
  maxMana: number;
  commandSpellsRemaining: number;
  commandSpellsMax: number;
  handCount: number;
  deckCount: number;
  discardCount: number;
  locationId: string;
  /** Whole-game elimination (separate from single-round battleDefeated). */
  eliminated: boolean;
  battleState?: V3BattleParticipantView;
  dataSource: DataSourceTag;
}

export interface V3EventBannerView {
  id: string;
  locationId: string;
  vpReward: number;
  faceDown: boolean;
  card: V3ProjectedCard;
}

export interface V3LocationView {
  id: string;
  name: string;
  subtitleEn: string;
  isBattlefield: boolean;
  isSatelliteDomain: boolean;
  /** True only when authoritative battle engagement exists (never inferred solely from co-location in non-battlefields). */
  isEngagedBattle: boolean;
  imageUrl: string;
  capacityMax: number | null;
  workshopManaSlots?: Array<{ bonus: number; occupantId: string | null }>;
  terrainSlots?: Array<{ bonus: number; occupantId: string | null }>;
  contestVp?: number;
  reconVp?: number;
  moveCostToNext?: number;
  residentIds: string[];
  events: V3EventBannerView[];
  isLegalMoveTarget?: boolean;
  dataSource: DataSourceTag;
}

export interface V3TimelineEntry {
  /** Stable unique event ID (never equal to revision). */
  stableEventId: string;
  round: number;
  phaseLabel: string;
  actorPlayerId: string;
  actorName: string;
  actorAvatarUrl: string;
  locationName?: string;
  summary: string;
  kind: 'play_public' | 'play_hidden' | 'skill' | 'move' | 'battle_status' | 'event';
  card?: V3ProjectedCard;
  dataSource: DataSourceTag;
}

export interface V3TableViewModel {
  scenarioId: V3ScenarioId;
  scenarioLabel: string;
  viewerId: string;
  round: number;
  maxRounds: number;
  phaseLabel: string;
  situationDeckCount: number;
  activeSituation: {
    card: V3ProjectedCard;
    manaRecovery: number;
    shortTag: string;
  };
  seats: V3SeatView[];
  groundLocations: V3LocationView[];
  satelliteLocation: V3LocationView | null;
  /** All public/attack_area cards keyed by controllerPlayerId (covers ALL players including self). */
  publicCardsByPlayer: Record<string, V3ProjectedCard[]>;
  selfHand: V3ProjectedCard[];
  selfSkills: V3SkillCardView[];
  timeline: V3TimelineEntry[];
}
