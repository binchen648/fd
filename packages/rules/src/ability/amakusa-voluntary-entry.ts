import type { GameState } from '../schema/game';
import { getEnabledLocations } from '../core/map-engine';
import { isClimaxRound } from '../core/rule-overrides';
import { acceptsAmakusaLinkedShape, isCurrentAmakusaVassal } from './amakusa-linked-copy';

const root='master.amakusa', entry='amakusa.s3.voluntary-entry';
function seals(p:GameState['players'][number]) {return Number((p as {commandSpells?:number}).commandSpells??3);}
function activePlayers(s:GameState){return s.players.filter(p=>p.status==='active');}

export interface AmakusaVoluntaryEntryQuote {
  sourceId:string;
  playerId:string;
  leaderId:string;
  affordable:boolean;
}
export function quoteAmakusaVoluntaryEntry(s:GameState,moverId:string,to:string,chooserId:string):AmakusaVoluntaryEntryQuote|undefined {
  if(chooserId!==moverId||!s.abilityRuntime||!getEnabledLocations(s.map,s.locationConfig).some(location=>location.id===to&&location.tags.includes('battlefield'))||isClimaxRound(s))return undefined;
  const mover=activePlayers(s).find(p=>p.id===moverId);
  if(!mover||mover.locationId===to)return undefined;
  const owner=activePlayers(s).find(p=>p.id!==moverId&&p.masterCardId===root&&p.locationId===to&&isCurrentAmakusaVassal(s,p.id,moverId));
  if(!owner)return undefined;
  const provider=s.cards.find(c=>c.definitionId===root+'.skill.s3'&&c.ownerPlayerId===owner.id&&c.controllerPlayerId===owner.id&&c.zone==='skill'&&
    s.abilityRuntime!.cardState[c.instanceId]?.faceDown!==true&&s.abilityRuntime!.pack.cards[c.definitionId]?.abilities.some(a=>a.id===entry&&acceptsAmakusaLinkedShape(c.definitionId,a)));
  if(!provider)return undefined;
  return {sourceId:provider.instanceId,playerId:moverId,leaderId:owner.id,affordable:Number.isSafeInteger(seals(mover))&&seals(mover)>=1};
}
export function debitAmakusaVoluntaryEntry(s:GameState,quote:AmakusaVoluntaryEntryQuote):boolean {
  const p=s.players.find(p=>p.id===quote.playerId)!;
  const c=s.cards.find(c=>c.instanceId===quote.sourceId)!;
  const r=s.abilityRuntime!;
  const before=seals(p);
  if(!quote.affordable||before<1||!Number.isSafeInteger(before))throw new Error('Amakusa entry must have an available command seal');
  if(c.visibility.scope!=='public'){
    c.visibility={scope:'public'};
    r.events.push({type:'source_card_revealed',playerId:quote.leaderId,sourceCardId:c.instanceId,abilityId:entry});
  }
  (p as {commandSpells?:number}).commandSpells=before-1;
  r.events.push({type:'amakusa_voluntary_entry_seal_paid',playerId:p.id,controllerId:quote.leaderId,sourceCardId:c.instanceId,abilityId:entry,
    resource:'command_seals',delta:-1,before,after:before-1,details:{round:String(s.round.roundNumber)}});
  return before===1;
}