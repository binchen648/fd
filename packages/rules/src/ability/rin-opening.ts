import type { GameState } from '../schema/game';
import { actualSealUsedThisRound } from './actual-seal-use';
import type { AuthoringAbility } from './types';

export const RIN = 'master.rin';
export const RIN_GEM_RULE = RIN + '.skill.s1';
export const RIN_SEAL_RULE = RIN + '.skill.s1a';
export const RIN_GEM = RIN + '.skill.gem';
export const RIN_SETUP = 'rin.gems.opening-stock';
export const RIN_PENALTY = 'rin.seal.first-round-missed';
export const RIN_SETUP_DIRECTIVE = 'rin_native_opening_gem_stock';
export const RIN_PENALTY_DIRECTIVE = 'rin_native_first_round_seal_missed';

export function rinOpeningDirective(x: unknown): boolean {
  return x===RIN_SETUP_DIRECTIVE || x===RIN_PENALTY_DIRECTIVE;
}

export function isRinOpeningAbility(rootId: string, cardId: string, a: AuthoringAbility): boolean {
  const setup=a.id===RIN_SETUP;
  if (rootId!==RIN || (setup ? cardId!==RIN_GEM_RULE : cardId!==RIN_SEAL_RULE || a.id!==RIN_PENALTY)) return false;
  const [effect]=a.effects;
  return a.kind==='forced_trigger' && Object.keys(a.activation).length===1 &&
    a.activation.trigger===(setup?'game_start':'round_end') && a.conditions.length===0 && a.effects.length===1 &&
    effect?.type==='record_master_directive' && effect.directive===(setup?RIN_SETUP_DIRECTIVE:RIN_PENALTY_DIRECTIVE) &&
    Object.keys(effect).length===2 && !a.targets.length && !a.cost.length && !a.creates.length && !a.ruleModifiers.length &&
    !a.bindings?.length && !Object.keys(a.lifecycle).length && !Object.keys(a.limit).length && !Object.keys(a.visibility).length &&
    a.execution.mode==='automatic' && !a.execution.allowedOperations.length &&
    Object.entries(a.responseWindow).every(([k,v])=>(k==='order'&&v==='turn_order')||(k==='passBehavior'&&v==='decline_this_window'));
}

export function rinOpeningSource(s:GameState, playerId:string, sourceId:string, a:AuthoringAbility) {
  const r=s.abilityRuntime;
  const source=s.cards.find(c=>c.instanceId===sourceId);
  const player=s.players.find(p=>p.id===playerId && p.masterCardId===RIN && p.status==='active');
  if (!r || r.preventEffects || !source || !player || source.zone!=='skill' ||
      source.ownerPlayerId!==playerId || source.controllerPlayerId!==playerId || source.generatedBy ||
      sourceId!==playerId+'-'+source.definitionId) return;
  const definition=r.pack.cards[source.definitionId];
  if (!definition || !('ownerId' in definition) || definition.ownerId!==RIN ||
      !isRinOpeningAbility(RIN,source.definitionId,a)) return;
  return player;
}

/** A seal loss, even when the counter decreases, isn't a spell use. */
export function rinSealPenaltyDue(s:GameState, playerId:string) {
  return s.round.roundNumber===1 && !actualSealUsedThisRound(s,playerId) &&
    ((s.players.find(p=>p.id===playerId) as {commandSpells?:number} | undefined)?.commandSpells ?? 0)>0;
}

