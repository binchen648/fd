import {doEventsOfType} from '../do-incremental-capture';
import {isCopyableSkill} from './skill-copy-stance';
import {isRulerSealBindingSemantic} from './ruler-seal';
import type {AuthoringCard} from './types';
import type { CardInstance } from '../schema/card';
import type { GameState } from '../schema/game';

/** Resolve the printed person only for a live, authoritative Melt copy. */
export function namedServantForMeltCopy(s: GameState, source: CardInstance, printedId: string): string {
  const row = s.abilityRuntime?.pendingSkillInfections?.find(e=>e.copiedCardId===source.instanceId &&
    e.dueRound===s.round.roundNumber && e.reversedAtDeclaration && e.processed &&
    e.controllerId===source.controllerPlayerId && source.ownerPlayerId===e.controllerId &&
    source.generatedBy===e.sourceCardId);
  return row && s.players.find(p=>p.id===row.controllerId)?.servantCardId==='servant.meltryllis' ? 'servant.meltryllis' : printedId;
}

/** Generation eligibility is shared unchanged with existing live restore validation. */
export function canMakeMeltInfectionCopy(original: CardInstance, printed: AuthoringCard | undefined): boolean {
  return !original.generatedBy?.length && isCopyableSkill(printed) &&
    !printed.abilities.some(isRulerSealBindingSemantic);
}

/** Authoritative original definition for a genuine reversed infection copy.
 * During its live round require the real infection row, physical original and copy.
 * Historical uses retain the immutable creation receipt after normal copy expiration.
 */
export function readMeltCopyOrigin(s:GameState,copyId:string,owner:string,round:number,historical=false):{definitionId:string;sourceCardId:string}|undefined {
 const r=s.abilityRuntime;if(!r||!/^melt-infected-copy-[1-9][0-9]*$/.test(copyId))return;
 const receipts=doEventsOfType(r.events,'melt_infected_copy_created').filter(e=>e.type==='melt_infected_copy_created'&&e.cardInstanceId===copyId);
 const e=receipts[0];if(receipts.length!==1||!e||e.playerId!==owner||e.visibility!==owner||e.toZone!=='skill'||e.details?.round!==String(round)||!e.sourceCardId||!e.details.originalId||!e.details.originalDefinitionId)return;
 const generator=s.cards.find(c=>c.instanceId===e.sourceCardId),original=s.cards.find(c=>c.instanceId===e.details?.originalId),copy=s.cards.find(c=>c.instanceId===copyId);
 if(!generator||generator.ownerPlayerId!==owner||generator.generatedBy||generator.instanceId!==owner+'-'+generator.definitionId||!original||original.ownerPlayerId===owner||original.definitionId!==e.details.originalDefinitionId||!canMakeMeltInfectionCopy(original,r.pack.cards[original.definitionId]))return;
 const sourceAbility=r.pack.cards[generator.definitionId]?.abilities.find(a=>a.id===e.abilityId);
 if(!sourceAbility||sourceAbility.kind!=='phase_action'||sourceAbility.activation.phase!=='combat'||sourceAbility.effects.length!==1||sourceAbility.effects[0]?.type!=='capture_next_action_skill'||!r.pack.characters?.['servant.meltryllis']?.cardIds.includes(generator.definitionId))return;
 if(!historical||round===s.round.roundNumber){
  const rows=(r.pendingSkillInfections??[]).filter(row=>row.copiedCardId===copyId);
  const row=rows[0];if(rows.length!==1||!row||row.dueRound!==round||!row.processed||!row.reversedAtDeclaration||row.controllerId!==owner||row.sourceCardId!==generator.instanceId||row.affectedCardId!==original.instanceId||row.targetPlayerId!==original.ownerPlayerId||!copy||copy.ownerPlayerId!==owner||copy.generatedBy!==generator.instanceId||copy.definitionId!==original.definitionId)return;
  if(!historical&&(copy.controllerPlayerId!==owner||s.players.find(p=>p.id===owner)?.servantCardId!=='servant.meltryllis'))return;
 }
 if(copy&&(copy.ownerPlayerId!==owner||copy.generatedBy!==generator.instanceId||copy.definitionId!==original.definitionId))return;
 return {definitionId:original.definitionId,sourceCardId:generator.instanceId};
}