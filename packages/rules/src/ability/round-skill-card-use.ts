import { isRedSkillCard } from './skill-copy-stance';
import type { AuthoringCard } from './types';

/** Record only an already committed play or successful voluntary activation.
 * Call inside the dispatch transaction, never while proposing/staging a choice.
 * Store the last round per (actor, physical instance), not one row per activation.
 */
export function recordCommittedSkillCardUse(usage:Record<string,number>,round:number,actor:string,instance:string,card:AuthoringCard | undefined):void {
  if (!isRedSkillCard(card)) return;
  usage[actorPrefix(actor)+JSON.stringify(instance)]=round;
}
function actorPrefix(actor:string):string { return 'round-skill-use:'+JSON.stringify(actor)+':'; }
export function countCommittedSkillCards(usage:Readonly<Record<string,number>>,round:number,actor:string):number {
  const prefix=actorPrefix(actor);
  return Object.keys(usage).reduce((n,key)=>n+Number(key.startsWith(prefix)&&usage[key]===round),0);
}
