import { validCommittedPrintedXFact, isFaceUpActualAttackPlayFact } from './attack-entry-facts';
import { basicAttackConversionDefinition,basicAttackConversionTarget } from './basic-attack-conversion';
import { superiorFirepowerSourceLive, validSuperiorFirepowerCopy } from './superior-firepower';
import { WHEEL_CARD,WIND_ABILITY,canUseWind } from './musashi-wheels';
import { copiedSkillDefinition, isCopyableSkill, isSkillCopyId, SKILL_COPY_CARD, SKILL_COPY_CREATED } from './skill-copy-stance';
import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import type { AuthoringAbility, AuthoringCard, OngoingEffect } from './types';

export interface TemporaryAttack {
  version: 1 | 2 | 3 | 4;
  sourceCardId: string;
  sourceDefinitionId: string;
  creatorPlayerId: string;
  abilityId: string;
  createdRound: number;
  basePower: number;
  attributes: string[];
  basic: boolean;
  residual?: boolean;
  templateDefinitionId?: string;
  copiedFrom?: string;
  copiedPlayIndex?: number;
  neutralSynthetic?: true;
}

const attributes = ['力量', '迅捷', '魔术', '特殊'];
const attackTypes = ['servant_skill', 'servant_deck_card', 'servant_attack', 'basic_attack', 'master_deck_card'];
const metadataKeys = ['version', 'sourceCardId', 'sourceDefinitionId', 'creatorPlayerId', 'abilityId',
  'createdRound', 'basePower', 'attributes', 'basic', 'residual', 'templateDefinitionId', 'copiedFrom', 'copiedPlayIndex', 'neutralSynthetic'];

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function someNode(value: unknown, predicate: (node: Record<string, unknown>) => boolean): boolean {
  if (Array.isArray(value)) return value.some(child => someNode(child, predicate));
  return record(value) && (predicate(value) || Object.values(value).some(child => someNode(child, predicate)));
}
export function hasTemporaryCopyTarget(ability: AuthoringAbility | undefined, targetId: unknown): boolean {
  return !!ability && someNode([...ability.effects, ...ability.creates], node =>
    node.type === 'copy_temporary_attack' && node.target === targetId);
}

function canonicalCopyDefinition(definition: AuthoringCard | undefined): definition is AuthoringCard {
  if (!definition || definition.mode !== 'automatic' || definition.abilities.some(a => a.execution.mode !== 'automatic')) return false;
  const explicit = (definition as AuthoringCard & {playKind?:string}).playKind;
  // Compiled playKind is the shared formal attack classification. Legacy packs
  // without that metadata retain the original attack-family fallback only.
  if (explicit !== undefined ? explicit !== 'attack' : !attackTypes.includes(definition.cardType)) return false;
  const face = definition.cardFace;
  return (face.basePower === undefined || typeof face.basePower === 'number' && Number.isFinite(face.basePower) || record(face.basePower)) &&
    (face.attributes === undefined || Array.isArray(face.attributes) && face.attributes.every(a => typeof a === 'string'));
}

/** The existing Benkei receipt authority, shared by the effective face and artwork-only projection. */
export function copiedSkillOriginal(state: GameState, physical: CardInstance) {
  if (physical.definitionId!==SKILL_COPY_CARD || !isSkillCopyId(physical.instanceId)) return;
  const rt=state.abilityRuntime;
  const receipt=rt?.events.find(e=>e.type===SKILL_COPY_CREATED && e.cardInstanceId===physical.instanceId &&
    e.sourceCardId===physical.generatedBy && e.playerId===physical.ownerPlayerId);
  const source=receipt?.details?.originalDefinitionId;
  const original=typeof source==='string'?rt?.pack.cards[source]:undefined;
  return receipt&&isCopyableSkill(original)?{original,receipt}:undefined;
}
/** Instance face only. Canonical pack identity and contents never change. */
export function effectiveCardDefinition(state: GameState, instanceId: string): AuthoringCard | undefined {
  const physical = state.cards.find(card => card.instanceId === instanceId);
  if (!physical) return undefined;
  const canonical = state.abilityRuntime?.pack.cards[physical.definitionId];

  if (physical.definitionId===SKILL_COPY_CARD && isSkillCopyId(instanceId)) {
    const copy=copiedSkillOriginal(state,physical);
    return copy?copiedSkillDefinition(copy.original,instanceId):undefined;
  }
  const conversion=state.abilityRuntime?.cardState[instanceId]?.basicAttackConversion;
  if(conversion && conversion.round===state.round.roundNumber)
    return basicAttackConversionDefinition(canonical,state.abilityRuntime?.pack.cards[conversion.target],conversion.retainOriginalAttributes);
  const temporary = state.abilityRuntime?.cardState[instanceId]?.temporaryAttack;
  if (!canonical || !temporary) return canonical;
  if (temporary.version === 4 && temporary.neutralSynthetic) return { ...canonical, name: `\u4e34\u65f6\u590d\u5236 \u00b7 ${canonical.name}`, cardType: temporary.basic ? 'basic_attack' : 'servant_attack', cardFace: { typeLabel: temporary.attributes.join(' / '), attributes: [...temporary.attributes], basePower: temporary.basePower, cost: 0 }, abilities: [], playRequirements: [] };
  if (temporary.copiedFrom) return { ...canonical,...(temporary.version===3?{cardFace:{...canonical.cardFace,basePower:1}}:{}), name: `临时复制 · ${canonical.name}` };
  if (temporary.templateDefinitionId && canonical.id === temporary.templateDefinitionId) {
    return {
      ...canonical,
      cardType: temporary.basic ? 'basic_attack' : 'servant_attack',
      cardFace: { typeLabel: temporary.attributes.join(' / '), attributes: [...temporary.attributes], basePower: temporary.basePower, cost: 0 },
      playRequirements: [],
    };
  }
  return {
    ...canonical,
    name: `临时${temporary.basic ? '基础' : ''}攻击`,
    cardType: temporary.basic ? 'basic_attack' : 'servant_attack',
    cardFace: { typeLabel: temporary.attributes.join(' / '), attributes: [...temporary.attributes], basePower: temporary.basePower, cost: 0 },
    abilities: [], playRequirements: [],
  };
}

/** A closed temporary source is never a held/targetable card, including while its effect stack resumes. */
export function isClosedTemporarySource(state:GameState,instanceId:string):boolean {
  const physical=state.abilityRuntime?.cardState[instanceId];
  return !!physical?.temporaryAttack && physical.active===false;
}

/** Closed temporary sources are retained only as authenticated continuation anchors, never as held attacks. */
export function isTemporaryContinuationAnchor(state:GameState,instanceId:string):boolean {
  const runtime=state.abilityRuntime, physical=runtime?.cardState[instanceId], pending=runtime?.pendingDecision;
  return !!physical?.temporaryAttack?.copiedFrom && physical.active===false && !!pending &&
    pending.context.sourceCardId===instanceId && pending.context.sourceCloseApplied===true;
}
function pendingResolution(state:GameState):boolean {
  const runtime=state.abilityRuntime;
  return !!runtime && (!!runtime.pendingDecision||runtime.responseWindows.length>0||runtime.hostRequests.length>0);
}

/** Round-scoped authority for settled effects. The restore envelope authenticates these events. */
export function dissolvedTemporarySource(state: GameState, id: string) {
  if (!/^temporary-attack-[1-9][0-9]*$/.test(id)) return;
  return state.abilityRuntime?.events.find(event =>
    event.type === 'temporary_attack_dissolved' && event.sourceCardId === id &&
    event.details?.round === String(state.round.roundNumber) &&
    typeof event.details.definitionId === 'string' &&
    !!state.abilityRuntime?.pack.cards[event.details.definitionId] &&
    state.players.some(player => player.id === event.controllerId) &&
    state.players.some(player => player.id === event.details?.ownerPlayerId));
}

/** Exactly the native resolved, numeric, source-independent round power modifiers. */
function isIndependentRoundPowerEffect(effect: OngoingEffect): boolean {
  const modifier = effect.ruleModifiers[0];
  const rule = modifier?.definition;
  const perCard = effect.id.startsWith('created-modifier-') && rule?.rule === 'card.currentPower';
  const total = effect.id.startsWith('created-total-power-') && rule?.rule === 'battle.totalPower';
  return (perCard || total) && effect.duration === 'this_round' &&
    effect.sourceMustRemainActive === false && effect.expiresAtRound === effect.startRound + 1 &&
    effect.cleanup === '' && effect.publicZones.length === 0 && effect.ruleModifiers.length === 1 &&
    modifier?.sourceCardId === effect.sourceCardId && modifier.controllerId === effect.controllerId &&
    !!rule && ['add', 'set'].includes(String(rule.operation)) &&
    typeof rule.value === 'number' && Number.isFinite(rule.value) && record(rule.scope) &&
    rule.scope.object !== 'source_card' && rule.scope.subject !== 'source_card';
}

export function hasRoundHandVisibilityEffect(ability: AuthoringAbility): boolean {
  return ability.lifecycle.duration === 'this_round' &&
    someNode([...ability.effects, ...ability.creates], node =>
      node.type === 'set_zone_visibility' && node.zone === 'hand' && node.owner === 'controller' && node.visibility === 'public');
}

export function hasOnlyRoundHandVisibilityLifecycle(ability: AuthoringAbility): boolean {
  const { cleanup, sourceValidity } = ability.lifecycle;
  return !ability.ruleModifiers.length && !sourceValidity &&
    (cleanup === undefined || cleanup === '' || cleanup === 'expire_after_duration') &&
    hasRoundHandVisibilityEffect(ability) &&
    !someNode([...ability.effects, ...ability.creates], node => node.type === 'set_zone_visibility' && node.zone !== 'hand');
}

function isIndependentRoundHandVisibility(effect: OngoingEffect): boolean {
  return effect.duration === 'this_round' && effect.sourceMustRemainActive === false &&
    effect.expiresAtRound === effect.startRound + 1 && effect.cleanup === '' &&
    effect.publicZones.length === 1 && effect.publicZones[0] === 'hand' && effect.ruleModifiers.length === 0 &&
    effect.id === `hand-public:${effect.startRound}:${effect.controllerId}:${effect.sourceCardId}:${effect.abilityId}`;
}

export function validRoundHandVisibilityState(state: GameState): boolean {
  const runtime = state.abilityRuntime;
  return (runtime?.ongoingEffects ?? []).every(effect => {
    if (!effect.publicZones.includes('hand')) return true;
    if (!isIndependentRoundHandVisibility(effect) || effect.startRound !== state.round.roundNumber) return false;
    const source = state.cards.find(card => card.instanceId === effect.sourceCardId);
    const dissolved = source ? undefined : dissolvedTemporarySource(state, effect.sourceCardId);
    const definitionId = source?.definitionId ?? dissolved?.details?.definitionId;
    if (!definitionId || (!source && dissolved?.controllerId !== effect.controllerId)) return false;
    const producer = runtime?.pack.cards[definitionId]?.abilities.find(ability => ability.id === effect.abilityId);
    return !!producer && hasRoundHandVisibilityEffect(producer);
  });
}

/** Dissolution is deletion, never an ordinary discard/removal transition. */
export function dissolveTemporaryAttacks(state: GameState, options: {preserveSourceId?:string; expireAtRoundEnd?:boolean} = {}): void {
  const runtime = state.abilityRuntime;
  if (!runtime) return;
  const removed = new Set(state.cards.filter(card => {
    const physical = runtime.cardState[card.instanceId];
    const temporary = physical?.temporaryAttack;
    if (card.instanceId === options.preserveSourceId || isTemporaryContinuationAnchor(state,card.instanceId)) return false;
    if (!temporary) return false;
    const roundExpired = temporary.residual === true
      ? false
      : (temporary.createdRound !== state.round.roundNumber || (state.round.activePhase === 'round_end' && options.expireAtRoundEnd !== false && !pendingResolution(state)));
    return (temporary.version === 4 ? !superiorFirepowerSourceLive(state, temporary.creatorPlayerId, temporary.sourceCardId) : roundExpired) || card.zone !== 'attack_area' || !physical.active || physical.faceDown;
  }).map(card => card.instanceId));
  if (!removed.size) return;
  for (const card of state.cards) {
    if (!removed.has(card.instanceId)) continue;
    const round = runtime.cardState[card.instanceId]?.temporaryAttack?.createdRound;
    runtime.events.push({
      type: 'temporary_attack_dissolved', sourceCardId: card.instanceId, controllerId: card.controllerPlayerId,
      details: { definitionId: card.definitionId, ownerPlayerId: card.ownerPlayerId, round: String(round) },
    });
  }
  state.cards = state.cards.filter(card => !removed.has(card.instanceId));
  runtime.ongoingEffects = runtime.ongoingEffects.filter(effect =>
    !removed.has(effect.sourceCardId) || isIndependentRoundPowerEffect(effect) || isIndependentRoundHandVisibility(effect));
  for (const window of runtime.responseWindows) window.choices = window.choices.filter(choice => !removed.has(choice.cardInstanceId));
  runtime.responseWindows = runtime.responseWindows.filter(window => window.choices.length > 0);
  for (const id of removed) {
    delete runtime.cardState[id];
    if (runtime.firstActivationRoundByCard) delete runtime.firstActivationRoundByCard[id];
  }
}

/** Strict additive save contract; canonical pack authentication remains upstream. */
export function validTemporaryAttackState(state: GameState): boolean {
  const runtime = state.abilityRuntime;
  if (!runtime) return false;
  if (runtime.attackPlayFacts !== undefined && (!Array.isArray(runtime.attackPlayFacts) || !runtime.attackPlayFacts.every(fact =>
    record(fact) && Object.keys(fact).every(key => ['instanceId', 'definitionId', 'playerId', 'round', 'faceDown', 'regularHand', 'printedX','effectiveDefinitionId','conversionRetainsOriginalAttributes'].includes(key)) &&
    validCommittedPrintedXFact(fact,runtime.pack.cards[fact.definitionId]?.cardFace.cost) &&
    (fact.printedX===undefined || state.cards.some(card=>card.instanceId===fact.instanceId&&card.definitionId===fact.definitionId)) &&
    typeof fact.instanceId === 'string' && typeof fact.definitionId === 'string' && !!runtime.pack.cards[fact.definitionId] &&
    state.cards.some(card => card.instanceId === fact.instanceId) && state.players.some(player => player.id === fact.playerId) &&
    fact.round === state.round.roundNumber && typeof fact.faceDown === 'boolean' && (fact.regularHand === undefined || fact.regularHand === true) &&
    (fact.effectiveDefinitionId===undefined?fact.conversionRetainsOriginalAttributes===undefined:isFaceUpActualAttackPlayFact(fact)&&basicAttackConversionTarget(runtime.pack.cards[fact.definitionId])===fact.effectiveDefinitionId&&(fact.conversionRetainsOriginalAttributes===undefined||fact.conversionRetainsOriginalAttributes===true))))) return false;

  for (const effect of runtime.ongoingEffects) {
    if (isIndependentRoundHandVisibility(effect) || !/^temporary-attack-[1-9][0-9]*$/.test(effect.sourceCardId) ||
        state.cards.some(card => card.instanceId === effect.sourceCardId)) continue;
    const fact = dissolvedTemporarySource(state, effect.sourceCardId);
    const definitionId = fact?.details?.definitionId;
    const producer = definitionId && runtime.pack.cards[definitionId]?.abilities.find(ability => ability.id === effect.abilityId);
    if (!isIndependentRoundPowerEffect(effect) || effect.startRound !== state.round.roundNumber ||
        fact?.controllerId !== effect.controllerId || !producer ||
        !someNode([...producer.effects, ...producer.creates], node => node.type === 'create_modifier' && record(node.modifier) &&
          node.modifier.type === 'power_bonus' &&
          (node.modifier.aggregate === 'total') === (effect.ruleModifiers[0]?.definition.rule === 'battle.totalPower') &&
          (node.modifier.operation ?? 'add') === effect.ruleModifiers[0]?.definition.operation)) return false;
  }

  for (const [id, physical] of Object.entries(runtime.cardState)) {
    if (physical.temporaryAttack === undefined) continue;
    const temporary = physical.temporaryAttack;
    const card = state.cards.find(candidate => candidate.instanceId === id);
    const isResidualTemp = temporary.residual === true;
    const validRound = isResidualTemp || temporary.version === 4
      ? (Number.isSafeInteger(temporary.createdRound) && temporary.createdRound >= 1 && temporary.createdRound <= state.round.roundNumber)
      : (temporary.createdRound === state.round.roundNumber && Number.isSafeInteger(temporary.createdRound));
    if (!record(temporary) || Object.keys(temporary).some(key => !metadataKeys.includes(key)) || ![1,2,3,4].includes(temporary.version) || (temporary.neutralSynthetic !== undefined && (temporary.version !== 4 || temporary.neutralSynthetic !== true)) ||
      !validRound ||
      (temporary.residual !== undefined && typeof temporary.residual !== 'boolean') ||
      (temporary.templateDefinitionId !== undefined && typeof temporary.templateDefinitionId !== 'string') ||
      !Number.isFinite(temporary.basePower) || temporary.version === 1 && (!Number.isSafeInteger(temporary.basePower) || temporary.basePower < 0 || temporary.basePower > 100) ||
      typeof temporary.basic !== 'boolean' || !Array.isArray(temporary.attributes) || !temporary.attributes.every(a=>typeof a==='string') || temporary.version===1 && (temporary.attributes.length!==1 || !attributes.includes(temporary.attributes[0]!)) || !card || !/^temporary-attack-[1-9][0-9]*$/.test(id) ||
      card.generatedBy !== temporary.sourceCardId || (!isTemporaryContinuationAnchor(state,id) && (card.zone !== 'attack_area' || !physical.active || physical.faceDown)) ||
      physical.playedRound !== temporary.createdRound || (!isResidualTemp && temporary.version !== 4 && state.round.activePhase === 'round_end' && !pendingResolution(state))) return false;
    if (temporary.version === 4) { if (!validSuperiorFirepowerCopy(state,id)) return false; continue; }
    const source = state.cards.find(candidate => candidate.instanceId === temporary.sourceCardId);
    const dissolved = dissolvedTemporarySource(state, temporary.sourceCardId);
    const validDissolvedSource = dissolved?.details?.definitionId === temporary.sourceDefinitionId &&
      dissolved?.controllerId === temporary.creatorPlayerId;
    const producer = runtime.pack.cards[temporary.sourceDefinitionId]?.abilities.find(ability => ability.id === temporary.abilityId);
    const template = runtime.pack.cards[card.definitionId];
    if ((!source && !validDissolvedSource) || !producer || !template || card.ownerPlayerId !== temporary.creatorPlayerId ||
      !state.players.some(player => player.id === temporary.creatorPlayerId) ||
      !state.players.some(player => player.id === card.controllerPlayerId)) return false;
    if (temporary.copiedFrom !== undefined) {
      if (typeof temporary.copiedFrom !== 'string' || temporary.copiedFrom === temporary.sourceCardId ||
        temporary.residual !== undefined || temporary.templateDefinitionId !== undefined) return false;
      const fact = Number.isSafeInteger(temporary.copiedPlayIndex) ? runtime.attackPlayFacts?.[temporary.copiedPlayIndex!] : undefined;
      const wind=temporary.version===3;
      if(wind && (temporary.abilityId!==WIND_ABILITY || temporary.sourceDefinitionId!==WHEEL_CARD || source?.definitionId!==WHEEL_CARD || source.ownerPlayerId!==temporary.creatorPlayerId || !state.players.some(p=>p.id===temporary.creatorPlayerId && p.servantCardId==='servant.musashi')))return false;
      if(!wind && temporary.abilityId===WIND_ABILITY)return false;
      if ((temporary.version !== 2 && !wind) || !fact || fact.instanceId !== temporary.copiedFrom || fact.playerId !== temporary.creatorPlayerId ||
        fact.round !== temporary.createdRound || fact.faceDown || (fact.effectiveDefinitionId??fact.definitionId) !== card.definitionId ||
        !canonicalCopyDefinition(template) ||
        (wind?1:typeof template.cardFace.basePower === 'number' ? template.cardFace.basePower : 0) !== temporary.basePower ||
        JSON.stringify(template.cardFace.attributes ?? []) !== JSON.stringify(temporary.attributes) ||
        (template.cardType === 'basic_attack') !== temporary.basic || !someNode([...producer.effects, ...producer.creates], node => node.type === 'copy_temporary_attack')) return false;
    } else if (temporary.version !== 1 || temporary.copiedPlayIndex !== undefined ||
      (temporary.templateDefinitionId !== undefined
        ? (card.definitionId !== temporary.templateDefinitionId ||
            !someNode([...producer.effects, ...producer.creates], node => node.type === 'create_temporary_attack' && node.basePower === temporary.basePower &&
              node.attribute === temporary.attributes[0] && node.basic === temporary.basic && node.cardId === temporary.templateDefinitionId && Boolean(node.residual) === Boolean(temporary.residual)))
        : (template.cardType !== 'basic_attack' || template.abilities.length ||
            !someNode([...producer.effects, ...producer.creates], node => node.type === 'create_temporary_attack' && node.basePower === temporary.basePower &&
              node.attribute === temporary.attributes[0] && node.basic === temporary.basic && node.cardId === undefined && Boolean(node.residual) === Boolean(temporary.residual))))) return false;
  }
  return true;
}

/** Reuse the admitted canonical printed definition; never copy mutable instance buffs or counters. */
export function temporaryCopySource(state: GameState, controllerId: string, sourceId: string, instanceId: string,abilityId?:string,exactPlayIndex?:number): { index: number; definition: AuthoringCard } | undefined {
  const runtime = state.abilityRuntime;
  if (!runtime || sourceId === instanceId || runtime.cardState[instanceId]?.temporaryAttack || !state.cards.some(card => card.instanceId === instanceId)) return;
  const wind=abilityId===WIND_ABILITY;
  if(wind && (!canUseWind(state,sourceId,abilityId,controllerId) || !state.cards.some(c=>c.instanceId===instanceId && ['attack_area','field','discard','skill','hand','removed_from_game'].includes(c.zone) && c.visibility.scope==='public') || runtime.cardState[instanceId]?.faceDown===true))return;
  let index = -1;
  (runtime.attackPlayFacts ?? []).forEach((fact, position) => {
    if (exactPlayIndex !== undefined && position !== exactPlayIndex) return;
    if (fact.instanceId === instanceId && fact.playerId === controllerId && fact.round === state.round.roundNumber && !fact.faceDown) index = position;
  });
  const fact = runtime.attackPlayFacts?.[index];
  const definition = fact ? runtime.pack.cards[fact.effectiveDefinitionId??fact.definitionId] : undefined;
  if (!canonicalCopyDefinition(definition)) return undefined;
  return { index, definition };
}
