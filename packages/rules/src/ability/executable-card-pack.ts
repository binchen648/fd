import {isArcueidAbility,isArcueidCandidate,ARCUEID_MASTER} from './arcueid-contract';
import {isKariyaAbility,isKariyaCandidate,KARIYA_MASTER} from "./kariya-contract";
import { isReinesAbility, isReinesCandidate, REINES_MASTER } from "./reines-contract";
import { isMealAbility,isMealCandidate,MEAL_MASTER } from "./shirou-meal-contract";
import {ARTOIRA_REVISED_SOURCE,isArtoiraRevisedCandidate,isArtoiraRevisedOverviewDefinition,isArtoiraRevisedPassive,MURAMASA_ASCENSION,isMuramasaDefinition} from './artoira-revised-contracts';
import { JINAKO_CONVERSION_CARD,isJinakoConversionCandidate,isJinakoConversionDefinition,JINAKO_ASCENSION_CARD,isJinakoAscensionCandidate,isJinakoAscensionDefinition } from './jinako-basic-conversion';
import { isTokiomiBurnCandidate, validTokiomiBurnAbility, completeTokiomiBurnDefinitions } from './tokiomi-burn-contracts';
import { isPublicToolCandidate, publicToolOperation, completePublicToolDefinitions } from './tokiomi-contracts';
import { isOpeningDeckProvisionCandidate, isOpeningDeckProvisionForSource, openingDeckDefinitions } from './kuzuki-contracts';
import { JINAKO_POWER_SOURCE,isJinakoPowerCandidate,isJinakoPowerDefinition } from './jinako-opening-power';
import { validKuzukiGrantDefinitions } from './kuzuki-contracts';
import {acceptedParticipantDisputeDefinition,containsParticipantDispute} from './participant-dispute-contract';
import {acceptedDrawBonus,hasDrawBonusMarker} from './master-deck-draw-bonus-contract';
import { validNativeSkillSourceEligibility } from './native-skill-source-policy';
import { isActivateCardByIdTrigger } from './activate-card-by-id';
import { acceptsMaiyaDessert, containsMaiyaDessertNode, MAIYA_SUPPORT_SHOT } from './maiya-ascension';
import { isKiritsuguAscensionStockAbility, KIRITSUGU_ORIGIN_BULLET } from './kiritsugu-ascension';
import { lowerWorkshopBattery } from './definition-variant-battery-capability';
import { isTriggeredSkillCopyOnAscension } from './fujino-ascension-copy';
import { isBeastAttackDefinition } from './chaos-beast-deck';
import { eventRevealAttributes, EVENT_CHALLENGE } from './event-challenge';
import { isPrintedBasicAttackId, printedLegacyBasicAttackFace, printedLegacyBasicFaces } from './printed-legacy-basic-attacks';
import { OUTER_GOD_LIFE_CATEGORY } from './outer-god-life';
import { isActualLossPowerCandidate, lowerActualLossPower } from './actual-loss-power';
import type {
  BasicAttackDictionary,
  CompiledPlaytestContentLibrary,
} from '@fd/content';

import { CONTROLLER_LOCATION, isAkihaAscensionAttackCard, isDeathClawAbility, isScoredEventCountVpAbility, hasBattleLoserSkillSetAside, isBattleLoserSkillSetAside, loadAuthoringJson } from './loader';
import { node, nodes, str } from './authoring-value-readers';
import { isCardZoneCoreDirectActionRouteCandidate, isCardZoneCoreDirectActionSemantic } from './card-zone-result-binding';
import { gameStartSkillProvisioningTargetDefinitionIds, isGameStartSkillProvisioningCandidate } from './game-start-skill-provisioning';
import { isSetupCreateToSkillCandidate, isSetupCreateToSkillSemantic, isSetupCreateToSkillTargetDefinition } from './setup-create-to-skill';
import { acceptedOwnerDeckGrant } from './owner-deck-grant';
import { containsShiftedRefillNode,acceptedShiftedRefillDefinition } from './deferred-refill-contract';
import { declaresRegularMasterAttack, hasRequiredAdditionalPlayMarker } from './required-additional-play';
import { sha256Hex } from './portable-sha256';
import {
  DataFlowValidationError,
  hasResolutionDataFlowSyntax,
  isResultBindingProductionBridgeRouteCandidate,
  isResultBindingProductionBridgeSemantic,
  resolutionTargetZones,
  validateResolutionDataFlowNodes,
} from './resolution-dataflow';
import type {
  AuthoringAbility,
  AuthoringCard,
  ExecutableCardDefinition,
  ExecutableCharacterDefinition,
  EventCatalogEntry,
  RuleNode,
} from './types';

export interface ExecutableSourceMapEntry {
  archiveId: string;
  archiveIndex: number;
  cardIndex: number;
  abilityIndex?: number;
  path: string;
}

export interface ExecutableCardPack {
  schemaVersion: 'fd-executable-card-pack-v1';
  definitionHash: string;
  contentIdentity: { packId: string; version: number; definitionHash: string };
  cards: Record<string, ExecutableCardDefinition>;
  eventRules?: Record<string, AuthoringCard>;
  eventCatalog?: Record<string, EventCatalogEntry>;
  characters: Record<string, ExecutableCharacterDefinition>;
  decks: Record<string, string[]>;
  fallbackCommandSpells: Record<string, string>;
  sourceMap: Record<string, ExecutableSourceMapEntry>;
}

type CompileInput = CompiledPlaytestContentLibrary;
type RuleArchive = CompileInput['rules']['archives'][number];
type ContentIdentityInput = Pick<CompiledPlaytestContentLibrary, 'pack' | 'dictionaries' | 'masters' | 'servants' | 'cards' | 'eventSets'>;

const MASTER_SUPPORT_ARCHIVE_TYPE = 'master_support_definition_archive';
const MASTER_RULE_ARCHIVE_TYPE = 'master_rule_definition_archive';
const EVENT_RULE_ARCHIVE_TYPE = 'event_rule_definition_archive';

function isMasterSupportArchive(archive: RuleArchive): boolean {
  return archive.archiveType === MASTER_SUPPORT_ARCHIVE_TYPE;
}

function isMasterRuleArchive(archive: RuleArchive): boolean {
  return archive.archiveType === MASTER_RULE_ARCHIVE_TYPE;
}

function isEventRuleArchive(archive: RuleArchive): boolean {
  return archive.archiveType === EVENT_RULE_ARCHIVE_TYPE;
}

function isRulesOnlyMasterArchive(archive: RuleArchive): boolean {
  return isMasterSupportArchive(archive) || isMasterRuleArchive(archive);
}

function isRulesOnlyArchive(archive: RuleArchive): boolean {
  return isRulesOnlyMasterArchive(archive) || isEventRuleArchive(archive);
}

function hasMasterSupportArchiveShape(archive: RuleArchive): boolean {
  return Array.isArray(archive.cards) &&
    archive.cards.length > 0 &&
    archive.cards.every((card) =>
      card.cardType === 'master_skill' && card.initialPlacement === 'outside_game') &&
    !Object.prototype.hasOwnProperty.call(archive, 'deck') &&
    !Object.prototype.hasOwnProperty.call(archive, 'publicInformation');
}

function hasMasterRuleArchiveShape(archive: RuleArchive): boolean {
  if (!Array.isArray(archive.cards) || archive.cards.length < 2 ||
    !archive.cards.every((card) => card.cardType === 'master_skill' &&
      (card.initialPlacement === undefined || card.initialPlacement === 'outside_game'))) return false;
  return archive.cards.some((card) => card.initialPlacement === 'outside_game') &&
    archive.cards.some((card) => card.initialPlacement === undefined);
}

function hasEventRuleArchiveShape(archive: RuleArchive): boolean {
  return Array.isArray(archive.cards) && archive.cards.length > 0 &&
    archive.cards.some((card) => card.cardType === 'event');
}

function assertMasterSupportArchive(archive: RuleArchive): void {
  if (!isMasterSupportArchive(archive)) {
    if (hasMasterSupportArchiveShape(archive)) {
      throw new Error(`Master support-shaped archive requires archiveType=${MASTER_SUPPORT_ARCHIVE_TYPE}: ${archive.id}`);
    }
    return;
  }
  if (!archive.id.startsWith('master.')) {
    throw new Error(`Master support archive id must start with master.: ${archive.id}`);
  }
  if (!Array.isArray(archive.cards) || archive.cards.length === 0) {
    throw new Error(`Master support archive must contain at least one card: ${archive.id}`);
  }
  if (Object.prototype.hasOwnProperty.call(archive, 'deck')) {
    throw new Error(`Master support archive cannot define a deck: ${archive.id}`);
  }
  if (Object.prototype.hasOwnProperty.call(archive, 'publicInformation')) {
    throw new Error(`Master support archive cannot define playable master publicInformation: ${archive.id}`);
  }
  for (const card of archive.cards) {
    if (card.cardType !== 'master_skill') {
      throw new Error(`Master support archive may contain only master_skill cards: ${archive.id}:${card.id}`);
    }
    if (card.initialPlacement !== 'outside_game') {
      throw new Error(`Master support archive card requires initialPlacement=outside_game: ${archive.id}:${card.id}`);
    }
  }
}

function assertMasterRuleArchive(archive: RuleArchive): void {
  const masterPublicInfo = archive.publicInformation as { type?: unknown; initialMana?: unknown } | undefined;
  const playableMixedMaster = archive.archiveType === 'master_skill_card_archive' &&
    archive.id.startsWith('master.') && archive.class === 'Master' &&
    masterPublicInfo?.type === 'master_package' &&
    Number.isSafeInteger(masterPublicInfo?.initialMana) &&
    Number(masterPublicInfo?.initialMana) >= 0 &&
    !Object.prototype.hasOwnProperty.call(archive, 'deck') &&
    archive.cards.every(card => {
      const owner = card.owner as { type?: unknown; id?: unknown } | undefined;
      return owner?.type === 'master' && owner.id === archive.id;
    });
  if (!isMasterRuleArchive(archive)) {
    if (hasMasterRuleArchiveShape(archive) && !playableMixedMaster) {
      throw new Error(`Master rule-shaped archive requires archiveType=${MASTER_RULE_ARCHIVE_TYPE}: ${archive.id}`);
    }
    return;
  }
  if (!archive.id.startsWith('master.')) {
    throw new Error(`Master rule archive id must start with master.: ${archive.id}`);
  }
  if (!Array.isArray(archive.cards) || archive.cards.length < 2) {
    throw new Error(`Master rule archive must contain at least two cards: ${archive.id}`);
  }
  if (Object.prototype.hasOwnProperty.call(archive, 'deck')) {
    throw new Error(`Master rule archive cannot define a deck: ${archive.id}`);
  }
  if (Object.prototype.hasOwnProperty.call(archive, 'publicInformation')) {
    throw new Error(`Master rule archive cannot define playable master publicInformation: ${archive.id}`);
  }
  let outsideGame = 0;
  let ordinary = 0;
  for (const card of archive.cards) {
    if (card.cardType !== 'master_skill') {
      throw new Error(`Master rule archive may contain only master_skill cards: ${archive.id}:${card.id}`);
    }
    const owner = node((card as unknown as RuleNode).owner);
    if (owner.type !== 'master' || owner.id !== archive.id) {
      throw new Error(`Master rule archive card owner must match archive id: ${archive.id}:${card.id}`);
    }
    if (card.initialPlacement === 'outside_game') outsideGame += 1;
    else if (card.initialPlacement === undefined) ordinary += 1;
    else throw new Error(`Master rule archive card has unsupported initialPlacement: ${archive.id}:${card.id}`);
  }
  if (outsideGame === 0) {
    throw new Error(`Master rule archive requires at least one initialPlacement=outside_game card: ${archive.id}`);
  }
  if (ordinary === 0) {
    throw new Error(`Master rule archive requires at least one ordinary non-deferred master_skill: ${archive.id}`);
  }
}

function assertEventRuleArchive(archive: RuleArchive): void {
  if (!isEventRuleArchive(archive)) {
    if (hasEventRuleArchiveShape(archive)) {
      throw new Error(`Event rule-shaped archive requires archiveType=${EVENT_RULE_ARCHIVE_TYPE}: ${archive.id}`);
    }
    return;
  }
  if (!Array.isArray(archive.cards) || archive.cards.length === 0) {
    throw new Error(`Event rule archive must contain at least one card: ${archive.id}`);
  }
  if (Object.prototype.hasOwnProperty.call(archive, 'deck')) {
    throw new Error(`Event rule archive cannot define a deck: ${archive.id}`);
  }
  if (Object.prototype.hasOwnProperty.call(archive, 'publicInformation')) {
    throw new Error(`Event rule archive cannot define playable publicInformation: ${archive.id}`);
  }
  for (const card of archive.cards) {
    if (card.cardType !== 'event') {
      throw new Error(`Event rule archive may contain only event cards: ${archive.id}:${card.id}`);
    }
    if (card.initialPlacement !== undefined) {
      throw new Error(`Event rule archive card cannot define player-card initialPlacement: ${archive.id}:${card.id}`);
    }
    const face = (card.cardFace ?? {}) as Record<string, unknown>;
    for (const field of ['eventTags', 'eventSetIds', 'applicableLocations'] as const) {
      const value = face[field];
      if (value !== undefined && (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string' || !entry.trim()))) {
        throw new Error(`Event rule card ${field} must be an array of nonempty strings: ${archive.id}:${card.id}`);
      }
    }
    if (face.printedReward !== undefined && (!Number.isSafeInteger(face.printedReward) || Number(face.printedReward) < 0)) {
      throw new Error(`Event rule card printedReward must be a nonnegative integer: ${archive.id}:${card.id}`);
    }
    for (const ability of card.abilities ?? []) {
      const activation = ability.activation && typeof ability.activation === 'object'
        ? ability.activation as Record<string, unknown>
        : {};
      const eventController = activation.eventController;
      if (typeof activation.trigger !== 'string' || !activation.trigger.trim()) {
        throw new Error(`Event rule ability trigger is required: ${archive.id}:${card.id}`);
      }
      if (eventController === undefined) {
        throw new Error(`Event rule ability eventController is required: ${archive.id}:${card.id}`);
      }
      if (!['placement_controller', 'event_player'].includes(String(eventController))) {
        throw new Error(`Event rule ability eventController is unsupported: ${archive.id}:${card.id}`);
      }
    }
  }
}

const basicAttributes = {
  b: { id: 'strength', label: '力量' },
  q: { id: 'agility', label: '敏捷' },
  a: { id: 'magecraft', label: '魔术' },
} as const;

const namedLegacyDeckIds: Record<string, string> = {
  'card.cardluck': 'basic.luck',
  'card.cardsurveil': 'basic.surveil',
  'card.cardpreparation': 'basic.preparation',
  'card.x-pilgrimcall': 'servant.artoriac.skill.sc-artoriac-4',
  'card.x-pilgrimrespite': 'servant.artoriac.skill.sc-artoriac-5',
  'card.x-pilgrimdestiny': 'servant.artoriac.skill.sc-artoriac-6',
};

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, child]) => [key, canonicalize(child)]));
}

function hashDefinitions(value: unknown): string {
  return sha256Hex(JSON.stringify(canonicalize(value)));
}

function identityPayload(content: ContentIdentityInput, executable: Pick<ExecutableCardPack, 'schemaVersion' | 'cards' | 'eventRules' | 'eventCatalog' | 'characters' | 'decks' | 'fallbackCommandSpells'>): unknown {
  return {
    schemaVersion: executable.schemaVersion,
    pack: content.pack,
    presentation: {
      dictionaries: content.dictionaries,
      masters: content.masters,
      servants: content.servants,
      cards: content.cards,
      eventSets: content.eventSets,
    },
    cards: executable.cards,
    ...(executable.eventRules && Object.keys(executable.eventRules).length ? { eventRules: executable.eventRules } : {}),
    ...(executable.eventCatalog && Object.keys(executable.eventCatalog).length ? { eventCatalog: executable.eventCatalog } : {}),
    characters: executable.characters,
    decks: executable.decks,
    fallbackCommandSpells: executable.fallbackCommandSpells,
  };
}

export function assertExecutableCardPack(value: unknown, content: ContentIdentityInput): asserts value is ExecutableCardPack {
  if (!value || typeof value !== 'object') throw new Error('Executable card pack is missing');
  if ('archives' in value) throw new Error('Executable card pack must not contain authoring archives');
  const executable = value as Partial<ExecutableCardPack>;
  if (executable.schemaVersion !== 'fd-executable-card-pack-v1' ||
    !executable.contentIdentity || !executable.cards || !executable.characters || !executable.decks ||
    !executable.fallbackCommandSpells || !executable.sourceMap ||
    typeof executable.definitionHash !== 'string') {
    throw new Error('Invalid executable card pack schema');
  }
  for (const [archiveId, deck] of Object.entries(executable.decks)) {
    if (!Array.isArray(deck) || deck.length !== 12) throw new Error(`Invalid compiled deck for ${archiveId}`);
    for (const cardId of deck) if (!executable.cards[cardId]) throw new Error(`${archiveId} references missing card ${cardId}`);
  }
  for (const character of Object.values(executable.characters)) {
    for (const cardId of character.cardIds) {
      if (!executable.cards[cardId]) throw new Error(`${character.id} references missing card ${cardId}`);
    }
  }
  for (const definition of Object.values(executable.cards)) {
    for (const ability of definition.abilities) {
      if (ability.sourceEligibility!==undefined && !validNativeSkillSourceEligibility(definition.cardType,ability))
        throw new Error('Invalid executable source eligibility: '+definition.id+':'+ability.id);
    }
  }
  const actualHash = hashDefinitions(identityPayload(content, {
    schemaVersion: executable.schemaVersion,
    cards: executable.cards,
    ...(executable.eventRules && Object.keys(executable.eventRules).length ? { eventRules: executable.eventRules } : {}),
    ...(executable.eventCatalog && Object.keys(executable.eventCatalog).length ? { eventCatalog: executable.eventCatalog } : {}),
    characters: executable.characters,
    decks: executable.decks,
    fallbackCommandSpells: executable.fallbackCommandSpells,
  }));
  if (actualHash !== executable.definitionHash) throw new Error('Executable card pack hash mismatch');
  if (executable.contentIdentity.packId !== content.pack.id ||
    executable.contentIdentity.version !== content.pack.version ||
    executable.contentIdentity.definitionHash !== executable.definitionHash) {
    throw new Error('Executable card pack identity mismatch');
  }
}

function classifyCard(card: AuthoringCard): Pick<ExecutableCardDefinition, 'playKind' | 'destinationZone'> {
  if (card.playTiming.mode === 'ability_only') return { playKind: 'ability_only', destinationZone: 'field' };
  const siegBalmung = card.id === 'master.sieg.skill.s2' && card.cardType === 'master_skill' &&
    card.playTiming.mode === 'attack' && card.cardFace.cost === 4 && card.cardFace.basePower === 8 &&
    card.initialPlacement === 'outside_game';
  const attack = declaresRegularMasterAttack(card) || isBeastAttackDefinition(card) || isAkihaAscensionAttackCard(card) || siegBalmung || (card.id === 'master.bazett.skill.s2' && card.cardType === 'master_skill' && card.playTiming.mode === 'attack' &&
      card.playTiming.phase === 'action' && card.playTiming.window === 'controller_play_card_window' &&
      card.cardFace.cost === 1 && card.cardFace.basePower === 4) || hasRequiredAdditionalPlayMarker(card) ||
    ['servant_skill', 'servant_deck_card', 'servant_attack', 'basic_attack', 'master_deck_card'].includes(card.cardType);
  return attack
    ? { playKind: 'attack', destinationZone: 'attack_area' }
    : { playKind: 'support', destinationZone: 'field' };
}

function executableDefinition(card: AuthoringCard, ownerId?: string): ExecutableCardDefinition {
  const scoped = { ...card, ...(ownerId ? { ownerId } : {}) };
  return { ...scoped, ...classifyCard(scoped) };
}

function assertSemanticSubset(source: unknown, compiled: unknown, path: string): void {
  if (Array.isArray(source)) {
    if (!Array.isArray(compiled) || source.length !== compiled.length) {
      throw new Error(`Semantic loss at ${path}: array cardinality changed`);
    }
    source.forEach((child, index) => assertSemanticSubset(child, compiled[index], `${path}[${index}]`));
    return;
  }
  if (source && typeof source === 'object') {
    if (!compiled || typeof compiled !== 'object' || Array.isArray(compiled)) {
      throw new Error(`Semantic loss at ${path}: object was removed`);
    }
    for (const [key, child] of Object.entries(source as Record<string, unknown>)) {
      if (!(key in (compiled as Record<string, unknown>))) throw new Error(`Semantic loss at ${path}.${key}`);
      assertSemanticSubset(child, (compiled as Record<string, unknown>)[key], `${path}.${key}`);
    }
    return;
  }
  if (!Object.is(source, compiled)) throw new Error(`Semantic loss at ${path}`);
}

function validateSemanticSurvival(rawCard: Record<string, unknown>, compiledCard: AuthoringCard, path: string): void {
  if (rawCard.id==='card.x-weak') {
    for (const field of ['zoneMoveReplacement','combatHandRule'] as const) {
      assertSemanticSubset(rawCard[field],compiledCard.cardFace[field],path+'.'+field);
    }
  }
  for (const field of ['cardFace', 'playTiming', 'playRequirements'] as const) {
    assertSemanticSubset(rawCard[field] ?? (field === 'playRequirements' ? [] : {}), compiledCard[field], `${path}.${field}`);
  }
  if (rawCard.initialPlacement !== undefined) {
    assertSemanticSubset(rawCard.initialPlacement, compiledCard.initialPlacement, `${path}.initialPlacement`);
  }
  const rawAbilities = nodes(rawCard.abilities);
  if (rawAbilities.length !== compiledCard.abilities.length) throw new Error(`Semantic loss at ${path}.abilities`);
  rawAbilities.forEach((sourceAbility, abilityIndex) => {
    const rawAbility = structuredClone(sourceAbility);
    lowerWorkshopBattery(rawAbility);
    const compiledAbility = compiledCard.abilities[abilityIndex]!;
    const abilityPath = `${path}.abilities[${abilityIndex}]`;
    for (const field of [
      'id', 'kind', 'printedClause', 'activation', 'conditions', 'targets', 'effects', 'ruleModifiers',
      'creates', 'lifecycle', 'responseWindow', 'limit', 'visibility',
    ] as const) {
      const empty = ['conditions', 'targets', 'effects', 'ruleModifiers', 'creates'].includes(field) ? [] : {};
      assertSemanticSubset(rawAbility[field] ?? empty, compiledAbility[field as keyof AuthoringAbility], `${abilityPath}.${field}`);
    }
    if (rawAbility.sourceEligibility !== undefined)
      assertSemanticSubset(rawAbility.sourceEligibility,compiledAbility.sourceEligibility,`${abilityPath}.sourceEligibility`);
    const rawCost = Array.isArray(rawAbility.cost) ? rawAbility.cost : rawAbility.cost ? [rawAbility.cost] : [];
    assertSemanticSubset(rawCost, compiledAbility.cost, `${abilityPath}.cost`);
    const execution = node(rawAbility.execution);
    assertSemanticSubset(execution.mode ?? 'automatic', compiledAbility.execution.mode, `${abilityPath}.execution.mode`);
  });
}

function specialBasicDefinitions(dictionary: BasicAttackDictionary): AuthoringCard[] {
  const byId = new Map(Object.values(dictionary).map((entry) => [entry.id, entry as typeof entry & { cost?: number; power?: number }]));
  return ['basic.preparation', 'basic.surveil', 'basic.luck'].map((id) => {
    const entry = byId.get(id);
    if (!entry || !Number.isFinite(entry.cost) || !Number.isFinite(entry.power)) {
      throw new Error(`Missing strict basic attack dictionary entry: ${id}`);
    }
    const abilities: AuthoringAbility[] = id === 'basic.preparation' ? [{
      id: 'basic.preparation.ranged-operation', kind: 'phase_action',
      printedClause: '行动阶段：地利效果翻倍。',
      activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
      conditions: [{ type: 'source_card_in_zone', zone: 'attack_area' }], targets: [],
      effects: [{ type: 'terrain_multiplier', value: 2 }],
      ruleModifiers: [], cost: [], creates: [], lifecycle: {}, responseWindow: {},
      limit: { type: 'per_round', uses: 1 }, visibility: {},
      execution: { mode: 'automatic', allowedOperations: [] },
    }, {
      id: 'basic.preparation.win-bonus', kind: 'phase_action',
      printedClause: '战斗阶段：若你赢得战斗，获得2点战果。',
      activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
      conditions: [{ type: 'source_card_in_zone', zone: 'attack_area' }], targets: [], effects: [],
      ruleModifiers: [{ operation: 'add', rule: 'battle.winVpBonus', scope: { subject: 'controller' }, value: 2 }],
      cost: [], creates: [], lifecycle: { duration: 'this_round' }, responseWindow: {},
      limit: { type: 'per_round', uses: 1 }, visibility: {},
      execution: { mode: 'automatic', allowedOperations: [] },
    }] : id === 'basic.surveil' ? [{
      id: 'basic.surveil.battle-dash', kind: 'phase_action', printedClause: '行动阶段：无视交战状态，沿箭头移动至下一地点。',
      activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' }, conditions: [],
      targets: [{ id: 'destination', type: 'location', count: { min: 1, max: 1 }, constraints: [{ type: 'reachable_along_arrows', maxSteps: 1 }] }],
      effects: [{ type: 'move_player', to: 'destination' }], cost: [], ruleModifiers: [], creates: [], lifecycle: {}, responseWindow: {},
      limit: { type: 'per_round', uses: 1 }, visibility: {}, execution: { mode: 'automatic', allowedOperations: [] },
    }] : id === 'basic.luck' ? [{
      id: 'basic.luck.immune-to-defeat', kind: 'phase_action', printedClause: '战斗阶段：无视本次败北效果。',
      activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
      conditions: [{ type: 'source_card_in_zone', zone: 'attack_area' }], targets: [], effects: [],
      ruleModifiers: [{ operation: 'add', rule: 'immune_to_defeat', scope: { subject: 'controller' } }],
      cost: [], creates: [], lifecycle: { duration: 'this_round', cleanup: 'discard_at_round_end' },
      responseWindow: {}, limit: { type: 'per_round', uses: 1 }, visibility: {},
      execution: { mode: 'automatic', allowedOperations: [] },
    }] : [];
    return {
      id, name: entry.rulesName, cardType: 'basic_attack',
      cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: entry.cost, basePower: entry.power },
      playTiming: { phase: 'action', window: 'controller_play_card_window' }, playRequirements: [], abilities, mode: 'automatic',
    };
  });
}

function basicAttackDefinitions(dictionary: BasicAttackDictionary): AuthoringCard[] {
  const ordinary = Object.values(basicAttributes).flatMap((attribute) => [1, 2, 3, 4, 5].map((power): AuthoringCard => ({
    id: `basic.${attribute.id}.${power}`, name: `${attribute.label}攻击${power}`, cardType: power === 1 ? 'servant_deck_card' : 'basic_attack',
    cardFace: { typeLabel: attribute.label, attributes: [attribute.label], cost: 0, basePower: power },
    playTiming: { phase: 'action', window: 'controller_play_card_window' }, playRequirements: [], abilities: [], mode: 'automatic',
  })));
  const special = specialBasicDefinitions(dictionary);
  const generatedLuck = { ...structuredClone(special.find((card) => card.id === 'basic.luck')!), id: 'card.luck' };
  const printedLegacy = Object.keys(printedLegacyBasicFaces).map((id): AuthoringCard => {
    const face = printedLegacyBasicAttackFace(id)!;
    const label = face.attribute;
    return {
      id, name: face.name, cardType: isPrintedBasicAttackId(id) ? 'basic_attack' : 'servant_deck_card',
      cardFace: { typeLabel: label, attributes: [label], cost: face.cost, basePower: face.basePower },
      playTiming: { phase: 'action', window: 'controller_play_card_window' },
      playRequirements: [], abilities: [], mode: 'automatic',
    };
  });
  return [...ordinary, ...printedLegacy, ...special, generatedLuck];
}

function defaultCommandSpellCard(masterId: string): AuthoringCard {
  const ability = (id: string, printedClause: string, effects: AuthoringAbility['effects'], creates: AuthoringAbility['creates'] = []): AuthoringAbility => ({
    id, kind: 'phase_action', printedClause, activation: { phase: 'action', opens: 'controller_action_window' }, conditions: [], targets: [],
    effects, cost: [], ruleModifiers: [], creates, lifecycle: {}, responseWindow: {}, limit: {}, visibility: {}, execution: { mode: 'automatic', allowedOperations: [] },
  });
  return {
    id: `${masterId}.command-spell`, name: '令咒', cardType: 'command_spell', cardFace: { cost: 0, basePower: 0 },
    playTiming: { phase: 'action', window: 'controller_play_card_window' }, playRequirements: [], mode: 'automatic',
    abilities: [
      ability('command-spell.gain-mana', '行动阶段：获得4点魔力。', [
        { type: 'adjust_mana', amount: 4 }, { type: 'adjust_command_seals', amount: -1, directive: 'spend_command_spell' },
      ]),
      ability('command-spell.power-victory', '行动阶段：总威力+2。如果你本回合每赢得一场战斗，获得2战果。', [
        { type: 'record_master_directive', directive: 'gain_2_vp_if_win_this_round' },
        { type: 'adjust_command_seals', amount: -1, directive: 'spend_command_spell' },
      ], [{ type: 'create_modifier', modifier: { type: 'power_bonus', target: 'controller', aggregate: 'total', amount: 2, duration: 'this_round' } }]),
      { ...ability('command-spell.free-move', '行动阶段：无视交战状态，从深山町或新都移动至任意地点。', [
        { type: 'record_master_directive', directive: 'move_from_shinto_or_miyama_to_any_location_ignore_engagement' },
        { type: 'adjust_command_seals', amount: -1, directive: 'spend_command_spell' },
        { type: 'move_player', player: 'controller', to: 'destination' },
      ]), targets: [{ id: 'destination', type: 'location', count: { min: 1, max: 1 }, constraints: [
        { type: 'any_enabled_location' }, { type: 'from_location_in', locationIds: ['miyama_town', 'shinto'] }, { type: 'ignore_engagement' },
      ] }] },
    ],
  };
}

function defaultOuterGodLifeDeckCard(servantId: string): AuthoringCard {
  const id = `${servantId}.deck.x-foreigner`;
  return {
    id,
    name: '领域外生命',
    cardType: 'servant_deck_card',
    cardFace: {
      typeLabel: '特殊',
      attributes: ['特殊'],
      cost: 1,
      basePower: 0,
      semanticCategory: OUTER_GOD_LIFE_CATEGORY,
    },
    playTiming: { phase: 'action', window: 'controller_play_card_window' },
    playRequirements: [],
    mode: 'automatic',
    abilities: [
      {
        id: `${id}.reveal`,
        kind: 'declaration_reveal',
        printedClause: '【真名解放】',
        activation: { trigger: 'on_use_declared', requiresSourceState: 'active' },
        conditions: [],
        targets: [],
        effects: [{ type: 'reveal_information', subject: 'controller.servant', scope: 'servant_package' }],
        cost: [],
        ruleModifiers: [],
        creates: [],
        lifecycle: {},
        responseWindow: {},
        limit: {},
        visibility: {},
        execution: { mode: 'automatic', allowedOperations: [] },
      },
      {
        id: `${id}.outer-god-life`,
        kind: 'phase_action',
        printedClause: '【真名解放】\n你和该从者各获得+6合计威力（若你是该从者，该效果不会令你+12合计威力）。\n战斗阶段结束后，将此牌加入该从者的弃牌堆。',
        activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
        conditions: [],
        targets: [],
        effects: [
          { type: 'adjust_round_total_power', recipients: ['controller', 'source_servant_owner'], amount: 6, dedupe: true },
          { type: 'schedule_source_card_return', recipient: 'source_servant_owner' },
        ],
        cost: [],
        ruleModifiers: [],
        creates: [],
        lifecycle: {},
        responseWindow: {},
        limit: {},
        visibility: {},
        execution: { mode: 'automatic', allowedOperations: [] },
      },
    ],
  };
}

function mapDeckEntry(cardId: string, archive: RuleArchive): string {
  const lower = cardId.toLowerCase();
  if (archive.id === 'servant.angra' && lower === 'card.x-avenger') return 'card.x-avenger';
  const named = namedLegacyDeckIds[lower];
  if (named) return named;
  if (lower === 'card.x-foreigner') {
    const outerGodCards = archive.cards.filter(
      (card) => card.cardType === 'servant_deck_card' &&
        (card.cardFace as { semanticCategory?: string } | undefined)?.semanticCategory === OUTER_GOD_LIFE_CATEGORY,
    );
    if (outerGodCards.length > 1) throw new Error(`Ambiguous outer_god_life deck card for ${archive.id}`);
    return outerGodCards.length === 1 ? outerGodCards[0]!.id : `${archive.id}.deck.x-foreigner`;
  }
  if (printedLegacyBasicAttackFace(lower)) return lower;
  const definitions = archive.cards.filter(card => card.id === cardId);
  if (definitions.length === 1 && definitions[0]?.cardType === 'servant_deck_card') return definitions[0].id;
  throw new Error(`Unknown deck entry: ${cardId}`);
}

function validateCardReferences(value: unknown, cards: Record<string, AuthoringCard>, path: string): void {
  if (Array.isArray(value)) {
    value.forEach((child, index) => validateCardReferences(child, cards, `${path}[${index}]`));
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if ((key === 'cardId' || key === 'definitionId' || key === 'linkedSkillId') && typeof child === 'string' && !cards[child]) {
      throw new Error(`${path}.${key} references missing card ${child}`);
    }
    validateCardReferences(child, cards, `${path}.${key}`);
  }
}

function validateAbilityTargetReferences(card: ExecutableCardDefinition, cards: Record<string, ExecutableCardDefinition>): void {
  for (const ability of card.abilities) {
    const targetIds = new Set(ability.targets.map((target) => str(target.id)).filter(Boolean));
    const visit = (value: unknown, path: string): void => {
      if (Array.isArray(value)) {
        value.forEach((child, index) => visit(child, `${path}[${index}]`));
        return;
      }
      if (!value || typeof value !== 'object') return;
      const current = value as Record<string, unknown>;
      const type = str(current.type);
      const references: Array<{ key: string; value: unknown; allowCardDefinition?: boolean }> = [];
      if (current.targetRef !== undefined) references.push({ key: 'targetRef', value: current.targetRef });
      if (['play_selected_cards', 'replace_card_in_deck', 'attach_card_to_player_attack', 'transfer_vp_to_owner'].includes(type)) {
        references.push({ key: 'target', value: current.target });
      } else if (type === 'move_card') {
        references.push({ key: 'target', value: current.target, allowCardDefinition: true });
      }
      if (type === 'move_player' && !(current.to === CONTROLLER_LOCATION && isDeathClawAbility(card.id, ability)))
        references.push({ key: 'to', value: current.to });
      for (const reference of references) {
        if (typeof reference.value !== 'string' || ['controller', 'this_card', 'source_card'].includes(reference.value)) continue;
        const matchesCard = reference.allowCardDefinition && Object.keys(cards).some((cardId) =>
          cardId === reference.value || cardId.endsWith(`.${reference.value}`) || cardId.endsWith(`.skill.${reference.value}`));
        if (!targetIds.has(reference.value) && !matchesCard) {
          throw new Error(`${path}.${reference.key} references missing target ${reference.value}`);
        }
      }
      for (const [key, child] of Object.entries(current)) visit(child, `${path}.${key}`);
    };
    visit([...ability.conditions, ...ability.effects, ...ability.cost, ...ability.creates], `cards.${card.id}.abilities.${ability.id}`);
  }
}

function validateAbilityResolutionDataFlow(card: ExecutableCardDefinition, cards: Record<string, ExecutableCardDefinition>): void {
  if(card.abilities.some(isArcueidCandidate)&&(card.ownerId!==ARCUEID_MASTER||!card.abilities.filter(isArcueidCandidate).every(a=>isArcueidAbility(a,card.id))))throw Error('Invalid exact Arcueid source contract: '+card.id);
  if(card.abilities.some(isKariyaCandidate)&&(card.ownerId!==KARIYA_MASTER||!card.abilities.filter(isKariyaCandidate).every(a=>isKariyaAbility(a,card.id))))throw Error("Invalid exact Kariya source contract: "+card.id);
  if(card.abilities.some(isReinesCandidate) && (card.ownerId!==REINES_MASTER || !card.abilities.filter(isReinesCandidate).every(a=>isReinesAbility(a,card.id))))throw Error("Invalid exact Reines source contract: "+card.id);
  if(card.abilities.some(isMealCandidate) && (card.ownerId!==MEAL_MASTER || !card.abilities.filter(isMealCandidate).every(a=>isMealAbility(a,card.id))))throw Error("Invalid exact meal source contract: "+card.id);
  if(card.id===MURAMASA_ASCENSION&&(!isMuramasaDefinition(card)||card.ownerId!=='master.artoira'))throw Error('Invalid exact Muramasa ascension definition: '+card.id);
  if((card.id===ARTOIRA_REVISED_SOURCE||card.abilities.some(isArtoiraRevisedCandidate))&&!isArtoiraRevisedOverviewDefinition(card))throw Error('Invalid exact revised Artoira overview: '+card.id);
  if((card.id===JINAKO_ASCENSION_CARD||card.abilities.some(isJinakoAscensionCandidate))&&!isJinakoAscensionDefinition(card)) throw Error('Invalid exact native Jinako ascension definition: '+card.id);
  if((card.id===JINAKO_CONVERSION_CARD||card.abilities.some(isJinakoConversionCandidate))&&!isJinakoConversionDefinition(card)) throw Error('Invalid exact native Jinako conversion definition: '+card.id);
  if((card.id===JINAKO_POWER_SOURCE||card.abilities.some(isJinakoPowerCandidate))&&!isJinakoPowerDefinition(card)) throw Error('Invalid exact native Jinako opening power definition: '+card.id);
  if(!validKuzukiGrantDefinitions(card,cards)) throw new Error('Granted hand ability requires exact Kuzuki definition and provider: '+card.id);
  for (const ability of card.abilities) {
    const effects = [...ability.effects, ...ability.creates];
    if (hasBattleLoserSkillSetAside(ability) && (card.cardType !== 'servant_skill' || !isBattleLoserSkillSetAside(ability))) {
      throw new Error(`Unsupported battle-loser skill set-aside ability: ${card.id}:${ability.id}`);
    }
    if (isResultBindingProductionBridgeRouteCandidate(ability) && !isResultBindingProductionBridgeSemantic(ability)) {
      throw new Error(`Unsupported result-binding production bridge semantic shape: ${card.id}:${ability.id}`);
    }
    const path = `cards.${card.id}.abilities.${ability.id}.effects`;
    if (isTriggeredSkillCopyOnAscension(ability)) {
      if(card.id!=='master.fujino.skill.ascension' || !isSetupCreateToSkillTargetDefinition(card,cards['master.fujino.skill.s3'])) throw new Error('Invalid Fujino ascension copy source or target');
      continue;
    }
    if (isKiritsuguAscensionStockAbility(ability, card, cards[KIRITSUGU_ORIGIN_BULLET])) continue;
    if (containsMaiyaDessertNode(ability)) {
      const shot=cards[MAIYA_SUPPORT_SHOT];
      if (!acceptsMaiyaDessert(card.id,ability) || card.ownerId !== 'master.maiya' ||
          card.cardType !== 'master_skill' || card.initialPlacement !== 'outside_game' || card.ascensionSkill !== true ||
          shot?.cardType !== 'master_skill' || shot.ownerId !== card.ownerId)
        throw new Error('Invalid Dessert Fanatic source or support card at '+path);
      continue;
    }
    if (isTokiomiBurnCandidate(ability)) {
      if(!validTokiomiBurnAbility(ability,card.id)||!completeTokiomiBurnDefinitions(cards))
        throw new Error('Invalid exact Tokiomi Burn definitions: '+path);
      continue;
    }
    if (isPublicToolCandidate(ability)) {
      if(!publicToolOperation(ability,card.id)||!completePublicToolDefinitions(cards))
        throw new Error('Invalid exact public tool definitions: '+path);
      continue;
    }
    if(isArtoiraRevisedPassive(ability)) continue;
    if (isOpeningDeckProvisionCandidate(ability)) {
      if(!isOpeningDeckProvisionForSource(ability,card.id) || !openingDeckDefinitions(card,cards[String(ability.effects[0]?.cardId)]))
        throw new Error('Invalid Kuzuki opening deck provisioning: '+path);
      continue;
    }
    if(containsParticipantDispute(ability)){if(!acceptedParticipantDisputeDefinition(ability,card,cards))throw Error('Invalid participant dispute producer at '+path);continue;}
    if(hasDrawBonusMarker(ability)){if(!acceptedDrawBonus(ability,card,cards))throw Error('Invalid master deck draw bonus at '+path);continue;}
    if (containsShiftedRefillNode(ability)){
      if(!acceptedShiftedRefillDefinition(ability,card))throw Error('Invalid native deferred refill capability at '+path);
      continue;
    }
    if (acceptedOwnerDeckGrant(ability,card,cards)) continue;
    if (isSetupCreateToSkillCandidate(ability) && !isSetupCreateToSkillSemantic(ability)) {
      throw new Error(`Unsupported setup create-to-skill semantic shape at ${path}`);
    }
    if (isSetupCreateToSkillSemantic(ability)) {
      const targetDefinitionId = ability.effects[0]!.cardId;
      const target = typeof targetDefinitionId === 'string' ? cards[targetDefinitionId] : undefined;
      if (!target || !isSetupCreateToSkillTargetDefinition(card, target)) {
        if (!target) {
          throw new Error(`Missing setup create-to-skill target definition '${String(targetDefinitionId)}' at ${path}`);
        }
        throw new Error(`Invalid setup create-to-skill target definition '${String(targetDefinitionId)}' at ${path}`);
      }
    }
    if (!hasResolutionDataFlowSyntax(effects) && !isResourceNumericDirectActionSemantic(ability) && !isBattleLossResourceTriggerRouteCandidate(ability) && !isBattleLossServantRevealRouteCandidate(ability) && !isSharedVictoryVpTriggerRouteCandidate(ability) && !isBattleEndSourceReturnRouteCandidate(ability) && !isCardZoneCoreDirectActionRouteCandidate(ability) && !isPlayActionRouteCandidate(ability) && !isPlaySourceCardWithCostResponseStructuralCandidate(ability) && !isAddToAttackRouteCandidate(ability) && !isActivateCardByIdTrigger(ability) && !isCloseSourceCardOnPlayedTrigger(ability) && !isSetupCreateToSkillSemantic(ability) && !isResultBindingProductionBridgeRouteCandidate(ability)) continue;
    try {
      const lowered = isActualLossPowerCandidate(ability) ? lowerActualLossPower(ability) : effects;
      if (!lowered) throw new Error('Unsupported actual-loss power sequence');
      validateResolutionDataFlowNodes(lowered, path, resolutionTargetZones(ability.targets));
    } catch (error) {
      if (!(error instanceof DataFlowValidationError)) throw error;
      const detail = error.issues.map((issue) => `${issue.path}: ${issue.code}: ${issue.message}`).join('\n');
      throw new Error(`Resolution data-flow validation failed at ${path}:\n${detail}`);
    }
    if (isCardZoneCoreDirectActionRouteCandidate(ability) && !isCardZoneCoreDirectActionSemantic(ability)) {
      throw new Error(`Unsupported Card Zone result-binding semantic shape at ${path}`);
    }
  }
}

const directResourcePrimitiveTypes = new Set(['adjust_mana', 'adjust_command_seals', 'adjust_victory_points']);

function isResourceNumericDirectActionSemantic(ability: AuthoringAbility): boolean {
  return ability.kind === 'phase_action' &&
    str(ability.activation.phase) === 'action' &&
    str(ability.activation.opens) === 'controller_action_window' &&
    ability.targets.length === 0 &&
    ability.cost.length === 0 &&
    ability.creates.length === 0 &&
    ability.effects.length > 0 &&
    ability.effects.every((effect) => directResourcePrimitiveTypes.has(str(effect.type)));
}

function isBattleLossResourceTriggerRouteCandidate(ability: AuthoringAbility): boolean {
  if (ability.kind !== 'forced_trigger' || str(ability.activation.trigger) !== 'after_controller_loses_battle') return false;
  if (ability.conditions.length || ability.targets.length || ability.cost.length || ability.creates.length || ability.ruleModifiers.length) return false;
  if (Object.keys(ability.lifecycle).length || str(ability.responseWindow.opens) || Object.keys(ability.limit).length) return false;
  if (ability.effects.length !== 1) return false;
  const effect = ability.effects[0]!;
  return str(effect.type) === 'adjust_command_seals' && (effect.player === undefined || effect.player === 'controller');
}

function isBattleLossServantRevealRouteCandidate(ability: AuthoringAbility): boolean {
  return ability.kind === 'forced_trigger' &&
    str(ability.activation.trigger) === 'after_controller_loses_battle' &&
    ability.effects.length === 1 &&
    str(ability.effects[0]?.type) === 'reveal_information';
}

function isSharedVictoryVpTriggerRouteCandidate(ability: AuthoringAbility): boolean {
  return ability.kind === 'forced_trigger' &&
    str(ability.activation.trigger) === 'after_battle_result_determined' &&
    ability.effects.length === 1 &&
    str(ability.effects[0]?.type) === 'adjust_victory_points';
}

function isBattleEndSourceReturnRouteCandidate(ability: AuthoringAbility): boolean {
  return ability.kind === 'forced_trigger' &&
    str(ability.activation.trigger) === 'after_battle_ended' &&
    ability.effects.length === 1 &&
    str(ability.effects[0]?.type) === 'move_card' &&
    str(ability.effects[0]?.target) === 'this_card';
}

function isPlayActionRouteCandidate(ability: AuthoringAbility): boolean {
  if (ability.kind !== 'phase_action' || str(ability.activation.phase) !== 'action' || str(ability.activation.opens) !== 'controller_action_window') return false;
  if (ability.targets.length !== 1 || ability.cost.length || ability.creates.length || ability.effects.length !== 2) return false;
  const [play, draw] = ability.effects;
  return str(play?.type) === 'play_selected_cards' &&
    typeof play?.target === 'string' &&
    str(play?.face) === 'face_down' &&
    str(draw?.type) === 'draw_cards' &&
    Number(draw?.count) === 1 &&
    hasSingleControllerHandAttackTarget(ability.targets, str(play.target));
}

function isPlaySourceCardWithCostResponseStructuralCandidate(ability: AuthoringAbility): boolean {
  if (ability.kind !== 'response' || str(ability.activation.trigger) !== 'controller_combat_action_window') return false;
  if (str(ability.responseWindow.opens) !== 'controller_combat_action_window') return false;
  if (ability.targets.length || ability.creates.length || ability.effects.length !== 1) return false;
  return hasFixedManaCost(ability.cost, 2) && str(ability.effects[0]?.type) === 'play_source_card';
}



function isCloseSourceCardOnPlayedTrigger(ability: AuthoringAbility): boolean {
  if (ability.kind !== 'residual' || str(ability.activation.trigger) !== 'on_card_played' || str(ability.activation.opens) !== 'immediate') return false;
  if (ability.conditions.length !== 2 || ability.targets.length || ability.cost.length || ability.creates.length || ability.effects.length !== 1) return false;
  if (str(ability.effects[0]?.type) !== 'close_source_card') return false;
  const sourceZone = ability.conditions.some((condition) => str(condition.type) === 'source_card_in_zone' && str(condition.zone) === 'field');
  const noblePlay = ability.conditions.some((condition) => str(condition.type) === 'event_played_card_has_attribute' && str(condition.attribute) === '宝具');
  return sourceZone && noblePlay;
}

function isAddToAttackRouteCandidate(ability: AuthoringAbility): boolean {
  return isAddToAttackStructuralCandidate(ability) &&
    ability.conditions.some((condition) => str(condition.type) === 'not' && str(node(condition.condition).type) === 'controller_at_battlefield');
}

function isAddToAttackStructuralCandidate(ability: AuthoringAbility): boolean {
  if (ability.kind !== 'phase_action' || str(ability.activation.phase) !== 'advance' || str(ability.activation.opens) !== 'controller_action_window') return false;
  if (ability.targets.length !== 1 || ability.cost.length !== 1 || ability.creates.length || ability.effects.length !== 1) return false;
  const [effect] = ability.effects;
  return str(effect?.type) === 'attach_card_to_player_attack' &&
    typeof effect?.cardId === 'string' &&
    typeof effect?.target === 'string' &&
    hasFixedManaCost(ability.cost, 2) &&
    hasSingleNonControllerPlayerTarget(ability.targets, str(effect.target));
}

function hasSingleControllerHandAttackTarget(targets: RuleNode[], targetId: string): boolean {
  const target = targets.find((candidate) => str(candidate.id) === targetId);
  if (!target || str(target.type) !== 'card_instance') return false;
  const scope = node(target.scope);
  const count = node(target.count);
  return str(scope.zone) === 'hand' &&
    str(scope.owner) === 'controller' &&
    Number(count.min ?? 1) === 1 &&
    Number(count.max ?? 1) === 1 &&
    nodes(target.constraints).some((constraint) => str(constraint.type) === 'is_attack');
}

function hasFixedManaCost(costs: RuleNode[], amount: number): boolean {
  if (costs.length !== 1 || str(costs[0]?.type) !== 'pay_mana') return false;
  const amountNode = node(costs[0]?.amount);
  return Number(costs[0]?.amount) === amount ||
    ((str(amountNode.expr) === 'literal' || str(amountNode.op) === 'literal' || str(amountNode.op) === 'const') && Number(amountNode.value) === amount);
}

function hasSingleNonControllerPlayerTarget(targets: RuleNode[], targetId: string): boolean {
  const target = targets.find((candidate) => str(candidate.id) === targetId);
  if (!target || str(target.type) !== 'player') return false;
  const count = node(target.count);
  return Number(count.min ?? 1) === 1 &&
    Number(count.max ?? 1) === 1 &&
    nodes(target.constraints).some((constraint) => str(constraint.type) === 'not_controller');
}
function validatePresentationReferences(input: CompileInput, cards: Record<string, ExecutableCardDefinition>): void {
  for (const character of [...input.masters, ...input.servants]) {
    for (const cardId of character.skillCardIds) {
      if (!cards[cardId]) throw new Error(`${character.id} references missing skill card ${cardId}`);
    }
  }
}

function validatedGameStartSkillProvisioningDeferrals(cards: Record<string, ExecutableCardDefinition>): { targetIds: Set<string>; sourceIds: Set<string> } {
  const targetIds = new Set<string>();
  const sourceIds = new Set<string>();
  for (const source of Object.values(cards)) {
    for (const ability of source.abilities) {
      if (!isGameStartSkillProvisioningCandidate(ability)) continue;
      const targets = gameStartSkillProvisioningTargetDefinitionIds(ability);
      if (!targets) throw new Error(`Unsupported game-start skill provisioning shape: ${source.id}#${ability.id}`);
      if (source.cardType !== 'master_skill' || !source.ownerId) {
        throw new Error(`Game-start skill provisioning source must be an owned master_skill: ${source.id}#${ability.id}`);
      }
      for (const definitionId of targets) {
        const target = cards[definitionId];
        if (!target || target.id === source.id || target.mode !== 'automatic' || target.cardType !== 'master_skill' || target.ownerId !== source.ownerId) {
          throw new Error(`Invalid game-start skill provisioning target ${definitionId}: ${source.id}#${ability.id}`);
        }
      }
      sourceIds.add(source.id);
      targets.forEach((definitionId) => targetIds.add(definitionId));
    }
  }
  return { targetIds, sourceIds };
}

function deferredCardIds(cards: Record<string, ExecutableCardDefinition>): Set<string> {
  const deferred = new Set<string>();
  for (const card of Object.values(cards)) {
    if (card.initialPlacement !== 'outside_game') continue;
    if (card.cardType !== 'master_skill' || !card.ownerId?.startsWith('master.')) {
      throw new Error(`Outside-game initial placement requires an owned master_skill: ${card.id}`);
    }
    deferred.add(card.id);
  }
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== 'object') return;
    const current = value as Record<string, unknown>;
    if (['create_card', 'attach_card_to_player_attack'].includes(str(current.type)) && typeof current.cardId === 'string') deferred.add(current.cardId);
    if (current.type === 'create_independent_deck' && current.definitions !== undefined) {
      if (current.definitionId !== undefined || current.quantity !== undefined ||
          typeof current.deckId !== 'string' || !current.deckId || !Array.isArray(current.definitions) ||
          !current.definitions.length || current.definitions.length > 50) throw new Error('Invalid independent deck composition');
      const ids = new Set<string>();
      let quantity = 0;
      for (const entry of current.definitions) {
        if (!entry || typeof entry.definitionId !== 'string' || ids.has(entry.definitionId) ||
            !Number.isSafeInteger(entry.quantity) || entry.quantity <= 0 ||
            cards[entry.definitionId]?.cardType !== 'master_deck_card') throw new Error('Invalid independent deck entry');
        ids.add(entry.definitionId);
        quantity += entry.quantity;
      }
      if (quantity > 100) throw new Error('Invalid independent deck size');
      ids.forEach(id => deferred.add(id));
    }
    if (['create_independent_deck', 'replace_card_in_deck'].includes(str(current.type)) && typeof current.definitionId === 'string') deferred.add(current.definitionId);
    Object.values(current).forEach(visit);
  };
  Object.values(cards).forEach((card) => card.abilities.forEach(visit));
  const provisioning = validatedGameStartSkillProvisioningDeferrals(cards);
  for (const sourceId of provisioning.sourceIds) {
    if (deferred.has(sourceId) || provisioning.targetIds.has(sourceId)) {
      throw new Error(`Game-start skill provisioning source cannot itself be deferred: ${sourceId}`);
    }
  }
  provisioning.targetIds.forEach((definitionId) => deferred.add(definitionId));
  return deferred;
}

function containsEventBridgeSyntax(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsEventBridgeSyntax);
  if (!value || typeof value !== 'object') return false;
  const current = value as Record<string, unknown>;
  const type = str(current.type);
  if (['event_card', 'event_has_tag', 'event_in_set', 'move_event_card', 'move_source_event',
    'event_location_is_source_event_battlefield', 'combat_occurs_at_source_event_battlefield'].includes(type)) return true;
  if (current.eventController !== undefined) return true;
  return Object.values(current).some(containsEventBridgeSyntax);
}

function eventStaticMetadata(card: CompileInput['cards'][number]): Pick<EventCatalogEntry, 'battleModifiers' | 'forbiddenAttributes' | 'returnsToEventDeck'> {
  const attributeTags: Record<string, string> = {
    strength: '力量', agility: '敏捷', magecraft: '魔术', magic: '魔术', special: '特殊', noble_phantasm: '宝具',
  };
  const battleModifiers: NonNullable<EventCatalogEntry['battleModifiers']> = [];
  const forbiddenAttributes: string[] = [];
  let returnsToEventDeck = false;
  for (const effect of card.effects ?? []) {
    const type = String(effect.type ?? '');
    const targetTag = attributeTags[String(effect.attribute ?? '')];
    const amount = Number(effect.amount ?? 0);
    if (type === 'attribute_power_bonus' && !effect.condition && targetTag && amount) {
      battleModifiers.push({ sourceId: card.id, targetTag, value: amount, condition: 'has_attribute' });
    }
    if (type === 'non_attribute_power_modifier' && targetTag && amount) {
      battleModifiers.push({ sourceId: card.id, targetTag, value: amount, condition: 'lacks_attribute' });
    }
    if (type === 'forbid_basic_attack_attribute_use' && targetTag && !forbiddenAttributes.includes(targetTag)) {
      forbiddenAttributes.push(targetTag);
    }
    if (type === 'return_to_event_deck_instead_of_discard_or_removal') returnsToEventDeck = true;
  }
  return {
    ...(battleModifiers.length ? { battleModifiers } : {}),
    ...(forbiddenAttributes.length ? { forbiddenAttributes } : {}),
    ...(returnsToEventDeck ? { returnsToEventDeck: true } : {}),
  };
}

function eventCatalogFromContent(input: CompileInput, eventRules: Record<string, AuthoringCard>, withChallenge: boolean): Record<string, EventCatalogEntry> {
  const result: Record<string, EventCatalogEntry> = Object.create(null) as Record<string, EventCatalogEntry>;
  const setIdsByCard = new Map<string, string[]>();
  for (const set of input.eventSets) {
    for (const cardId of set.cardIds) {
      const ids = setIdsByCard.get(cardId) ?? [];
      if (!ids.includes(set.id)) ids.push(set.id);
      setIdsByCard.set(cardId, ids);
    }
  }
  for (const card of input.cards.filter((candidate) => candidate.cardType === 'event')) {
    const eventSetIds = [...new Set([...(card.relatedEventSetIds ?? []), ...(setIdsByCard.get(card.id) ?? [])])].sort();
    result[card.id] = {
      id: card.id,
      name: card.name,
      tags: [...new Set(card.traits ?? [])].sort(),
      eventSetIds,
      ...(card.printedReward !== undefined ? { printedReward: card.printedReward } : {}),
      ...(card.applicableLocations ? { applicableLocations: [...card.applicableLocations] } : {}),
      ...eventStaticMetadata(card),
      ...(withChallenge ? { mentionedAttackAttributes:eventRevealAttributes(card.printedText) } : {}),
    };
  }
  for (const card of Object.values(eventRules)) {
    const face = node(card.cardFace);
    const tags = Array.isArray(face.eventTags) ? face.eventTags.filter((value): value is string => typeof value === 'string') : [];
    const eventSetIds = Array.isArray(face.eventSetIds) ? face.eventSetIds.filter((value): value is string => typeof value === 'string') : [];
    result[card.id] = {
      id: card.id,
      name: card.name,
      tags: [...new Set(tags)].sort(),
      eventSetIds: [...new Set(eventSetIds)].sort(),
      // The typed rule replaces executable fragments, not the printed-text index
      // used by neutral reveal consumers. Preserve the canonical print if present.
      ...(withChallenge && result[card.id]?.mentionedAttackAttributes !== undefined
        ? { mentionedAttackAttributes: result[card.id]!.mentionedAttackAttributes }
        : {}),
      ...(Number.isFinite(face.printedReward) ? { printedReward: Number(face.printedReward) } : {}),
      ...(Array.isArray(face.applicableLocations) ? { applicableLocations: face.applicableLocations.filter((value): value is string => typeof value === 'string') } : {}),
    };
  }
  return result;
}

export function compileExecutableCardPack(input: CompileInput): ExecutableCardPack {
  if (input.rules.schemaVersion !== 'fd-card-rule-content-v1') throw new Error('Expected fd-card-rule-content-v1 source');
  const archives = structuredClone(input.rules.archives);
  const cards: Record<string, ExecutableCardDefinition> = Object.create(null) as Record<string, ExecutableCardDefinition>;
  const eventRules: Record<string, AuthoringCard> = Object.create(null) as Record<string, AuthoringCard>;
  const characters: Record<string, ExecutableCharacterDefinition> = {};
  const decks: Record<string, string[]> = {};
  const fallbackCommandSpells: Record<string, string> = {};
  const sourceMap: Record<string, ExecutableSourceMapEntry> = {};
  const archiveIds = new Set<string>();

  archives.forEach((archive, archiveIndex) => {
    if (archiveIds.has(archive.id)) throw new Error(`Duplicate archive definition: ${archive.id}`);
    archiveIds.add(archive.id);
    assertEventRuleArchive(archive);
    assertMasterSupportArchive(archive);
    assertMasterRuleArchive(archive);
    const compiled = loadAuthoringJson(archive);
    if (compiled.report.length) {
      const detail = compiled.report.map((issue) => `${issue.cardId}:${issue.abilityId ?? 'card'}:${issue.path}: ${issue.reason}`).join('\n');
      throw new Error(`Executable compilation rejected unsupported semantics:\n${detail}`);
    }
    archive.cards.forEach((rawCard, cardIndex) => {
      if (cards[rawCard.id] || eventRules[rawCard.id]) throw new Error(`Duplicate card definition: ${rawCard.id}`);
      const card = compiled.cards[rawCard.id];
      if (!card) throw new Error(`Missing compiled card definition: ${rawCard.id}`);
      validateSemanticSurvival(rawCard, card, `archives[${archiveIndex}].cards[${cardIndex}]`);
      if (isEventRuleArchive(archive)) eventRules[card.id] = card;
      else cards[card.id] = executableDefinition(card, archive.id);
      sourceMap[card.id] = { archiveId: archive.id, archiveIndex, cardIndex, path: `archives[${archiveIndex}].cards[${cardIndex}]` };
      card.abilities.forEach((ability, abilityIndex) => {
        sourceMap[`${card.id}#${ability.id}`] = {
          archiveId: archive.id,
          archiveIndex,
          cardIndex,
          abilityIndex,
          path: `archives[${archiveIndex}].cards[${cardIndex}].abilities[${abilityIndex}]`,
        };
      });
    });
    if (!isRulesOnlyArchive(archive)) {
      const excludedCards = nodes(archive.excludedCards).map((card) => ({
        id: str(card.id),
        name: str(card.name),
        ...(str(card.reason) ? { reason: str(card.reason) } : {}),
      }));
      characters[archive.id] = {
        id: archive.id,
        name: archive.name,
        ...(archive.class ? { class: archive.class } : {}),
        kind: archive.id.startsWith('master.') ? 'master' : 'servant',
        cardIds: archive.cards.map((card) => card.id),
        publicInformation: node(structuredClone(archive.publicInformation ?? {})),
        ...(excludedCards.length ? { excludedCards } : {}),
      };
    }
  });

  for (const definition of basicAttackDefinitions(input.dictionaries.basicAttacks)) {
    if (cards[definition.id] || eventRules[definition.id]) throw new Error(`Duplicate generated card definition: ${definition.id}`);
    cards[definition.id] = executableDefinition(definition);
  }

  for (const archive of archives.filter((candidate) => candidate.id.startsWith('master.') && !isRulesOnlyArchive(candidate))) {
    if (archive.cards.some((card) => card.cardType === 'command_spell')) continue;
    const definition = defaultCommandSpellCard(archive.id);
    if (cards[definition.id] || eventRules[definition.id]) throw new Error(`Duplicate generated card definition: ${definition.id}`);
    cards[definition.id] = executableDefinition(definition, archive.id);
    fallbackCommandSpells[archive.id] = definition.id;
  }

  validatePresentationReferences(input, cards);

  for (const archive of archives.filter((candidate) => candidate.id.startsWith('servant.') && !isRulesOnlyArchive(candidate))) {
    const skillCount = archive.cards.filter((card) => card.cardType === 'servant_skill').length;
    if (skillCount !== 3) throw new Error(`${archive.id} must define exactly 3 servant skill cards; found ${skillCount}`);
    const deck = (archive.deck ?? []).flatMap((entry) => {
      if (!Number.isSafeInteger(entry.count ?? 1) || (entry.count ?? 1) < 1) throw new Error(`Invalid deck count for ${archive.id}:${entry.cardId}`);
      return Array.from({ length: entry.count ?? 1 }, () => mapDeckEntry(entry.cardId, archive));
    });
    const generatedForeignerId = `${archive.id}.deck.x-foreigner`;
    if (deck.includes(generatedForeignerId)) {
      const existing = cards[generatedForeignerId];
      if (existing) {
        if (existing.cardType !== 'servant_deck_card' || existing.cardFace.semanticCategory !== OUTER_GOD_LIFE_CATEGORY) {
          throw new Error(`Duplicate generated card definition: ${generatedForeignerId}`);
        }
      } else {
        const definition = defaultOuterGodLifeDeckCard(archive.id);
        if (eventRules[definition.id]) throw new Error(`Duplicate generated card definition: ${definition.id}`);
        cards[definition.id] = executableDefinition(definition, archive.id);
      }
    }
    if (deck.length !== 12) throw new Error(`${archive.id} deck must contain exactly 12 cards; found ${deck.length}`);
    for (const cardId of deck) if (!cards[cardId]) throw new Error(`${archive.id} references missing card ${cardId}`);
    decks[archive.id] = deck;
  }

  const deferred = deferredCardIds(cards);
  for (const card of Object.values(cards)) {
    // 升华技开局不在场：只能在解锁效果把它放进技能区之后才存在（A4 口径更正）。
    if (card.ascensionSkill === true) deferred.add(card.id);
    if (['servant_skill', 'master_skill', 'command_spell'].includes(card.cardType) && !deferred.has(card.id)) card.initialZone = 'skill';
    validateCardReferences(card.abilities, cards, `cards.${card.id}.abilities`);
    for (const [index, requirement] of card.playRequirements.entries()) {
      if (requirement.type === 'close_active_controlled_card') {
        validateCardReferences(requirement, cards, `cards.${card.id}.playRequirements[${index}]`);
      }
    }
    validateAbilityTargetReferences(card, cards);
    validateAbilityResolutionDataFlow(card, cards);
  }

  const eventBridgeUsed = Object.keys(eventRules).length > 0 || Object.values(cards).some((card) => containsEventBridgeSyntax(card.abilities));
  const eventCountUsed = Object.values(cards).some(card => card.abilities.some(isScoredEventCountVpAbility));
  const eventChallengeUsed=Object.values(cards).some(card=>card.abilities.some(a=>a.effects.some(e=>e.type===EVENT_CHALLENGE)));
  const mealAttributeIndex=Object.values(cards).some(card=>card.abilities.some(isMealCandidate));
  const eventCatalog = eventBridgeUsed || eventCountUsed || eventChallengeUsed || mealAttributeIndex ? eventCatalogFromContent(input,eventRules,eventChallengeUsed||mealAttributeIndex) : undefined;

  const executableWithoutHash = {
    schemaVersion: 'fd-executable-card-pack-v1',
    cards,
    ...(Object.keys(eventRules).length ? { eventRules } : {}),
    ...(eventCatalog && Object.keys(eventCatalog).length ? { eventCatalog } : {}),
    characters,
    decks,
    fallbackCommandSpells,
  } as const;
  const definitionHash = hashDefinitions(identityPayload(input, executableWithoutHash));
  return {
    ...executableWithoutHash,
    definitionHash,
    contentIdentity: { packId: input.pack.id, version: input.pack.version, definitionHash },
    sourceMap,
  };
}
