import type {GameState} from '../schema/game';
import type {AuthoringCard,ExecutableCardDefinition,RuleNode} from './types';
import {isActiveAbilitySource} from '../core/card-source-state';
import {isRedSkillCard} from './skill-copy-stance';

export const CIEL_MASTER='master.ciel';
export const CIEL_SECRET_AGENT_CARD=CIEL_MASTER+'.skill.s1';
export const CIEL_SECRET_AGENT='ciel.secret-agent';
export const CIEL_NORMAL_ENGAGEMENT_RULE='movement.ignoreEngagementPair';
const record=(v:unknown):RuleNode|undefined=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as RuleNode:undefined;
const exact=(v:unknown,keys:readonly string[])=>!!record(v)&&Object.keys(v as RuleNode).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const emptyArray=(v:unknown)=>v===undefined||Array.isArray(v)&&v.length===0;
const emptyObject=(v:unknown)=>v===undefined||!!record(v)&&Object.keys(v as RuleNode).length===0;

/** This typed native passive only describes normal movement engagement, never a playable effect. */
export function isCielSecretAgent(value:unknown,cardId:string):boolean {
  const a=record(value),activation=record(a?.activation),execution=record(a?.execution);
  const mods=Array.isArray(a?.ruleModifiers)?a.ruleModifiers:[],m=record(mods[0]),scope=record(m?.scope);
  const response=a?.responseWindow;
  return cardId===CIEL_SECRET_AGENT_CARD&&!!a&&a.id===CIEL_SECRET_AGENT&&a.kind==='passive'&&
    exact(activation,['trigger'])&&activation?.trigger==='while_active'&&execution?.mode==='automatic'&&
    emptyArray(execution.allowedOperations)&&emptyArray(execution.hostOps)&&
    ['conditions','targets','cost','effects','creates','bindings','markers'].every(k=>emptyArray(a[k]))&&
    ['limit','visibility'].every(k=>emptyObject(a[k]))&&
    exact(a.lifecycle,['duration'])&&record(a.lifecycle)?.duration==='while_card_active'&&
    (emptyObject(response)||exact(response,['order','passBehavior'])&&record(response)?.order==='turn_order'&&record(response)?.passBehavior==='decline_this_window')&&
    a.sourceEligibility===undefined&&a.copies===undefined&&a.transforms===undefined&&
    mods.length===1&&exact(m,['rule','operation','scope'])&&m?.rule===CIEL_NORMAL_ENGAGEMENT_RULE&&
    m.operation==='ignore'&&exact(scope,['subject','mode'])&&scope?.subject==='controller'&&scope.mode==='normal_self_and_pair';
}

/** Complete immutable authoring data contract, independent of live source eligibility. */
const secretAgentAuthoringEnvelope={
  id:CIEL_SECRET_AGENT_CARD,cardType:'master_skill',owner:{type:'master',id:CIEL_MASTER},
  cardFace:{typeLabel:'御主能力',attributes:[]},playTiming:{mode:'ability_only'},playRequirements:[],
};
function sameSchemaData(actual:unknown,expected:unknown):boolean{
  if(Array.isArray(expected))return Array.isArray(actual)&&actual.length===expected.length&&expected.every((v,i)=>sameSchemaData(actual[i],v));
  const expectedObject=record(expected);
  if(expectedObject)return exact(actual,Object.keys(expectedObject))&&Object.keys(expectedObject).every(k=>sameSchemaData(record(actual)![k],expectedObject[k]));
  return actual===expected;
}
export function isCielSecretAgentCard(raw:unknown):boolean {
  const c=record(raw);
  if(!c||Boolean(isRedSkillCard(c as unknown as AuthoringCard))||
    c.initialPlacement!==undefined||c.ascensionSkill!==undefined||c.additionalPlay!==undefined||
    !Array.isArray(c.abilities)||c.abilities.length!==1||!isCielSecretAgent(c.abilities[0],CIEL_SECRET_AGENT_CARD))return false;
  const envelope={id:c.id,cardType:c.cardType,owner:c.owner,cardFace:c.cardFace,playTiming:c.playTiming,playRequirements:c.playRequirements};
  return sameSchemaData(envelope,secretAgentAuthoringEnvelope);
}

/** Return the one live, registered, original overview source's controller. */
export function cielNormalEngagementOwner(s:GameState):string|undefined {
  const r=s.abilityRuntime;
  if(!r||r.preventEffects)return undefined;
  const d=r.pack.cards[CIEL_SECRET_AGENT_CARD] as ExecutableCardDefinition|undefined;
  const character=r.pack.characters?.[CIEL_MASTER];
  if(!d||d.id!==CIEL_SECRET_AGENT_CARD||d.ownerId!==CIEL_MASTER||d.initialZone!=='skill'||Boolean(isRedSkillCard(d))||
    character?.id!==CIEL_MASTER||character.kind!=='master'||character.cardIds.filter(id=>id===CIEL_SECRET_AGENT_CARD).length!==1||
    d.abilities.length!==1||!isCielSecretAgent(d.abilities[0],d.id))return undefined;
  const owners=s.players.filter(p=>p.status==='active'&&p.masterCardId===CIEL_MASTER);
  if(owners.length!==1)return undefined;
  const owner=owners[0]!,sources=s.cards.filter(c=>c.definitionId===CIEL_SECRET_AGENT_CARD&&c.ownerPlayerId===owner.id&&
    c.controllerPlayerId===owner.id&&c.zone==='skill'&&!c.generatedBy&&!r.cardState[c.instanceId]?.temporaryAttack);
  if(sources.length!==1)return undefined;
  const source=sources[0]!;
  return source.instanceId===owner.id+'-'+CIEL_SECRET_AGENT_CARD&&isActiveAbilitySource(s,source.instanceId)?owner.id:undefined;
}
