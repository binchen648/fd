import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import type { AbilityEvent, RuleNode, SafeEvent } from './types';
import { doEventsOfType, doSomeEventOfType, doHasProcessedEvent } from '../do-incremental-capture';
import { isActiveCardSource } from '../core/card-source-state';
import { isRedSkillCard } from './skill-copy-stance';
import { isAcceptedMasterAscensionUnlockAbility } from './master-ascension-unlock-capability';
import { hasCurrentRoundAttackEntry, committedFaceUpAttackPlayIndex } from './attack-entry-facts';
import { dissolvedTemporarySource, validTemporaryAttackState, hasTemporaryCopyTarget } from './temporary-attacks';
import { WIND_ABILITY, WHEEL_CARD, windUsesKey } from './musashi-wheels';

import { JUDGMENT_CARD, JUDGMENT_DECLARE, JUDGMENT_SETTLE, isJudgmentCardContract } from './leonardo-judgment-contract';
export { JUDGMENT_CARD, JUDGMENT_DECLARE, JUDGMENT_SETTLE, isJudgmentAbility } from './leonardo-judgment-contract';
const DECLARED='leonardo_final_judgment_declared', SETTLED='leonardo_final_judgment_settled';
const record=(v:unknown):RuleNode|undefined=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as RuleNode:undefined;
export function hasJudgmentComparison(runtime:GameState['abilityRuntime']):boolean{
  const d=runtime?.pack.cards[JUDGMENT_CARD];
  return !!d&&isRedSkillCard(d)&&isJudgmentCardContract(d);
}
type SourceProof={nativeId:string;ownerId:string;providerId:string;playIndex:number;copyProvider?:string};
function nativeProof(s:GameState,nativeId:string,index?:number):SourceProof|undefined{
  const r=s.abilityRuntime,root=s.cards.find(c=>c.instanceId===nativeId);
  if(!r||!root||root.definitionId!==JUDGMENT_CARD||root.instanceId!=='master-ascension:'+root.ownerPlayerId+':'+JUDGMENT_CARD||
      !root.generatedBy||!s.players.some(p=>p.id===root.ownerPlayerId&&p.masterCardId==='master.leonardo')||!hasJudgmentComparison(r))return;
  const provider=s.cards.find(c=>c.instanceId===root.generatedBy&&c.ownerPlayerId===root.ownerPlayerId);
  if(!provider||!doSomeEventOfType(r.events,'card_created',e=>e.type==='card_created'&&e.cardInstanceId===nativeId&&e.sourceCardId===provider.instanceId&&e.playerId===root.ownerPlayerId&&
      e.toZone==='skill'&&e.movedCount===1&&r.pack.cards[provider.definitionId]?.abilities.some(a=>a.id===e.abilityId&&isAcceptedMasterAscensionUnlockAbility(a))))return;
  const matches=s.players.flatMap(p=>{
    const i=committedFaceUpAttackPlayIndex(s,root,p.id,index);
    return i===undefined?[]:[i];
  });
  const found=matches.length?Math.max(...matches):undefined;if(found===undefined)return;
  return {nativeId,ownerId:root.ownerPlayerId,providerId:provider.instanceId,playIndex:found};
}
/** The fresh gate requires real physical entry plus the canonical native grant.
 * Current owner/controller may differ if an accepted transfer recorded an entry.
 * Wind copies use the existing exact temporary-attack authority, not a face clone. */
export function currentJudgmentSource(s:GameState,source:CardInstance|undefined,actor:string):SourceProof|undefined{
  const r=s.abilityRuntime;
  if(!r||!source||source.definitionId!==JUDGMENT_CARD||source.zone!=='attack_area'||source.controllerPlayerId!==actor||
      !isActiveCardSource(s,source.instanceId)||!s.players.some(p=>p.id===actor&&p.status==='active')||!hasCurrentRoundAttackEntry(s,source,true))return;
  const copy=r.cardState[source.instanceId]?.temporaryAttack;
  if(!copy)return nativeProof(s,source.instanceId);
  if(copy.version!==3||copy.abilityId!==WIND_ABILITY||copy.sourceDefinitionId!==WHEEL_CARD||copy.creatorPlayerId!==actor||
      copy.createdRound!==s.round.roundNumber||source.generatedBy!==copy.sourceCardId||source.ownerPlayerId!==actor||!copy.copiedFrom||
      !Number.isSafeInteger(copy.copiedPlayIndex)||!validTemporaryAttackState(s)||(r.abilityUsage[windUsesKey(s.round.roundNumber,actor)]??0)<=0)return;
  const root=nativeProof(s,copy.copiedFrom,copy.copiedPlayIndex);
  return root?{...root,copyProvider:copy.sourceCardId}:undefined;
}
export function ordinaryJudgmentInvocation(round:number,actor:string,sourceId:string):string {
  return 'judgment-ordinary:'+JSON.stringify([round,actor,sourceId,JUDGMENT_DECLARE]);
}
function validInvocation(s:GameState,actor:string,sourceId:string,key:string):boolean{
  const r=s.abilityRuntime!,round=s.round.roundNumber;
  if(key===ordinaryJudgmentInvocation(round,actor,sourceId))return r.usedAbilities[sourceId+':'+JUDGMENT_DECLARE]===round&&
    (r.abilityUsage['phase_action:'+round+':'+sourceId+':'+JUDGMENT_DECLARE]??0)>0;
  const prefix='castle-invocation:';
  if(!key.startsWith(prefix))return false;
  try{
    const a:unknown=JSON.parse(key.slice(prefix.length));
    if(!Array.isArray(a)||a.length!==5)return false;
    const [rr,who,castle,src,ability]=a;
    return rr===round&&who===actor&&src===sourceId&&ability===JUDGMENT_DECLARE&&typeof castle==='string'&&
      key===prefix+JSON.stringify(a)&&r.abilityUsage['castle-group:'+actor]===round&&
      s.cards.some(c=>c.instanceId===castle&&c.definitionId==='servant.ushiwakamaru.skill.sc-ushiwakamaru-2')&&
      r.usedAbilities[castle+':sc-ushiwakamaru-2.replay']===round;
  }catch{return false;}
}
export function recordJudgmentDeclaration(s:GameState,source:CardInstance,actor:string,proof:SourceProof,invocation:string):boolean{
  const r=s.abilityRuntime!;
  if(!validInvocation(s,actor,source.instanceId,invocation)||doSomeEventOfType(r.events,DECLARED,e=>e.type===DECLARED&&e.details?.invocation===invocation))return false;
  r.events.push({type:DECLARED,sourceCardId:source.instanceId,abilityId:JUDGMENT_DECLARE,playerId:actor,controllerId:actor,
    roundNumber:s.round.roundNumber,visibility:actor,details:{invocation,nativeId:proof.nativeId,ownerId:proof.ownerId,providerId:proof.providerId,
      playIndex:String(proof.playIndex),...(proof.copyProvider?{copyProvider:proof.copyProvider}:{})}});
  return true;
}
type Declaration=SafeEvent & {sourceCardId:string;controllerId:string;details:Record<string,string|undefined> & {invocation:string}};
function validDeclaration(s:GameState,x:SafeEvent):x is Declaration{
  const d=x.details,sourceId=x.sourceCardId,actor=x.controllerId;
  if(!sourceId||!actor||x.playerId!==actor||x.visibility!==actor||x.abilityId!==JUDGMENT_DECLARE||x.roundNumber!==s.round.roundNumber||
      !s.players.some(p=>p.id===actor)||!d||typeof d.invocation!=='string'||typeof d.nativeId!=='string'||typeof d.playIndex!=='string'||
      !/^(0|[1-9]\d*)$/.test(d.playIndex)||!validInvocation(s,actor,sourceId,d.invocation))return false;
  const proof=nativeProof(s,d.nativeId,Number(d.playIndex));
  if(!proof||proof.ownerId!==d.ownerId||proof.providerId!==d.providerId)return false;
  const source=s.cards.find(c=>c.instanceId===sourceId);
  if(!d.copyProvider)return sourceId===d.nativeId&&!!source&&source.definitionId===JUDGMENT_CARD&&
      (actor===source.ownerPlayerId||hasCurrentRoundAttackEntry(s,{...source,controllerPlayerId:actor},true));
  const copy=s.abilityRuntime!.cardState[sourceId]?.temporaryAttack,retired=source?undefined:dissolvedTemporarySource(s,sourceId);
  const provider=s.cards.find(c=>c.instanceId===d.copyProvider&&c.definitionId===WHEEL_CARD&&c.ownerPlayerId===actor);
  return sourceId!==d.nativeId&&typeof d.copyProvider==='string'&&!!provider&&
    s.abilityRuntime!.pack.cards[provider.definitionId]?.abilities.some(a=>a.id===WIND_ABILITY&&hasTemporaryCopyTarget(a,'wind_attack'))===true&&
    (s.abilityRuntime!.abilityUsage[windUsesKey(s.round.roundNumber,actor)]??0)>0&&
    (source?source.definitionId===JUDGMENT_CARD&&source.generatedBy===d.copyProvider&&copy?.version===3&&copy.copiedFrom===d.nativeId&&
      copy.copiedPlayIndex===Number(d.playIndex)&&copy.creatorPlayerId===actor&&copy.sourceCardId===d.copyProvider:
      retired?.details?.definitionId===JUDGMENT_CARD&&retired.details.ownerPlayerId===actor);
}
function declarations(s:GameState):Declaration[]|undefined{
  const r=s.abilityRuntime;if(!r)return [];
  const rows=doEventsOfType(r.events,DECLARED).filter(e=>e.type===DECLARED&&e.roundNumber===s.round.roundNumber);
  if(rows.some(e=>!validDeclaration(s,e)))return;
  const valid=rows as Declaration[];
  if(new Set(valid.map(e=>e.details.invocation)).size!==valid.length)return;
  return valid;
}
export function validJudgmentRestoreReceipts(s:GameState):boolean{
  const r=s.abilityRuntime;if(!r)return true;
  if(!hasJudgmentComparison(r))return !doSomeEventOfType(r.events,DECLARED,x=>x.type===DECLARED);
  const rows=declarations(s);if(!rows)return false;
  // An ordinary actual declaration consumes its existing phase-use marker.
  // A signed internally inconsistent candidate cannot omit the outstanding receipt.
  const prefix='phase_action:'+s.round.roundNumber+':',suffix=':'+JUDGMENT_DECLARE;
  for(const [key,count] of Object.entries(r.abilityUsage)){
    if(count>0&&key.startsWith(prefix)&&key.endsWith(suffix)){
      const sourceId=key.slice(prefix.length,-suffix.length);
      if(!rows.some(row=>row.sourceCardId===sourceId&&row.details.invocation===ordinaryJudgmentInvocation(s.round.roundNumber,row.controllerId,sourceId)))return false;
    }
  }
  const settled=doEventsOfType(r.events,SETTLED).filter(e=>e.type===SETTLED&&e.roundNumber===s.round.roundNumber);
  if(new Set(settled.map(row=>row.details?.invocation)).size!==settled.length||
    settled.some(row=>row.triggerEventId!=='battle-phase:'+s.round.roundNumber+':after_battle_ended'||
      !doHasProcessedEvent(r.processedEvents,row.triggerEventId)||!rows.some(x=>x.details.invocation===row.details?.invocation&&x.sourceCardId===row.sourceCardId&&x.controllerId===row.controllerId)))return false;
  return !doHasProcessedEvent(r.processedEvents,'battle-phase:'+s.round.roundNumber+':after_battle_ended')||
    rows.every(row=>settled.some(x=>x.details?.invocation===row.details.invocation));
}
export function pendingJudgmentDeclarations(s:GameState):Declaration[]{
  const r=s.abilityRuntime!,rows=declarations(s);
  if(!rows)throw Error('Invalid Final Judgment declaration evidence');
  const settled=new Set(doEventsOfType(r.events,SETTLED).filter(x=>x.type===SETTLED&&x.roundNumber===s.round.roundNumber).map(x=>x.details?.invocation));
  return rows.filter(row=>!settled.has(row.details.invocation));
}
export function consumeJudgmentDeclaration(s:GameState,row:Declaration,event:AbilityEvent){
  s.abilityRuntime!.events.push({type:SETTLED,sourceCardId:row.sourceCardId,controllerId:row.controllerId,playerId:row.controllerId,
    abilityId:JUDGMENT_SETTLE,roundNumber:s.round.roundNumber,triggerEventId:event.id,visibility:row.controllerId,details:{invocation:row.details.invocation}});
}
const allIds=(x:unknown):x is string[]=>Array.isArray(x)&&Array.from(x).every(id=>typeof id==='string'&&id.length>0)&&new Set(x).size===x.length;
const sameSet=(a:string[],b:string[])=>a.length===b.length&&a.every(id=>b.includes(id));
/** Complete actual post-scoring battlefield power snapshots, never winner/loser-filtered
 * peers nor present power. Offline producer already carries complete powers. */
export function judgmentFrozenFields(s:GameState,event:AbilityEvent):Array<{field:string;powers:Record<string,number>}>|undefined{
  const r=s.abilityRuntime!,phase='battle-phase:'+s.round.roundNumber, terminal=r.pendingBattleTerminalEvent;
  if(event.type!=='after_battle_ended'||s.round.activePhase!=='battle'||event.id!==phase+':after_battle_ended'||
      terminal?.id!==event.id||terminal.battlePhaseResolutionId!==phase||r.battleTerminalRefundEventId!==event.id||
      !doHasProcessedEvent(r.processedEvents,event.id)||r.pendingPostBattleEvents?.length||
      !allIds(terminal.battleIds)||!allIds(terminal.resultIds)||!allIds(terminal.scoringReceiptIds)||
      !Array.isArray(terminal.battleOutcomes)||terminal.battleOutcomes.length!==terminal.resultIds.length||
      terminal.battleIds.length!==terminal.resultIds.length||terminal.scoringReceiptIds.length!==terminal.resultIds.length)return;
  const known=new Set(s.players.map(p=>p.id));const fields:Array<{field:string;powers:Record<string,number>}>=[],all=new Set<string>();
  for(const [i,id] of terminal.resultIds.entries()){
    const fact=r.trustedBattleResultSnapshots?.[id],outcome=terminal.battleOutcomes[i],battleId=terminal.battleIds[i]!;
    const field=outcome?.battlefieldId,participants=outcome?.participantPlayerIds;
    if(!fact||!outcome||typeof field!=='string'||!allIds(participants)||participants.some(p=>!known.has(p))||
      fact.battlePhaseResolutionId!==phase||fact.resultId!==id||fact.battleId!==battleId||fact.battlefieldId!==field||
      id!==battleId+':result'||!battleId.startsWith(phase+':battle:'+field+':')||
      terminal.scoringReceiptIds[i]!==phase+':score:'+field||!doHasProcessedEvent(r.processedEvents,id)||
      !allIds(fact.battleParticipantIds)||fact.battleParticipantIds.some(p=>!participants.includes(p))||
      !allIds(fact.winners)||!allIds(fact.loserIds)||!allIds(outcome.winnerPlayerIds)||!sameSet(fact.winners,outcome.winnerPlayerIds)||
      fact.winners.some(p=>!participants.includes(p)||fact.loserIds.includes(p))||fact.loserIds.some(p=>!participants.includes(p)))return;
    const ordinal=battleId.slice((phase+':battle:'+field+':').length);
    if(!/^[1-9]\d*$/.test(ordinal)||!Number.isSafeInteger(Number(ordinal)))return;
    const raw=fact.battleComparedPowers===undefined?fact.battleParticipantPowers:fact.battleComparedPowers;
    if(!record(raw)||!sameSet(Object.keys(raw!),participants)||!participants.every(p=>typeof raw![p]==='number'&&Number.isFinite(raw![p])&&raw![p]!>=0))return;
    participants.forEach(p=>all.add(p));fields.push({field,powers:raw!});
  }
  if(!allIds(terminal.battleParticipantIds)||!sameSet([...all],terminal.battleParticipantIds))return;
  return fields;
}
/** Multiple battlefield appearances are one victim per established invocation.
 * Keep each qualifying field so the caller can apply its existing local protection. */
export function judgmentTargetFields(fields:readonly {field:string;powers:Record<string,number>}[],actor:string):Map<string,string[]> {
  const targets=new Map<string,string[]>();
  for(const {field,powers} of fields){
    const self=powers[actor];
    if(self===undefined||self<20)continue;
    for(const [peer,power] of Object.entries(powers)){
      if(peer===actor||power>=self)continue;
      const places=targets.get(peer)??[];
      if(!places.includes(field))places.push(field);
      targets.set(peer,places);
    }
  }
  return targets;
}
