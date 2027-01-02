import type {GameState} from '../schema/game';
import type {CardInstance} from '../schema/card';
import type {AuthoringAbility} from './types';
import {isActiveAbilitySource,isActiveCardSource} from '../core/card-source-state';
import {validTemporaryAttackState} from './temporary-attacks';
import {authenticatedAmakusaCopiedPhysical} from './amakusa-linked-copy';
import {isAcceptedMasterAscensionUnlockAbility} from './master-ascension-unlock-capability';
import {REINES_MASTER,REINES_MAIN,REINES_STOCK,REINES_ASCENSION,isReinesAbility,isReinesHandAbility} from './reines-contract';




function isReinesDefinition(s:GameState,id:string):boolean{ const d=s.abilityRuntime?.pack.cards[id];return !!d&&'ownerId' in d&&d.ownerId===REINES_MASTER; }
export function isReinesStock(s:GameState,c:CardInstance|undefined):boolean{
 return !!c&&REINES_STOCK.some(id=>id===c.definitionId)&&c.instanceId===c.ownerPlayerId+'-'+c.definitionId&&
 s.players.some(p=>p.id===c.ownerPlayerId&&p.masterCardId===REINES_MASTER)&&
 isReinesDefinition(s,c.definitionId);
}
export function reinesStockOptions(s:GameState,actor:string):string[]{
 return s.cards.filter(c=>isReinesStock(s,c)&&c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&c.zone==='outside_game').map(c=>c.instanceId);
}
export function isReinesAscension(s:GameState,c:CardInstance|undefined):boolean{
 if(!c||c.definitionId!==REINES_ASCENSION||c.instanceId!=='master-ascension:'+c.ownerPlayerId+':'+REINES_ASCENSION||!c.generatedBy||
 !s.players.some(p=>p.id===c.ownerPlayerId&&p.masterCardId===REINES_MASTER)||!isReinesDefinition(s,c.definitionId))return false;
 const r=s.abilityRuntime!,provider=s.cards.find(p=>p.instanceId===c.generatedBy&&p.ownerPlayerId===c.ownerPlayerId);
 const receipts=r.events.filter(e=>e.type==='card_created'&&e.cardInstanceId===c.instanceId);
 return !!provider&&receipts.length===1&&receipts[0]?.sourceCardId===provider.instanceId&&receipts[0].playerId===c.ownerPlayerId&&
 receipts[0].toZone==='skill'&&receipts[0].movedCount===1&&!!r.pack.cards[provider.definitionId]?.abilities.some(a=>a.id===receipts[0]?.abilityId&&isAcceptedMasterAscensionUnlockAbility(a));
}
export function isReinesNamedPhysical(s:GameState,c:CardInstance|undefined):boolean{return isReinesStock(s,c)||isReinesAscension(s,c);}
export function reinesAbilitySource(s:GameState,c:CardInstance|undefined,a:AuthoringAbility):boolean{
 if(!c||!isReinesAbility(a,c.definitionId)||s.abilityRuntime?.preventEffects||
 !s.players.some(p=>p.id===c.controllerPlayerId&&p.id===c.ownerPlayerId&&p.status==='active'&&p.masterCardId===REINES_MASTER))return false;
 if(c.definitionId===REINES_MAIN)return c.instanceId===c.ownerPlayerId+'-'+REINES_MAIN&&isActiveAbilitySource(s,c.instanceId);
 if(isReinesAscension(s,c))return isActiveAbilitySource(s,c.instanceId,{allowPlayableSkillZonePassive:true});
 if(!isReinesStock(s,c))return false;
 return isReinesHandAbility(a,c.definitionId)?c.zone==='hand':isActiveCardSource(s,c.instanceId);
}
export function reinesAscensionSource(s:GameState,actor:string):CardInstance|undefined{
 return s.cards.find(c=>c.controllerPlayerId===actor&&c.ownerPlayerId===actor&&isReinesAscension(s,c)&&
 isActiveAbilitySource(s,c.instanceId,{allowPlayableSkillZonePassive:true}));
}
/** Lifetime receipt count is bound to the exact physical card and real controller. */
export function reinesPlayCount(s:GameState,actor:string):number{
 return (s.abilityRuntime?.events??[]).filter(e=>e.type==='reines_card_play_committed'&&e.playerId===actor).length;
}
export function reinesPermanentPower(s:GameState,c:CardInstance):number{
 if(!isReinesNamedPhysical(s,c))return 0;
 // Growth earned while the skill was granted survives its subsequent departure.
 const r=s.abilityRuntime!;
 return Math.max(0,...r.events.filter(e=>e.type==='reines_growth_committed'&&e.playerId===c.ownerPlayerId).map(e=>e.after??0));
}
export function validReinesHistory(s:GameState):boolean{
 const r=s.abilityRuntime;if(!r)return true;
 // The canonical definitions also identify legitimate generated attacks. They are
 // never native stock or growth participants; their own existing provenance is
 // authoritative, including the original actual-play fact or Amakusa copy pair.
 for(const c of s.cards.filter(c=>REINES_STOCK.some(id=>id===c.definitionId)||c.definitionId===REINES_ASCENSION)){
   if(isReinesNamedPhysical(s,c))continue;
   const copy=r.cardState[c.instanceId]?.temporaryAttack;
   if(copy?.copiedFrom&&validTemporaryAttackState(s))continue;
   if(authenticatedAmakusaCopiedPhysical(s,c))continue;
   return false;
 }
 for(const p of s.players.filter(p=>p.masterCardId===REINES_MASTER)){
   for(const def of REINES_STOCK){
     const cards=s.cards.filter(c=>c.instanceId===p.id+'-'+def);
     if(cards.length!==1||!isReinesStock(s,cards[0]))return false;
   }
 }
 const seen=new Set<string>(),growth:Record<string,number>={},plays:Record<string,number>={},byCard:Record<string,number>={};
 for(const e of r.events){
   if(e.type==='reines_card_play_committed'){
     const c=s.cards.find(c=>c.instanceId===e.cardInstanceId),seq=e.details?.sequence,key=e.cardInstanceId+':'+seq;
     if(!c||!isReinesNamedPhysical(s,c)||!e.playerId||c.ownerPlayerId!==e.playerId||!seq||!/^\d+$/.test(seq)||!Number.isSafeInteger(Number(seq))||Number(seq)<1||Number(seq)>r.sequence||seen.has(key)||
       e.visibility!==e.playerId||e.roundNumber===undefined||e.roundNumber<1||e.roundNumber>s.round.roundNumber)return false;
     if(!['dark','open'].includes(e.details?.playedFace??''))return false;
     seen.add(key);plays[e.playerId]=(plays[e.playerId]??0)+1;byCard[c.instanceId]=(byCard[c.instanceId]??0)+1;
   } else if(e.type==='reines_growth_committed'){
     const c=s.cards.find(c=>c.instanceId===e.sourceCardId);
     if(!c||!isReinesAscension(s,c)||!e.playerId||c.ownerPlayerId!==e.playerId||e.visibility!==e.playerId||
       e.before!==(growth[e.playerId]??0)||typeof e.after!=='number'||e.after!==plays[e.playerId]||e.after<=e.before)return false;
     growth[e.playerId]=e.after;
   }
 }
 return s.cards.filter(c=>isReinesNamedPhysical(s,c)).every(c=>(r.cardPlayCountByInstance?.[c.instanceId]??0)===(byCard[c.instanceId]??0));
}
