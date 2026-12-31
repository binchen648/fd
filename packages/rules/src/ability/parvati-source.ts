import type {GameState} from '../schema/game';
import {exactBookReplacementEvents} from './attack-entry-facts';
import {readMeltCopyOrigin} from './meltryllis-copy-origin';
import {isHistoricalAmakusaCopiedSource} from './amakusa-linked-copy';
import {hasSakuraOwnershipAtIndex} from './sakura-master';

const slots=[1,2,3].map(index=>'servant.parvati.skill.sc-parvati-'+index);
/** Physical native source, exact Book replacement, genuine Melt or consumed Amakusa copy;
 * the historical owner is not inferred from today's potentially transferred entity. */
export function isHistoricalParvatiSource(s:GameState,sourceId:string,definitionId:string,actor:string,round:number,beforeIndex:number):boolean {
 const r=s.abilityRuntime,source=s.cards.find(c=>c.instanceId===sourceId);
 if(!r||!slots.includes(definitionId)||!s.players.some(p=>p.id===actor))return false;
 if(readMeltCopyOrigin(s,sourceId,actor,round,true)?.definitionId===definitionId)return true;
 if(!source||source.definitionId!==definitionId)return false;
 if(isHistoricalAmakusaCopiedSource(s,actor,sourceId,definitionId,round,beforeIndex))return true;
 let birthId:string|undefined;
 if(!source.generatedBy)birthId=s.players.find(p=>source.instanceId===p.id+'-'+definitionId)?.id;
 else {
  const births=s.players.flatMap(p=>exactBookReplacementEvents(s,p.id).filter(e=>{
    if(e.sourceCardId!==source.generatedBy||e.details?.servantDefinitionId!=='servant.parvati'||e.roundNumber!>=round||r.events.indexOf(e)>=beforeIndex)return false;
    try{
      const value:unknown=JSON.parse(e.details?.skillInstances??'null');
      if(!Array.isArray(value)||value.length!==slots.length)return false;
      const ids=value.map((pair,i)=>{
        if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||pair[1]!==slots[i])return undefined;
        const physical=s.cards.find(c=>c.instanceId===pair[0]);
        return physical&&physical.definitionId===pair[1]&&physical.generatedBy===e.sourceCardId&&/^servant-replace-skill-[1-9][0-9]*$/.test(physical.instanceId)?physical.instanceId:undefined;
      });
      return ids.every(Boolean)&&new Set(ids).size===slots.length&&ids[slots.indexOf(definitionId)]===sourceId;
    }catch{return false;}
  }).map(()=>p.id));
  if(births.length===1)birthId=births[0];
 }
 return !!birthId&&(birthId===actor||hasSakuraOwnershipAtIndex(s,source,birthId,actor,beforeIndex));
}