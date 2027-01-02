import { doEventsOfType, doSomeEventOfType, doHasProcessedEvent } from '../do-incremental-capture';
import type { GameState } from '../schema/game';
import type { AuthoringAbility, AuthoringCard, EffectContext, SafeEvent } from './types';
import type { CardInstance } from '../schema/card';
import { isWholeCardCopyDefinition } from './skill-copy-stance';
import { isRulerSealBindingSemantic } from './ruler-seal';
import { hasHistoricalSakuraOwnershipTransfer } from './sakura-master';

const root = 'master.amakusa';
const relation = 'amakusa.vassal';
const init = 'amakusa.s1.initialize';
const recruit = 'amakusa.s2.vassalize';
const apply = 'amakusa.s2.resolve';
const copy = 'amakusa.s1a.copy';
const reward = 'amakusa.s3.reward';
const entry = 'amakusa.s3.voluntary-entry';
const borrow = 'amakusa.s3.borrow-mana';
const pairType = 'amakusa_public_skill_copied';
const usedType = 'amakusa_public_skill_used';
const copyPrefix = 'amakusa-public-copy:';
const member = 'amakusa.memberSeat';
const ever = 'amakusa.everMember';
const waiting = 'amakusa.pendingSeat';
const due = 'amakusa.pendingRound';
const leader = 'amakusa.leaderSeat';
export const amakusaLinkedEffects = ['linked_role_initialize', 'linked_role_schedule_member', 'linked_role_apply_scheduled_members', 'linked_role_copy_revealed_member_servant_skill', 'linked_role_battle_reward', 'linked_role_pay_seal_on_voluntary_entry', 'linked_role_contribute_mana_on_payment'] as const;
export const amakusaLinkedKeys = ['relationshipKey', 'leaderRoleKey', 'memberRoleKey', 'memberSelector', 'baseCommandSealCost', 'perActiveMemberCommandSealCost', 'activateAt', 'requireNeverMember', 'requireFewerSealsBeforeSpend', 'vpEach', 'requireDifferentBattlefields', 'entryCommandSealCost', 'entryOnlyBeforeClimax', 'manaContributionAmount','manaContributionMaxPerRound'];
const cardByAbility: Record<string,string> = {[init]:root+'.skill.s1',[recruit]:root+'.skill.s2',[apply]:root+'.skill.s2',[copy]:root+'.skill.s1a',[reward]:root+'.skill.s3',[entry]:root+'.skill.s3',[borrow]:root+'.skill.s3'};
const byAbility: Record<string,string> = {[init]:amakusaLinkedEffects[0],[recruit]:amakusaLinkedEffects[1],[apply]:amakusaLinkedEffects[2],[copy]:amakusaLinkedEffects[3],[reward]:amakusaLinkedEffects[4],[entry]:amakusaLinkedEffects[5],[borrow]:amakusaLinkedEffects[6]};
const physicalTarget = {id:'member_revealed_servant_skill',type:'card_instance',scope:{zone:'skill',owner:'any',controller:'any'},count:{min:1,max:1},constraints:[]};
const playerTarget = {id:'member', type:'player',count:{min:1,max:1},constraints:[]};
const roleArgs = {relationshipKey:relation,leaderRoleKey:'red_team_leader',memberRoleKey:'vassal'};
function eq(a:unknown,b:unknown):boolean {
  if(Object.is(a,b))return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const x=a as Record<string,unknown>,y=b as Record<string,unknown>;
  const keys=Object.keys(x);
  return keys.length===Object.keys(y).length&&keys.every(key=>Object.prototype.hasOwnProperty.call(y,key)&&eq(x[key],y[key]));
}
export function isAmakusaLinkedEffect(type:unknown):boolean {
  return typeof type==='string' && (amakusaLinkedEffects as readonly string[]).includes(type);
}
export function isAmakusaLinkedAbility(id:unknown):boolean {
  return typeof id==='string'&&Object.prototype.hasOwnProperty.call(byAbility,id);
}
export function acceptsAmakusaLinkedShape(cardId:string,a:AuthoringAbility|undefined):boolean {
  if(!a||cardByAbility[a.id]!==cardId||a.effects.length!==1||a.effects[0]?.type!==byAbility[a.id]||
      a.conditions.length||a.cost.length||a.creates.length||a.ruleModifiers.length||
      a.execution.mode!=='automatic'||a.execution.allowedOperations.length||
      Object.keys(a.lifecycle).length||Object.keys(a.limit).length||Object.keys(a.visibility).length)return false;
  const timing=a.id===init?{trigger:'game_start'}:a.id===apply?{trigger:'round_start'}:a.id===reward?{trigger:'after_battle_ended'}:(a.id===entry||a.id===borrow)?{}:{phase:'action',opens:'controller_action_window'};
  const phase=a.id===copy||a.id===recruit;
  return a.kind===(phase?'phase_action':(a.id===entry||a.id===borrow)?'passive':'forced_trigger')&&eq(a.activation,timing)&&
    eq(a.targets,a.id===copy?[physicalTarget]:a.id===recruit?[playerTarget]:[])&&
    eq(a.effects[0],a.id===init?{type:byAbility[a.id],...roleArgs,memberSelector:'next_seat'}:
      a.id===recruit?{type:byAbility[a.id],...roleArgs,target:'member',baseCommandSealCost:1,perActiveMemberCommandSealCost:1,activateAt:'next_round_start',requireNeverMember:true,requireFewerSealsBeforeSpend:true}:
      a.id===copy?{type:byAbility[a.id],relationshipKey:relation,target:physicalTarget.id}:
      a.id===reward?{type:byAbility[a.id],...roleArgs,vpEach:1,requireDifferentBattlefields:true}:
      a.id===entry?{type:byAbility[a.id],...roleArgs,entryCommandSealCost:1,entryOnlyBeforeClimax:true}:
      a.id===borrow?{type:byAbility[a.id],...roleArgs,manaContributionAmount:1,manaContributionMaxPerRound:1,requireDifferentBattlefields:true}:{type:byAbility[a.id],...roleArgs});
}
function bag(s:GameState,id:string,create=false){
  const r=s.abilityRuntime!;
  return create?((r.structuredPlayerFlagsByPlayer??={})[id]??={}):r.structuredPlayerFlagsByPlayer?.[id]??{};
}
function activePlayers(s:GameState){return s.players.filter(p=>p.status==='active');}
function memberIds(s:GameState,controller:string){
  const p=activePlayers(s).find(x=>x.id===controller);
  return !p||bag(s,p.id)[leader]!==p.seat?[]:activePlayers(s).filter(x=>bag(s,x.id)[member]===p.seat).map(x=>x.id);
}
function markMember(s:GameState,id:string,seat:number){const b=bag(s,id,true);b[member]=seat;b[ever]=1;}
function source(s:GameState,ctx:EffectContext,a:AuthoringAbility){
  const c=s.cards.find(x=>x.instanceId===ctx.sourceCardId);
  const p=activePlayers(s).find(x=>x.id===ctx.controllerId);
  return c&&p?.masterCardId===root&&c.ownerPlayerId===p.id&&c.controllerPlayerId===p.id&&c.zone==='skill'&&
    !c.generatedBy&&c.instanceId===p.id+'-'+c.definitionId&&acceptsAmakusaLinkedShape(c.definitionId,a)?p:undefined;
}
function seals(p:GameState['players'][number]) {return Number((p as {commandSpells?:number}).commandSpells??3);}
/** Shared printed red-back classification, with explicit whole-card copy prohibition. */
function redCopyDefinition(def:AuthoringCard|undefined):def is AuthoringCard {
  return isWholeCardCopyDefinition(def)&&def.abilities.every(a=>a.execution.mode==='automatic'&&!isRulerSealBindingSemantic(a));
}
/** Historical identity only: live membership, face and zone are checked when selecting,
 * never again when restoring an already committed copy. Native skill supply uses the
 * engine's existing creation/replacement receipts; a copy-specific receipt cannot
 * be recycled as authority for another original. */
function originalRedSkill(s:GameState,original:CardInstance,ownerId:string,historicalTransfer=false):boolean {
  const r=s.abilityRuntime;
  const def=r?.pack.cards[original.definitionId];
  if(!r||!redCopyDefinition(def)||(!historicalTransfer&&original.ownerPlayerId!==ownerId)||r.cardState[original.instanceId]?.temporaryAttack)return false;
  if(!original.generatedBy)return original.instanceId===ownerId+'-'+def.id;
  const provider=s.cards.find(c=>c.instanceId===original.generatedBy&&c.ownerPlayerId===ownerId);
  if(!provider||r.cardState[provider.instanceId]?.temporaryAttack)return false;
  const parent=r.pack.cards[provider.definitionId];
  if(!parent)return false;
  if(/^servant-replace-skill-[1-9][0-9]*$/.test(original.instanceId)) {
    const supplies=(value:unknown):boolean=>{
      if(Array.isArray(value))return value.some(supplies);
      if(!value||typeof value!=='object')return false;
      const node=value as Record<string,unknown>;
      return (node.type==='replace_controller_servant'&&Array.isArray(node.skillCardIds)&&node.skillCardIds.includes(def.id))||Object.values(node).some(supplies);
    };
    return doSomeEventOfType(r.events,'servant_replaced',e=>e.type==='servant_replaced'&&e.playerId===ownerId&&e.sourceCardId===provider.instanceId&&parent.abilities.some(a=>a.id===e.abilityId&&supplies(a.effects)));
  }
  const receipts=r.events.filter(e=>e.cardInstanceId===original.instanceId&&
    (e.type==='card_created'||(e.type==='visual_card_transition_committed'&&e.details?.transitionKind==='generate')));
  // One authoritative creation receipt, optionally paired with its distinct visual
  // generate receipt (Gravity Circle emits both). No duplicate or mismatched type,
  // provider, actor, ability, destination or physical instance is evidence.
  if(!receipts.length||receipts.length>2||new Set(receipts.map(e=>e.type)).size!==receipts.length)return false;
  return receipts.every(e=>e.sourceCardId===provider.instanceId&&e.playerId===ownerId&&e.toZone==='skill'&&
    e.abilityId===receipts[0]!.abilityId&&parent.abilities.some(a=>a.id===e.abilityId)&&
    (e.type==='card_created'?e.movedCount===1:e.fromZone==='outside_game'));
}
export function amakusaLinkedCandidates(s:GameState,ctx:EffectContext,a:AuthoringAbility,faceup:(id:string)=>boolean):string[]{
  const p=source(s,ctx,a);
  if(!p||bag(s,p.id)[leader]!==p.seat)return [];
  const members=memberIds(s,p.id);
  if(a.id===recruit) return seals(p)<1+members.length?[]:activePlayers(s).filter(x=>x.id!==p.id&&
    !bag(s,x.id)[ever]&&!bag(s,x.id)[due]&&seals(x)<seals(p)).map(x=>x.id);
  if(a.id!==copy)return [];
  return s.cards.filter(c=>{
    const def=s.abilityRuntime!.pack.cards[c.definitionId];
    const owner=s.players.find(x=>x.id===c.ownerPlayerId);
    return members.includes(c.ownerPlayerId)&&c.ownerPlayerId===c.controllerPlayerId&&c.zone==='skill'&&
      originalRedSkill(s,c,c.ownerPlayerId)&&!!def&&'ownerId' in def&&typeof def.ownerId==='string'&&
      (s.abilityRuntime!.pack.characters?.[def.ownerId]?.kind==='master'?def.ownerId===owner?.masterCardId:
        s.abilityRuntime!.pack.characters?.[def.ownerId]?.kind==='servant'&&def.ownerId===owner?.servantCardId)&&faceup(c.instanceId);
  }).map(c=>c.instanceId).sort();
}
export function canRunAmakusaLinked(s:GameState,ctx:EffectContext,a:AuthoringAbility,faceup:(id:string)=>boolean):boolean{
  const p=source(s,ctx,a);
  if(!p)return false;
  if(a.id===init)return ctx.event?.type==='game_start'&&!bag(s,p.id)[leader];
  if(a.id===reward)return amakusaRewardMembers(s,ctx,a).length>0;
  if(a.id===apply)return ctx.event?.type==='round_start'&&ctx.event.id==='round-start:'+s.round.roundNumber&&
    s.players.some(x=>bag(s,x.id)[waiting]===p.seat&&bag(s,x.id)[due]===s.round.roundNumber);
  return amakusaLinkedCandidates(s,ctx,a,faceup).length>0;
}
export function runAmakusaLinked(s:GameState,ctx:EffectContext,a:AuthoringAbility,faceup:(id:string)=>boolean,spend:(amount:number)=>void):false|true|string{
  const p=source(s,ctx,a);
  if(!p||!canRunAmakusaLinked(s,ctx,a,faceup))return false;
  if(a.id===init){
    const players=activePlayers(s).sort((x,y)=>x.seat-y.seat);
    const i=players.findIndex(x=>x.id===p.id);
    bag(s,p.id,true)[leader]=p.seat;
    if(players.length>1)markMember(s,players[(i+1)%players.length]!.id,p.seat);
    return true;
  }
  if(a.id===apply){
    for(const target of s.players){
      const b=bag(s,target.id);
      if(b[waiting]!==p.seat||(b[due]??Infinity)>s.round.roundNumber)continue;
      if(target.status==='active'&&b[due]===s.round.roundNumber&&!b[ever])markMember(s,target.id,p.seat);
      delete b[waiting];delete b[due];
    }
    return true;
  }
  const target=a.id===copy?physicalTarget.id:playerTarget.id;
  const selected=ctx.selections[target];
  if(selected?.length!==1||!amakusaLinkedCandidates(s,ctx,a,faceup).includes(selected[0]!))return false;
  if(a.id===recruit){
    const b=bag(s,selected[0]!,true);const price=1+memberIds(s,p.id).length;
    b[waiting]=p.seat;b[due]=s.round.roundNumber+1;
    spend(price);
    return true;
  }
  const original=s.cards.find(c=>c.instanceId===selected[0])!;
  const r=s.abilityRuntime!;
  const id=copyPrefix+(++r.sequence);
  s.cards.push({instanceId:id,definitionId:original.definitionId,ownerPlayerId:p.id,controllerPlayerId:p.id,zone:'skill',
    visibility:{scope:'owner_only',ownerPlayerId:p.id},generatedBy:ctx.sourceCardId});
  r.cardState[id]={active:false,faceDown:false,playedRound:s.round.roundNumber};
  r.events.push({type:pairType,playerId:p.id,sourceCardId:ctx.sourceCardId,abilityId:copy,cardInstanceId:id,
    visibility:p.id,details:{original:original.instanceId,owner:original.ownerPlayerId,round:String(s.round.roundNumber)}});
  return id;
}
function pairs(s:GameState){return doEventsOfType(s.abilityRuntime!.events,pairType).filter(e=>e.type===pairType&&e.details?.round===String(s.round.roundNumber));}
function used(s:GameState,id:string|undefined){return doSomeEventOfType(s.abilityRuntime!.events,usedType,e=>e.type===usedType&&e.sourceCardId===id&&e.details?.round===String(s.round.roundNumber));}
function validPair(s:GameState,e:SafeEvent,historicalTransfer=false){
  const physical=s.cards.find(c=>c.instanceId===e.cardInstanceId);
  const original=s.cards.find(c=>c.instanceId===e.details?.original);
  const provider=s.cards.find(c=>c.instanceId===e.sourceCardId);
  const p=s.players.find(x=>x.id===e.playerId);
  const def=original&&s.abilityRuntime!.pack.cards[original.definitionId];
  return !!physical&&!!original&&!!provider&&!!p&&p.masterCardId===root&&e.abilityId===copy&&
    physical.instanceId.startsWith(copyPrefix)&&physical.definitionId===original.definitionId&&
    physical.generatedBy===provider.instanceId&&physical.ownerPlayerId===p.id&&physical.controllerPlayerId===p.id&&
    provider.definitionId===root+'.skill.s1a'&&provider.ownerPlayerId===p.id&&provider.controllerPlayerId===p.id&&!provider.generatedBy&&provider.instanceId===p.id+'-'+provider.definitionId&&
    (historicalTransfer||original.ownerPlayerId===e.details?.owner)&&redCopyDefinition(def)&&!!e.details?.owner&&originalRedSkill(s,original,e.details.owner,historicalTransfer);
}
/** Authenticate the physical copy itself, also before its first use or after
 * an earlier round's removal. The same existing copy pair authority applies. */
export function authenticatedAmakusaCopiedPhysical(s:GameState,physical:CardInstance):boolean {
  const r=s.abilityRuntime;
  if(!r||!/^amakusa-public-copy:[1-9][0-9]*$/.test(physical.instanceId))return false;
  const rows=doEventsOfType(r.events,pairType).filter(e=>e.type===pairType&&e.cardInstanceId===physical.instanceId);
  const e=rows[0],round=Number(e?.details?.round);
  if(rows.length!==1||!e||!e.playerId||e.visibility!==e.playerId||
    !Number.isSafeInteger(round)||round<1||round>s.round.roundNumber||String(round)!==e.details?.round||
    (round!==s.round.roundNumber&&physical.zone!=='removed_from_game')||
    !eq(Object.keys(e).sort(),['type','playerId','sourceCardId','abilityId','cardInstanceId','visibility','details'].sort())||
    !eq(Object.keys(e.details).sort(),['original','owner','round'].sort()))return false;
  return validPair(s,e)||isHistoricalAmakusaCopiedSource(s,e.playerId,physical.instanceId,physical.definitionId,round,r.events.length);
}
/** A historical copied-source witness, independent of whether the copied card
 * is currently active or has already expired. Do not treat the instance prefix
 * or the current relationship as authority for a past successful use. */
export function isHistoricalAmakusaCopiedSource(s:GameState,actor:string,sourceId:string,definitionId:string,round:number,beforeIndex:number):boolean{
  const r=s.abilityRuntime;
  if(!r||!sourceId.startsWith(copyPrefix))return false;
  const created=doEventsOfType(r.events,pairType).filter(e=>e.type===pairType&&e.cardInstanceId===sourceId);
  const consumed=doEventsOfType(r.events,usedType).filter(e=>e.type===usedType&&e.sourceCardId===sourceId);
  const pair=created[0],use=consumed[0];
  const usedIndex=use?r.events.indexOf(use):-1;
  const historicalOriginal=pair&&s.cards.find(c=>c.instanceId===pair.details?.original);
  const historicalTransfer=!!historicalOriginal&&!!pair?.details?.owner&&usedIndex>=0&&
    hasHistoricalSakuraOwnershipTransfer(s,historicalOriginal,pair.details.owner,usedIndex);
  if(created.length!==1||consumed.length!==1||!pair||!use||!validPair(s,pair,historicalTransfer)||pair.playerId!==actor||
    pair.visibility!==actor||pair.details?.round!==String(round)||use.playerId!==actor||use.abilityId!==copy||
    use.cardInstanceId!==pair.details.original||use.details?.round!==String(round)||
    !eq(Object.keys(pair).sort(),['type','playerId','sourceCardId','abilityId','cardInstanceId','visibility','details'].sort())||
    !eq(Object.keys(pair.details).sort(),['original','owner','round'].sort())||
    !eq(Object.keys(use).sort(),['type','playerId','sourceCardId','abilityId','cardInstanceId','details'].sort())||
    !eq(Object.keys(use.details).sort(),['round']))return false;
  const physical=s.cards.find(c=>c.instanceId===sourceId),original=s.cards.find(c=>c.instanceId===pair.details!.original);
  const originalOwner=s.players.find(p=>p.id===pair.details!.owner),provider=s.cards.find(c=>c.instanceId===pair.sourceCardId);
  const def=r.pack.cards[definitionId];
  const createdIndex=r.events.indexOf(pair);
  return physical?.definitionId===definitionId&&original?.definitionId===definitionId&&
    !!originalOwner&&originalRedSkill(s,original,originalOwner.id,historicalTransfer)&&!!def&&provider?.instanceId===actor+'-'+root+'.skill.s1a'&&!provider.generatedBy&&
    createdIndex>=0&&usedIndex>createdIndex&&beforeIndex>usedIndex;
}
export function amakusaOriginalLocked(s:GameState,id:string,owner:string):boolean{
  return s.round.activePhase!=='round_end'&&pairs(s).some(e=>e.details?.original===id&&e.details.owner===owner&&used(s,e.cardInstanceId));
}
export function commitAmakusaCopyUse(s:GameState,id:string,actor:string):boolean{
  if(!id.startsWith(copyPrefix)||used(s,id))return true;
  const pair=pairs(s).find(e=>e.cardInstanceId===id);
  if(!pair||pair.playerId!==actor||!validPair(s,pair))return false;
  const originalOwner=pair.details!.owner!;
  const player=s.players.find(p=>p.id===actor)!;
  const b=bag(s,originalOwner);
  if(b[member]===player.seat)delete b[member];
  s.abilityRuntime!.events.push({type:usedType,playerId:actor,sourceCardId:id,abilityId:copy,cardInstanceId:pair.details!.original!,
    details:{round:String(s.round.roundNumber)}});
  return true;
}
export function currentAmakusaCopies(s:GameState):string[]{return pairs(s).flatMap(e=>e.cardInstanceId?[e.cardInstanceId]:[]);}
export function validAmakusaCopyProvenance(s:GameState):boolean{
  const rows=pairs(s);
  return rows.every(e=>validPair(s,e)||!!e.playerId&&!!e.cardInstanceId&&used(s,e.cardInstanceId)&&
      !!s.cards.find(c=>c.instanceId===e.cardInstanceId&&isHistoricalAmakusaCopiedSource(s,e.playerId!,c.instanceId,c.definitionId,s.round.roundNumber,s.abilityRuntime!.events.length)))&&
    new Set(rows.map(e=>e.cardInstanceId)).size===rows.length&&
    s.cards.every(c=>!c.instanceId.startsWith(copyPrefix)||c.zone==='removed_from_game'||rows.some(e=>e.cardInstanceId===c.instanceId))&&
    s.abilityRuntime!.events.every(e=>e.type!==usedType||e.details?.round!==String(s.round.roundNumber)||
      rows.some(row=>row.cardInstanceId===e.sourceCardId&&row.details?.original===e.cardInstanceId&&row.playerId===e.playerId));
}

function rewardReceipt(s:GameState,leaderId:string,memberId:string):string {
  return JSON.stringify(['amakusa-separate-victory',s.round.roundNumber,leaderId,memberId]);
}
export function amakusaRewardMembers(s:GameState,ctx:EffectContext,a:AuthoringAbility):string[] {
  const p=source(s,ctx,a), r=s.abilityRuntime!, event=ctx.event, terminal=r.pendingBattleTerminalEvent;
  const phaseId='battle-phase:'+s.round.roundNumber;
  if(!p||a.id!==reward||event?.type!=='after_battle_ended'||event.id!==phaseId+':after_battle_ended'||
     terminal?.id!==event.id||terminal.battlePhaseResolutionId!==phaseId||event.battlePhaseResolutionId!==phaseId)return [];
  const wins=new Map<string,Set<string>>();
  for(const id of terminal.resultIds??[]){
    const result=r.trustedBattleResultSnapshots?.[id];
    if(!result||result.resultId!==id||result.battlePhaseResolutionId!==phaseId||!doHasProcessedEvent(r.processedEvents, id))continue;
    const scored=terminal.battleOutcomes?.find(outcome=>outcome.battlefieldId===result.battlefieldId &&
      eq([...outcome.winnerPlayerIds].sort(),[...result.winners].sort()));
    if(!scored)continue;
    for(const id of result.winners){
      if(!result.battleParticipantIds.includes(id)||!scored.participantPlayerIds?.includes(id))continue;
      const fields=wins.get(id)??new Set<string>();fields.add(result.battlefieldId);wins.set(id,fields);
    }
  }
  const leaderWins=wins.get(p.id);
  if(!leaderWins?.size)return [];
  return memberIds(s,p.id).filter(id=>!r.abilityUsage[rewardReceipt(s,p.id,id)]&&
    [...(wins.get(id)??[])].some(field=>[...leaderWins].some(ownField=>ownField!==field)));
}
export function settleAmakusaReward(s:GameState,ctx:EffectContext,a:AuthoringAbility,award:(id:string)=>void):void {
  const members=amakusaRewardMembers(s,ctx,a);
  for(const memberId of members){
    s.abilityRuntime!.abilityUsage[rewardReceipt(s,ctx.controllerId,memberId)]=1;
    award(ctx.controllerId);
    award(memberId);
  }
}

export function isCurrentAmakusaVassal(s:GameState,leaderId:string,memberId:string):boolean {
  return memberIds(s,leaderId).includes(memberId);
}

/** Present only the current public identity, never the stored role history or copy choice. */
export function currentAmakusaRole(s: GameState, playerId: string): 'leader' | 'vassal' | undefined {
  if (!s.abilityRuntime) return undefined;
  const leaders = activePlayers(s).filter(p => p.masterCardId === root && bag(s,p.id)[leader] === p.seat);
  if (leaders.some(p => p.id === playerId)) return 'leader';
  if (leaders.some(p => isCurrentAmakusaVassal(s,p.id,playerId))) return 'vassal';
  return undefined;
}