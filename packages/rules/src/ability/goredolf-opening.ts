import type { GameState } from '../schema/game';
import type { EffectContext, RuleNode } from './types';

export const GOREDOLF_OPENING='goredolf.opening';
export const GOREDOLF_OPENING_TARGET='highest_basic_attacks';
export const GOREDOLF_FIST='master.goredolf.deck.fist';
export const GOREDOLF_REPLACE_DIRECTIVE='replace_two_highest_basics_with_goredolf_fist';

export function isGoredolfOpeningEffect(effect: RuleNode | undefined): boolean {
  return effect?.type==='replace_card_in_deck' && effect.directive===GOREDOLF_REPLACE_DIRECTIVE &&
    effect.target===GOREDOLF_OPENING_TARGET && effect.definitionId===GOREDOLF_FIST &&
    Object.keys(effect).every(k=>['type','directive','target','definitionId'].includes(k));
}

export function goredolfOpeningPlan(state:GameState, ctx:Pick<EffectContext,'controllerId'|'sourceCardId'|'abilityId'|'event'>) {
  const pack=state.abilityRuntime?.pack;
  const source=state.cards.find(c=>c.instanceId===ctx.sourceCardId);
  // The native setup dispatch is in preparation; a paused opening resumes in round_start.
  if (!pack || state.round.roundNumber!==1 || !['preparation','round_start'].includes(state.round.activePhase) ||
      ctx.abilityId!==GOREDOLF_OPENING || ctx.event?.type!=='game_start' || ctx.event.id!=='match-session-game-start' ||
      source?.definitionId!=='master.goredolf.skill.s1' || source.ownerPlayerId!==ctx.controllerId ||
      source.controllerPlayerId!==ctx.controllerId || source.zone!=='skill' ||
      state.players.find(p=>p.id===ctx.controllerId)?.masterCardId!=='master.goredolf' ||
      !pack.cards[GOREDOLF_FIST]) return;
  const ability=pack.cards[source.definitionId]?.abilities.find(a=>a.id===ctx.abilityId);
  if (ability?.kind!=='forced_trigger' || ability.activation.trigger!=='game_start' ||
      ability.effects.length!==1 || !isGoredolfOpeningEffect(ability.effects[0])) return;
  const deck=state.cards.filter(c=>c.zone==='deck' && c.ownerPlayerId===ctx.controllerId && c.controllerPlayerId===ctx.controllerId);
  if (deck.some(c=>c.definitionId===GOREDOLF_FIST)) return;
  const basics=deck.flatMap(c=>{
    const d=pack.cards[c.definitionId];
    const power=d?.cardFace.basePower;
    return d?.cardType==='basic_attack' && typeof power==='number' && Number.isSafeInteger(power) ? [{id:c.instanceId,power}] : [];
  }).sort((a,b)=>b.power-a.power);
  if (basics.length<2) return;
  const threshold=basics[1]!.power;
  const locked=basics.filter(c=>c.power>threshold).map(c=>c.id);
  // Sort IDs before projection independent of draw order. Keep physical order in state on commit.
  const tied=basics.filter(c=>c.power===threshold).map(c=>c.id).sort();
  const count=2-locked.length;
  return tied.length>count ? { locked, candidates:tied, count } :
    { locked:[...locked,...tied], candidates:[] as string[], count:0 };
}
