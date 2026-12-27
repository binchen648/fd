import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import type { AuthoringAbility, ExecutableCardDefinition } from './types';
import { isActiveAbilitySource } from '../core/card-source-state';
import { doEventsOfType } from '../do-incremental-capture';
import { isAcceptedMasterAscensionUnlockAbility } from './master-ascension-unlock-capability';
import { isRedSkillCard } from './skill-copy-stance';
import { isInnateMasterAbilityDefinition } from './native-master-contracts';

const SHAKESPEARE='servant.shakespeare';
/** A real replacement is the only non-original native producer lane. Require
 * its actual authoritative replacement receipt and the authored target skill.
 * An arbitrary copied, generated, or fixture-only source is not a native grant. */
function hasShakespeareReplacementWitness(s:GameState,grant:CardInstance):boolean {
  const r=s.abilityRuntime, parent=grant.generatedBy&&s.cards.find(c=>c.instanceId===grant.generatedBy&&c.ownerPlayerId===grant.ownerPlayerId);
  if(!r||!parent||!/^servant-replace-skill-[1-9][0-9]*$/.test(grant.instanceId))return false;
  function provisionsSkill(value:unknown):boolean {
    if(!value||typeof value!=='object')return false;
    if(Array.isArray(value))return value.some(provisionsSkill);
    const node=value as Record<string,unknown>;
    return node.type==='replace_controller_servant'&&node.servantId===SHAKESPEARE&&
      Array.isArray(node.skillCardIds)&&node.skillCardIds.includes(grant.definitionId) ||
      Object.values(node).some(provisionsSkill);
  }
  const producer=r.pack.cards[parent.definitionId];
  return doEventsOfType(r.events,'servant_replaced').some(e=>e.type==='servant_replaced'&&e.playerId===grant.ownerPlayerId&&
    e.sourceCardId===parent.instanceId&&producer?.abilities.some(a=>a.id===e.abilityId&&provisionsSkill(a.effects)));
}

/** Historical unlock proof is retained even when the granting Shakespeare skill leaves play.
 * Current provider qualification is still queried against the shared source policy. */
export function liveGrantedMasterSource(s:GameState,playerId:string,definitionId:string,accept:(a:AuthoringAbility)=>boolean):CardInstance|undefined {
  const r=s.abilityRuntime, owner=s.players.find(p=>p.id===playerId&&p.status==='active');
  if(!r || r.preventEffects || !owner || definitionId!==owner.masterCardId+'.skill.ascension')return;
  const id='master-ascension:'+playerId+':'+definitionId;
  const source=s.cards.find(c=>c.instanceId===id&&c.definitionId===definitionId&&c.ownerPlayerId===playerId&&
    c.controllerPlayerId===playerId&&c.zone==='skill'&&c.visibility.scope==='public');
  const def=r.pack.cards[definitionId] as ExecutableCardDefinition|undefined;
  if(!source?.generatedBy || !def || !isInnateMasterAbilityDefinition(def) || def.ownerId!==owner.masterCardId || def.initialPlacement!=='outside_game' ||
    !isActiveAbilitySource(s,id) || !def.abilities.some(accept))return;
  if(s.cards.filter(c=>c.instanceId===id||c.definitionId===definitionId).length!==1)return;
  const receipts=doEventsOfType(r.events,'card_created').filter(e=>e.type==='card_created'&&e.cardInstanceId===id);
  if(receipts.length!==1)return;
  const receipt=receipts[0]!;
  if(receipt.playerId!==playerId||receipt.sourceCardId!==source.generatedBy||receipt.toZone!=='skill'||receipt.movedCount!==1)return;
  const grant=s.cards.find(c=>c.instanceId===source.generatedBy&&c.ownerPlayerId===playerId);
  const grantDef=grant&&r.pack.cards[grant.definitionId] as ExecutableCardDefinition|undefined;
  const character=r.pack.characters?.[SHAKESPEARE];
  if(!grant||!grantDef||grantDef.ownerId!==SHAKESPEARE||grantDef.initialZone!=='skill'||!isRedSkillCard(grantDef)||
    character?.kind!=='servant'||!character.cardIds.includes(grant.definitionId)||
    !grantDef.abilities.some(a=>a.id===receipt.abilityId&&isAcceptedMasterAscensionUnlockAbility(a)))return;
  const native=!grant.generatedBy&&grant.instanceId===playerId+'-'+grant.definitionId;
  return native||hasShakespeareReplacementWitness(s,grant)?source:undefined;
}
