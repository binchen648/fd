import type { AuthoringAbility } from './types';
import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import { isActiveCardSource } from '../core/card-source-state';

const SUFFIX='.temporary-combat-residual';
export const COMMANDER_PROTOTYPES=['card.x-commanderortlinde','card.x-commanderhildr','card.x-commanderthrud'];
export const isCommanderResidueId=(id:string)=>COMMANDER_PROTOTYPES.some(source=>source+SUFFIX===id);
export const commanderResidueUsedKey=(s:GameState,player:string)=>'valkyrie_commander_residual:'+player+':round:'+s.round.roundNumber;
export function rawCommanderResidueAbility(definitionId:string) {
  return {
    id:definitionId+SUFFIX,kind:'phase_action',
    printedClause:'\u552f\u4e00/\u6218\u6597\u9636\u6bb5\uff1a\u672c\u56de\u5408\u6b64\u724c\u83b7\u5f97\u201c\u6b8b\u7559\u201d\u3002',
    activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'},
    conditions:[], targets:[], cost:[], effects:[], creates:[], ruleModifiers:[],
    lifecycle:{duration:'this_round'}, limit:{}, visibility:{},
    responseWindow:{order:'turn_order',passBehavior:'decline_this_window'},
    execution:{mode:'automatic',allowedOperations:[]},
  };
}
function canonical(value:unknown):unknown {
  if(Array.isArray(value))return value.map(canonical);
  if(value && typeof value==='object')return Object.fromEntries(Object.entries(value)
    .filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v)]));
  return value;
}
export function isExactCommanderResidue(s:GameState,card:CardInstance,a:AuthoringAbility):boolean {
  const definition=s.abilityRuntime?.pack.cards[card.definitionId];
  return COMMANDER_PROTOTYPES.includes(card.definitionId) && a.id===card.definitionId+SUFFIX &&
    !!definition && 'ownerId' in definition && definition.ownerId==='servant.valkyrie' &&
    JSON.stringify(canonical(a))===JSON.stringify(canonical(rawCommanderResidueAbility(card.definitionId)));
}
export function canUseCommanderResidue(s:GameState,card:CardInstance,a:AuthoringAbility,controller:string):boolean {
  return s.round.activePhase==='battle' && card.zone==='attack_area' && card.controllerPlayerId===controller &&
    s.players.some(p=>p.id===controller && p.status==='active') && isActiveCardSource(s,card.instanceId) &&
    s.abilityRuntime?.cardState[card.instanceId]?.temporaryAttack===undefined &&
    !s.abilityRuntime?.preventEffects && isExactCommanderResidue(s,card,a) &&
    !s.abilityRuntime?.abilityUsage[commanderResidueUsedKey(s,controller)];
}
export function hasCommanderResidue(s:GameState,card:CardInstance):boolean {
  const r=s.abilityRuntime;
  if(!r || s.round.activePhase==='round_end' || card.zone!=='attack_area' || !isActiveCardSource(s,card.instanceId)) return false;
  const definition=r.pack.cards[card.definitionId], round=s.round.roundNumber;
  return definition?.abilities.some(a=>isExactCommanderResidue(s,card,a) &&
    r.ongoingEffects.some(o=>o.id===card.instanceId+':'+a.id && o.abilityId===a.id && o.sourceCardId===card.instanceId &&
      o.startRound===round && o.expiresAtRound===round+1 && o.duration==='this_round' && o.starts==='immediate' &&
      o.ruleModifiers.length===0 && r.abilityUsage[commanderResidueUsedKey(s,o.controllerId)]===1))===true;
}
