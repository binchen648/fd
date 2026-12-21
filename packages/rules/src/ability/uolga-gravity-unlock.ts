import type { GameState } from '../schema/game';
import type { PendingDecision } from './types';
import { ALIEN_GOD_MASTER as U, ALIEN_CLIMAX_IDS } from './olga-olive-branch';
import { STARTING_ALIEN_APOSTLES as APOSTLES } from './starting-alien-god';
import { climaxSituations, situationById } from '../core/match-situations';

const ability='uolga.gravity-circle.unlock';
const ascension=U+'.skill.ascension';
const names=['千子村正','拉斯普京','芦屋道满'];
const upgrades=APOSTLES.map(id=>id.replace('.skill.apostle-','.skill.np-'));
export const GRAVITY_CHOICE='uolga_gravity_choice';

function actor(s:GameState,pid:string) {
 const p=s.players.find(q=>q.id===pid&&q.status==='active'&&q.masterCardId===U);
 const source=s.cards.find(c=>c.instanceId==='master-ascension:'+pid+':'+ascension&&c.definitionId===ascension&&
   c.zone==='skill'&&c.ownerPlayerId===pid&&c.controllerPlayerId===pid);
 const granted=source&&s.abilityRuntime?.events.some(e=>e.type==='card_created'&&e.cardInstanceId===source.instanceId&&
   e.sourceCardId===source.generatedBy&&e.playerId===pid&&e.toZone==='skill'&&e.movedCount===1);
 if(!p||!source||!granted||!s.abilityRuntime?.pack.cards[ascension]?.abilities.some(a=>a.id===ability&&a.kind==='passive')||
    s.round.activePhase!=='action'||s.round.roundNumber>8||s.round.roundNumber<1||!s.currentSituationCardId||
    (!situationById.has(s.currentSituationCardId)||situationById.get(s.currentSituationCardId)?.isClimax))return;
 return {p,source,r:s.abilityRuntime};
}
function contestWins(s:GameState,pid:string) {
 return Object.entries(s.abilityRuntime?.trustedBattleResultSnapshots??{}).filter(([id,b])=>{
   const m=/^battle-phase:([1-8])$/.exec(b.battlePhaseResolutionId);
   const prefix=b.battlePhaseResolutionId+':battle:'+b.battlefieldId+':';
   return !!m&&Number(m[1])<=s.round.roundNumber&&id===b.resultId&&id===b.battleId+':result'&&b.battleId.startsWith(prefix)&&
   /^[1-9][0-9]*$/.test(b.battleId.slice(prefix.length))&&s.map.locations.some(x=>x.id===b.battlefieldId)&&
   new Set(b.battleParticipantIds).size>=2&&b.battleParticipantIds.includes(pid)&&b.winners.includes(pid);
 }).length;
}
function available(s:GameState,pid:string){
 const p=s.players.find(p=>p.id===pid)!;
 const owned=s.cards.filter(c=>c.ownerPlayerId===pid&&c.controllerPlayerId===pid&&!c.generatedBy&&c.instanceId===pid+'-'+c.definitionId&&
   ['skill','attack_area','field','hand','deck','discard'].includes(c.zone));
 return {apostles:owned.filter(c=>APOSTLES.includes(c.definitionId)&&upgrades.every(id=>
     !!s.abilityRuntime?.pack.cards[id])),
   servants:owned.filter(c=>{const def=s.abilityRuntime?.pack.cards[c.definitionId];
     return def?.cardType==='servant_skill'&&'ownerId' in def&&def.ownerId===p.servantCardId;})};
}
function create(s:GameState,pid:string,id:string,source:string,enter:(id:string)=>void){
 const r=s.abilityRuntime!,instanceId='gravity:'+pid+':'+id;
 if(!r.pack.cards[id]||s.cards.some(c=>c.instanceId===instanceId)) throw new Error('Invalid Gravity Circle outside-game grant');
 s.cards.push({instanceId,definitionId:id,ownerPlayerId:pid,controllerPlayerId:pid,zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:pid},generatedBy:source});
 r.cardState[instanceId]={active:false,faceDown:false,playedRound:s.round.roundNumber};
 r.events.push({type:'card_created',playerId:pid,sourceCardId:source,abilityId:ability,visibility:pid,cardInstanceId:instanceId,toZone:'skill',movedCount:1});
 r.events.push({type:'visual_card_transition_committed',playerId:pid,visibility:pid,sourceCardId:source,abilityId:ability,
   cardInstanceId:instanceId,fromZone:'outside_game',toZone:'skill',details:{transitionKind:'generate'}});
 enter(instanceId);
}
export function gravityDecision(s:GameState,pid:string,chosen:string[]=[],skills:string[]=[]):PendingDecision|undefined{
 const v=actor(s,pid);if(!v)return;
 const {source,r}=v;const native=s.startingAlienGod?.playerId===pid;
 const {apostles,servants}=available(s,pid);
 const unique=(ids:string[])=>Array.isArray(ids)&&new Set(ids).size===ids.length;
 if(r.abilityUsage['gravity-finished:'+source.instanceId]||!unique(chosen)||!unique(skills)||!chosen.every(id=>apostles.some(c=>c.instanceId===id))||
    !skills.every(id=>servants.some(c=>c.instanceId===id))||chosen.length<skills.length||chosen.length>skills.length+1)return;
 let options:{id:string,label:string}[]=[],step:string;
 if(native){
   const owe=chosen.length!==skills.length;step=owe?'skill':'apostle';
   if(owe)options=servants.filter(c=>!skills.includes(c.instanceId)).map(c=>({id:c.instanceId,label:'移除从者技能：'+r.pack.cards[c.definitionId]!.name}));
   else {
     if(chosen.length<servants.length)options=apostles.filter(c=>!chosen.includes(c.instanceId)).map(c=>({id:c.instanceId,label:'替换使徒：'+names[APOSTLES.indexOf(c.definitionId)]}));
     options.push({id:'finish',label:chosen.length?'确认等量替换':'不替换，保留全部技能'});
   }
 }else{
   if(chosen.length||skills.length)return;
   const used=r.abilityUsage['gravity-expansions:'+source.instanceId]??0;
   if(used>=contestWins(s,pid))return;
   const tail=s.situationDeck?.slice(-3);if(!tail||tail.length!==3||!tail.every((id,i)=>id===climaxSituations[i]?.id||id===ALIEN_CLIMAX_IDS[i]))return;
   step='expand:'+used;
   options=ALIEN_CLIMAX_IDS.flatMap((id,i)=>tail[i]===climaxSituations[i]?.id?[{id,label:'第'+(9+i)+'回合：'+situationById.get(id)!.name}]:[]);
 }
 if(!options.length)return;
 return {id:'gravity:'+source.instanceId+':'+step+':'+chosen.length,controllerId:pid,min:1,max:1,candidates:options.map(x=>x.id),
 target:{id:GRAVITY_CHOICE,type:'choice',count:{min:1,max:1},options},
 context:{controllerId:pid,sourceCardId:source.instanceId,abilityId:ability,variables:{},selections:{apostles:chosen,skills}},remainingEffects:[]};
}
export function startGravity(s:GameState,pid:string,source:string,enter:(id:string)=>void){
 const v=actor(s,pid);if(!v||v.source.instanceId!==source)return;
 if(s.startingAlienGod?.playerId!==pid)for(const id of APOSTLES)create(s,pid,id,source,enter);
 const d=gravityDecision(s,pid);if(d)v.r.pendingDecision=d;
}
export function commitGravity(s:GameState,d:PendingDecision,selected:readonly string[],move:(id:string)=>void,enter:(id:string)=>void):boolean{
 const a=d.context.selections.apostles??[],sk=d.context.selections.skills??[];
 const valid=gravityDecision(s,d.controllerId,a,sk);
 if(!valid||d.id!==valid.id||d.context.sourceCardId!==valid.context.sourceCardId||selected.length!==1||!valid.candidates.includes(selected[0]!))return false;
 const r=s.abilityRuntime!,pid=d.controllerId,id=selected[0]!,source=d.context.sourceCardId;
 delete r.pendingDecision;
 if(s.startingAlienGod?.playerId!==pid){
   const i=ALIEN_CLIMAX_IDS.findIndex(x=>x===id);
   s.situationDeck![s.situationDeck!.length-3+i]=id;
   const key='gravity-expansions:'+source;r.abilityUsage[key]=(r.abilityUsage[key]??0)+1;
   r.events.push({type:'gravity_climax_replaced',playerId:pid,sourceCardId:source,abilityId:ability,details:{situationId:id,round:String(s.round.roundNumber)}});
   const next=gravityDecision(s,pid);if(next)r.pendingDecision=next;
 }else if(id==='finish'){
   r.abilityUsage['gravity-finished:'+source]=1;
   for(let i=0;i<a.length;i++){const base=s.cards.find(c=>c.instanceId===a[i])!.definitionId;
     move(a[i]!);move(sk[i]!);create(s,pid,upgrades[APOSTLES.indexOf(base)]!,source,enter);}
 }else{
   const next=a.length===sk.length?gravityDecision(s,pid,[...a,id],sk):gravityDecision(s,pid,a,[...sk,id]);
   if(!next)return false;r.pendingDecision=next;
 }
 return true;
}
