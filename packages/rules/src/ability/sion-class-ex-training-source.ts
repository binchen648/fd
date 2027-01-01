import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import { SION_RULER_GRANT } from './ruler-seal';

export const SION_CAFETERIA_CARD = 'master.sion.skill.s3';
export const SION_FOREIGNER_EX = 'master.sion.skill.s16';
export const SION_ABYSS = 'sion.s16.abyss';
export const SION_SABER_EX = 'master.sion.skill.s5';
export const SION_MAGIC_IMMUNITY = 'sion.s5.magic-immunity';
export const SION_BERSERKER_EX = 'master.sion.skill.s11';
export const SION_BERSERK = 'sion.s11.berserk';
export const SION_LANCER_EX = 'master.sion.skill.s6';
export const SION_HUNT = 'sion.s6.hunt';
export const SION_ARCHER_EX = 'master.sion.skill.s7';
export const SION_RIDER_EX = 'master.sion.skill.s8';
export const SION_ASSASSIN_EX = 'master.sion.skill.s10';
export const SION_AVENGER_EX = 'master.sion.skill.s13';
export const SION_ALTER_EGO_EX = 'master.sion.skill.s12';
export const SION_CASTER_EX = 'master.sion.skill.s9';
export const SION_RULER_EX = 'master.sion.skill.s14';
export const SION_TERRITORY_DEPLOY = 'sion.s9.territory-deploy';
export const SION_TERRITORY_VALUE = 'sionTerritoryWins';

export function sionOrdinaryClassEx(s:GameState,servantId:string) {
  const cls=s.abilityRuntime?.pack.characters?.[servantId]?.class?.toLowerCase().replace(/[^a-z]/g,'');
  if (cls==='avenger') return {id:SION_AVENGER_EX,abilityId:'sion.s13.avenger'};
  if (cls==='alterego') return {id:SION_ALTER_EGO_EX,abilityId:'s12.alter-ego-transform'};
  if (cls==='foreigner') return {id:SION_FOREIGNER_EX,abilityId:SION_ABYSS};
  if (cls==='saber') return {id:SION_SABER_EX,abilityId:SION_MAGIC_IMMUNITY};
  if (cls==='berserker') return {id:SION_BERSERKER_EX,abilityId:SION_BERSERK};
  if (cls==='lancer') return {id:SION_LANCER_EX,abilityId:SION_HUNT};
  if (cls==='archer') return {id:SION_ARCHER_EX,abilityId:'sion.s7.independent'};
  if (cls==='rider') return {id:SION_RIDER_EX,abilityId:'sion.s8.riding'};
  if (cls==='assassin') return {id:SION_ASSASSIN_EX,abilityId:'sion.s10.execution'};
  if (cls==='caster') return {id:SION_CASTER_EX,abilityId:SION_TERRITORY_DEPLOY};
  if (cls==='ruler') return {id:SION_RULER_EX,abilityId:SION_RULER_GRANT};
  return undefined;
}
export function isSionOrdinaryEx(id:string):boolean {
  return id===SION_AVENGER_EX || id===SION_ALTER_EGO_EX || id===SION_CASTER_EX || id===SION_RULER_EX ||
    id===SION_FOREIGNER_EX || id===SION_SABER_EX || id===SION_BERSERKER_EX || id===SION_LANCER_EX || id===SION_ARCHER_EX || id===SION_RIDER_EX || id===SION_ASSASSIN_EX;
}

export function trainedClassExSchoolOriginalName(s:GameState,school:CardInstance,target:CardInstance):string|undefined {
  const r=s.abilityRuntime;
  if (!r || !isSionOrdinaryEx(target.definitionId)) return;
  const link=r.cardState[school.instanceId]?.trainingCover;
  const owner=s.players.find(p=>p.id===link?.controllerId && p.id===target.ownerPlayerId);
  const origin=s.cards.find(c=>c.instanceId===link?.sourceInstanceId);
  const original=link?.trainedOriginalDefinitionId && r.pack.cards[link.trainedOriginalDefinitionId];
  if (owner?.masterCardId!=='master.sion' ||
      school.definitionId!==SION_CAFETERIA_CARD || school.zone!=='removed_from_game' ||
      school.ownerPlayerId!==owner.id || school.controllerPlayerId!==owner.id ||
      link?.coveredInstanceId!==target.instanceId || school.generatedBy!==origin?.instanceId ||
      origin?.definitionId!=='master.sion.skill.s1' || origin.ownerPlayerId!==owner.id ||
      sionOrdinaryClassEx(s,owner.servantCardId)?.id!==target.definitionId ||
      !original || original.cardType!=='servant_skill' || !('ownerId' in original) || original.ownerId!==owner.servantCardId ||
      !('initialZone' in original) || original.initialZone!=='skill' || target.instanceId!==owner.id+'-'+original.id) return;
  return original.name;
}

export function trainedClassExOriginalName(s:GameState,target:CardInstance):string|undefined {
  if (!isSionOrdinaryEx(target.definitionId)) return;
  for (const school of s.cards) {
    const name=trainedClassExSchoolOriginalName(s,school,target);
    if (name) return name;
  }
}

/** Only the original trained physical card keeps its permanent wins on leaving play. */
export function retainedSionTerritoryValues(s: GameState, instanceId: string): Record<string, number> | undefined {
  const source = s.cards.find(c => c.instanceId === instanceId);
  if (source?.definitionId !== SION_CASTER_EX || !trainedClassExOriginalName(s, source)) return;
  const value = s.abilityRuntime?.cardState[instanceId]?.values?.[SION_TERRITORY_VALUE];
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
    return { [SION_TERRITORY_VALUE]: value };
  }
}
