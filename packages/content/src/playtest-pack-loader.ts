import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';

import {
  type CapabilityStatus,
  type ContentPack,
  type EventSetDefinition,
  type MasterDefinition,
  type NamedCardDefinition,
  type ServantDefinition,
  type SourceEvidence,
  computeAttributeCounts,
  validateContentPack,
} from './playtest-content-pack';

export interface BasicAttackDictionaryEntry {
  id: string;
  canonicalKey: string;
  displayName: string;
  rulesName: string;
  attribute: 'special';
}

export type BasicAttackDictionary = Record<string, BasicAttackDictionaryEntry>;

export interface PlaytestPackManifest {
  id: string;
  name: string;
  version: number;
  dictionaries: {
    basicAttacks: string;
  };
  servantFiles: string[];
  servantCardFiles: string[];
  masterFiles: string[];
  masterCardFiles: string[];
  authoringServantFiles?: string[];
  authoringMasterFiles?: string[];
  authoringMasterSupportFiles?: string[];
  authoringMasterRuleFiles?: string[];
  authoringEventRuleFiles?: string[];
  eventSetFiles: string[];
  eventCardFiles: string[];
}

export interface LoadedPlaytestContentPack extends ContentPack {
  manifest: PlaytestPackManifest;
  dictionaries: {
    basicAttacks: BasicAttackDictionary;
  };
  eventCards: NamedCardDefinition[];
  authoringArchives: AuthoringArchive[];
}

export interface PackValidationIssue {
  code: string;
  message: string;
  blocking: boolean;
  entityId?: string;
  referenceId?: string;
  field?: string;
}

export interface CompiledPlaytestContentLibrary {
  schemaVersion: 'fd-playtest-content-library-v1';
  pack: {
    id: string;
    name: string;
    version: number;
  };
  dictionaries: {
    basicAttacks: BasicAttackDictionary;
  };
  masters: MasterDefinition[];
  servants: ServantDefinition[];
  cards: NamedCardDefinition[];
  eventSets: EventSetDefinition[];
  rules: {
    schemaVersion: 'fd-card-rule-content-v1' | 'fd-executable-card-pack-v1';
    definitionHash: string;
    archives: AuthoringArchive[];
    cards?: Record<string, unknown>;
    eventRules?: Record<string, unknown>;
    decks?: Record<string, string[]>;
    fallbackCommandSpells?: Record<string, string>;
    sourceMap?: Record<string, unknown>;
  };
}

export interface PlaytestFixture {
  id: string;
  contentPackId: string;
  seats: Array<{
    seat: number;
    playerId: string;
    masterId: string;
    servantId: string;
  }>;
}

export interface EvidenceEntityRow {
  entityId: string;
  displayName: string;
  entityKind: string;
  capabilityStatus: CapabilityStatus;
  htmPath: string;
  imagePath: string;
  imageIndex: number;
  reviewedAgainstImage: boolean;
  issueCodes: string[];
}

export interface EvidenceReport {
  schemaVersion: 'fd-playtest-evidence-report-v1';
  packId: string;
  summary: {
    masters: number;
    servants: number;
    events: number;
    blockingIssues: number;
  };
  entities: EvidenceEntityRow[];
  issues: PackValidationIssue[];
}

export interface CompiledPlaytestPack {
  library: CompiledPlaytestContentLibrary;
  fixture: PlaytestFixture;
  evidenceReport: EvidenceReport;
}

interface LoaderOptions {
  workspaceRoot: string;
}

export type SourceAssetValidation = 'required' | 'metadata_only';

interface ValidationOptions extends LoaderOptions {
  sourceAssetValidation?: SourceAssetValidation;
  sourceAssetRoot?: string;
}

export interface AuthoringCard {
  id: string;
  name: string;
  cardType: string;
  printedText?: string;
  cardFace?: {
    typeLabel?: string;
    cost?: number;
    basePower?: number | { printedExpression?: string };
    attributes?: string[];
  };
  playTiming?: { phase?: string; mode?: string };
  playRequirements?: Array<Record<string, unknown>>;
  abilities?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface AuthoringArchive {
  schemaVersion: 'fd-card-authoring-v1';
  id: string;
  name: string;
  class?: string;
  deck?: Array<{ cardId: string; count?: number }>;
  cards: AuthoringCard[];
  [key: string]: unknown;
}

const MASTER_SUPPORT_ARCHIVE_TYPE = 'master_support_definition_archive';
const MASTER_RULE_ARCHIVE_TYPE = 'master_rule_definition_archive';
const EVENT_RULE_ARCHIVE_TYPE = 'event_rule_definition_archive';

function isMasterSupportArchive(archive: AuthoringArchive): boolean {
  return archive.archiveType === MASTER_SUPPORT_ARCHIVE_TYPE;
}

function isMasterRuleArchive(archive: AuthoringArchive): boolean {
  return archive.archiveType === MASTER_RULE_ARCHIVE_TYPE;
}

function isEventRuleArchive(archive: AuthoringArchive): boolean {
  return archive.archiveType === EVENT_RULE_ARCHIVE_TYPE;
}

function hasMasterSupportArchiveShape(archive: AuthoringArchive): boolean {
  return Array.isArray(archive.cards) && archive.cards.length > 0 &&
    archive.cards.every((card) => card.cardType === 'master_skill' && card.initialPlacement === 'outside_game') &&
    !Object.prototype.hasOwnProperty.call(archive, 'deck') &&
    !Object.prototype.hasOwnProperty.call(archive, 'publicInformation');
}

function hasMasterRuleArchiveShape(archive: AuthoringArchive): boolean {
  if (!Array.isArray(archive.cards) || archive.cards.length < 2 ||
    !archive.cards.every((card) => card.cardType === 'master_skill' &&
      (card.initialPlacement === undefined || card.initialPlacement === 'outside_game'))) return false;
  return archive.cards.some((card) => card.initialPlacement === 'outside_game') &&
    archive.cards.some((card) => card.initialPlacement === undefined);
}

function hasEventRuleArchiveShape(archive: AuthoringArchive): boolean {
  return Array.isArray(archive.cards) && archive.cards.length > 0 &&
    archive.cards.some((card) => card.cardType === 'event');
}

function assertMasterSupportArchive(archive: AuthoringArchive): void {
  if (!isMasterSupportArchive(archive)) {
    throw new Error(`Master support archive requires archiveType=${MASTER_SUPPORT_ARCHIVE_TYPE}: ${archive.id || '<missing-id>'}`);
  }
  if (typeof archive.id !== 'string' || !archive.id.startsWith('master.')) {
    throw new Error(`Master support archive id must start with master.: ${String(archive.id)}`);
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

function assertMasterRuleArchive(archive: AuthoringArchive): void {
  if (!isMasterRuleArchive(archive)) {
    throw new Error(`Master rule archive requires archiveType=${MASTER_RULE_ARCHIVE_TYPE}: ${archive.id || '<missing-id>'}`);
  }
  if (typeof archive.id !== 'string' || !archive.id.startsWith('master.')) {
    throw new Error(`Master rule archive id must start with master.: ${String(archive.id)}`);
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
    const owner = card.owner as Record<string, unknown> | undefined;
    if (owner?.type !== 'master' || owner.id !== archive.id) {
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

function assertEventRuleArchive(archive: AuthoringArchive): void {
  if (!isEventRuleArchive(archive)) {
    throw new Error(`Event rule archive requires archiveType=${EVENT_RULE_ARCHIVE_TYPE}: ${archive.id || '<missing-id>'}`);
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

function assertNormalAuthoringArchive(archive: AuthoringArchive): void {
  for (const card of archive.cards ?? []) {
    const face = card.cardFace;
    if ((card.cardType !== 'servant_skill' && card.cardType !== 'master_skill') || typeof face?.typeLabel !== 'string' || face.typeLabel.trim() !== '被动') continue;
    // No numeric placeholder on a passive face. Keep truly printed zeroes on
    // attack faces, and do not reinterpret the timing/cost of the ability itself.
    if (face.cost === 0 || face.basePower === 0 ||
        (card.playTiming?.mode === 'ability_only' && (face.cost !== undefined || face.basePower !== undefined))) {
      throw new Error(`Passive face ${card.id} must omit unprinted cost/basePower; use ability_only for passive-only cards`);
    }
  }
  if (isMasterSupportArchive(archive)) {
    throw new Error(`Master support archive must be registered through authoringMasterSupportFiles: ${archive.id}`);
  }
  if (isMasterRuleArchive(archive)) {
    throw new Error(`Master rule archive must be registered through authoringMasterRuleFiles: ${archive.id}`);
  }
  if (isEventRuleArchive(archive)) {
    throw new Error(`Event rule archive must be registered through authoringEventRuleFiles: ${archive.id}`);
  }
  if (hasMasterSupportArchiveShape(archive)) {
    throw new Error(`Master support-shaped archive requires archiveType=${MASTER_SUPPORT_ARCHIVE_TYPE} and authoringMasterSupportFiles registration: ${archive.id}`);
  }
  // A typed playable package may include its own deferred skills (e.g. ascension).
  // A mixed rule-only archive without this exact ownership and metadata still fails closed.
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
  if (hasMasterRuleArchiveShape(archive) && !playableMixedMaster) {
    throw new Error(`Master rule-shaped archive requires archiveType=${MASTER_RULE_ARCHIVE_TYPE} and authoringMasterRuleFiles registration: ${archive.id}`);
  }
  if (hasEventRuleArchiveShape(archive)) {
    throw new Error(`Event rule-shaped archive requires archiveType=${EVENT_RULE_ARCHIVE_TYPE} and authoringEventRuleFiles registration: ${archive.id}`);
  }
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function readWorkspaceJson<T>(workspaceRoot: string, workspaceRelativePath: string): T {
  return readJson<T>(resolve(workspaceRoot, workspaceRelativePath));
}

function sortById<T extends { id: string }>(values: T[]): T[] {
  return structuredClone(values).sort((left, right) => left.id.localeCompare(right.id));
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, child]) => [key, canonicalize(child)]),
  );
}

function definitionHash(archives: AuthoringArchive[]): string {
  return createHash('sha256')
    .update(JSON.stringify(canonicalize(archives)))
    .digest('hex');
}

function workspaceRelative(pathValue: string, workspaceRoot: string): string {
  const normalized = pathValue.replace(/\\/g, '/');
  const root = workspaceRoot.replace(/\\/g, '/').replace(/\/$/, '');
  return normalized.startsWith(`${root}/`) ? normalized.slice(root.length + 1) : normalized;
}

function sourceRelative(pathValue: string, workspaceRoot: string): string {
  const relative = workspaceRelative(pathValue, workspaceRoot);
  const chmIndex = relative.indexOf('chm-extract/');
  if (chmIndex >= 0) return relative.slice(chmIndex);
  return relative.replace(/^\.\//, '');
}

function firstRegexMatch(value: unknown, pattern: RegExp): string | undefined {
  return JSON.stringify(value).match(pattern)?.[1];
}

function isSourceImagePath(value: unknown): value is string {
  return typeof value === 'string' && /\.(?:png|jpg|jpeg|webp)$/i.test(value);
}

function htmPathForArchive(archive: AuthoringArchive, workspaceRoot: string): string {
  const nested = firstRegexMatch(archive, /"htmPath"\s*:\s*"([^"]+)"/)
    ?? firstRegexMatch(archive, /"([^"]+\.htm)"/);
  return sourceRelative(nested ?? `chm-extract/${archive.name}.htm`, workspaceRoot);
}

function declaredImagesForArchive(archive: AuthoringArchive, workspaceRoot: string): string[] {
  const images: string[] = [];

  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!value || typeof value !== 'object') return;

    const record = value as Record<string, unknown>;
    if (Array.isArray(record.imageOrder)) {
      record.imageOrder.filter(isSourceImagePath).forEach((image) => images.push(image));
    }
    for (const key of ['sourceImage', 'overviewImage', 'imagePath']) {
      if (isSourceImagePath(record[key])) images.push(record[key]);
    }
    if (record.type === 'original_card_image' && isSourceImagePath(record.path)) {
      images.push(record.path);
    }
    for (const [key, child] of Object.entries(record)) {
      if (['imageOrder', 'sourceImage', 'overviewImage', 'imagePath', 'path'].includes(key)) continue;
      visit(child);
    }
  };

  visit(archive);
  return images.map((image) => sourceRelative(image, workspaceRoot));
}

function sourceForArchive(
  archive: AuthoringArchive,
  workspaceRoot: string,
  imageIndex = 0,
): SourceEvidence {
  const images = declaredImagesForArchive(archive, workspaceRoot);
  return {
    htmPath: htmPathForArchive(archive, workspaceRoot),
    imagePath: images.length > 0 ? images[Math.min(imageIndex, images.length - 1)]! : '',
    imageIndex,
    reviewedAgainstImage: images.length > 0,
  };
}

// A per-card reviewed CHM tuple with a recorded image digest takes precedence over
// archive order. Do not repair or infer incomplete/flattened paths: original
// asset verification is still performed separately from deterministic compilation.
function exactNamedCardSource(card: AuthoringCard): SourceEvidence | undefined {
  const source = card.source as Record<string, unknown> | undefined;
  if (!source || source.reviewedAgainstImage !== true ||
      typeof source.htmPath !== 'string' || !/^chm-extract\/[^/\\]+\.htm$/i.test(source.htmPath) ||
      typeof source.imagePath !== 'string' || !/^chm-extract\/图包\/[^/\\]+\.png$/i.test(source.imagePath) ||
      typeof source.imageSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(source.imageSha256) ||
      typeof source.imageIndex !== 'number' || !Number.isSafeInteger(source.imageIndex) || source.imageIndex < 0) {
    return undefined;
  }
  return { htmPath: source.htmPath, imagePath: source.imagePath, imageIndex: source.imageIndex, reviewedAgainstImage: true };
}

function toTiming(phase?: string): NamedCardDefinition['timing'] {
  if (!phase) return undefined;
  const normalized = phase === 'movement' ? 'advance' : phase;
  return ['round_start', 'preparation', 'advance', 'action', 'battle', 'after_battle', 'cleanup', 'round_end'].includes(normalized)
    ? [normalized as NonNullable<NamedCardDefinition['timing']>[number]]
    : undefined;
}

function toAttribute(value?: string): NamedCardDefinition['attribute'] {
  if (value === '力量' || value === 'strength') return 'strength';
  if (value === '敏捷' || value === 'agility') return 'agility';
  if (value === '魔术' || value === 'magecraft') return 'magecraft';
  if (value === '特殊' || value === 'special' || value === '宝具') return 'special';
  return undefined;
}

function toCardType(cardType: string): NamedCardDefinition['cardType'] {
  if (cardType === 'servant_deck_card' || cardType === 'master_deck_card') return 'generated';
  if (cardType === 'servant_attack' || cardType === 'basic_attack') return 'named_attack';
  if (cardType === 'master_skill' || cardType === 'servant_skill' || cardType === 'command_spell') return cardType;
  return 'generated';
}

function toNamedCard(
  card: AuthoringCard,
  archive: AuthoringArchive,
  workspaceRoot: string,
  imageIndex: number,
): NamedCardDefinition {
  const attributes = card.cardFace?.attributes
    ?.map(toAttribute)
    .filter((attribute): attribute is NonNullable<NamedCardDefinition['attribute']> => Boolean(attribute));
  const timing = toTiming(card.playTiming?.phase);
  return {
    id: card.id,
    name: card.name,
    cardType: toCardType(card.cardType),
    ...(attributes?.[0] ? { attribute: attributes[0], attributes } : {}),
    ...(typeof card.cardFace?.basePower === 'number' ? { printedValue: card.cardFace.basePower } : {}),
    ...(card.cardFace?.basePower !== undefined && typeof card.cardFace.basePower !== 'number'
      ? { printedValueExpression: String((card.cardFace.basePower as { printedExpression?: unknown }).printedExpression ?? 'X') }
      : {}),
    ...(typeof card.cardFace?.cost === 'number' ? { printedCost: card.cardFace.cost } :
      card.cardFace?.cost && typeof card.cardFace.cost === 'object'
        ? { printedCost: String((card.cardFace.cost as { printedExpression?: unknown }).printedExpression ?? 'X') } : {}),
    ...(card.printedText ? { printedText: card.printedText } : {}),
    ...(timing ? { timing } : {}),
    capability: {
      status: 'HOST_ADJUDICATED',
      hostRulingReason: 'Compiled from authoring archive for product playtest display; detailed automation remains in the rules interpreter.',
    },
    source: exactNamedCardSource(card) ?? sourceForArchive(archive, workspaceRoot, imageIndex),
  };
}

function mapDeckCard(cardId: string, copies: number, archive: AuthoringArchive): ServantDefinition['startingDeck']['entries'][number] {
  const lower = cardId.toLowerCase();
  if (lower==='card.x-weak') {
    const matches=archive.cards.filter(card=>card.id==='card.x-weak');
    const def=matches[0];
    if (archive.id!=='servant.okita' || copies!==1 || matches.length!==1 || def?.cardType!=='servant_deck_card' ||
        !Array.isArray(def.cardFace?.attributes) || def.cardFace.attributes.length!==0)
      throw new Error('Weak Constitution requires the single attribute-free Okita deck card');
    return {entryType:'named',attribute:null,cardId:'card.x-weak',copies:1};
  }
  // Angra's original overview names the shared Avenger Class deck card three times.
  // The library validator still requires the existing exact global definition.
  if (archive.id === 'servant.angra' && lower === 'card.x-avenger') {
    return { entryType: 'named', attribute: 'special', cardId: 'card.x-avenger', copies };
  }
  if (lower === 'card.x-pilgrimcall') return { entryType: 'named', attribute: 'special', cardId: 'servant.artoriac.skill.sc-artoriac-4', copies };
  if (lower === 'card.x-pilgrimrespite') return { entryType: 'named', attribute: 'special', cardId: 'servant.artoriac.skill.sc-artoriac-5', copies };
  if (lower === 'card.x-pilgrimdestiny') return { entryType: 'named', attribute: 'special', cardId: 'servant.artoriac.skill.sc-artoriac-6', copies };
  if (lower === 'card.cardluck') return { entryType: 'named', attribute: 'special', cardId: 'basic.luck', copies };
  if (lower === 'card.cardsurveil') return { entryType: 'named', attribute: 'special', cardId: 'basic.surveil', copies };
  if (lower === 'card.cardpreparation') return { entryType: 'named', attribute: 'special', cardId: 'basic.preparation', copies };
  if (lower === 'card.x-foreigner') {
    const outerGodCards = archive.cards.filter(
      (card) => card.cardType === 'servant_deck_card' &&
        (card.cardFace as { semanticCategory?: string } | undefined)?.semanticCategory === 'outer_god_life',
    );
    if (outerGodCards.length > 1) throw new Error(`Ambiguous outer_god_life deck card for ${archive.id}`);
    if (outerGodCards.length === 1) {
      const attribute = outerGodCards[0]!.cardFace?.attributes?.map(toAttribute).find((value) => value !== undefined) ?? 'special';
      return { entryType: 'named', attribute, cardId: outerGodCards[0]!.id, copies };
    }
    return { entryType: 'named', attribute: 'special', cardId: `${archive.id}.deck.x-foreigner`, copies };
  }
  const match = /^card\.card(?:([aq])([1-5])|(b)([1-6]))$/.exec(lower);
  if (!match) {
    // Named deck cards use their exact definition from this archive, never a name/foreign-card guess.
    const definitions = archive.cards.filter((card) => card.id === cardId);
    const definition = definitions.length === 1 ? definitions[0] : undefined;
    const attribute = definition?.cardFace?.attributes?.map(toAttribute).find((value) => value !== undefined);
    if (definition?.cardType !== 'servant_deck_card' || !attribute) throw new Error(`Unknown deck entry: ${cardId}`);
    return { entryType: 'named', attribute, cardId: definition.id, copies };
  }
  const family = match[1] ?? match[3]!;
  const printedValue = Number(match[2] ?? match[4]!);
  const attribute = family === 'q' ? 'agility' : family === 'a' ? 'magecraft' : 'strength';
  return { entryType: 'basic', attribute, printedValue, copies };
}

function startingDeckFromAuthoring(archive: AuthoringArchive): ServantDefinition['startingDeck'] {
  const entries = (archive.deck ?? []).map((entry) => mapDeckCard(entry.cardId, entry.count ?? 1, archive));
  const total = entries.reduce((sum, entry) => sum + entry.copies, 0);
  if (total !== 12) throw new Error(`${archive.id} deck must contain exactly 12 cards; found ${total}`);

  const combined = entries.reduce<ServantDefinition['startingDeck']['entries']>((result, entry) => {
    const existing = result.find((candidate) =>
      candidate.entryType === entry.entryType &&
      candidate.attribute === entry.attribute &&
      candidate.printedValue === entry.printedValue &&
      candidate.cardId === entry.cardId,
    );
    if (existing?.attribute===null || existing && entry.attribute===null)
      throw new Error('Weak Constitution cannot have duplicate physical entries');
    if (existing) existing.copies += entry.copies;
    else result.push({ ...entry });
    return result;
  }, []);

  return {
    size: 12,
    entries: combined,
    attributeCounts: computeAttributeCounts(combined),
  };
}

function overviewCardId(archive: AuthoringArchive): string {
  return `${archive.id}.overview`;
}

function convertAuthoringServant(
  archive: AuthoringArchive,
  workspaceRoot: string,
): { servant: ServantDefinition; cards: NamedCardDefinition[] } {
  const skillCardIds = archive.cards
    .filter((card) => card.cardType === 'servant_skill')
    .map((card) => card.id);
  if (skillCardIds.length !== 3) throw new Error(`${archive.id} must define exactly 3 servant skill cards; found ${skillCardIds.length}`);
  const generatedCardIds = archive.cards
    .filter((card) => card.cardType === 'servant_deck_card')
    .map((card) => card.id);
  const startingDeck = startingDeckFromAuthoring(archive);
  const hasExplicitOuterGodLife = archive.cards.some(
    (card) => card.cardType === 'servant_deck_card' &&
      (card.cardFace as { semanticCategory?: string } | undefined)?.semanticCategory === 'outer_god_life',
  );
  const synthesizedForeignerId = `${archive.id}.deck.x-foreigner`;
  const needsSynthesizedForeigner = startingDeck.entries.some(
    (entry) => entry.entryType === 'named' && entry.cardId === synthesizedForeignerId,
  ) && !hasExplicitOuterGodLife;
  if (needsSynthesizedForeigner && archive.cards.some((card) => card.id === synthesizedForeignerId)) {
    throw new Error(`Duplicate generated card definition: ${synthesizedForeignerId}`);
  }
  if (needsSynthesizedForeigner) {
    generatedCardIds.push(synthesizedForeignerId);
  }
  const synthesizedForeignerCards: NamedCardDefinition[] = needsSynthesizedForeigner
    ? [
        {
          id: synthesizedForeignerId,
          name: '领域外生命',
          cardType: toCardType('servant_deck_card'),
          attribute: 'special',
          attributes: ['special'],
          printedValue: 0,
          printedCost: 1,
          printedText: '【真名解放】\n你和该从者各获得+6合计威力（若你是该从者，该效果不会令你+12合计威力）。\n战斗阶段结束后，将此牌加入该从者的弃牌堆。',
          timing: ['action'],
          capability: {
            status: 'HOST_ADJUDICATED',
            hostRulingReason: 'Synthesized outer_god_life deck card aligned with executable-card-pack.',
          },
          source: sourceForArchive(archive, workspaceRoot),
        },
      ]
    : [];
  return {
    servant: {
      id: archive.id,
      name: archive.name,
      classTag: archive.class ?? 'Unknown',
      overviewCardId: overviewCardId(archive),
      startingDeck,
      skillCardIds: skillCardIds as [string, string, string],
      linkedCards: { generated: generatedCardIds },
      capability: {
        status: 'HOST_ADJUDICATED',
        hostRulingReason: 'Authoring servant converted for seven-player product playtest.',
      },
      source: sourceForArchive(archive, workspaceRoot),
    },
    cards: [
      {
        id: overviewCardId(archive),
        name: archive.name,
        cardType: 'servant_overview',
        capability: { status: 'FULL' },
        source: sourceForArchive(archive, workspaceRoot),
      },
      ...archive.cards.map((card, index) => toNamedCard(card, archive, workspaceRoot, index + 1)),
      ...synthesizedForeignerCards,
    ],
  };
}

function convertAuthoringMaster(
  archive: AuthoringArchive,
  workspaceRoot: string,
): { master: MasterDefinition; cards: NamedCardDefinition[] } {
  const publicInfo=archive.publicInformation as {sakuraPrintedOverview?:unknown}|undefined;
  const printedInitialMana = (archive.publicInformation as { initialMana?: unknown } | undefined)?.initialMana;
  const skillCardIds = archive.cards
    .filter((card) => card.cardType === 'master_skill')
    .map((card) => card.id);
  const commandSpellCardIds = archive.cards
    .filter((card) => card.cardType === 'command_spell')
    .map((card) => card.id);
  const generatedCardIds = archive.cards
    .filter((card) => card.cardType === 'master_deck_card')
    .map((card) => card.id);
  return {
    master: {
      id: archive.id,
      name: archive.name,
      overviewCardId: overviewCardId(archive),
      initialMana: typeof printedInitialMana === 'number' &&
        Number.isSafeInteger(printedInitialMana) && printedInitialMana >= 0
        ? printedInitialMana : 4,
      commandSpellCardIds,
      skillCardIds,
      linkedCards: { generated: generatedCardIds },
      ...(generatedCardIds.length
        ? { independentDeck: { entries: generatedCardIds.map((cardId) => ({ cardId, copies: 1 })) } }
        : {}),
      capability: {
        status: 'HOST_ADJUDICATED',
        hostRulingReason: 'Authoring master converted for seven-player product playtest.',
      },
      source: sourceForArchive(archive, workspaceRoot),
    },
    cards: [
      {
        id: overviewCardId(archive),
        name: archive.name,
        cardType: 'master_overview',
        printedText: archive.id === 'master.sakura' && typeof publicInfo?.sakuraPrintedOverview === 'string'
          ? publicInfo.sakuraPrintedOverview
          : archive.cards.map((card) => `${card.name}: ${card.printedText ?? ''}`).join('\n'),
        capability: { status: 'FULL' },
        source: sourceForArchive(archive, workspaceRoot),
      },
      ...archive.cards.map((card, index) => toNamedCard(card, archive, workspaceRoot, index + 1)),
    ],
  };
}

export function loadPlaytestContentPack(
  manifestPath: string,
  options: LoaderOptions,
): LoadedPlaytestContentPack {
  const manifest = readJson<PlaytestPackManifest>(manifestPath);
  const authoringServantArchives = (manifest.authoringServantFiles ?? [])
    .map((path) => readWorkspaceJson<AuthoringArchive>(options.workspaceRoot, path));
  const authoringMasterArchives = (manifest.authoringMasterFiles ?? [])
    .map((path) => readWorkspaceJson<AuthoringArchive>(options.workspaceRoot, path));
  const authoringMasterSupportArchives = (manifest.authoringMasterSupportFiles ?? [])
    .map((path) => readWorkspaceJson<AuthoringArchive>(options.workspaceRoot, path));
  const authoringMasterRuleArchives = (manifest.authoringMasterRuleFiles ?? [])
    .map((path) => readWorkspaceJson<AuthoringArchive>(options.workspaceRoot, path));
  const authoringEventRuleArchives = (manifest.authoringEventRuleFiles ?? [])
    .map((path) => readWorkspaceJson<AuthoringArchive>(options.workspaceRoot, path));
  authoringServantArchives.forEach(assertNormalAuthoringArchive);
  authoringMasterArchives.forEach(assertNormalAuthoringArchive);
  authoringMasterSupportArchives.forEach(assertMasterSupportArchive);
  authoringMasterRuleArchives.forEach(assertMasterRuleArchive);
  authoringEventRuleArchives.forEach(assertEventRuleArchive);
  const authoringServants = authoringServantArchives
    .map((archive) => convertAuthoringServant(archive, options.workspaceRoot));
  const authoringMasters = authoringMasterArchives
    .map((archive) => convertAuthoringMaster(archive, options.workspaceRoot));
  const servantCards = manifest.servantCardFiles.flatMap((path) =>
    readWorkspaceJson<NamedCardDefinition[]>(options.workspaceRoot, path),
  );
  const masterCards = manifest.masterCardFiles.flatMap((path) =>
    readWorkspaceJson<NamedCardDefinition[]>(options.workspaceRoot, path),
  );
  const eventCards = manifest.eventCardFiles.map((path) =>
    readWorkspaceJson<NamedCardDefinition>(options.workspaceRoot, path),
  );

  return {
    id: manifest.id,
    name: manifest.name,
    version: manifest.version,
    manifest,
    authoringArchives: [...authoringMasterArchives, ...authoringServantArchives, ...authoringMasterSupportArchives, ...authoringMasterRuleArchives, ...authoringEventRuleArchives],
    dictionaries: {
      basicAttacks: readWorkspaceJson<BasicAttackDictionary>(
        options.workspaceRoot,
        manifest.dictionaries.basicAttacks,
      ),
    },
    servants: [
      ...manifest.servantFiles.map((path) =>
        readWorkspaceJson<ServantDefinition>(options.workspaceRoot, path),
      ),
      ...authoringServants.map((entry) => entry.servant),
    ],
    masters: [
      ...manifest.masterFiles.map((path) =>
        readWorkspaceJson<MasterDefinition>(options.workspaceRoot, path),
      ),
      ...authoringMasters.map((entry) => entry.master),
    ],
    eventSets: manifest.eventSetFiles.map((path) =>
      readWorkspaceJson<EventSetDefinition>(options.workspaceRoot, path),
    ),
    eventCards,
    cards: [
      ...servantCards,
      ...masterCards,
      ...authoringServants.flatMap((entry) => entry.cards),
      ...authoringMasters.flatMap((entry) => entry.cards),
      ...eventCards,
    ],
  };
}

function entitySources(pack: LoadedPlaytestContentPack): Array<{
  id: string;
  source: SourceEvidence;
}> {
  return [
    ...pack.servants,
    ...pack.masters,
    ...pack.cards,
    ...pack.eventSets,
  ];
}

function referenceIssue(entityId: string, referenceId: string): PackValidationIssue {
  return {
    code: 'UNRESOLVED_CARD_REFERENCE',
    message: `${entityId} references missing card ${referenceId}`,
    entityId,
    referenceId,
    blocking: true,
  };
}

export function validateLoadedPlaytestPack(
  pack: LoadedPlaytestContentPack,
  options: ValidationOptions,
): PackValidationIssue[] {
  const sourceAssetValidation = options.sourceAssetValidation ?? 'metadata_only';
  const sourceAssetRoot = options.sourceAssetRoot ?? options.workspaceRoot;
  const issues: PackValidationIssue[] = validateContentPack(pack).map((issue) => ({
    ...issue,
    blocking: true,
  }));

  for (const entity of [
    ...pack.servants,
    ...pack.masters,
    ...pack.cards,
    ...pack.eventSets,
  ]) {
    for (const ambiguity of entity.ambiguities ?? []) {
      issues.push({
        code: 'REQUIRES_CONFIRMATION',
        message: `${entity.id} requires confirmation for ${ambiguity.field}: ${ambiguity.description} (source: ${ambiguity.source.imagePath})`,
        entityId: entity.id,
        field: ambiguity.field,
        blocking: false,
      });
    }
  }

  for (const entity of entitySources(pack)) {
    if (!entity.source.reviewedAgainstImage) {
      issues.push({
        code: 'SOURCE_EVIDENCE_REQUIRED',
        message: `${entity.id} requires an explicit source image declaration in authoring content`,
        entityId: entity.id,
        field: 'source.imagePath',
        blocking: true,
      });
      continue;
    }

    if (isAbsolute(entity.source.imagePath)) {
      issues.push({
        code: 'SOURCE_PATH_ABSOLUTE',
        message: `${entity.id} references absolute source image path ${entity.source.imagePath}`,
        entityId: entity.id,
        field: 'source.imagePath',
        blocking: true,
      });
      continue;
    }

    const imageExists = existsSync(resolve(sourceAssetRoot, entity.source.imagePath));
    if (sourceAssetValidation === 'required') {
      if (!imageExists) {
        issues.push({
          code: 'MISSING_IMAGE',
          message: `${entity.id} references missing image ${entity.source.imagePath}`,
          entityId: entity.id,
          field: 'source.imagePath',
          blocking: true,
        });
      }
    } else if (!imageExists) {
      issues.push({
        code: 'SOURCE_ASSET_UNVERIFIED',
        message: `${entity.id} source image was not verified in this checkout: ${entity.source.imagePath}`,
        entityId: entity.id,
        field: 'source.imagePath',
        blocking: false,
      });
    }
  }

  const cardIds = new Set(pack.cards.map((card) => card.id));
  const basicAttackIds = new Set(
    Object.values(pack.dictionaries.basicAttacks).map((entry) => entry.id),
  );
  const availableCardIds = new Set([...cardIds, ...basicAttackIds]);

  const verifyCardReference = (entityId: string, referenceId: string): void => {
    if (!availableCardIds.has(referenceId)) {
      issues.push(referenceIssue(entityId, referenceId));
    }
  };

  for (const servant of pack.servants) {
    verifyCardReference(servant.id, servant.overviewCardId);
    servant.skillCardIds.forEach((id) => verifyCardReference(servant.id, id));
    Object.values(servant.linkedCards).forEach((group) =>
      group?.forEach((id: string) => verifyCardReference(servant.id, id)),
    );
    servant.startingDeck.entries.forEach((entry) => {
      if (entry.entryType === 'named' && entry.cardId) {
        verifyCardReference(servant.id, entry.cardId);
      }
    });
  }

  for (const master of pack.masters) {
    verifyCardReference(master.id, master.overviewCardId);
    [...master.skillCardIds, ...master.commandSpellCardIds].forEach((id) =>
      verifyCardReference(master.id, id),
    );
    Object.values(master.linkedCards).forEach((group) =>
      group?.forEach((id: string) => verifyCardReference(master.id, id)),
    );
    master.independentDeck?.entries.forEach((entry) =>
      verifyCardReference(master.id, entry.cardId),
    );
  }

  for (const eventSet of pack.eventSets) {
    eventSet.cardIds.forEach((id) => verifyCardReference(eventSet.id, id));
  }

  const eventSetIds = new Set(pack.eventSets.map((eventSet) => eventSet.id));
  for (const card of pack.cards) {
    for (const eventSetId of card.relatedEventSetIds ?? []) {
      if (!eventSetIds.has(eventSetId)) {
        issues.push({
          code: 'UNRESOLVED_EVENT_SET_REFERENCE',
          message: `${card.id} references missing event set ${eventSetId}`,
          entityId: card.id,
          referenceId: eventSetId,
          blocking: true,
        });
      }
    }
  }

  return issues;
}

function buildFixture(pack: LoadedPlaytestContentPack): PlaytestFixture {
  const seatCount = Math.min(7, pack.masters.length, pack.servants.length);
  const masterIds = pack.masters.slice(0, seatCount).map((master) => master.id);
  const servantIds = pack.servants.slice(0, seatCount).map((servant) => servant.id);

  return {
    id: `${pack.id}-${seatCount}p`,
    contentPackId: pack.id,
    seats: masterIds.map((masterId, index) => ({
      seat: index + 1,
      playerId: `player-${index + 1}`,
      masterId,
      servantId: servantIds[index]!,
    })),
  };
}

function evidenceRows(
  pack: LoadedPlaytestContentPack,
  issues: PackValidationIssue[],
): EvidenceEntityRow[] {
  const toRow = (
    entity: { id: string; name: string; capability: { status: CapabilityStatus }; source: SourceEvidence },
    entityKind: string,
  ): EvidenceEntityRow => ({
    entityId: entity.id,
    displayName: entity.name,
    entityKind,
    capabilityStatus: entity.capability.status,
    htmPath: entity.source.htmPath,
    imagePath: entity.source.imagePath,
    imageIndex: entity.source.imageIndex,
    reviewedAgainstImage: entity.source.reviewedAgainstImage,
    issueCodes: issues
      .filter((issue) => issue.entityId === entity.id)
      .map((issue) => issue.code)
      .sort(),
  });

  return [
    ...pack.masters.map((entity) => toRow(entity, 'master')),
    ...pack.servants.map((entity) => toRow(entity, 'servant')),
    ...pack.cards.map((entity) => toRow(entity, entity.cardType)),
    ...pack.eventSets.map((entity) => toRow(entity, 'event_set')),
  ].sort((left, right) => left.entityId.localeCompare(right.entityId));
}

function countEventSlots(pack: LoadedPlaytestContentPack): number {
  return pack.eventSets.reduce((total, eventSet) => total + eventSet.cardIds.length, 0);
}

export function buildEvidenceReport(
  pack: LoadedPlaytestContentPack,
  issues: PackValidationIssue[],
): EvidenceReport {
  return {
    schemaVersion: 'fd-playtest-evidence-report-v1',
    packId: pack.id,
    summary: {
      masters: pack.masters.length,
      servants: pack.servants.length,
      events: countEventSlots(pack),
      blockingIssues: issues.filter((issue) => issue.blocking).length,
    },
    entities: evidenceRows(pack, issues),
    issues: structuredClone(issues).sort((left, right) =>
      `${left.entityId ?? ''}:${left.code}`.localeCompare(`${right.entityId ?? ''}:${right.code}`),
    ),
  };
}

export function compileLoadedPlaytestPack(
  pack: LoadedPlaytestContentPack,
  issues: PackValidationIssue[] = [],
): CompiledPlaytestPack {
  const ruleArchives = structuredClone(pack.authoringArchives);
  return {
    library: {
      schemaVersion: 'fd-playtest-content-library-v1',
      pack: { id: pack.id, name: pack.name, version: pack.version },
      dictionaries: structuredClone(pack.dictionaries),
      masters: sortById(pack.masters),
      servants: sortById(pack.servants),
      cards: sortById(pack.cards),
      eventSets: sortById(pack.eventSets),
      rules: {
        schemaVersion: 'fd-card-rule-content-v1',
        definitionHash: definitionHash(ruleArchives),
        archives: ruleArchives,
      },
    },
    fixture: buildFixture(pack),
    evidenceReport: buildEvidenceReport(pack, issues),
  };
}
