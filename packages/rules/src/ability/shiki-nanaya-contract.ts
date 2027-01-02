import type { AuthoringAbility } from './types';
import { exactKeys, hasDefaultResponse } from './native-master-contracts';

export const SHIKI_CONTRACTS = {
  'shiki.demon-hunter.opening': { definition:'master.shiki-nanaya.skill.s1b', kind:'forced_trigger', activation:{trigger:'game_start'}, effect:'shiki_opening' },
  'shiki.anemia.previous-battle': { definition:'master.shiki-nanaya.skill.s1a', kind:'passive', activation:{trigger:'while_active'}, effect:'shiki_anemia' },
  'shiki.mystic-eyes.death': { definition:'master.shiki-nanaya.skill.s2', kind:'forced_trigger', activation:{trigger:'round_start'}, effect:'shiki_death' },
  'shiki.mystic-eyes.capture': { definition:'master.shiki-nanaya.skill.s2', kind:'phase_action', activation:{phase:'advance',opens:'controller_action_window'}, effect:'shiki_capture' },
  'shiki.flash-sheath.impulse': { definition:'master.shiki-nanaya.deck.flash-sheath', kind:'forced_trigger', activation:{trigger:'after_controller_enters_location',eventController:'event_player'}, effect:'shiki_impulse' },
  'shiki.flash-sheath.division': { definition:'master.shiki-nanaya.deck.flash-sheath', kind:'phase_action', activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'}, effect:'shiki_division' },
  'shiki.flash-step.spider': { definition:'master.shiki-nanaya.deck.flash-step', kind:'optional_trigger', activation:{trigger:'after_controller_enters_location'}, effect:'shiki_spider' },
  'shiki.flash-step.water': { definition:'master.shiki-nanaya.deck.flash-step', kind:'phase_action', activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'}, effect:'shiki_water' },
  'shiki.kagetsu.stock': { definition:'master.shiki-nanaya.skill.ascension', kind:'forced_trigger', activation:{trigger:'after_master_ascension_unlocked'}, effect:'shiki_stock' },
  'shiki.kagetsu.draw-play': { definition:'master.shiki-nanaya.skill.ascension', kind:'forced_trigger', activation:{trigger:'controller_combat_action_window'}, effect:'shiki_draw_play' },
} as const;
export type ShikiAbilityId = keyof typeof SHIKI_CONTRACTS;
export function isShikiAbilityId(id: string): id is ShikiAbilityId {
  return Object.prototype.hasOwnProperty.call(SHIKI_CONTRACTS,id);
}
export function isShikiEffectType(type: string): boolean {
  return Object.values(SHIKI_CONTRACTS).some(c=>c.effect===type);
}
/** Native special flows own their validated typed pending selection, not generic
 * free-form instructions. This checks the declaration and every mutable envelope. */
export function isShikiAbility(a: AuthoringAbility, definitionId: string): boolean {
  if(!isShikiAbilityId(a.id))return false;
  const c=SHIKI_CONTRACTS[a.id];
  return definitionId===c.definition && a.kind===c.kind && exactKeys(a.activation,Object.keys(c.activation)) &&
    Object.entries(c.activation).every(([key,value])=>(a.activation as Record<string,unknown>)[key]===value) &&
    a.effects.length===1 && a.effects[0]?.type===c.effect && exactKeys(a.effects[0],['type']) &&
    !a.conditions.length && (a.id==='shiki.demon-hunter.opening'?validOpeningTargets(a):a.id==='shiki.mystic-eyes.capture'?validCaptureTargets(a):a.id==='shiki.flash-sheath.impulse'?validImpulseTarget(a):a.id==='shiki.flash-sheath.division'?validDivisionTargets(a):a.id==='shiki.flash-step.water'?validWaterTargets(a):a.id==='shiki.kagetsu.draw-play'?validDrawPlayTarget(a):!a.targets.length&&exactKeys(a.limit,[])) && !a.cost.length && !a.creates.length && !a.ruleModifiers.length &&
    !a.bindings?.length && [a.lifecycle,a.visibility].every(x=>exactKeys(x,[])) &&
    (a.id==='shiki.flash-step.spider'?exactKeys(a.responseWindow,['opens','order','passBehavior'])&&
      a.responseWindow.opens==='after_controller_enters_location'&&a.responseWindow.order==='turn_order'&&a.responseWindow.passBehavior==='decline_this_window':hasDefaultResponse(a))&&a.execution.mode==='automatic'&&!a.execution.allowedOperations.length;
}

function validOpeningTargets(a:AuthoringAbility):boolean {
  const ids=['shiki_stock_selection','shiki_old_deck_selection'];
  return a.targets.length===2&&a.targets.every((t,i)=>{
    const scope=t.scope as Record<string,unknown>|undefined,count=t.count as Record<string,unknown>|undefined;
    return exactKeys(t,['id','type','scope','count'])&&t.id===ids[i]&&t.type==='card_instance'&&
      exactKeys(scope,['zone','owner','controller'])&&scope?.zone===(i===0?'outside_game':'deck')&&scope.owner==='controller'&&scope.controller==='self'&&
      exactKeys(count,['min','max'])&&count?.min===0&&count.max===4;
  })&&exactKeys(a.limit,['type','uses','scope'])&&a.limit.type==='per_game'&&a.limit.uses===1&&a.limit.scope==='this_card';
}

function validCaptureTargets(a:AuthoringAbility):boolean {
  if(a.targets.length!==3||!exactKeys(a.limit,[]))return false;
  const t=a.targets[0]!,count=t.count as Record<string,unknown>|undefined;
  if(!exactKeys(t,['id','type','selector','count'])||t.id!=='shiki_capture_player'||t.type!=='player'||t.selector!=='all_players'||
     !exactKeys(count,['min','max'])||count?.min!==1||count.max!==1)return false;
  return a.targets.slice(1).every((v,i)=>{
    const scope=v.scope as Record<string,unknown>|undefined, n=v.count as Record<string,unknown>|undefined;
    return exactKeys(v,['id','type','scope','count'])&&v.id===(i===0?'shiki_capture_discard':'shiki_capture_order')&&v.type==='card_instance'&&
      exactKeys(scope,['zone','owner'])&&scope?.zone==='deck'&&scope.owner==='any'&&exactKeys(n,['min','max'])&&n?.min===0&&n.max===3;
  });
}

function validImpulseTarget(a:AuthoringAbility):boolean {
  const t=a.targets[0],scope=t?.scope as Record<string,unknown>|undefined,n=t?.count as Record<string,unknown>|undefined;
  return a.targets.length===1&&!!t&&exactKeys(t,['id','type','scope','count'])&&t.id==='shiki_impulse_card'&&t.type==='card_instance'&&
    exactKeys(scope,['zone','owner','controller'])&&scope?.zone==='hand'&&scope.owner==='controller'&&scope.controller==='self'&&
    exactKeys(n,['min','max'])&&n?.min===1&&n.max===1&&exactKeys(a.limit,[]);
}

function oneCount(t:unknown):boolean {const n=t as Record<string,unknown>|undefined;return exactKeys(n,['min','max'])&&n?.min===1&&n.max===1;}
function validDivisionTargets(a:AuthoringAbility):boolean {
  const [op,guess]=a.targets;
  if(a.targets.length!==2||!op||!guess||!exactKeys(op,['id','type','selector','count'])||op.id!=='shiki_division_opponent'||op.type!=='player'||op.selector!=='all_opponents'||!oneCount(op.count)||
    !exactKeys(guess,['id','type','options','count'])||guess.id!=='shiki_division_guess'||guess.type!=='choice'||!oneCount(guess.count)||!Array.isArray(guess.options)||guess.options.length!==1)return false;
  const opt=guess.options[0] as Record<string,unknown>|undefined;
  return exactKeys(opt,['id','label'])&&opt?.id==='dynamic'&&opt.label==='名称与印刷威力'&&exactKeys(a.limit,[]);
}
function validWaterTargets(a:AuthoringAbility):boolean {
  const [special,location]=a.targets,scope=special?.scope as Record<string,unknown>|undefined;
  return a.targets.length===2&&!!special&&!!location&&exactKeys(special,['id','type','scope','count'])&&special.id==='shiki_water_special'&&special.type==='card_instance'&&oneCount(special.count)&&
    exactKeys(scope,['zone','owner','controller'])&&scope?.zone==='hand'&&scope.owner==='controller'&&scope.controller==='self'&&
    exactKeys(location,['id','type','count'])&&location.id==='shiki_water_location'&&location.type==='location'&&oneCount(location.count)&&exactKeys(a.limit,[]);
}

function validDrawPlayTarget(a:AuthoringAbility):boolean {
  const t=a.targets[0],scope=t?.scope as Record<string,unknown>|undefined;
  return a.targets.length===1&&!!t&&exactKeys(t,['id','type','scope','count'])&&t.id==='shiki_draw_play_card'&&t.type==='card_instance'&&oneCount(t.count)&&
    exactKeys(scope,['zone','owner','controller'])&&scope?.zone==='hand'&&scope.owner==='controller'&&scope.controller==='self'&&exactKeys(a.limit,[]);
}
