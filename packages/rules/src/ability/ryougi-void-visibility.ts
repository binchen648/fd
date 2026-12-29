import type { GameState } from '../schema/game';
import type { AuthoringCard, ExecutableCardDefinition, RuleNode } from './types';
import { isActiveAbilitySource } from '../core/card-source-state';
import { isRedSkillCard } from './skill-copy-stance';

export const VOID_CARD='master.shiki-ryougi.skill.s1b';
export const VOID_INSPECTION='ryougi.void-inspection';
export const VOID_DEFEAT='ryougi.void-empty-deck-defeat';
export const VOID_DEFEAT_EFFECT='ryougi_empty_deck_defeat_at_battle_power';
export const PLAYER_DECK_BOTTOM_RULE='visibility.playerDeckBottom';
const VOID_MASTER='master.shiki-ryougi';
const record=(v:unknown):RuleNode|undefined=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as RuleNode:undefined;
const exact=(v:unknown,keys:readonly string[])=>!!record(v)&&Object.keys(v as RuleNode).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const emptyArray=(v:unknown)=>v===undefined||Array.isArray(v)&&v.length===0;
const emptyObject=(v:unknown)=>v===undefined||exact(v,[]);

/** Structural permission: current physical bottom faces only, to the controller.
 * The authoring gateway below registers the first verified native declaration;
 * future native permissions need their own verified declaration, not role names.
 */
export function isPlayerDeckBottomInspection(value:unknown):boolean {
  const a=record(value),activation=record(a?.activation),execution=record(a?.execution);
  const mods=Array.isArray(a?.ruleModifiers)?a.ruleModifiers:[],m=record(mods[0]),scope=record(m?.scope);
  return !!a&&a.kind==='passive'&&exact(activation,['trigger'])&&activation?.trigger==='while_active'&&
    execution?.mode==='automatic'&&emptyArray(execution.allowedOperations)&&emptyArray(execution.hostOps)&&
    ['conditions','targets','cost','effects','creates','bindings','markers'].every(k=>emptyArray(a[k]))&&
    ['limit','visibility'].every(k=>emptyObject(a[k]))&&
    exact(a.lifecycle,['duration'])&&record(a.lifecycle)?.duration==='while_card_active'&&
    (emptyObject(a.responseWindow)||exact(a.responseWindow,['order','passBehavior'])&&
      record(a.responseWindow)?.order==='turn_order'&&record(a.responseWindow)?.passBehavior==='decline_this_window')&&
    a.sourceEligibility===undefined&&a.copies===undefined&&a.transforms===undefined&&
    mods.length===1&&exact(m,['rule','operation','scope'])&&m?.rule===PLAYER_DECK_BOTTOM_RULE&&m.operation==='ignore'&&
    exact(scope,['subject','mode'])&&scope?.subject==='controller'&&scope.mode==='private_all_player_deck_bottoms';
}
export function isAcceptedNativeDeckBottomDeclaration(value:unknown,cardId:string):boolean {
  return cardId===VOID_CARD&&record(value)?.id===VOID_INSPECTION&&isPlayerDeckBottomInspection(value);
}
/** A native passive marker consumed exactly at the authoritative battle Power settlement. */
export function isAcceptedVoidDefeat(value:unknown,cardId:string):boolean {
  const a=record(value),ex=record(a?.execution),activation=record(a?.activation),effects=Array.isArray(a?.effects)?a.effects:[];
  return cardId===VOID_CARD&&a?.id===VOID_DEFEAT&&a.kind==='passive'&&
    exact(activation,['trigger'])&&activation?.trigger==='while_active'&&
    effects.length===1&&exact(effects[0],['type'])&&record(effects[0])?.type===VOID_DEFEAT_EFFECT&&
    ['conditions','targets','cost','creates','ruleModifiers','bindings','markers'].every(k=>emptyArray(a[k]))&&
    exact(a.lifecycle,['duration'])&&record(a.lifecycle)?.duration==='while_card_active'&&
    ['limit','visibility'].every(k=>emptyObject(a[k]))&&
    (emptyObject(a.responseWindow)||exact(a.responseWindow,['order','passBehavior'])&&record(a.responseWindow)?.order==='turn_order'&&record(a.responseWindow)?.passBehavior==='decline_this_window')&&
    ex?.mode==='automatic'&&emptyArray(ex.allowedOperations)&&emptyArray(ex.hostOps)&&
    a.sourceEligibility===undefined&&a.copies===undefined&&a.transforms===undefined;
}
export function isVoidDefeatCandidate(value:unknown):boolean {
  if(Array.isArray(value))return value.some(isVoidDefeatCandidate);
  const a=record(value);return !!a&&(a.id===VOID_DEFEAT||a.type===VOID_DEFEAT_EFFECT||Object.values(a).some(isVoidDefeatCandidate));
}
export const VOID_DEFEAT_COMMITTED='ryougi_void_defeat_committed';
export function voidPowerReceiptKey(round:number,field:string,sourceId:string):string {
  return `battle-power:${round}:ryougi-void:${field}:${sourceId}`;
}
function exactVoidAbilities(abilities:unknown,cardId:string):boolean {
  return Array.isArray(abilities)&&abilities.length===2&&abilities.filter(a=>isAcceptedNativeDeckBottomDeclaration(a,cardId)).length===1&&
    abilities.filter(a=>isAcceptedVoidDefeat(a,cardId)).length===1;
}
const envelope={id:VOID_CARD,cardType:'master_skill',owner:{type:'master',id:VOID_MASTER},
  cardFace:{typeLabel:'御主能力',attributes:[]},playTiming:{mode:'ability_only'},playRequirements:[]};
function sameData(a:unknown,b:unknown):boolean {
  if(Array.isArray(b))return Array.isArray(a)&&a.length===b.length&&b.every((v,i)=>sameData(a[i],v));
  const obj=record(b);
  if(obj)return exact(a,Object.keys(obj))&&Object.keys(obj).every(k=>sameData(record(a)![k],obj[k]));
  return a===b;
}
export function isAcceptedVoidInspectionCard(value:unknown):boolean {
  const c=record(value);
  if(!c||isRedSkillCard(c as unknown as AuthoringCard)||c.initialPlacement!==undefined||c.ascensionSkill!==undefined||
      c.additionalPlay!==undefined||!exactVoidAbilities(c.abilities,VOID_CARD))return false;
  return sameData({id:c.id,cardType:c.cardType,owner:c.owner,cardFace:c.cardFace,playTiming:c.playTiming,playRequirements:c.playRequirements},envelope);
}

/** Authorize a real registered native source, never a stored peek or a role flag. */
export function nativeDeckBottomInspectionSource(s:GameState,viewerId:string):string|undefined {
  const r=s.abilityRuntime;
  if(!r||r.preventEffects)return undefined;
  const owner=s.players.find(p=>p.id===viewerId&&p.status==='active');
  if(!owner)return undefined;
  const character=r.pack.characters?.[owner.masterCardId];
  if(!character||character.kind!=='master'||character.id!==owner.masterCardId)return undefined;
  const declarations=character.cardIds.filter(id=>{
    const d=r.pack.cards[id] as ExecutableCardDefinition|undefined;
    return !!d&&d.id===id&&d.ownerId===owner.masterCardId&&d.initialZone==='skill'&&!Boolean(isRedSkillCard(d))&&
      exactVoidAbilities(d.abilities,id);
  });
  if(declarations.length!==1)return undefined;
  const id=declarations[0]!,sources=s.cards.filter(c=>c.ownerPlayerId===viewerId&&c.definitionId===id);
  if(sources.length!==1)return undefined;
  const source=sources[0]!;
  return source.instanceId===viewerId+'-'+id&&source.controllerPlayerId===viewerId&&source.zone==='skill'&&
    !source.generatedBy&&!r.cardState[source.instanceId]?.temporaryAttack&&isActiveAbilitySource(s,source.instanceId)
    ? source.instanceId:undefined;
}
