import type {GameState} from '../schema/game';
import type {AuthoringAbility, PlayCardAction, ExecutableCardDefinition} from './types';
import {historicalGrantedMasterSource,liveGrantedMasterSource} from './native-master-granted-source';
import {exactKeys,hasDefaultResponse} from './native-master-contracts';
import {gameStartSkillProvisioningTargetDefinitionIds} from './game-start-skill-provisioning';
import {doEventsOfType} from '../do-incremental-capture';
import {isRedSkillCard} from './skill-copy-stance';
export const CIEL_CREMATION='master.ciel.skill.s2';
export const CIEL_CREMATION_MARKER='grant_ciel_additional_cremation';
export const CIEL_CREMATION_ABILITY='ciel.ascension.additional-cremation';
const CIEL_ASCENSION='master.ciel.skill.ascension';
export function isCielAdditionalCremationMarker(a:AuthoringAbility):boolean {
 const e=a.effects[0];
 return a.id===CIEL_CREMATION_ABILITY&&a.kind==='passive'&&exactKeys(a.activation,['trigger'])&&a.activation.trigger==='while_active'&&
  a.effects.length===1&&exactKeys(e,['type','minimumMana','extraManaCost','definitionId'])&&e?.type===CIEL_CREMATION_MARKER&&e.minimumMana===8&&e.extraManaCost===2&&e.definitionId===CIEL_CREMATION&&
  !a.conditions.length&&!a.targets.length&&!a.cost.length&&!a.creates.length&&!a.ruleModifiers.length&&!Object.keys(a.limit).length&&
  !Object.keys(a.visibility).length&&!Object.keys(a.lifecycle).length&&hasDefaultResponse(a)&&a.execution.mode==='automatic'&&!a.execution.allowedOperations.length;
}
export function containsCielCremationMarker(value:unknown):boolean {
 if(!value||typeof value!=='object')return false;
 if(Array.isArray(value))return value.some(containsCielCremationMarker);
 const node=value as Record<string,unknown>;return node.type===CIEL_CREMATION_MARKER||Object.values(node).some(containsCielCremationMarker);
}
/** Real native opening provision, exact actual card and authorized live ascension. Threshold is current pre-batch mana, not paid balance. */
function hasNativeCielCremation(s:GameState,actor:string,id:string):boolean {
 const r=s.abilityRuntime,p=s.players.find(p=>p.id===actor&&p.masterCardId==='master.ciel');
 if(!r||!p)return false;
 const physical=s.cards.find(c=>c.instanceId===id&&c.definitionId===CIEL_CREMATION&&c.zone==='skill'&&c.ownerPlayerId===actor&&c.controllerPlayerId===actor);
 const def=r.pack.cards[CIEL_CREMATION] as ExecutableCardDefinition|undefined;
 if(!physical?.generatedBy||!def||!isRedSkillCard(def)||def.ownerId!=='master.ciel'||def.initialPlacement!=='outside_game'||def.playKind!=='attack'||def.cardFace.cost!==1||def.cardFace.basePower!==4||s.cards.filter(c=>c.definitionId===CIEL_CREMATION).length!==1)return false;
 const source=s.cards.find(c=>c.instanceId===physical.generatedBy&&c.instanceId===actor+'-master.ciel.skill.s1a'&&c.definitionId==='master.ciel.skill.s1a'&&c.ownerPlayerId===actor&&!c.generatedBy);
 if(!source||!r.pack.characters?.['master.ciel']?.cardIds.includes(source.definitionId))return false;
 const receipts=doEventsOfType(r.events,'card_created').filter(e=>e.type==='card_created'&&e.cardInstanceId===id);
 return receipts.length===1&&receipts[0]?.playerId===actor&&receipts[0]?.sourceCardId===source.instanceId&&receipts[0]?.toZone==='skill'&&receipts[0]?.movedCount===1&&
  !!r.pack.cards[source.definitionId]?.abilities.some(a=>a.id===receipts[0]?.abilityId&&gameStartSkillProvisioningTargetDefinitionIds(a)?.includes(CIEL_CREMATION));
}
export function isCielAdditionalCremationChoice(choice:Pick<PlayCardAction,'cremationMode'>):boolean {return choice.cremationMode==='additional';}

export function canChooseCielAdditionalCremation(s:GameState,actor:string,id:string):boolean {
 const p=s.players.find(p=>p.id===actor&&p.status==='active');
 return !!p&&p.mana>=8&&s.round.activePhase==='action'&&s.round.prioritySeat===p.seat&&hasNativeCielCremation(s,actor,id)&&
  !!liveGrantedMasterSource(s,actor,CIEL_ASCENSION,isCielAdditionalCremationMarker);
}
/** A signed stale selection may reopen for cancellation; live fee/eligibility are rechecked at confirmation. */
export function validCielCremationStagingForRestore(s:GameState,staged:Record<string,PlayCardAction[]>):boolean {
 for(const [actor,choices] of Object.entries(staged)){
  if(!Array.isArray(choices))return false;
  const marked=choices.filter(c=>c?.cremationMode!==undefined);
  if(!marked.length)continue;
  if(marked.length!==1||new Set(choices.map(c=>c.cardInstanceId)).size!==choices.length)return false;
  const choice=marked[0]!;
  if(choice.cremationMode!=='additional'||!exactKeys(choice,['type','cardInstanceId','cremationMode'])||choice.type!=='play_card'||
    !hasNativeCielCremation(s,actor,choice.cardInstanceId)||!historicalGrantedMasterSource(s,actor,CIEL_ASCENSION,isCielAdditionalCremationMarker))return false;
 }
 return true;
}
