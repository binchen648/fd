import {hostOperations,type AbilityDefinitionPack,type AuthoringAbility,type RuleNode} from './types';
import {node,nodes,str} from './loader';
import type {CardInstance} from '../schema/card';
import type {ExecutableCardPack} from './executable-card-pack';

const perVerifiedWinSealDefinitions = new Map([
  ['master.shirou-emiya.command-spell',"行动阶段：总威力+2。如果你本回合每赢得一场战斗，获得2战果。"],
  ['master.rin.command-spell',"行动阶段：总威力+2。如果你本回合每赢得一场战斗，获得2战果。"],
]);
export const EACH_VERIFIED_WIN_SEAL = 'normalized_command_spell_each_victory';
export const isPerVerifiedWinSealDefinition = (id: string): boolean => perVerifiedWinSealDefinitions.has(id);

/** Only the registered original print has the per-battle award, not Gatou's first-winner wording. */
export function isPerVerifiedWinSealSource(source: CardInstance, playerId: string, masterId: string): boolean {
  return isPerVerifiedWinSealDefinition(source.definitionId) && source.definitionId === masterId + '.command-spell' &&
    source.zone === 'skill' && source.instanceId === playerId + '-' + source.definitionId &&
    source.ownerPlayerId === playerId && source.controllerPlayerId === playerId && source.generatedBy === undefined;
}

type SealProvenancePack = AbilityDefinitionPack & Partial<Pick<ExecutableCardPack, 'fallbackCommandSpells' | 'sourceMap'>>;
/** The compiler gives authored and default seals identical definition and instance IDs. */
export function hasPerVerifiedWinSealPrint(pack: SealProvenancePack, definitionId: string, masterId: string): boolean {
  return isPerVerifiedWinSealDefinition(definitionId) && definitionId === masterId + '.command-spell' &&
    pack.schemaVersion === 'fd-executable-card-pack-v1' && pack.fallbackCommandSpells !== undefined &&
    !Object.prototype.hasOwnProperty.call(pack.fallbackCommandSpells, masterId) &&
    pack.cards[definitionId]?.cardType === 'command_spell' &&
    pack.cards[definitionId]?.abilities.some(ability => ability.id === 'command-spell.power-victory' &&
      ability.printedClause === perVerifiedWinSealDefinitions.get(definitionId)) === true &&
    pack.characters?.[masterId]?.cardIds.includes(definitionId) === true &&
    pack.sourceMap?.[definitionId]?.archiveId === masterId;
}
const only=(n:RuleNode,keys:string[])=>Object.keys(n).every(k=>keys.includes(k));
export type SealPlan={kind:'movement';effects:RuleNode[];directive?:string}|{kind:'total_power';effects:RuleNode[];modifier:RuleNode;directive:string};
/** Closed typed normalization: never infer a permission from a directive alone. */
export function normalizeSealPlan(a:AuthoringAbility,cardType:string|undefined):SealPlan|undefined {
 if(cardType!=='command_spell'||!['command-spell.free-move','command-spell.power-victory'].includes(a.id))return;
 if((a.bindings?.length??0)!==0||!only(a.execution,['mode','allowedOperations'])||a.execution.allowedOperations.some(op=>!hostOperations.includes(op))||a.kind!=='phase_action'||a.execution.mode!=='automatic'||a.activation.phase!=='action'||a.activation.opens!=='controller_action_window'||!only(a.activation,['phase','opens'])||a.conditions.length||a.cost.length||a.ruleModifiers.length||Object.keys(a.lifecycle).length||Object.keys(a.limit).length||Object.keys(a.visibility).length||!only(a.responseWindow,['order','passBehavior'])||(a.responseWindow.order!==undefined&&a.responseWindow.order!=='turn_order')||(a.responseWindow.passBehavior!==undefined&&a.responseWindow.passBehavior!=='decline_this_window'))return;
 const seal=a.effects.filter(e=>e.type==='adjust_command_seals');
 if(seal.length!==1||seal[0]!.amount!==-1||seal[0]!.directive!=='spend_command_spell'||!only(seal[0]!,['type','amount','directive']))return;
 if(a.id==='command-spell.free-move'){
  if(a.targets.length!==1||a.creates.length)return;
  const t=a.targets[0]!,count=typeof t.count==='number'?{min:t.count,max:t.count}:node(t.count), cs=nodes(t.constraints);
  const origin=cs.find(c=>c.type==='from_location_in');
  if(t.type!=='location'||!only(t,['id','type','count','constraints'])||!only(count,['min','max'])||count.min!==1||count.max!==1||cs.length!==3||!cs.some(c=>c.type==='any_enabled_location'&&only(c,['type']))||!cs.some(c=>c.type==='ignore_engagement'&&only(c,['type']))||!origin||!only(origin,['type','locationIds'])||!Array.isArray(origin.locationIds)||origin.locationIds.length!==2||!origin.locationIds.includes('shinto')||!origin.locationIds.includes('miyama_town'))return;
  const move=a.effects.filter(e=>e.type==='move_player');const records=a.effects.filter(e=>e.type==='record_master_directive');
  if(move.length!==1||move[0]!.to!==t.id||(move[0]!.player!==undefined&&move[0]!.player!=='controller')||!only(move[0]!,['type','player','to'])||records.length>1||a.effects.length!==2+records.length)return;
  if(records.some(e=>e.directive!=='move_from_shinto_or_miyama_to_any_location_ignore_engagement'||!only(e,['type','directive'])))return;
  return {kind:'movement',effects:a.effects.filter(e=>e.type!=='record_master_directive'),...(records[0]?{directive:str(records[0].directive)}:{})};
 }
 if(a.targets.length||a.effects.length!==2||a.creates.length!==1)return;
 const record=a.effects[0]!,create=a.creates[0]!,m=node(create.modifier);
 if(record.type!=='record_master_directive'||!['gain_2_vp_if_win_this_round','command_spell_victory_vp'].includes(str(record.directive))||!only(record,['type','directive'])||create.type!=='create_modifier'||!only(create,['type','modifier'])||m.type!=='power_bonus'||m.amount!==2||m.duration!=='this_round'||m.aggregate!=='total'||(m.operation!==undefined&&m.operation!=='add')||!only(m,['type','target','scope','operation','amount','duration','aggregate'])||(m.scope!==undefined&&(!m.scope||typeof m.scope!=='object'||Array.isArray(m.scope)))||!((m.target==='controller'&&Object.keys(node(m.scope)).length===0)||(node(m.scope).subject==='controller'&&only(node(m.scope),['subject'])&&m.target===undefined)))return;
 return {kind:'total_power',effects:seal,modifier:create,directive:'normalized_command_spell_victory'};
}
