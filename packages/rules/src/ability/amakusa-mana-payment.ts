import { debitManaPayment } from '../core/rule-overrides';
import type { GameState } from '../schema/game';
import { getEnabledLocations } from '../core/map-engine';
import { acceptsAmakusaLinkedShape, isCurrentAmakusaVassal } from './amakusa-linked-copy';

export const AMAKUSA_MANA_ABILITY='amakusa.s3.borrow-mana';
export const AMAKUSA_MANA_TARGET='amakusa-borrow-mana-payment';
export const AMAKUSA_MANA_SELF='amakusa-pay-own-mana';
export const AMAKUSA_MANA_CANCEL='amakusa-cancel-payment';
const roundKey='amakusa.lastBorrowRound';
export interface AmakusaManaQuote { leaderId:string; sourceId:string; borrowerId:string }
export class AmakusaManaPrompt extends Error {
  constructor(readonly quote:AmakusaManaQuote,readonly subject:string,readonly cost:number) {super('Choose whether to use Amakusa mana');}
}
export function quoteAmakusaMana(s:GameState,borrowerId:string,reserved:ReadonlyMap<string,number>=new Map()):AmakusaManaQuote|undefined {
  const r=s.abilityRuntime;
  if(!r||r.preventEffects||r.structuredPlayerFlagsByPlayer?.[borrowerId]?.[roundKey]===s.round.roundNumber)return undefined;
  const borrower=s.players.find(p=>p.id===borrowerId&&p.status==='active');
  if(!borrower?.locationId)return undefined;
  const fields=new Set<string>(getEnabledLocations(s.map,s.locationConfig).filter(l=>l.tags.includes('battlefield')).map(l=>l.id));
  if(!fields.has(borrower.locationId))return undefined;
  const leader=s.players.find(p=>p.status==='active'&&p.id!==borrowerId&&p.masterCardId==='master.amakusa'&&p.locationId&&
    fields.has(p.locationId)&&p.locationId!==borrower.locationId&&p.mana-(reserved.get(p.id)??0)>=1&&isCurrentAmakusaVassal(s,p.id,borrowerId));
  if(!leader)return undefined;
  const source=s.cards.find(c=>c.definitionId==='master.amakusa.skill.s3'&&c.ownerPlayerId===leader.id&&c.controllerPlayerId===leader.id&&
    c.zone==='skill'&&r.cardState[c.instanceId]?.faceDown!==true&&r.pack.cards[c.definitionId]?.abilities.some(a=>a.id===AMAKUSA_MANA_ABILITY&&acceptsAmakusaLinkedShape(c.definitionId,a)));
  return source?{leaderId:leader.id,sourceId:source.instanceId,borrowerId}:undefined;
}
/** Called only as part of a successfully validated isolated payment transaction. */
export function commitAmakusaMana(s:GameState,quote:AmakusaManaQuote):void {
  const r=s.abilityRuntime!;
  const c=s.cards.find(c=>c.instanceId===quote.sourceId)!;
  const leader=s.players.find(p=>p.id===quote.leaderId)!;
  if(leader.mana<1||r.structuredPlayerFlagsByPlayer?.[quote.borrowerId]?.[roundKey]===s.round.roundNumber)
    throw new Error('Amakusa payer or round receipt changed');
  if(c.visibility.scope!=='public'){
    c.visibility={scope:'public'};
    r.events.push({type:'source_card_revealed',playerId:quote.leaderId,sourceCardId:c.instanceId,abilityId:AMAKUSA_MANA_ABILITY});
  }
  const before=leader.mana;
  debitManaPayment(s,leader.id,1);
  ((r.structuredPlayerFlagsByPlayer??={})[quote.borrowerId]??={})[roundKey]=s.round.roundNumber;
  r.events.push({type:'amakusa_mana_contributed',playerId:leader.id,controllerId:quote.borrowerId,sourceCardId:c.instanceId,
    abilityId:AMAKUSA_MANA_ABILITY,resource:'mana',before,after:leader.mana,delta:-1});
}
