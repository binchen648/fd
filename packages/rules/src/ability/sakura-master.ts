import { doHasProcessedEvent } from '../do-incremental-capture';
import type { AbilityEvent, AuthoringAbility } from './types';
import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';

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
