import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import { doEventsOfType } from '../do-incremental-capture';
import { CIEL_DOCTRINE_CARD, isCielDoctrine, nativeCielScriptureGrant } from './ciel-doctrine';
import { CIEL_ASCENSION, isCielStrengthTraits } from './ciel-ascension-capability';
import { CIEL_SCRIPTURE, CIEL_SOUL_CRUSH, CIEL_GRANTED_SOUL_CRUSH, isAcceptedCielSoulCrush } from './ciel-soul-crush';
import { historicalGrantedMasterSource } from './native-master-granted-source';
import { validSituationBenefitSuppressions, type SituationBenefitSuppression } from './situation-benefit-suppression';

/** Historical source identity is independent of current activation. */
export function nativeCielScripture(s:GameState,instanceId:string,owner:string):CardInstance|undefined {
  const r=s.abilityRuntime,p=s.players.find(p=>p.id===owner&&p.masterCardId==='master.ciel');
  if(!r||!p||!/^definition-return-[1-9][0-9]*$/.test(instanceId))return;
  const source=nativeCielScriptureGrant(s,instanceId,owner);
  const doctrineId=owner+'-'+CIEL_DOCTRINE_CARD;
  const doctrine=s.cards.find(c=>c.instanceId===doctrineId&&c.definitionId===CIEL_DOCTRINE_CARD&&c.ownerPlayerId===owner&&!c.generatedBy);
  const character=r.pack.characters?.['master.ciel'];
  if(!source||source.generatedBy!==doctrineId||!doctrine||character?.kind!=='master'||!character.cardIds.includes(CIEL_SCRIPTURE)||!character.cardIds.includes(CIEL_DOCTRINE_CARD)||
    !r.pack.cards[CIEL_SCRIPTURE]?.abilities.some(a=>isAcceptedCielSoulCrush(a,CIEL_SCRIPTURE))||!r.pack.cards[CIEL_DOCTRINE_CARD]?.abilities.some(isCielDoctrine))return;
  return source;
}

/** History can survive a closed provider and a dissolved granted attack. The
 * currently eligible producer is independently checked by the live interpreter. */
function historicalCielGrant(s:GameState,row:SituationBenefitSuppression):boolean {
  const r=s.abilityRuntime,owner=row.controllerId;
  if(!r||row.providerId!=='master-ascension:'+owner+':'+CIEL_ASCENSION)return false;
  const provider=historicalGrantedMasterSource(s,owner,CIEL_ASCENSION,isCielStrengthTraits);
  if(!provider||provider.instanceId!==row.providerId)return false;
  const source=s.cards.find(c=>c.instanceId===row.sourceCardId);
  if(source)return source.definitionId===row.sourceDefinitionId;
  if(!/^temporary-attack-[1-9][0-9]*$/.test(row.sourceCardId)||!r.pack.cards[row.sourceDefinitionId])return false;
  // The witness in the shared validator binds the controller *at commitment*.
  // Dissolution is only a physical identity receipt; current controller may differ.
  const dissolved=doEventsOfType(r.events,'temporary_attack_dissolved').filter(e=>e.type==='temporary_attack_dissolved'&&e.sourceCardId===row.sourceCardId);
  return dissolved.length===1&&dissolved[0]?.details?.definitionId===row.sourceDefinitionId&&
    [String(row.round),String(row.round+1)].includes(dissolved[0]?.details?.round??'')&&
    s.players.some(p=>p.id===dissolved[0]?.controllerId)&&s.players.some(p=>p.id===dissolved[0]?.details?.ownerPlayerId);
}
export function validCielSituationBenefitSuppressions(s:GameState):boolean {
  return validSituationBenefitSuppressions(s,row=>row.abilityId===CIEL_SOUL_CRUSH&&row.sourceDefinitionId===CIEL_SCRIPTURE&&row.providerId===undefined
    ? !!nativeCielScripture(s,row.sourceCardId,row.controllerId)
    : row.abilityId===CIEL_GRANTED_SOUL_CRUSH&&historicalCielGrant(s,row));
}
