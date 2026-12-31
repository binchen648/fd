import { appendProcessedKey, doEventsOfType, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';
import type { AbilityEvent, AuthoringAbility, SafeEvent } from './types';
import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import { isRedSkillCard } from './skill-copy-stance';

export const SAKURA_MASTER = 'master.sakura';
export const SAKURA_BLACK_MUD = SAKURA_MASTER+'.skill.s3';
export const SAKURA_CHALICE = SAKURA_MASTER+'.skill.s4';
export const SAKURA_CORROSION = SAKURA_MASTER+'.skill.ascension';
export const SAKURA_BLACK_MUD_ABILITY = SAKURA_BLACK_MUD+'.prepare';
export const SAKURA_CHALICE_ABILITY = SAKURA_CHALICE+'.active';
export const SAKURA_CORROSION_ABILITY = SAKURA_CORROSION+'.inherit';
export const SAKURA_CHALICE_MARKER = 'sakura_corrupted_chalice';
export const SAKURA_CORROSION_MARKER = 'sakura_corrosion_inherit_servant_skills';
export const SAKURA_BOOK = 'master.shinji.skill.false-attendant-book';

function formalOwnedSakuraSlot(s:GameState,owner:string,definitionId:string) {
  const r=s.abilityRuntime, role=r?.pack.characters?.[SAKURA_MASTER], def=r?.pack.cards[definitionId];
  if(!r||role?.kind!=='master'||!role.cardIds.includes(definitionId)||def?.cardType!=='master_skill'||
     !('ownerId' in def)||def.ownerId!==SAKURA_MASTER||
     !s.players.some(p=>p.id===owner&&p.masterCardId===SAKURA_MASTER&&p.status==='active'))return;
  return s.cards.find(c=>c.definitionId===definitionId&&c.ownerPlayerId===owner&&c.controllerPlayerId===owner&&c.zone==='skill'&&(
    c.instanceId===owner+'-'+definitionId&&!c.generatedBy||
    c.instanceId==='shinji-book-master:'+owner+':'+definitionId&&!!c.generatedBy&&
      s.cards.some(book=>book.instanceId===c.generatedBy&&book.definitionId===SAKURA_BOOK&&book.ownerPlayerId===owner)));
}

function isSakuraActive(s:GameState,c:CardInstance|undefined):c is CardInstance {
  const live=c&&s.abilityRuntime?.cardState[c.instanceId];
  return Boolean(live?.active===true&&live.faceDown!==true&&c?.visibility.scope==='public');
}

export function hasSakuraCorruptedChalice(s:GameState,playerId:string):boolean {
  const source=formalOwnedSakuraSlot(s,playerId,SAKURA_CHALICE);
  return isSakuraActive(s,source)&&!!s.abilityRuntime?.pack.cards[SAKURA_CHALICE]?.abilities.some(a=>
    a.id===SAKURA_CHALICE_ABILITY&&a.effects.length===1&&a.effects[0]?.type===SAKURA_CHALICE_MARKER);
}

export function validSakuraBlackMud(s:GameState,sourceId:string,owner:string,a:AuthoringAbility):boolean {
  const source=formalOwnedSakuraSlot(s,owner,SAKURA_BLACK_MUD);
  return a.id===SAKURA_BLACK_MUD_ABILITY&&source?.instanceId===sourceId&&isSakuraActive(s,source)&&
    !hasSakuraCorruptedChalice(s,owner);
}

export function sakuraRankEndActivations(s:GameState,previousMasterIds:ReadonlyMap<string,string>):CardInstance[] {
  const r=s.abilityRuntime;
  if(!r||s.round.activePhase!=='round_end'||r.preventEffects)return [];
  const active=s.players.filter(p=>p.status==='active');
  return active.flatMap(p=>{
    if(previousMasterIds.get(p.id)!==SAKURA_MASTER||p.masterCardId!==SAKURA_MASTER)return [];
    const mud=formalOwnedSakuraSlot(s,p.id,SAKURA_BLACK_MUD), chalice=formalOwnedSakuraSlot(s,p.id,SAKURA_CHALICE);
    const opponents=active.filter(q=>q.id!==p.id), due:CardInstance[]=[];
    // Ties share first rank; "lowest than all" contrasts with the tied-lowest position.
    if(mud?.instanceId===p.id+'-'+SAKURA_BLACK_MUD&&opponents.length&&opponents.every(q=>q.vp>p.vp))due.push(mud);
    if(chalice&&s.round.roundNumber===8&&opponents.some(q=>q.vp>p.vp))due.push(chalice);
    return due.filter(c=>!isSakuraActive(s,c));
  });
}

export function sakuraAscensionUnlockRoundAllowed(masterId:string,round:number):boolean {
  return masterId!==SAKURA_MASTER||(Number.isSafeInteger(round)&&round>=1&&round<=4);
}


export const SAKURA_CORROSION_CHOICE='sakura-corrosion-inherit';
export const sakuraCorrosionUseKey=(id:string)=>SAKURA_CORROSION_ABILITY+':'+id;

export function sakuraCorrosionCandidates(s:GameState,owner:string,sourceId:string,event:AbilityEvent|undefined) {
  const r=s.abilityRuntime, victim=event?.playerId, round=s.round.roundNumber;
  const host=s.cards.find(c=>c.instanceId===sourceId&&c.instanceId==='master-ascension:'+owner+':'+SAKURA_CORROSION&&
    c.definitionId===SAKURA_CORROSION&&c.ownerPlayerId===owner&&c.controllerPlayerId===owner&&c.zone==='skill');
  if(!r||!host?.generatedBy||r.preventEffects||s.round.activePhase!=='round_end'||!event||victim===owner||!victim||
    event.type!=='on_any_player_defeated_or_eliminated'||event.id!=='any-player-eliminated:'+round+':'+victim||
    !doHasProcessedEvent(r.processedEvents,event.id)||!s.players.some(p=>p.id===victim&&p.status==='eliminated')||
    !s.players.some(p=>p.id===owner&&p.masterCardId===SAKURA_MASTER&&p.status==='active')||
    !hasSakuraCorruptedChalice(s,owner)||r.abilityUsage[sakuraCorrosionUseKey(sourceId)]!==undefined||
    r.cardState[sourceId]?.faceDown===true||!sakuraAscensionUnlockRoundAllowed(SAKURA_MASTER,r.cardState[sourceId]?.playedRound??0)||
    !s.cards.some(c=>c.instanceId===host.generatedBy&&c.ownerPlayerId===owner&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2'))return [];
  return s.cards.filter(c=>c.ownerPlayerId===victim&&c.zone!=='removed_from_game'&&r.pack.cards[c.definitionId]?.cardType==='servant_skill');
}

/** Private ownership evidence for an actual committed corrosion selection. Older count-only
 * saves remain valid without this optional proof, but cannot establish an unknown former owner. */
const CORROSION_TRANSFER='sakura_corrosion_card_inherited';
const CORROSION_TRANSFER_KEY='sakura-corrosion-transfer:';
function transferKey(e:SafeEvent):string {
  return CORROSION_TRANSFER_KEY+JSON.stringify([e.playerId,e.sourceCardId,e.roundNumber,e.triggerEventId,e.cardInstanceId,e.fromZone,e.toZone,e.details?.previousOwner,e.details?.definitionId]);
}
export function recordSakuraCorrosionTransfer(s:GameState,source:CardInstance,card:CardInstance,previousOwner:string,fromZone:string,eventId:string):void {
  const r=s.abilityRuntime!,owner=source.ownerPlayerId;
  const e:SafeEvent={type:CORROSION_TRANSFER,playerId:owner,visibility:owner,sourceCardId:source.instanceId,
    abilityId:SAKURA_CORROSION_ABILITY,roundNumber:s.round.roundNumber,triggerEventId:eventId,cardInstanceId:card.instanceId,
    fromZone,toZone:'skill',details:{previousOwner,definitionId:card.definitionId}};
  r.events.push(e);appendProcessedKey(r.processedEvents,transferKey(e));
}
function exactTransferKeys(row:object,keys:string[]):boolean {
  return Object.keys(row).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(row,k));
}
function authenticatedCorrosionTransfers(s:GameState):SafeEvent[]|undefined {
  const r=s.abilityRuntime;if(!r)return;
  const rows=doEventsOfType(r.events,CORROSION_TRANSFER).filter(e=>e.type===CORROSION_TRANSFER),keys=processedKeysWithPrefix(r.processedEvents,CORROSION_TRANSFER_KEY);
  if(rows.length!==keys.length||new Set(keys).size!==keys.length||new Set(rows.map(transferKey)).size!==rows.length||rows.some(e=>!keys.includes(transferKey(e))))return;
  const groups=new Map<string,SafeEvent[]>(),chains=new Map<string,SafeEvent[]>();
  for(const e of rows){
    const owner=e.playerId,prior=e.details?.previousOwner,id=e.cardInstanceId,round=e.roundNumber;
    const card=s.cards.find(c=>c.instanceId===id),host=s.cards.find(c=>c.instanceId===e.sourceCardId);
    const def=card?r.pack.cards[card.definitionId]:undefined;
    const role=s.players.find(p=>p.id===owner),victim=s.players.find(p=>p.id===prior);
    const grants=doEventsOfType(r.events,'card_created').filter(g=>g.type==='card_created'&&g.cardInstanceId===e.sourceCardId);
    const grant=grants[0];
    if(!exactTransferKeys(e,['type','playerId','visibility','sourceCardId','abilityId','roundNumber','triggerEventId','cardInstanceId','fromZone','toZone','details'])||
      !e.details||!exactTransferKeys(e.details,['previousOwner','definitionId'])||!owner||!prior||owner===prior||e.visibility!==owner||
      role?.masterCardId!==SAKURA_MASTER||victim?.status!=='eliminated'||e.abilityId!==SAKURA_CORROSION_ABILITY||
      !Number.isSafeInteger(round)||round!<1||round!>s.round.roundNumber||e.triggerEventId!=='any-player-eliminated:'+round+':'+prior||
      !doHasProcessedEvent(r.processedEvents,e.triggerEventId)||!host||host.instanceId!=='master-ascension:'+owner+':'+SAKURA_CORROSION||
      host.definitionId!==SAKURA_CORROSION||host.ownerPlayerId!==owner||host.controllerPlayerId!==owner||
      !host.generatedBy||!s.cards.some(c=>c.instanceId===host.generatedBy&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')||
      grants.length!==1||grant!.playerId!==owner||grant!.sourceCardId!==host.generatedBy||grant!.abilityId!=='sc-shakespeare-2.role-reversal'||
      grant!.toZone!=='skill'||grant!.movedCount!==1||r.events.indexOf(grant!)>=r.events.indexOf(e)||
      r.abilityUsage[sakuraCorrosionUseKey(host.instanceId)]!==round||!card||card.definitionId!==e.details.definitionId||
      !isRedSkillCard(def)||!('ownerId' in def)||typeof def.ownerId!=='string'||r.pack.characters?.[def.ownerId]?.kind!=='servant'||!['skill','attack_area','field','hand','deck','discard','looked_cards'].includes(e.fromZone??'')||e.toZone!=='skill')return;
    const group=groups.get(host.instanceId)??[];group.push(e);groups.set(host.instanceId,group);
    const chain=chains.get(card.instanceId)??[];chain.push(e);chains.set(card.instanceId,chain);
  }
  for(const [host,group] of groups){
    const first=group[0]!,summaries=doEventsOfType(r.events,'sakura_corrosion_committed').filter(e=>e.type==='sakura_corrosion_committed'&&e.sourceCardId===host);
    const summary=summaries[0];
    if(summaries.length!==1||summary!.abilityId!==SAKURA_CORROSION_ABILITY||summary!.playerId!==first.playerId||summary!.movedCount!==group.length||
      new Set(group.map(e=>e.cardInstanceId)).size!==group.length||group.some(e=>e.playerId!==first.playerId||e.roundNumber!==first.roundNumber||
        e.triggerEventId!==first.triggerEventId||r.events.indexOf(e)>=r.events.indexOf(summary!)))return;
  }
  for(const [id,chain] of chains){
    for(let i=1;i<chain.length;i++)if(chain[i]!.details?.previousOwner!==chain[i-1]!.playerId||chain[i]!.roundNumber!<chain[i-1]!.roundNumber!)return;
    if(s.cards.find(c=>c.instanceId===id)?.ownerPlayerId!==chain[chain.length-1]!.playerId)return;
  }
  return rows;
}
export function validSakuraCorrosionTransfersForRestore(s:GameState):boolean {
  return authenticatedCorrosionTransfers(s)!==undefined;
}
/** Historical source identity only; never a current eligibility or use gate. */
export function hasHistoricalSakuraOwnershipTransfer(s:GameState,card:CardInstance,previousOwner:string,afterIndex:number):boolean {
  const r=s.abilityRuntime;if(!r||card.ownerPlayerId===previousOwner)return false;
  const rows=authenticatedCorrosionTransfers(s);if(!rows)return false;
  const chain=rows.filter(e=>e.cardInstanceId===card.instanceId&&r.events.indexOf(e)>afterIndex);
  return chain.length>0&&chain[0]!.details?.previousOwner===previousOwner&&chain[chain.length-1]!.playerId===card.ownerPlayerId;
}
/** The exact historically inherited entity must have arrived before the actual use. */
export function hasSakuraOwnershipAtIndex(s:GameState,card:CardInstance,birthOwner:string,actor:string,beforeIndex:number):boolean {
  const r=s.abilityRuntime,rows=authenticatedCorrosionTransfers(s);if(!r||!rows)return false;
  const chain=rows.filter(e=>e.cardInstanceId===card.instanceId&&r.events.indexOf(e)<beforeIndex);
  return chain.length>0&&chain[0]!.details?.previousOwner===birthOwner&&chain[chain.length-1]!.playerId===actor;
}