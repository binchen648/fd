import type { GameState } from '../schema/game';
import { eventAffectsPlayer } from './alien-blank-earth';
import type { AbilityEvent,AuthoringAbility,RuleNode,SafeEvent } from './types';
import type { LocationId } from '../schema/location';
import { getEnabledLocations } from '../core/map-engine';
import { isLostbeltEventId, validLostbeltEventPile } from '../core/alien-lostbelt-event-pile';

// Public face text from master.peperoncino.skill.s4 in the authoring archive.
// Keep the print (including X) separate from the event's current reward/effect.
export const cycleDefinitions = {
 lotus:{copies:2,vp:1,printedText:"若此事件牌未因扩张出场，抽取另一张事件牌放置于此战场。本回合从手牌打出的力量攻击于此战场获得威力+X（效果打出的无效）。"},
 hunting:{copies:2,vp:1,printedText:"若此事件牌未因扩张出场，抽取另一张事件牌放置于此战场。本回合从手牌打出的迅捷攻击于此战场获得威力+X（效果打出的无效）。"},
 survey:{copies:2,vp:1,printedText:"若此事件牌未因扩张出场，抽取另一张事件牌放置于此战场。本回合从手牌打出的魔术攻击于此战场获得威力+X（效果打出的无效）。"},
 rock:{copies:1,vp:0,printedText:"当此牌因扩张出场时，改为将此牌与你所在地点的一张事件牌一起移除游戏。在任何【时代】更改前，你可以令因【神之空岩】被移除的事件牌战果翻倍并替换【时代轮回】中的一张事件牌。"},
 town:{copies:1,vp:'X',printedText:"若佩佩隆奇诺部署于此，其获得地利+X。他不能从此地点离开。"},
 plain:{copies:1,vp:'X',printedText:"若佩佩隆奇诺赢得另一处战场的胜利或回合结束时位于侦查，此牌进入弃牌堆，而不会被移除游戏。"},
 milk:{copies:1,vp:2,printedText:"行动阶段结束时，此战场所有未使用宝具的玩家【败北】。"},
} as const;
export type IndiaKind=keyof typeof cycleDefinitions;
type RockEvent={eventCardId:string;printedVp:number;round:number;ruleInstanceId?:string};
type CycleCard={instanceId:string;kind:IndiaKind;zone:'reserve'|'cycle'|'field'|'discard'|'removed';round?:number;locationId?:string;replacement?:RockEvent;releasedByNitocrisBurial?:{physicalId:string;round:number}};
export interface EraCycleState {controllerId:string;age:number;size:number;cards:CycleCard[];entryRound?:number;rockReserve?:RockEvent}
export const indiaNames:Record<IndiaKind,string>={lotus:'\u83b2\u6c60',hunting:'\u730e\u573a',survey:'\u5b9e\u5730\u8003\u5bdf',rock:'\u795e\u4e4b\u7a7a\u5ca9',town:'\u8870\u8d25\u7684\u57ce\u9547',plain:'\u51cb\u96f6\u7684\u5e73\u539f',milk:'\u4e73\u6d77'};
const pools:readonly IndiaKind[][]=[['lotus','hunting','survey','rock'],['lotus','hunting','survey'],['plain','town'],['milk'],[]];
export function initializeEraCycle(controllerId:string):EraCycleState {
 return {controllerId,age:0,size:0,cards:(Object.keys(cycleDefinitions) as IndiaKind[]).flatMap(kind=>Array.from({length:cycleDefinitions[kind].copies},(_,i)=>
   ({instanceId:'india:'+controllerId+':'+kind+':'+(i+1),kind,zone:'reserve' as const})))};
}
export function indiaAgeForRound(round:number){
 if(!Number.isInteger(round)||round<1||round>11) throw new RangeError('No Indian age for this round');
 return round<=4?1:round<=7?2:round<=9?3:round===10?4:5;
}
export function prepareEraCycle(st:EraCycleState,round:number){
 const age=indiaAgeForRound(round);
 if(age<=st.age)return false;
 st.age=age;for(const kind of pools[age-1]!) {const card=st.cards.find(c=>c.kind===kind&&c.zone==='reserve');if(card)card.zone='cycle';}
 return true;
}
export const INDIA_REMOVAL_ABILITY='peperoncino.era.unexpanded';
export const INDIA_VOID_ABILITY='peperoncino.nirvana.void';
export const INDIA_FORCE_ABILITY='peperoncino.nirvana.force-expansion';
export const INDIA_REMOVAL_EFFECT='select_india_cycle_removal';
export const INDIA_FORCE_EFFECT='increase_india_lostbelt_size';
export const INDIA_IMMUNITY_ABILITY='peperoncino.nirvana.india-immunity';
export const INDIA_JUDGMENT_ABILITY='peperoncino.era.judgment';
export function indiaJudgmentPower(s:GameState,playerId:string):number {
 const st=currentIndiaCycle(s);
 if(s.round.roundNumber!==11||st?.age!==5||st.controllerId!==playerId)return 0;
 return st.size<2?-10:st.size>=5?5:0;
}
export const INDIA_MILK_ABILITY='peperoncino.india.milk';
const indiaAttributes:Partial<Record<IndiaKind,string>>={lotus:'\u529b\u91cf',hunting:'\u8fc5\u6377',survey:'\u9b54\u672f'};
export function indiaAttribute(kind:IndiaKind):string|undefined{return indiaAttributes[kind];}
export function indiaOpponentImmune(s:GameState,playerId:string):boolean{
 const owner=currentIndiaCycle(s)?.controllerId;
 if(!owner||owner===playerId||!s.players.some(p=>p.id===owner&&p.status==='active'))return false;
 const cards=s.abilityRuntime?.pack.cards;
 return s.cards.some(c=>c.definitionId==='master.peperoncino.skill.ascension'&&c.ownerPlayerId===owner&&c.controllerPlayerId===owner&&
   c.zone==='skill'&&c.visibility.scope==='public'&&cards?.[c.definitionId]?.abilities.some(a=>a.id===INDIA_IMMUNITY_ABILITY&&
   a.kind==='passive'&&a.effects[0]?.type==='india_event_opponent_immunity'));
}
function activeIndiaTowns(s:GameState,playerId:string|undefined,loc:string){
 if(!playerId||currentIndiaCycle(s)?.controllerId!==playerId)return [];
 return s.eventPlacements.filter(p=>p.locationId===loc&&p.visibility.scope==='public'&&
   indiaEventDefinition(p.eventCardId)?.kind==='town'&&eventAffectsPlayer(s,p,playerId));
}
export function indiaTownLocked(s:GameState,playerId:string|undefined,loc:string):boolean{
 return activeIndiaTowns(s,playerId,loc).length>0;
}
export function indiaTownTerrain(s:GameState,playerId:string,loc:string):number{
 const st=currentIndiaCycle(s);
 if(!st||!s.abilityRuntime?.deploymentHistoryThisRound?.byPlayer[playerId]?.includes(loc))return 0;
 return activeIndiaTowns(s,playerId,loc).reduce((sum,p)=>sum+(p.victoryPoints??currentEraValue(st)??0),0);
}
export function currentEraValue(st:EraCycleState){return st.age===5?st.size:st.age>=1&&st.age<=4?5-st.age:undefined;}
export function qualifiesForExpansion(s:GameState,st:EraCycleState,e:AbilityEvent){
 const p=s.players.find(p=>p.id===st.controllerId && p.status==='active');
 return !!p && e.playerId===p.id && !!e.locationId && p.locationId===e.locationId && e.locationChanged===true &&
   (e.type==='after_controller_enters_location'||e.type==='after_player_deployed_to_location') &&
   getEnabledLocations(s.map,s.locationConfig).some(l=>l.id===p.locationId&&l.tags.includes('battlefield')) && st.entryRound!==s.round.roundNumber;
}
/** Called only after the authoritative source and real entry have been validated. A miss cannot reroll. */
export function takeExpansion(st:EraCycleState,round:number,locationId:string,pick:(ids:string[])=>string|undefined){
 if(st.entryRound===round)return undefined;
 const eligible=st.cards.filter(c=>c.zone==='cycle');const id=eligible.length?pick(eligible.map(c=>c.instanceId)):undefined;
 const card=eligible.find(c=>c.instanceId===id);
 if(eligible.length && !card)throw new Error('Invalid RNG selection');
 st.entryRound=round;
 if(!card)return undefined;
 card.zone=card.kind==='rock'&&!card.replacement?'removed':'field';card.round=round;card.locationId=locationId;
 return card;
}

export const publicIndiaId=(c:{instanceId:string;replacement?:RockEvent})=>c.replacement?.eventCardId??'event.india.'+c.instanceId.split(':').slice(-2).join('.');
export const printedIndiaSlotId=(c:{instanceId:string})=>'event.india.'+c.instanceId.split(':').slice(-2).join('.');
export function indiaEventDefinition(eventCardId:string) {
 const m=/^event\.india\.([a-z]+)\.([1-2])$/.exec(eventCardId);
 if(!m||!Object.prototype.hasOwnProperty.call(cycleDefinitions,m[1]!))return;
 const kind=m[1] as IndiaKind,copy=Number(m[2]),def=cycleDefinitions[kind];
 return copy<=def.copies ? {kind,id:eventCardId,name:indiaNames[kind],printedText:def.printedText,...(typeof def.vp==='number'?{printedReward:def.vp}: {})}:undefined;
}
export function indiaEventCatalogue(){
 return initializeEraCycle('catalogue').cards.map(c=>indiaEventDefinition(publicIndiaId(c))!);
}
export function currentIndiaCycle(s:GameState):EraCycleState|undefined {
 return (s as GameState&{modeState?:{indiaEraCycle?:EraCycleState}}).modeState?.indiaEraCycle;
}
export function liveIndiaPlacement(s:GameState,eventCardId:string,_locationId:LocationId){
 const st=currentIndiaCycle(s),def=indiaEventDefinition(eventCardId);
 if(!st||!def)return;
 const card=st.cards.find(c=>publicIndiaId(c)===eventCardId&&((c.zone==='field'&&c.round===s.round.roundNumber&&c.locationId===_locationId)||
  (c.zone==='discard'&&s.eventPlacements.some(p=>p.eventCardId===eventCardId&&p.locationId===_locationId&&p.visibility.scope==='public'))));
 return card&&{...def,card,cycle:st};
}
/** The round-end producer passes the authoritative already-scored winner sets and the real pending discard list. */
export function classifyIndiaRoundCleanup<T extends {eventCardId:string;locationId:string;victoryPoints?:number;ruleInstanceId?:string}>(
  st:EraCycleState, round:number, recon:boolean, placements:readonly T[],
  battles:readonly {battlefieldId:string;winnerPlayerIds:readonly string[]}[]){
 const removePlacements=new Set<T>(), discardPlacements=new Set<T>();
 const removed=new Set<string>(), actualDiscard=new Set<string>();
 for(const c of st.cards){
  if(c.zone!=='field'||c.round!==round)continue;
  // Expansion appends its physical placement. Another card with the same ordinary print is not this slot.
  const e=c.replacement?.ruleInstanceId
    ? placements.find(e=>e.eventCardId===c.replacement!.eventCardId&&e.ruleInstanceId===c.replacement!.ruleInstanceId)
    : [...placements].reverse().find(e=>e.eventCardId===publicIndiaId(c)&&e.locationId===c.locationId&&
        (!c.replacement||e.victoryPoints===2*c.replacement.printedVp));
  if(!e)continue;
  const wonHere=battles.some(b=>b.battlefieldId===e.locationId&&b.winnerPlayerIds.includes(st.controllerId));
  const plainException=c.kind==='plain'&&!c.replacement&&(recon||battles.some(b=>b.battlefieldId!==e.locationId&&b.winnerPlayerIds.includes(st.controllerId)));
  if(wonHere||plainException){discardPlacements.add(e);actualDiscard.add(c.instanceId);}
  else{removePlacements.add(e);removed.add(c.instanceId);}
 }
 return {removePlacements,discardPlacements,removed,actualDiscard};
}
/** Call only after the authoritative transfers commit. */
export function commitIndiaRoundCleanup(st:EraCycleState,round:number,removed:ReadonlySet<string>,actualDiscard:ReadonlySet<string>){
 for(const c of st.cards){if(c.zone!=='field'||c.round!==round)continue;
  if(removed.has(c.instanceId)){c.zone='removed';delete c.locationId;}
  else if(actualDiscard.has(c.instanceId)){c.zone='discard';delete c.locationId;st.size++;}
 }
}
function obj(v:unknown):Record<string,unknown>|undefined{return !v||typeof v!=='object'||Array.isArray(v)?undefined:v as Record<string,unknown>;}
/** Validate identities and physical uniqueness before extending the ordinary event-id allowlist for this match. */
export function optedIndiaRestoreIds(value:unknown):string[]|undefined{
 const state=obj(value),ms=obj(state?.modeState),raw=obj(ms?.indiaEraCycle);
 if(!raw)return ms?.indiaEraCycle===undefined?[]:undefined;
 if(!state||!raw.controllerId||typeof raw.controllerId!=='string'||!Array.isArray(raw.cards)||!Number.isSafeInteger(raw.size)||Number(raw.size)<0||
   !Number.isInteger(raw.age)||Number(raw.age)<1||Number(raw.age)>5||!Array.isArray(state.players)||!Array.isArray(state.cards))return;
 const owner=raw.controllerId,players=state.players,nativeCards=state.cards;
 if(state.players.filter(p=>obj(p)?.id===owner&&obj(p)?.masterCardId==='master.peperoncino').length!==1||
    state.cards.filter(c=>obj(c)?.ownerPlayerId===owner&&obj(c)?.definitionId==='master.peperoncino.skill.s1').length!==1)return;
 const expected=initializeEraCycle(owner).cards,ids=new Set<string>(),physical=new Set<string>();
 const runtime=obj(state.abilityRuntime), eventCatalog=obj(obj(runtime?.pack)?.eventCatalog);
 const validRockEvent=(value:unknown)=>{const ev=obj(value);
  return !!ev&&typeof ev.eventCardId==='string'&&!!obj(eventCatalog?.[ev.eventCardId])&&
    (isLostbeltEventId(ev.eventCardId)
      ? Object.keys(ev).length===4&&typeof ev.ruleInstanceId==='string'&&!!ev.ruleInstanceId&&Number.isSafeInteger(2*Number(ev.printedVp))
      : Object.keys(ev).length===3&&ev.ruleInstanceId===undefined)&&
    !indiaEventDefinition(ev.eventCardId)&&Number.isSafeInteger(ev.printedVp)&&Number(ev.printedVp)>=0&&
    Number.isSafeInteger(ev.round)&&Number(ev.round)>=1&&Number(ev.round)<=Number(obj(state.round)?.roundNumber);};
 if(raw.rockReserve!==undefined&&!validRockEvent(raw.rockReserve))return;
 const fields=Array.isArray(state.eventPlacements)?state.eventPlacements:[],discard=Array.isArray(state.eventDiscardPile)?state.eventDiscardPile:[],deck=Array.isArray(state.eventDeck)?state.eventDeck:[];
 // A dedicated card is either held by the Rock, genuinely placed, or retired.
 // Legacy ordinary replacements retain their original definition-only contract.
 function validDedicatedRock(value:unknown,zone:unknown,cardRound?:unknown,release?:unknown):boolean{
  const ev=obj(value);if(!ev||typeof ev.eventCardId!=='string'||!isLostbeltEventId(ev.eventCardId))return true;
  const pile=state!.lostbeltEventPile;
  if(!validLostbeltEventPile(pile)||!pile.drawn.includes(ev.eventCardId))return false;
  const matches=(x:unknown)=>obj(x)?.eventCardId===ev.eventCardId||obj(x)?.ruleInstanceId===ev.ruleInstanceId;
  const exact=(x:unknown)=>obj(x)?.eventCardId===ev.eventCardId&&obj(x)?.ruleInstanceId===ev.ruleInstanceId;
  const placed=fields.filter(matches),removed=(pile.removed??[]).filter(matches),retired=(pile.discarded??[]).filter(matches);
  if(discard.some(matches)||deck.includes(ev.eventCardId)||
     (Array.isArray(state!.eventOutsideGame)&&state!.eventOutsideGame.includes(ev.eventCardId)))return false;
  const burialRows=Array.isArray(ms?.nitocrisBuriedEvents)?ms.nitocrisBuriedEvents:[];
  const held=burialRows.filter(row=>matches(obj(row)?.placement));
  if(release!==undefined){
   // The old India slot is now terminal only for India. Actual possession
   // belongs to the existing Egyptian burial/restore/ordinary dedicated lifecycle.
   const mark=obj(release),currentRound=Number(obj(state!.round)?.roundNumber);
   if(zone!=='removed'||ev.printedVp!==0||!mark||Object.keys(mark).length!==2||typeof mark.physicalId!=='string'||!mark.physicalId||
      !Number.isSafeInteger(mark.round)||mark.round!==cardRound||Number(mark.round)>currentRound)return false;
   if(!Array.isArray(runtime?.events))return false;
   // Restore has reattached the full authenticated event archive. Read its
   // append order; a reported round is a validation field, never a sort key.
   const events=runtime.events as SafeEvent[];
   const history=events.filter(e=>(e.type==='nitocris_event_buried'||e.type==='nitocris_buried_event_restored')&&
     (e.details?.ruleInstanceId===ev.ruleInstanceId||e.details?.physicalId===mark.physicalId||
      (e.details?.eventCardId===ev.eventCardId&&Number(e.details?.round)>=Number(mark.round))));
   let current:SafeEvent|undefined,previousRound=0;
   const seenBurials=new Set<string>();
   for(const [index,e] of history.entries()){
    const isBurial=e.type==='nitocris_event_buried',round=Number(e.details?.round),actor=e.playerId;
    const def='servant.nitocris.skill.sc-nitocris-'+(isBurial?'1':'2');
    const ability=isBurial?'sc-nitocris-1.egyptian-magic':'sc-nitocris-2.return-buried-events';
    if(!actor||e.abilityId!==ability||e.sourceCardId!==actor+'-'+def||
       !players.some(p=>obj(p)?.id===actor)||
       !nativeCards.some(c=>obj(c)?.instanceId===e.sourceCardId&&obj(c)?.definitionId===def&&obj(c)?.generatedBy===undefined)||
       !Number.isSafeInteger(round)||round<=previousRound||round>currentRound||
       e.details?.eventCardId!==ev.eventCardId||e.details?.ruleInstanceId!==ev.ruleInstanceId||
       e.details?.printedVp!=='0'||!e.details?.physicalId)return false;
    if(isBurial){
      if(current||seenBurials.has(e.details.physicalId)||(index===0&&(e.details.physicalId!==mark.physicalId||round!==mark.round)))return false;
      seenBurials.add(e.details.physicalId);current=e;
    }else{
      if(!current||e.details.physicalId!==current.details?.physicalId||actor!==current.playerId)return false;
      current=undefined;
    }
    previousRound=round;
   }
   if(!history.length)return false;
   if(current){
    const row=obj(held[0]),placement=obj(row?.placement);
    return !!row&&!placed.length&&!removed.length&&!retired.length&&held.length===1&&exact(placement)&&
      row?.physicalId===current.details?.physicalId&&row.controllerId===current.playerId&&row.sourceId===current.sourceCardId&&
      row.round===Number(current.details?.round)&&row.printedVp===0&&placement?.victoryPoints===0&&obj(placement.visibility)?.scope==='public';
   }
   // After a real S2 return, ordinary dedicated cleanup may keep only drawn;
   // it must never reattach that card to the historical Indian slot.
   const owners=placed.length+removed.length+retired.length;
   return !held.length&&owners<=1&&
     [...placed,...removed,...retired].every(exact)&&(!placed.length||obj(placed[0])?.victoryPoints===0)&&
     (owners===1||currentRound>previousRound||obj(state!.round)?.activePhase==='round_end');
  }
  if(held.length)return false;
  if(zone==='field')return placed.length===1&&exact(placed[0])&&!removed.length&&!retired.length&&
    obj(placed[0])?.victoryPoints===2*Number(ev.printedVp)&&cardRound===obj(state!.round)?.roundNumber;
  if(zone==='discard')return !placed.length&&!removed.length&&retired.length===1&&exact(retired[0]);
  if(zone==='removed')return !placed.length&&!retired.length&&removed.length===1&&exact(removed[0]);
  return !placed.length&&!removed.length&&!retired.length;
 }
 if(raw.rockReserve!==undefined&&!validDedicatedRock(raw.rockReserve,'held'))return;
 if(raw.cards.length!==expected.length||raw.cards.filter(c=>obj(c)?.replacement!==undefined).length>1||
    raw.rockReserve!==undefined&&raw.cards.some(c=>obj(c)?.replacement!==undefined))return;
 for(const value of raw.cards){const c=obj(value);
  if(!c || typeof c.instanceId!=='string' || physical.has(c.instanceId) || !expected.some(t=>t.instanceId===c.instanceId&&t.kind===c.kind) ||
    !['reserve','cycle','field','discard','removed'].includes(String(c.zone)))return;
  physical.add(c.instanceId);
  if(c.releasedByNitocrisBurial!==undefined&&(typeof obj(c.replacement)?.ruleInstanceId!=='string'||c.zone!=='removed'||c.locationId!==undefined))return;
  if(c.replacement!==undefined&&(!validRockEvent(c.replacement)||['reserve'].includes(String(c.zone))||c.kind==='rock'))return;
  if(c.replacement!==undefined){
   if(!validDedicatedRock(c.replacement,c.zone,c.round,c.releasedByNitocrisBurial))return;
   if(typeof obj(c.replacement)?.ruleInstanceId==='string')continue;
   // Ordinary event IDs identify definitions, not physical cards; the same printed event may also be in the ordinary deck.
   if(c.zone==='field'&&(!fields.some(x=>obj(x)?.eventCardId===obj(c.replacement)?.eventCardId&&
       obj(x)?.locationId===c.locationId&&obj(x)?.victoryPoints===2*Number(obj(c.replacement)?.printedVp))||
       c.round!==obj(state.round)?.roundNumber))return;
   continue;
  }
  const id=printedIndiaSlotId({instanceId:c.instanceId}), f=fields.filter(x=>obj(x)?.eventCardId===id), d=discard.filter(x=>obj(x)?.eventCardId===id), k=deck.filter(x=>x===id);
  if(f.length+d.length+k.length>1)return;
  if(c.zone==='field' && (f.length!==1||obj(f[0])?.locationId!==c.locationId || !Number.isSafeInteger(c.round) || Number(c.round)<1 || Number(c.round)!==obj(state.round)?.roundNumber))return;
  if(c.zone==='discard' && d.length+k.length+f.length!==1)return;
  if(['reserve','cycle','removed'].includes(String(c.zone)) && f.length+d.length+k.length)return;
  if((c.zone==='field'||c.zone==='discard')&&indiaEventDefinition(id))ids.add(id);
 }
 return [...ids];
}

export function isIndiaEventMarker(a:AuthoringAbility|RuleNode,id:string):boolean {
 const rows=(s:unknown)=>Array.isArray(s)?s:[];
 const [e]=rows(a.effects), act=obj(a.activation)??{}, exe=obj(a.execution);
 if(exe?.mode!=='automatic'||rows(exe.allowedOperations).length||rows(a.effects).length!==1||
    !e||Object.keys(e).length!==1||[a.targets,a.cost,a.conditions,a.creates,a.ruleModifiers].some(s=>rows(s).length))return false;
 return id==='master.peperoncino.skill.ascension'&&a.id===INDIA_IMMUNITY_ABILITY&&a.kind==='passive'&&
   Object.keys(act).length===0&&e.type==='india_event_opponent_immunity'||
   id==='master.peperoncino.skill.s3'&&a.id===INDIA_JUDGMENT_ABILITY&&a.kind==='passive'&&
   Object.keys(act).length===0&&e.type==='india_judgment_age'||
   id==='master.peperoncino.skill.s4'&&a.id===INDIA_MILK_ABILITY&&a.kind==='passive'&&
   Object.keys(act).length===0&&e.type==='india_milk_no_np_defeat';
}
