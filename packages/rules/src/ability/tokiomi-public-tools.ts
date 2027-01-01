import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import type { AuthoringAbility, EffectContext, ExecutableCardDefinition, PendingDecision, SafeEvent } from './types';
import { isActiveAbilitySource, isActiveCardSource } from '../core/card-source-state';
import { doEventsOfType, doSomeEventOfType, doHasProcessedEvent } from '../do-incremental-capture';
import { exactKeys } from './native-master-contracts';
import { TOKIOMI_MASTER,TOKIOMI_TEACHER,TOKIOMI_TEACHER_ABILITY,TOKIOMI_TOOLS,toolDefinitionId,toolAbilityId,toolInstanceId,completePublicToolDefinitions,publicToolOperation,publicToolAbilityKind,type TokiomiTool } from './tokiomi-contracts';
import { effectiveCardDefinition, dissolvedTemporarySource } from './temporary-attacks';
import { hasCurrentRoundAttackEntry } from './attack-entry-facts';
import { isPrintedBasicAttackId } from './printed-legacy-basic-attacks';
import { selectableOpeningDeckMembers, validateOpeningDeckMembership } from './opening-deck-members';
const ROOT='match-session-game-start';
const PROVISION='public_tool_v1_provision';

function teacher(s:GameState){
  const r=s.abilityRuntime;
  const owner=s.players.find(p=>p.status==='active'&&p.masterCardId===TOKIOMI_MASTER);
  if(!r?.pack.contentIdentity||!owner||!completePublicToolDefinitions(r.pack.cards as Record<string,ExecutableCardDefinition>))return;
  const physical=s.cards.find(c=>c.instanceId===owner.id+'-'+TOKIOMI_TEACHER && c.definitionId===TOKIOMI_TEACHER &&
    c.zone==='skill'&&c.ownerPlayerId===owner.id&&c.controllerPlayerId===owner.id&&c.generatedBy===undefined);
  if(!physical||!isActiveAbilitySource(s,physical.instanceId))return;
  return {r,owner,physical};
}
export function trustedPublicToolProvision(s:GameState,ctx:EffectContext,a:AuthoringAbility):boolean {
  const row=teacher(s);if(!row)return false;
  return !row.r.preventEffects&&ctx.controllerId===row.owner.id&&ctx.sourceCardId===row.physical.instanceId&&
    publicToolOperation(a,row.physical.definitionId)==='provision'&&ctx.abilityId===TOKIOMI_TEACHER_ABILITY&&
    ctx.event?.id===ROOT&&ctx.event.type==='game_start'&&exactKeys(ctx.event,['type','id'])&&
    doHasProcessedEvent(row.r.processedEvents,ROOT)&&s.round.roundNumber===1&&s.round.activePhase==='preparation'&&
    !Object.keys(ctx.selections).length&&!Object.keys(ctx.variables).length&&
    !s.cards.some(c=>TOKIOMI_TOOLS.some(t=>c.definitionId===toolDefinitionId(t)))&&
    !doSomeEventOfType(row.r.events,PROVISION,e=>e.type===PROVISION&&e.sourceCardId===row.physical.instanceId);
}
/** Native opening installs actual four field instances. No per-use authorization or speculative source bypass. */
export function provisionPublicTools(s:GameState,ctx:EffectContext,a:AuthoringAbility,create:(card:CardInstance)=>void):boolean {
  if(!trustedPublicToolProvision(s,ctx,a))return false;
  for(const tool of TOKIOMI_TOOLS){
    const def=toolDefinitionId(tool),instanceId=toolInstanceId(ctx.controllerId,tool);
    create({instanceId,definitionId:def,zone:'field',ownerPlayerId:ctx.controllerId,controllerPlayerId:ctx.controllerId,
      visibility:{scope:'public'},generatedBy:ctx.sourceCardId});
  }
  s.abilityRuntime!.events.push({type:PROVISION,playerId:ctx.controllerId,controllerId:ctx.controllerId,sourceCardId:ctx.sourceCardId,
    abilityId:ctx.abilityId,roundNumber:1,triggerEventId:ROOT});
  return true;
}


const COMMIT='public_tool_v1_commit', OFFER='public_tool_v1_offer', CONSUME='public_tool_v1_stage_consumed', COST='public_tool_v1_book_cost_paid';
export const PUBLIC_TOOL_TARGET='public_tool_v1:';
export const PUBLIC_TOOL_STAGES=['sword','meter','book-first','book-second','book-search','book-owner-discard'] as const;
export type PublicToolStage=typeof PUBLIC_TOOL_STAGES[number];
export type PublicToolSource={tool:CardInstance;ownerId:string;actorId:string;kind:TokiomiTool};
export const isPublicToolPaidStage=(stage:PublicToolStage)=>stage==='book-search'||stage==='book-owner-discard';
export function publicToolDecisionStage(id:string):PublicToolStage|undefined {
  return PUBLIC_TOOL_STAGES.find(stage=>new RegExp('^public-tool-'+stage+'-[1-9][0-9]*$').test(id));
}
const eventRows=(s:GameState,type:string)=>s.abilityRuntime?doEventsOfType(s.abilityRuntime.events,type).filter(e=>e.type===type):[];
/** A signed historical physical identity may legitimately have dissolved; live targeting still requires the actual current entity. */
const historicalPhysicalId=(s:GameState,id:string)=>s.cards.some(c=>c.instanceId===id)||!!dissolvedTemporarySource(s,id);
function physicalTool(s:GameState,ownerId:string,kind:TokiomiTool):CardInstance|undefined {
  const r=s.abilityRuntime;
  if(!r||!doHasProcessedEvent(r.processedEvents,ROOT)||!completePublicToolDefinitions(r.pack.cards as Record<string,ExecutableCardDefinition>)||
      !s.players.some(p=>p.id===ownerId)||!s.cards.some(c=>c.instanceId===ownerId+'-'+TOKIOMI_TEACHER&&
      c.definitionId===TOKIOMI_TEACHER&&c.ownerPlayerId===ownerId&&c.generatedBy===undefined))return;
  const c=s.cards.find(c=>c.instanceId===toolInstanceId(ownerId,kind)&&c.definitionId===toolDefinitionId(kind)&&
    c.ownerPlayerId===ownerId&&c.generatedBy===ownerId+'-'+TOKIOMI_TEACHER);
  if(!c)return;
  const provision=eventRows(s,PROVISION).filter(e=>e.sourceCardId===c.generatedBy&&e.playerId===ownerId&&e.controllerId===ownerId&&
    e.abilityId===TOKIOMI_TEACHER_ABILITY&&e.roundNumber===1&&e.triggerEventId===ROOT);
  const created=eventRows(s,'card_created').filter(e=>e.sourceCardId===c.generatedBy&&e.playerId===ownerId&&e.controllerId===ownerId&&
    e.abilityId===TOKIOMI_TEACHER_ABILITY&&e.cardInstanceId===c.instanceId&&e.toZone==='field'&&e.movedCount===1);
  return provision.length===1&&created.length===1?c:undefined;
}
function commitRows(s:GameState):SafeEvent[]|undefined {
  if(!s.abilityRuntime?.pack.cards[TOKIOMI_TEACHER]||!s.players.some(p=>p.masterCardId===TOKIOMI_MASTER))return [];
  const rows=eventRows(s,COMMIT).filter(e=>e.roundNumber===s.round.roundNumber);
  const actors=new Set<string>(),usedTools=new Set<string>(),ids=new Set<string>();
  for(const e of rows){
    const tool=e.abilityId&&publicToolAbilityKind(e.abilityId);
    if(!tool||!e.playerId||!e.controllerId||!e.sourceCardId||!e.triggerEventId||
       !/^public-tool-commit-[1-9][0-9]*$/.test(e.triggerEventId)||
       !s.players.some(p=>p.id===e.controllerId)||physicalTool(s,e.playerId,tool)?.instanceId!==e.sourceCardId||
       !e.details||!exactKeys(e.details,['operation'])||e.details.operation!==tool||e.visibility!==undefined||
       (tool==='silver-sword'?!e.cardInstanceId||!historicalPhysicalId(s,e.cardInstanceId):e.cardInstanceId!==undefined)||
       actors.has(e.controllerId)||usedTools.has(e.sourceCardId)||ids.has(e.triggerEventId)||!validCommittedStage(s,e,tool))return;
    actors.add(e.controllerId);usedTools.add(e.sourceCardId);ids.add(e.triggerEventId);
  }
  return rows;
}
/** An already authorized use is evidence independent of present source activity. */
export function validPublicToolCommitsForRestore(s:GameState,exact:(left:unknown,right:unknown)=>boolean):boolean {
  if(commitRows(s)===undefined)return false;
  if(!s.abilityRuntime?.pack.cards[TOKIOMI_TEACHER])return true;
  const books=eventRows(s,COMMIT).filter(e=>e.abilityId===toolAbilityId('grimoire'));
  const rounds=new Set<number>();
  for(const e of books){
    const round=e.roundNumber,id=e.triggerEventId,owner=e.playerId,actor=e.controllerId;
    if(round===undefined||!Number.isSafeInteger(round)||round<1||round>s.round.roundNumber||rounds.has(round)||
       !id||!/^public-tool-commit-[1-9][0-9]*$/.test(id)||!owner||!actor||!s.players.some(p=>p.id===actor)||
       physicalTool(s,owner,'grimoire')?.instanceId!==e.sourceCardId||e.visibility!==undefined||e.cardInstanceId!==undefined||
       !e.details||!exactKeys(e.details,['operation'])||e.details.operation!=='grimoire'||!validPaidBookChainForRestore(s,e,exact))return false;
    rounds.add(round);
  }
  return true;
}
export function publicToolOffer(s:GameState,actorId:string,kind:TokiomiTool,orderedActive:readonly string[],allowedPending?:PendingDecision):PublicToolSource|undefined {
  const row=teacher(s),r=row?.r,actor=s.players.find(p=>p.id===actorId&&p.status==='active');
  if(!row||!r||!actor||r.preventEffects||s.round.activePhase!=='action'||s.round.prioritySeat!==actor.seat||
     !orderedActive.slice(-2).includes(actorId)||r.responseWindows.length||r.hostRequests.length||
     (r.pendingDecision&&r.pendingDecision!==allowedPending))return;
  const tool=physicalTool(s,row.owner.id,kind),used=commitRows(s);
  if(!tool||!used||tool.controllerPlayerId!==row.owner.id||tool.zone!=='field'||tool.visibility.scope!=='public'||
      !isActiveCardSource(s,tool.instanceId)||used.some(e=>e.controllerId===actorId||e.sourceCardId===tool.instanceId))return;
  return {tool,ownerId:row.owner.id,actorId,kind};
}
export function recordPublicToolCommit(s:GameState,row:PublicToolSource,ordered:readonly string[],commitId:string,cardId?:string,pending?:PendingDecision):boolean {
  const fresh=publicToolOffer(s,row.actorId,row.kind,ordered,pending);
  if(!fresh||fresh.tool.instanceId!==row.tool.instanceId||fresh.ownerId!==row.ownerId)return false;
  const events=commitRows(s);
  if(!events||events.some(e=>e.controllerId===row.actorId||e.sourceCardId===row.tool.instanceId||e.triggerEventId===commitId)||
      !/^public-tool-commit-[1-9][0-9]*$/.test(commitId)||((row.kind==='silver-sword')!==!!cardId))return false;
  const receipt:SafeEvent={type:COMMIT,playerId:row.ownerId,controllerId:row.actorId,sourceCardId:row.tool.instanceId,
    abilityId:toolAbilityId(row.kind),roundNumber:s.round.roundNumber,triggerEventId:commitId,details:{operation:row.kind},
    ...(cardId?{cardInstanceId:cardId}:{})};
  if(!validCommittedStage(s,receipt,row.kind))return false;
  s.abilityRuntime!.events.push(receipt);
  return true;
}
export function tokiomiGemAttackDiscount(s:GameState,actor:string):number {
  return commitRows(s)?.some(e=>e.controllerId===actor&&e.abilityId===toolAbilityId('gem'))?1:0;
}
function swordTarget(s:GameState,actor:string,c:CardInstance):boolean {
  const r=s.abilityRuntime;
  if(!r||c.controllerPlayerId!==actor||c.zone!=='attack_area'||!isActiveCardSource(s,c.instanceId)||!hasCurrentRoundAttackEntry(s,c,true))return false;
  const effective=effectiveCardDefinition(s,c.instanceId);
  // The shared effective definition owns a legitimate temporary face; ordinary
  // originals must still match the printed three-special / three-colour 2–5 family.
  return effective?.cardType==='basic_attack'&&(isPrintedBasicAttackId(c.definitionId)||!!r.cardState[c.instanceId]?.temporaryAttack);
}
export function tokiomiSwordTargets(s:GameState,actor:string):string[]{return s.cards.filter(c=>swordTarget(s,actor,c)).map(c=>c.instanceId).sort();}
export function tokiomiSwordCardBonus(s:GameState,c:CardInstance):number {
  return !!s.abilityRuntime?.pack.cards[TOKIOMI_TEACHER]&&s.players.some(p=>p.masterCardId===TOKIOMI_MASTER)&&swordTarget(s,c.controllerPlayerId,c)&&commitRows(s)?.some(e=>e.controllerId===c.controllerPlayerId&&
    e.abilityId===toolAbilityId('silver-sword')&&e.cardInstanceId===c.instanceId)?2:0;
}
export function publicToolHand(s:GameState,actor:string):string[] {
  return s.cards.filter(c=>c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&c.zone==='hand').map(c=>c.instanceId).sort();
}
function originalMember(s:GameState,actor:string,id:string):boolean {
  const ledger=s.abilityRuntime?.openingDeckMembership;
  return ledger?.status==='finalized'&&validateOpeningDeckMembership(s)&&ledger.membersByPlayer[actor]?.includes(id)===true;
}
export function bookFirstTargets(s:GameState,actor:string):string[]{
  const hand=publicToolHand(s,actor);
  return hand.length<2?[]:selectableOpeningDeckMembers(s,actor).length?hand:hand.filter(id=>originalMember(s,actor,id));
}
export function bookSecondTargets(s:GameState,actor:string,held:string):string[]{
  const hand=publicToolHand(s,actor);
  if(!hand.includes(held))return [];
  const canSearch=selectableOpeningDeckMembers(s,actor).length>0||originalMember(s,actor,held);
  return hand.filter(id=>id!==held&&(canSearch||originalMember(s,actor,id)));
}
export function bookSearchTargets(s:GameState,actor:string):string[]{return selectableOpeningDeckMembers(s,actor);}
function stageKind(stage:PublicToolStage):TokiomiTool{return stage==='sword'?'silver-sword':stage==='meter'?'mana-meter':'grimoire';}
export function isPublicToolDecision(d:PendingDecision):boolean {
  return !!publicToolAbilityKind(d.context.abilityId)||String(d.target.id).startsWith(PUBLIC_TOOL_TARGET)||!!publicToolDecisionStage(d.id);
}
type StageOffer={id:string,stage:PublicToolStage,round:number,row:PublicToolSource,who:string,choices:string[],held?:string,priorId?:string,commitId?:string};
type StageOutcome='cancel'|'next'|'paid'|'terminal';
type StageConsumption={outcome:StageOutcome,selected?:string,commitId?:string};
function readOffer(s:GameState,id:string,round=s.round.roundNumber):StageOffer|undefined {
  const stage=publicToolDecisionStage(id),r=s.abilityRuntime;if(!stage||!r||!Number.isSafeInteger(round)||round<1||round>s.round.roundNumber)return;
  const kind=stageKind(stage),rows=eventRows(s,OFFER).filter(e=>e.triggerEventId===id);if(rows.length!==1)return;
  const e=rows[0]!,detail=e.details,actor=e.controllerId,who=e.playerId,source=e.sourceCardId;
  if(!detail||detail.stage!==stage||!actor||!who||!source||e.abilityId!==toolAbilityId(kind)||e.roundNumber!==round||
     e.visibility!==who||!s.players.some(p=>p.id===actor)||!s.players.some(p=>p.id===who)||typeof detail.owner!=='string')return;
  const owner=detail.owner,tool=physicalTool(s,owner,kind);
  if(!tool||tool.instanceId!==source||who!==(stage==='book-owner-discard'?owner:actor))return;
  const held=detail.held,commitId=detail.commitId,priorId=detail.priorId,requiresPrior=stage==='book-second'||isPublicToolPaidStage(stage);
  if(!exactKeys(detail,['stage','owner','candidates',...(stage==='book-second'?['held']:[]),...(requiresPrior?['priorId']:[]),...(isPublicToolPaidStage(stage)?['commitId']:[])])||
    (stage==='book-second'&&(typeof held!=='string'||!held.length||(round===s.round.roundNumber&&!historicalPhysicalId(s,held))))||
    (requiresPrior&&typeof priorId!=='string')||(isPublicToolPaidStage(stage)&&typeof commitId!=='string'))return;
  let choices:unknown;try{choices=JSON.parse(detail.candidates??'null')}catch{return;}
  if(!Array.isArray(choices)||(!choices.length&&!isPublicToolPaidStage(stage))||new Set(choices).size!==choices.length||!choices.every(x=>typeof x==='string'&&
      (stage==='meter'?s.map.locations.some(l=>l.terrainBonuses?.some((_,i)=>x===l.id+':'+i)):stage==='book-search'?originalMember(s,actor,x):x.length>0&&(round<s.round.roundNumber||historicalPhysicalId(s,x)))))return;
  return {id,stage,round,row:{tool,kind,ownerId:owner,actorId:actor},who,choices,...(held?{held}:{}),...(priorId?{priorId}:{}),...(commitId?{commitId}:{})};
}
function readConsumption(s:GameState,o:StageOffer):StageConsumption|false|undefined {
  const rows=eventRows(s,CONSUME).filter(e=>e.triggerEventId===o.id);if(!rows.length)return;
  if(rows.length!==1)return false;
  const e=rows[0]!,d=e.details,outcome=d?.outcome,selected=d?.selected,commitId=d?.commitId;
  if(!d||d.stage!==o.stage||e.playerId!==o.who||e.controllerId!==o.row.actorId||e.sourceCardId!==o.row.tool.instanceId||
     e.visibility!==o.who||e.abilityId!==toolAbilityId(o.row.kind)||e.roundNumber!==o.round||
     !exactKeys(d,['stage','outcome',...(selected!==undefined?['selected']:[]),...(commitId!==undefined?['commitId']:[])]))return false;
  const paid=isPublicToolPaidStage(o.stage);
  if(outcome==='cancel')return !paid&&selected===undefined&&commitId===undefined?{outcome}:false;
  const legalOutcome=o.stage==='book-first'?outcome==='next':o.stage==='book-second'?outcome==='paid':
    o.stage==='book-search'?outcome==='next'||outcome==='terminal':outcome==='terminal';
  if(!legalOutcome||(!paid&&(typeof selected!=='string'||!o.choices.includes(selected)))||
      (paid&&selected!==undefined&&(typeof selected!=='string'||!selected.length||(o.round===s.round.roundNumber&&!historicalPhysicalId(s,selected))))||
      (o.stage==='book-search'&&selected!==undefined&&!originalMember(s,o.row.actorId,selected)))return false;
  const mustCommit=o.stage!=='book-first';
  if(mustCommit?typeof commitId!=='string'||!/^public-tool-commit-[1-9][0-9]*$/.test(commitId):commitId!==undefined)return false;
  if(paid&&commitId!==o.commitId)return false;
  return {outcome:outcome as StageOutcome,...(selected!==undefined?{selected}:{}),...(commitId?{commitId}:{})};
}
function sameChain(a:StageOffer,b:StageOffer):boolean{return a.round===b.round&&a.row.actorId===b.row.actorId&&a.row.ownerId===b.row.ownerId&&a.row.tool.instanceId===b.row.tool.instanceId;}
function priorOffer(s:GameState,o:StageOffer):StageOffer|undefined {
  if(!o.priorId)return;
  const prior=readOffer(s,o.priorId,o.round);
  return prior&&sameChain(prior,o)&&eventRows(s,OFFER).filter(e=>e.details?.priorId===prior.id).length===1?prior:undefined;
}
function validFirstLink(s:GameState,o:StageOffer):boolean {
  const prior=priorOffer(s,o),step=prior&&readConsumption(s,prior);
  return !!prior&&prior.stage==='book-first'&&!!step&&step.outcome==='next'&&step.selected===o.held;
}
function paidBookCostEvidence(s:GameState,commitId:string,round=s.round.roundNumber):{offer:StageOffer;first:string;second:string}|undefined {
  const rows=eventRows(s,COST).filter(e=>e.resultId===commitId);if(rows.length!==1)return;
  const e=rows[0]!,offer=e.triggerEventId&&readOffer(s,e.triggerEventId,round),detail=e.details;
  if(!offer||offer.stage!=='book-second'||!validFirstLink(s,offer)||!detail||!exactKeys(detail,['first','second'])||
     typeof detail.first!=='string'||typeof detail.second!=='string'||detail.first===detail.second||detail.first!==offer.held||
     !offer.choices.includes(detail.second)||e.visibility!==offer.row.actorId||e.playerId!==offer.row.actorId||e.controllerId!==offer.row.actorId||
     e.abilityId!==toolAbilityId('grimoire')||e.sourceCardId!==offer.row.tool.instanceId||e.roundNumber!==round)return;
  const consumed=readConsumption(s,offer);
  if(!consumed||consumed.outcome!=='paid'||consumed.commitId!==commitId||consumed.selected!==detail.second)return;
  return {offer,first:detail.first,second:detail.second};
}
/** Restore must not erase an earned continuation by simply dropping its pending
 * decision. Earlier rounds require a complete terminal chain, not live targets. */
function validPaidBookChainForRestore(s:GameState,e:SafeEvent,exact:(left:unknown,right:unknown)=>boolean):boolean {
  const round=e.roundNumber!,id=e.triggerEventId!,cost=paidBookCostEvidence(s,id,round);
  if(!cost||cost.offer.row.actorId!==e.controllerId||cost.offer.row.ownerId!==e.playerId||cost.offer.row.tool.instanceId!==e.sourceCardId)return false;
  const children=(o:StageOffer)=>eventRows(s,OFFER).filter(x=>x.details?.priorId===o.id);
  const child=(o:StageOffer,stage:PublicToolStage):StageOffer|undefined=>{
    const rows=children(o),offer=rows.length===1&&rows[0]?.triggerEventId?readOffer(s,rows[0].triggerEventId,round):undefined;
    return offer&&offer.stage===stage&&offer.commitId===id&&sameChain(o,offer)?offer:undefined;
  };
  const matchesLive=(offer:StageOffer)=>{
    if(round!==s.round.roundNumber||children(offer).length)return false;
    const expected=expectedPublicToolDecision(s,offer.id);
    return !!expected&&exact(s.abilityRuntime?.pendingDecision,expected);
  };
  const search=child(cost.offer,'book-search');if(!search)return false;
  const searchResult=readConsumption(s,search);if(searchResult===false)return false;
  if(searchResult===undefined)return matchesLive(search);
  if(searchResult.outcome==='terminal')return children(search).length===0;
  if(searchResult.outcome!=='next')return false;
  const discard=child(search,'book-owner-discard');if(!discard)return false;
  const discardResult=readConsumption(s,discard);if(discardResult===false)return false;
  return discardResult===undefined?matchesLive(discard):discardResult.outcome==='terminal'&&children(discard).length===0;
}
function validCommittedStage(s:GameState,e:SafeEvent,kind:TokiomiTool):boolean {
  if(kind==='gem')return true;
  const id=e.triggerEventId;if(!id)return false;
  if(kind==='grimoire'){
    const paid=paidBookCostEvidence(s,id);
    return !!paid&&paid.offer.row.actorId===e.controllerId&&paid.offer.row.ownerId===e.playerId&&paid.offer.row.tool.instanceId===e.sourceCardId;
  }
  const stage=kind==='silver-sword'?'sword':'meter';
  const rows=eventRows(s,CONSUME).filter(x=>x.details?.stage===stage&&x.details?.commitId===id);
  if(rows.length!==1||!rows[0]?.triggerEventId)return false;
  const offer=readOffer(s,rows[0].triggerEventId),used=offer&&readConsumption(s,offer);
  return !!offer&&offer.stage===stage&&!!used&&used.outcome==='terminal'&&used.commitId===id&&
    offer.row.actorId===e.controllerId&&offer.row.ownerId===e.playerId&&offer.row.tool.instanceId===e.sourceCardId&&
    (stage!=='sword'||used.selected===e.cardInstanceId);
}
/** Only after two proven actual discard moves. The private IDs never appear in the public commit receipt. */
export function recordPublicToolBookCost(s:GameState,d:PendingDecision,first:string,second:string,commitId:string):boolean {
  const offer=readOffer(s,d.id);
  if(!offer||offer.stage!=='book-second'||!validFirstLink(s,offer)||offer.held!==first||first===second||!offer.choices.includes(second)||
     readConsumption(s,offer)!==undefined||eventRows(s,COST).some(e=>e.triggerEventId===d.id||e.resultId===commitId)||
     ![first,second].every(id=>s.cards.some(c=>c.instanceId===id&&c.ownerPlayerId===offer.row.actorId&&c.controllerPlayerId===offer.row.actorId&&c.zone==='discard')))return false;
  s.abilityRuntime!.events.push({type:COST,playerId:offer.row.actorId,controllerId:offer.row.actorId,sourceCardId:offer.row.tool.instanceId,
    abilityId:toolAbilityId('grimoire'),visibility:offer.row.actorId,roundNumber:s.round.roundNumber,triggerEventId:d.id,resultId:commitId,details:{first,second}});
  return true;
}
/** Every stage is single-consumption, including zero-cost cancellation and a paid terminal with no remaining choice. */
export function consumePublicToolStage(s:GameState,d:PendingDecision,outcome:StageOutcome,selected?:string,commitId?:string):boolean {
  const offer=readOffer(s,d.id);if(!offer||readConsumption(s,offer)!==undefined)return false;
  s.abilityRuntime!.events.push({type:CONSUME,playerId:offer.who,controllerId:offer.row.actorId,sourceCardId:offer.row.tool.instanceId,
    abilityId:toolAbilityId(offer.row.kind),visibility:offer.who,roundNumber:s.round.roundNumber,triggerEventId:d.id,
    details:{stage:offer.stage,outcome,...(selected!==undefined?{selected}:{}),...(commitId?{commitId}:{})}});
  return !!readConsumption(s,offer);
}
/** Reconstruct from the private, signed stage chronology. Current source liveness belongs to unpaid submission, never paid restore. */
export function expectedPublicToolDecision(s:GameState,id:string):PendingDecision|undefined {
  const o=readOffer(s,id);if(!o||!s.players.some(p=>p.id===o.who&&p.status==='active')||readConsumption(s,o)!==undefined)return;
  const {stage,row,who,held,commitId,choices}=o;
  if(stage==='book-second'&&!validFirstLink(s,o))return;
  const paid=isPublicToolPaidStage(stage),commits=commitRows(s);if(!commits)return;
  const commit=commits.find(c=>c.triggerEventId===commitId&&c.controllerId===row.actorId&&c.playerId===row.ownerId&&c.sourceCardId===row.tool.instanceId&&c.abilityId===toolAbilityId(row.kind));
  if(paid){
    if(!commit)return;
    const prior=priorOffer(s,o),used=prior&&readConsumption(s,prior);
    if(!prior||!used||used.commitId!==commitId||
      (stage==='book-search'?prior.stage!=='book-second'||used.outcome!=='paid':prior.stage!=='book-search'||used.outcome!=='next'))return;
    if(stage==='book-owner-discard'){
      const cost=priorOffer(s,prior),costStep=cost&&readConsumption(s,cost);
      if(!cost||cost.stage!=='book-second'||!costStep||costStep.outcome!=='paid'||costStep.commitId!==commitId)return;
    }
  }else if(commits.some(c=>c.controllerId===row.actorId||c.sourceCardId===row.tool.instanceId))return;
  const min=paid&&choices.length?1:0,max=choices.length?1:0;
  return {id,controllerId:who,context:{sourceCardId:row.tool.instanceId,controllerId:row.actorId,abilityId:toolAbilityId(row.kind),variables:{},selections:held?{first:[held]}:{}},
    target:{id:PUBLIC_TOOL_TARGET+stage,type:stage==='meter'?'location':'card_instance',count:{min,max},visibility:'private_to_controller'},min,max,candidates:choices,remainingEffects:[]};
}
export function openPublicToolDecision(s:GameState,id:string,row:PublicToolSource,stage:PublicToolStage,
  choices:readonly string[],held?:string,commitId?:string,priorId?:string):PendingDecision|undefined {
  const who=stage==='book-owner-discard'?row.ownerId:row.actorId;
  if((!choices.length&&!isPublicToolPaidStage(stage))||publicToolDecisionStage(id)!==stage||stageKind(stage)!==row.kind)return;
  s.abilityRuntime!.events.push({type:OFFER,playerId:who,controllerId:row.actorId,sourceCardId:row.tool.instanceId,
    abilityId:toolAbilityId(row.kind),roundNumber:s.round.roundNumber,triggerEventId:id,visibility:who,
    details:{stage,owner:row.ownerId,candidates:JSON.stringify([...choices]),...(held?{held}:{}),...(commitId?{commitId}:{}),...(priorId?{priorId}:{})}});
  return expectedPublicToolDecision(s,id);
}
export function paidPublicToolContinuation(s:GameState,d:PendingDecision):{row:PublicToolSource;commitId:string}|undefined {
  const o=readOffer(s,d.id);return o&&isPublicToolPaidStage(o.stage)&&o.commitId?{row:o.row,commitId:o.commitId}:undefined;
}
