import { currentMoriartyNativeDeclaration,liveMoriartyNativeCopy,MORIARTY_S3 } from './moriarty-abilities';
import { isActiveCardSource } from '../core/card-source-state';
import type { GameState } from '../schema/game';
import { namedServantForMeltCopy } from './meltryllis-copy-origin';
import type { AuthoringAbility, AuthoringCard, RuleNode } from './types';

export const ALTERA = 'servant.altera';
export const ALTERA_SWORD = ALTERA + '.skill.sc-altera-1';
export const ALTERA_TEAR = ALTERA + '.skill.sc-altera-2';
export const ALTERA_PLACEMENT = 'sc-altera-1.place-tear';
export const ALTERA_ORBITAL = 'sc-altera-2.orbital-strike';
export const civilizationRuins = {
  'event.civilization-ruins.harbor': { name:'被摧毁的码头', attribute:'力量' },
  'event.civilization-ruins.city': { name:'被摧毁的城市', attribute:'迅捷' },
  'event.civilization-ruins.temple': { name:'被摧毁的庙宇', attribute:'魔术' },
} as const;

export type CivilizationRuinId = keyof typeof civilizationRuins;
export const CIVILIZATION_RUIN_IDS = Object.keys(civilizationRuins) as CivilizationRuinId[];

export function civilizationRuin(id: string) {
  return Object.prototype.hasOwnProperty.call(civilizationRuins,id)
    ? civilizationRuins[id as keyof typeof civilizationRuins] : undefined;
}

export function hasCivilizationRuin(s: GameState, locationId: string): boolean {
  return s.eventPlacements.some(e=>e.locationId===locationId && !!civilizationRuin(e.eventCardId));
}

type CivilizationRuinModeState = {
  civilizationRuinBattlefields?: string[];
  civilizationRuinDeck?: CivilizationRuinId[];
  civilizationRuinDiscardPile?: CivilizationRuinId[];
};

function ruinModeState(s: GameState): CivilizationRuinModeState {
  const host = s as GameState & { modeState?: CivilizationRuinModeState };
  if (!host.modeState || typeof host.modeState !== 'object') host.modeState = {};
  return host.modeState;
}

function ensureCivilizationRuinPiles(s: GameState): {
  deck: CivilizationRuinId[];
  discard: CivilizationRuinId[];
} {
  const mode = ruinModeState(s);
  const onBoard = new Set(s.eventPlacements.map(p => p.eventCardId).filter(id => !!civilizationRuin(id)));
  if (!Array.isArray(mode.civilizationRuinDeck)) {
    mode.civilizationRuinDeck = CIVILIZATION_RUIN_IDS.filter(id => !onBoard.has(id));
  }
  if (!Array.isArray(mode.civilizationRuinDiscardPile)) {
    mode.civilizationRuinDiscardPile = [];
  }
  return { deck: mode.civilizationRuinDeck, discard: mode.civilizationRuinDiscardPile };
}

function pickRandomCivilizationRuin(s: GameState, pool: CivilizationRuinId[]): CivilizationRuinId | undefined {
  if (!pool.length) return undefined;
  const r = s.abilityRuntime;
  if (!r || typeof r.randomState !== 'number') return pool[0];
  let x = r.randomState;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  r.randomState = x >>> 0;
  return pool[Math.floor((r.randomState / 0x100000000) * pool.length)];
}

export function markCivilizationRuinBattlefield(s: GameState, locationId: string): void {
  const mode = ruinModeState(s);
  const list = Array.isArray(mode.civilizationRuinBattlefields) ? mode.civilizationRuinBattlefields : [];
  if (!list.includes(locationId)) mode.civilizationRuinBattlefields = [...list, locationId];
}

export function isCivilizationRuinBattlefield(s: GameState, locationId: string): boolean {
  const mode = (s as GameState & { modeState?: CivilizationRuinModeState }).modeState;
  return (Array.isArray(mode?.civilizationRuinBattlefields) && mode.civilizationRuinBattlefields.includes(locationId)) ||
    hasCivilizationRuin(s, locationId);
}

export function discardCivilizationRuinCard(s: GameState, eventCardId: string): void {
  if (!civilizationRuin(eventCardId)) return;
  const { deck, discard } = ensureCivilizationRuinPiles(s);
  const id = eventCardId as CivilizationRuinId;
  if (!deck.includes(id) && !discard.includes(id)) discard.push(id);
}

export function drawCivilizationRuinCard(s: GameState): CivilizationRuinId | undefined {
  const { deck, discard } = ensureCivilizationRuinPiles(s);
  const onBoard = new Set(s.eventPlacements.map(p => p.eventCardId).filter(id => !!civilizationRuin(id)));
  if (deck.length === 0 && discard.length > 0) {
    const recycled = discard.splice(0, discard.length).filter(id => !onBoard.has(id));
    deck.push(...recycled);
  }
  const available = deck.filter(id => !onBoard.has(id));
  const drawn = pickRandomCivilizationRuin(s, available);
  if (!drawn) return undefined;
  const idx = deck.indexOf(drawn);
  if (idx >= 0) deck.splice(idx, 1);
  return drawn;
}

export function isAlteraTearCard(card: AuthoringCard | undefined): boolean {
  return !!card && card.id===ALTERA_TEAR && card.cardType==='servant_skill' && card.mode==='automatic' &&
    card.playTiming.mode==='ability_only' && card.cardFace.cost===12 && card.cardFace.basePower===15 &&
    Array.isArray(card.cardFace.attributes) && card.cardFace.attributes.length===1 && card.cardFace.attributes[0]==='宝具' &&
    card.abilities.length===0;
}

export function isAlteraPlacement(cardId:string | undefined, abilityId:string, effect:RuleNode): boolean {
  return cardId===ALTERA_SWORD && abilityId===ALTERA_PLACEMENT && effect.target===ALTERA_TEAR;
}


export const ALTERA_DISCOUNT = 'sc-altera-1.current-event-discount';
export const ALTERA_CURRENT_EVENT_COST = 'subtract_highest_face_up_event_current_vp';
export const ALTERA_SKILL_IDS = [ALTERA_SWORD,ALTERA_TEAR,ALTERA+'.skill.sc-altera-3'] as const;
const asNode = (v:unknown): RuleNode => v && typeof v==='object' && !Array.isArray(v) ? v as RuleNode : {};

export function isAlteraDiscountModifier(m: RuleNode): boolean {
  const scope=asNode(m.scope);
  return Object.keys(m).length===4 && m.rule==='card.manaCost' && m.operation==='add' &&
    m.value===ALTERA_CURRENT_EVENT_COST && Object.keys(scope).length===3 && scope.subject==='controller' &&
    scope.location==='source_location' && Array.isArray(scope.zone) && scope.zone.length===2 &&
    scope.zone[0]==='hand' && scope.zone[1]==='skill';
}

export function isAlteraDiscountAbility(cardId:string | undefined, ability:RuleNode | AuthoringAbility): boolean {
  const a=asNode(ability);
  const activation=asNode(a.activation), lifecycle=asNode(a.lifecycle), limit=asNode(a.limit);
  return cardId===ALTERA_SWORD && a.id===ALTERA_DISCOUNT && a.kind==='phase_action' &&
    asNode(a.execution).mode==='automatic' && Object.keys(activation).length===2 &&
    activation.phase==='action' && activation.opens==='controller_action_window' &&
    Object.keys(lifecycle).length===1 && lifecycle.duration==='this_round' &&
    Object.keys(limit).length===3 && limit.type==='per_round' && limit.scope==='this_card' && limit.uses===1 &&
    ['effects','cost','targets','creates','conditions'].every(key=>a[key]===undefined||Array.isArray(a[key]) && a[key].length===0) &&
    Array.isArray(a.ruleModifiers) && a.ruleModifiers.length===1 && isAlteraDiscountModifier(asNode(a.ruleModifiers[0]));
}


export const ALTERA_PROTECTION = 'sc-altera-1.attack-protection';
export function isAlteraProtectionAbility(cardId:string | undefined, ability:RuleNode | AuthoringAbility): boolean {
  const a=asNode(ability), activation=asNode(a.activation), lifecycle=asNode(a.lifecycle);
  const modifiers=Array.isArray(a.ruleModifiers)?a.ruleModifiers.map(asNode):[];
  const close=modifiers[0], power=modifiers[1], closeScope=asNode(close?.scope), powerScope=asNode(power?.scope);
  return cardId===ALTERA_SWORD && a.id===ALTERA_PROTECTION && a.kind==='phase_action' &&
    asNode(a.execution).mode==='automatic' && Object.keys(activation).length===3 &&
    activation.phase==='action' && activation.opens==='controller_action_window' && activation.requiresSourceState==='active' &&
    ['effects','cost','targets','creates','conditions','bindings'].every(key=>a[key]===undefined || Array.isArray(a[key]) && a[key].length===0) &&
    Object.keys(lifecycle).length===1 && lifecycle.duration==='this_round' &&
    modifiers.length===2 && close?.rule==='card_close' && close.operation==='forbid' && Object.keys(close).length===3 &&
    power?.rule==='opponent_power_reduction' && power.operation==='forbid' && Object.keys(power).length===3 &&
    Object.keys(closeScope).length===2 && closeScope.controller==='self' && closeScope.object==='attack_card' &&
    Object.keys(powerScope).length===3 && powerScope.subject==='controller' &&
    powerScope.powerRule==='attack.currentPower' && powerScope.initiator==='any_ability';
}

/** Only the active, face-up attack instance, not its controller’s total power. */
export function alteraProtectsAttack(s:GameState,instanceId:string): boolean {
  const r=s.abilityRuntime;
  if (!r || r.preventEffects || !['action','battle'].includes(s.round.activePhase)) return false;
  const target=s.cards.find(c=>c.instanceId===instanceId);
  if (!target || target.zone!=='attack_area' || !r.cardState[instanceId]?.active || r.cardState[instanceId]?.faceDown ||
      !s.players.some(p=>p.id===target.controllerPlayerId && p.status==='active')) return false;
  const round=s.round.roundNumber;
  return r.ongoingEffects.some(e=>{
    if (e.abilityId!==ALTERA_PROTECTION || e.controllerId!==target.controllerPlayerId ||
        e.duration!=='this_round' || e.startRound!==round || e.expiresAtRound!==round+1 ||
        e.sourceValidityPolicyId || e.sourceMustRemainActive===false) return false;
    const source=s.cards.find(c=>c.instanceId===e.sourceCardId &&
      c.controllerPlayerId===e.controllerId && c.ownerPlayerId===e.controllerId);
    if(source?.definitionId===MORIARTY_S3){
      const copy=liveMoriartyNativeCopy(s,source.instanceId,e.controllerId,ALTERA_SWORD,ALTERA_PROTECTION);
      const authored=r.pack.cards[ALTERA_SWORD]?.abilities.find(a=>isAlteraProtectionAbility(ALTERA_SWORD,a));
      return !!copy&&!!authored&&!!currentMoriartyNativeDeclaration(s,source.instanceId,e.controllerId,ALTERA_PROTECTION,copy.receiptId)&&
        e.ruleModifiers.length===authored.ruleModifiers.length&&e.ruleModifiers.every((m,i)=>m.sourceCardId===source.instanceId&&
          m.controllerId===e.controllerId&&JSON.stringify(m.definition)===JSON.stringify(authored.ruleModifiers[i]));
    }
    if (!source||source.definitionId!==ALTERA_SWORD) return false;
    const named=namedServantForMeltCopy(s,source,ALTERA);
    if ((named===ALTERA && source.generatedBy) ||
        !s.players.some(p=>p.id===e.controllerId && p.servantCardId===named)) return false;
    return !r.cardState[source.instanceId]?.faceDown && isActiveCardSource(s,source.instanceId) &&
      !!r.pack.cards[ALTERA_SWORD]?.abilities.some(a=>isAlteraProtectionAbility(ALTERA_SWORD,a));
  });
}
