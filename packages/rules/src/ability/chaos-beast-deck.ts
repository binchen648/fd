import { doHasProcessedEvent } from '../do-incremental-capture';
import type { GameState } from '../schema/game';
import { joinAttackArea, appendCommittedAttackProof } from './attack-entry-facts';
import type { CardInstance } from '../schema/card';
import type { AuthoringAbility, EffectContext, PendingDecision, RuleNode } from './types';

export const BEAST_PROVIDER = 'master.chaos.skill.s1';
const CHAOS = 'master.chaos';
const DECK_KEY = 'master.chaos.beasts';
const SETUP = 'definition_side_deck_setup';
const MANA_DRAW = 'definition_side_deck_mana_draw_rule';
const PLAY = 'definition_side_deck_play_action';
const DEVOUR='definition_side_deck_discard_for_mana', WATCH='definition_side_deck_delayed_draw_discard', GIANT='definition_side_deck_battle_loss_draw';
export const BEAST_DEVOUR='chaos.s3.devour', BEAST_WATCH='chaos.s4.watch', BEAST_GIANT='chaos.s6.giant', BEAST_SACRIFICE='chaos.s7.sacrifice';
const UNLIMITED='definition_side_deck_unlimited_play', PAY_DRAW='definition_side_deck_pay_mana_draw';
export const BEAST_ASCENSION='master.chaos.skill.ascension',BEAST_UNLIMITED='chaos.ascension.unlimited',BEAST_PAY_DRAW='chaos.ascension.pay-draw';
const SCRAMBLE='definition_side_deck_one_shot_choice';
export const BEAST_SCRAMBLE='chaos.s17.scramble';
const EMPEROR='definition_side_deck_virtual_command_seal';
export const BEAST_EMPEROR='chaos.s11.emperor';
const EMPEROR_ID=CHAOS+'.skill.s11',NORMAL_SEAL=CHAOS+'.command-spell';
const sealInstance=(id:string)=>'chaos-emperor-seal:'+id;
const BREAKER='forward_move_source_power',DISASTER='discard_location_event_by_vp';
export const BEAST_BREAKER='chaos.s12.breaker',BEAST_DISASTER='chaos.s13.disaster';
export const BEAST_X_TARGET='chaos-beast-cost-x',BEAST_X_ACTION_TARGET='chaos-beast-x-action';
const SHARK='defeat_engaged_definition_controller', PRIMAL='unsealed_engaged_opponent_power_penalty';
export const BEAST_SHARK='chaos.s8.shark',BEAST_PRIMAL='chaos.s15.primal';
export const BEAST_SHARK_TARGET='chaos-beast-shark';
const FEAR = 'same_battlefield_definition_power_zero';
export const BEAST_FEAR='chaos.s9.fear';
const HUNT = 'source_opponent_count_power';
export const BEAST_HUNT='chaos.s2.hunt';
const DISCARD_ALL_POWER = 'definition_side_deck_discard_all_source_power';
export const BEAST_999 = 'chaos.s16.beast999';
export const BEAST_999_POWER = 'chaos.beast999-power';
export function beast999StoredPowerId(value:unknown):string|undefined{
  const card=row(value),face=row(card.cardFace),power=row(face.basePower),ref=row(power.formula);
  if(card.id!==CHAOS+'.skill.s16'||card.cardType!=='master_skill'||(row(card.owner).id??card.ownerId)!==CHAOS||face.cost!==0||
     power.printedExpression!=='X'||!exact(power,['printedExpression','formula'])||
     !exact(ref,['formulaRef','id'])||ref.formulaRef!=='card.storedValue'||ref.id!==BEAST_999_POWER||
     !Array.isArray(card.abilities)||!card.abilities.some(a=>row(a).id===BEAST_999&&validBeastEnvelope(String(card.id),a as AuthoringAbility)))return;
  return BEAST_999_POWER;
}
const IDS = Array.from({length: 15}, (_, i) => CHAOS + '.skill.s' + (i + 2));
const PRIVATE = ['definition_side_deck', 'definition_side_hand', 'definition_side_discard'];
const ACTIVE = ['attack_area', 'field'];
const prefix = 'chaos-beast:';
const quotas = (provider: string) => 'chaos-beast-round:' + provider;
const beastId = (owner: string, definition: string) => prefix + owner + ':' + definition;
const exact=(obj:RuleNode, keys:string[])=>Object.keys(obj).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(obj,k));
const row=(value:unknown)=>value && typeof value==='object' && !Array.isArray(value) ? value as RuleNode : {};
export function isBeastAttackDefinition(value:unknown):boolean{
  const c=row(value);
  return c.cardType==='master_skill'&&(row(c.owner).id??c.ownerId)===CHAOS&&c.initialPlacement==='outside_game'&&
    IDS.includes(String(c.id))&&row(c.playTiming).mode!=='ability_only';
}
export function isBeastSourcingType(value:unknown):boolean {
  return [SETUP,MANA_DRAW,PLAY,DEVOUR,WATCH,GIANT,HUNT,FEAR,SHARK,PRIMAL,BREAKER,DISASTER,DISCARD_ALL_POWER,SCRAMBLE,UNLIMITED,PAY_DRAW,EMPEROR].includes(String(row(value).type));
}
export function validBeastEnvelope(source:string,a:AuthoringAbility):boolean {
  if(!a||!Array.isArray(a.effects)||!Array.isArray(a.execution?.allowedOperations)||!a.activation||!a.lifecycle||!a.limit) return false;
  const declaration = a.kind==='phase_action' && a.effects.length===0 &&
    a.activation.phase==='combat' && a.activation.opens==='controller_combat_action_window' &&
    ['targets','cost','creates','ruleModifiers'].every(key=>Array.isArray((a as unknown as Record<string,unknown>)[key])&&((a as unknown as Record<string,unknown>)[key] as unknown[]).length===0) &&
    Object.keys(a.lifecycle).length===0 && Object.keys(a.limit).length===0 &&
    ((source===CHAOS+'.skill.s6'&&a.id===BEAST_GIANT)||(source===CHAOS+'.skill.s7'&&a.id===BEAST_SACRIFICE));
  if(declaration) return true;
  const e=a.effects[0];
  const giantSettlement = e?.type===GIANT && a.kind==='forced_trigger' && a.activation.trigger==='after_controller_loses_battle' &&
    a.conditions.length===1 && a.conditions[0]?.type==='source_phase_ability_used_this_round' && a.conditions[0]?.abilityId===BEAST_GIANT &&
    Object.keys(a.conditions[0]!).every(key=>['type','abilityId'].includes(key));
  if(a.execution.mode!=='automatic'||a.execution.allowedOperations.length||
      a.effects.length!==1||!e||(![HUNT,FEAR,SHARK,PRIMAL,BREAKER,DISASTER].includes(String(e.type))&&e.deckKey!==DECK_KEY)||
      (!giantSettlement && [a.conditions,a.targets,a.ruleModifiers,a.creates].some(xs=>!Array.isArray(xs)||xs.length))||
      (giantSettlement && [a.targets,a.ruleModifiers,a.creates].some(xs=>!Array.isArray(xs)||xs.length))||
      !Array.isArray(a.cost)||(e.type!==PAY_DRAW&&a.cost.length!==0)||
      Object.keys(a.lifecycle).length||Object.keys(a.limit).length) return false;
  if(e.type===DEVOUR) return source===CHAOS+'.skill.s3'&&a.id===BEAST_DEVOUR&&a.kind==='phase_action'&&a.activation.phase==='action'&&
    a.activation.opens==='controller_action_window'&&a.activation.requiresSourceState==='active'&&
    exact(e,['type','deckKey','maxDiscard','manaPerCard','suppressManaDrawObserver'])&& e.maxDiscard===3&&e.manaPerCard===2&&e.suppressManaDrawObserver===true;
  if(e.type===WATCH) return source===CHAOS+'.skill.s4'&&a.id===BEAST_WATCH&&a.kind==='residual'&&a.activation.trigger==='on_card_played'&&
    exact(e,['type','deckKey','delayRounds','drawCount','discardCount'])&&e.delayRounds===1&&e.drawCount===3&&e.discardCount===2;
  if(e.type===GIANT) {
    const settlement = a.id===BEAST_GIANT+'.settle' && a.kind==='forced_trigger' && giantSettlement;
    const legacy = a.id===BEAST_GIANT && a.kind==='optional_trigger' &&
      a.activation.trigger==='after_controller_loses_battle' && a.responseWindow?.opens==='after_controller_loses_battle' &&
      Array.isArray(a.conditions) && a.conditions.length===0;
    return source===CHAOS+'.skill.s6' && (settlement || legacy) &&
      exact(e,['type','deckKey','count']) && e.count===2;
  }
  if(e.type===HUNT) return source===CHAOS+'.skill.s2'&&a.id===BEAST_HUNT&&a.kind==='phase_action'&&
    a.activation.phase==='combat'&&a.activation.opens==='controller_combat_action_window'&&a.activation.requiresSourceState==='active'&&
    exact(e,['type','amountPerOpponent','requireSameBattlefield'])&&e.amountPerOpponent===1&&e.requireSameBattlefield===true;
  if(e.type===FEAR) return source===CHAOS+'.skill.s9'&&a.id===BEAST_FEAR&&a.kind==='phase_action'&&
    a.activation.phase==='combat'&&a.activation.opens==='controller_combat_action_window'&&a.activation.requiresSourceState==='active'&&
    exact(e,['type','targetDefinitionId','value'])&&e.targetDefinitionId==='basic.luck'&&e.value===0;
  if(e.type===SHARK||e.type===PRIMAL){
    const shark=e.type===SHARK;
    return source===CHAOS+(shark?'.skill.s8':'.skill.s15')&&a.id===(shark?BEAST_SHARK:BEAST_PRIMAL)&&a.kind==='phase_action'&&
      a.activation.phase==='combat'&&a.activation.opens==='controller_combat_action_window'&&a.activation.requiresSourceState==='active'&&
      (shark?exact(e,['type','requiredControlledDefinitionId','targetCount'])&&e.requiredControlledDefinitionId==='basic.preparation'&&e.targetCount===1:
        exact(e,['type','amount','requireNoCommandSealSpendOrUseThisRound'])&&e.amount===3&&e.requireNoCommandSealSpendOrUseThisRound===true);
  }
  if(e.type===BREAKER||e.type===DISASTER){
    const breaker=e.type===BREAKER;
    return source===CHAOS+(breaker?'.skill.s12':'.skill.s13')&&a.id===(breaker?BEAST_BREAKER:BEAST_DISASTER)&&
      a.kind==='phase_action'&&a.activation.phase==='action'&&a.activation.opens==='controller_action_window'&&a.activation.requiresSourceState==='active'&&
      (breaker?exact(e,['type','minX','maxX','powerBase','powerPerX','followMovementArrows'])&&e.minX===1&&e.maxX===3&&e.powerBase===1&&e.powerPerX===1&&e.followMovementArrows===true:
        exact(e,['type','minimumX','vpOffset','requireControllerLocation'])&&e.minimumX===0&&e.vpOffset===2&&e.requireControllerLocation===true);
  }
  if(e.type===DISCARD_ALL_POWER) return source===CHAOS+'.skill.s16'&&a.id===BEAST_999&&a.kind==='residual'&&
    a.activation.trigger==='on_card_played'&&exact(e,['type','deckKey','multiplier','maximum'])&&e.multiplier===2&&e.maximum===10;
  if(e.type===SCRAMBLE) return source===CHAOS+'.skill.s17'&&a.id===BEAST_SCRAMBLE&&a.kind==='phase_action'&&
    a.activation.phase==='action'&&a.activation.opens==='controller_action_window'&&
    exact(e,['type','deckKey','oncePerGame','manaGain','directDraw','victoryPointReward','allowAdjacentMove','allowBonusSideDeckPlay'])&&
    e.oncePerGame===true&&e.manaGain===2&&e.directDraw===1&&e.victoryPointReward===2&&e.allowAdjacentMove===true&&e.allowBonusSideDeckPlay===true;
  if(e.type===UNLIMITED)return source===BEAST_ASCENSION&&a.id===BEAST_UNLIMITED&&a.kind==='passive'&&
    a.activation.trigger==='while_active'&&exact(e,['type','deckKey','unlimited'])&&e.unlimited===true;
  if(e.type===PAY_DRAW)return source===BEAST_ASCENSION&&a.id===BEAST_PAY_DRAW&&a.kind==='phase_action'&&a.activation.phase==='action'&&
    a.activation.opens==='controller_action_window'&&a.cost.length===1&&a.cost[0]?.type==='pay_mana'&&a.cost[0]?.amount===4&&
    exact(a.cost[0]!,['type','amount'])&&exact(e,['type','deckKey','drawCount','suppressManaDrawObserver'])&&
    e.drawCount===1&&e.suppressManaDrawObserver===true;
  if(e.type===EMPEROR)return source===EMPEROR_ID&&a.id===BEAST_EMPEROR&&a.kind==='residual'&&
    a.activation.trigger==='on_card_played'&&exact(e,['type','deckKey','closeSourceAfterUse'])&&e.closeSourceAfterUse===true;
  if(source!==BEAST_PROVIDER)return false;
  if (e.type===SETUP) return a.id==='chaos.s1.setup'&&a.kind==='forced_trigger'&&a.activation.trigger==='game_start'&&
    exact(e,['type','deckKey','definitionIds','shuffle','recycleDiscard','replaceOrdinaryCommandSealsWithVirtual'])&&
    e.shuffle===true&&e.recycleDiscard===true&&e.replaceOrdinaryCommandSealsWithVirtual===true&&
    Array.isArray(e.definitionIds)&&e.definitionIds.length===IDS.length&&e.definitionIds.every((id,i)=>id===IDS[i]);
  if(e.type===MANA_DRAW) return a.id==='chaos.s1.mana-draw'&&a.kind==='passive'&&a.activation.trigger==='while_active'&&
    exact(e,['type','deckKey','divisor','rounding','excludedSourceDefinitionIds'])&&e.divisor===2&&e.rounding==='floor'&&
    Array.isArray(e.excludedSourceDefinitionIds)&&e.excludedSourceDefinitionIds.length===2&&
    e.excludedSourceDefinitionIds[0]===CHAOS+'.skill.s3'&&e.excludedSourceDefinitionIds[1]===CHAOS+'.skill.s17';
  return e.type===PLAY&&a.id==='chaos.s1.play-beast'&&a.kind==='phase_action'&&
    a.activation.phase==='advance'&&a.activation.opens==='controller_action_window'&&
    exact(e,['type','deckKey','usageKey','maxUsesPerRound','costSource'])&&e.usageKey==='chaos.beast.play'&&
    e.maxUsesPerRound===1&&e.costSource==='printed_cost';
}
function provider(s:GameState, owner:string):CardInstance|undefined {
  if(!s.players.some(p=>p.id===owner&&p.masterCardId===CHAOS&&p.status==='active'))return;
  return s.cards.find(c=>c.definitionId===BEAST_PROVIDER&&c.ownerPlayerId===owner&&c.controllerPlayerId===owner&&
    ['skill','field'].includes(c.zone)&&s.abilityRuntime?.cardState[c.instanceId]?.faceDown!==true);
}
function evidence(s:GameState,c:CardInstance):boolean {
  return !!s.players.some(p=>p.id===c.ownerPlayerId&&p.masterCardId===CHAOS)&&
    s.cards.some(p=>p.instanceId===c.generatedBy&&p.ownerPlayerId===c.ownerPlayerId&&p.definitionId===BEAST_PROVIDER)&&
    c.instanceId===beastId(c.ownerPlayerId,c.definitionId)&&IDS.includes(c.definitionId);
}
function cardsIn(s:GameState,owner:string,zone:string):CardInstance[] {
  return s.cards.filter(c=>c.ownerPlayerId===owner&&c.controllerPlayerId===owner&&c.zone===zone&&evidence(s,c));
}
export function isBeastDeckZone(zone:string):boolean{return PRIVATE.includes(zone);}
export function isBeastPoolCard(s:GameState,c:CardInstance):boolean{return evidence(s,c);}
const privateCard=(c:CardInstance)=>{c.visibility={scope:'owner_only',ownerPlayerId:c.ownerPlayerId};};
function resetInPool(s:GameState,c:CardInstance,zone:string):void {
  c.zone=zone;c.controllerPlayerId=c.ownerPlayerId;privateCard(c);
  s.abilityRuntime!.cardState[c.instanceId]={active:false,faceDown:true,playedRound:s.round.roundNumber};
}
export function setupBeastPool(s:GameState,ctx:EffectContext):boolean{
  const p=provider(s,ctx.controllerId),r=s.abilityRuntime;
  if(!p||!r||p.instanceId!==ctx.sourceCardId||ctx.event?.type!=='game_start'||
    !IDS.every(id=>!!r.pack.cards[id])||IDS.some(id=>s.cards.some(c=>c.instanceId===beastId(ctx.controllerId,id))))return false;
  for(const definitionId of IDS){
    const c:CardInstance={instanceId:beastId(ctx.controllerId,definitionId),definitionId,ownerPlayerId:ctx.controllerId,
      controllerPlayerId:ctx.controllerId,zone:PRIVATE[0]!,visibility:{scope:'owner_only',ownerPlayerId:ctx.controllerId},generatedBy:p.instanceId};
    s.cards.push(c);resetInPool(s,c,PRIVATE[0]!);
  }
  const player=s.players.find(q=>q.id===ctx.controllerId)!;
  (player as typeof player & {commandSpells?:number}).commandSpells=0;
  return true;
}
export function observeBeastManaGain(s:GameState,owner:string,amount:number,sourceId?:string):void{
  const p=provider(s,owner),r=s.abilityRuntime;
  if(!p||!r||amount<2||r.cardState[p.instanceId]?.faceDown||
     !r.pack.cards[BEAST_PROVIDER]?.abilities.some(a=>a.id==='chaos.s1.mana-draw'&&validBeastEnvelope(BEAST_PROVIDER,a)))return;
  const definition=sourceId?s.cards.find(c=>c.instanceId===sourceId)?.definitionId:undefined;
  if(definition===CHAOS+'.skill.s3'||definition===CHAOS+'.skill.s17')return;
  drawBeasts(s,owner,Math.floor(amount/2));
}
export function drawBeasts(s:GameState,owner:string,amount:number):void{
  const r=s.abilityRuntime;
  if(!r||!provider(s,owner))return;
  let drawn=0;
  for(let i=0;i<amount;i++){
    let pool=cardsIn(s,owner,PRIVATE[0]!);
    if(!pool.length){for(const c of cardsIn(s,owner,PRIVATE[2]!))resetInPool(s,c,PRIVATE[0]!);pool=cardsIn(s,owner,PRIVATE[0]!);}
    if(!pool.length)break;
    let x=r.randomState;x^=x<<13;x^=x>>>17;x^=x<<5;r.randomState=x>>>0;
    const drawnCard=pool[Math.floor(r.randomState/0x100000000*pool.length)]!;
    resetInPool(s,drawnCard,PRIVATE[1]!);drawn++;
    r.events.push({type:'visual_side_deck_draw_committed',playerId:owner,visibility:owner,cardInstanceId:drawnCard.instanceId});
  }
  if(drawn)r.events.push({type:'definition_side_deck_drawn',playerId:owner,delta:drawn});
}
export function revealedBeastAscension(s:GameState,owner:string):CardInstance|undefined{
  const r=s.abilityRuntime;
  if(!r||!provider(s,owner))return;
  return s.cards.find(c=>c.definitionId===BEAST_ASCENSION&&c.instanceId==='master-ascension:'+owner+':'+BEAST_ASCENSION&&
    c.ownerPlayerId===owner&&c.controllerPlayerId===owner&&c.zone==='skill'&&c.visibility.scope==='public'&&
    r.cardState[c.instanceId]?.faceDown===false&&
    r.pack.cards[BEAST_ASCENSION]?.abilities.some(a=>a.id===BEAST_UNLIMITED&&validBeastEnvelope(BEAST_ASCENSION,a)));
}
export function canPayBeastAscension(s:GameState,ctx:EffectContext):boolean{
  return ctx.abilityId===BEAST_PAY_DRAW&&!ctx.event&&s.round.activePhase==='action'&&
    revealedBeastAscension(s,ctx.controllerId)?.instanceId===ctx.sourceCardId&&
    (cardsIn(s,ctx.controllerId,PRIVATE[0]!).length+cardsIn(s,ctx.controllerId,PRIVATE[2]!).length)>0;
}
export function mappedBeastVariableFee(card:unknown):AuthoringAbility|undefined{
  const src=row(card),cost=row(row(src.cardFace).cost),formula=row(cost.formula),id=String(src.id);
  if(![CHAOS+'.skill.s12',CHAOS+'.skill.s13'].includes(id)||(row(src.owner).id??src.ownerId)!==CHAOS||src.cardType!=='master_skill'||
    !exact(cost,['printedExpression','formula'])||cost.printedExpression!=='X'||!exact(formula,['var'])||formula.var!=='beast.paid_x'||
    !Array.isArray(src.abilities))return;
  return (src.abilities as AuthoringAbility[]).find(a=>[BEAST_BREAKER,BEAST_DISASTER].includes(a.id)&&validBeastEnvelope(id,a));
}
function variableChoices(s:GameState,c:CardInstance):number[]{
  const ability=mappedBeastVariableFee(s.abilityRuntime?.pack.cards[c.definitionId]);if(!ability)return [];
  const e=ability.effects[0]!,hand=cardsIn(s,c.controllerPlayerId,PRIVATE[1]!).length-1,
    min=Number(e.minX??e.minimumX),max=Math.min(hand,Number(e.maxX??hand));
  return max<min?[]:Array.from({length:max-min+1},(_,i)=>min+i);
}
export function paidBeastVariableFee(s:GameState,c:CardInstance):number|undefined{
  const ability=mappedBeastVariableFee(s.abilityRuntime?.pack.cards[c.definitionId]),r=s.abilityRuntime;
  const seq=r?.cardState[c.instanceId]?.playedAtSequence;
  if(!ability||!r||!Number.isSafeInteger(seq)||!evidence(s,c))return;
  const rec=r.events.find(e=>e.type==='definition_side_deck_played'&&e.cardInstanceId===c.instanceId&&e.playerId===c.controllerPlayerId&&
    e.details?.round===String(s.round.roundNumber)&&e.details?.playSequence===String(seq));
  const amount=Number(rec?.details?.chosenX),e=ability.effects[0]!;
  return Number.isSafeInteger(amount)&&amount>=Number(e.minX??e.minimumX)&&amount<=Number(e.maxX??14)?amount:undefined;
}
function costOf(s:GameState,c:CardInstance,choiceX?:string):number|undefined{
  if([12,13].some(i=>c.definitionId===CHAOS+'.skill.s'+i)){
    if(choiceX===undefined||!/^x:(0|[1-9][0-9]*)$/.test(choiceX))return;
    const amount=Number(choiceX.slice(2));return variableChoices(s,c).includes(amount)?amount:undefined;
  }
  const definition=s.abilityRuntime?.pack.cards[c.definitionId];
  if(c.definitionId===CHAOS+'.skill.s16'&&!(beast999StoredPowerId(definition)))return;
  const val=s.abilityRuntime?.pack.cards[c.definitionId]?.cardFace.cost;
  if(typeof val==='number'&&Number.isSafeInteger(val)&&val>=0)return val;
}
const CONTEST_SEAL_MAX=3;
// A legacy value of 1 still represents one seal actually used, not all three.
function scrambleUsed(sourceCardId:string):string{return 'chaos-scramble:spent:'+sourceCardId;}
function scrambleSpent(s:GameState,sourceCardId:string):number{
  const count=s.abilityRuntime?.abilityUsage[scrambleUsed(sourceCardId)]??0;
  return Number.isSafeInteger(count)&&count>=0 ? Math.min(CONTEST_SEAL_MAX,count) : CONTEST_SEAL_MAX;
}
export function projectContestSeals(s:GameState,id:string):{remaining:number;max:number}|undefined{
  if(!s.players.some(p=>p.id===id&&p.masterCardId===CHAOS))return;
  const source=s.cards.find(c=>c.definitionId===CHAOS+'.skill.s17'&&c.ownerPlayerId===id&&c.controllerPlayerId===id);
  if(!source)return;
  return {remaining:emperorSealLink(s,id)?0:CONTEST_SEAL_MAX-scrambleSpent(s,source.instanceId),max:CONTEST_SEAL_MAX};
}
export function activeScrambleAbility(s:GameState,ctx:EffectContext):AuthoringAbility|undefined {
  const r=s.abilityRuntime,p=provider(s,ctx.controllerId),c=s.cards.find(q=>q.instanceId===ctx.sourceCardId);
  if(!p||!r||!c||ctx.event||ctx.abilityId!==BEAST_SCRAMBLE||c.definitionId!==CHAOS+'.skill.s17'||
     c.ownerPlayerId!==ctx.controllerId||c.controllerPlayerId!==ctx.controllerId||c.zone!=='skill')return;
  return r.pack.cards[c.definitionId]?.abilities.find(a=>a.id===ctx.abilityId&&validBeastEnvelope(c.definitionId,a));
}
function canScramble(s:GameState,ctx:EffectContext):boolean {
  return s.round.activePhase==='action'&&!!activeScrambleAbility(s,ctx)&&scrambleSpent(s,ctx.sourceCardId)<CONTEST_SEAL_MAX;
}
export function consumeScramble(s:GameState,ctx:EffectContext):boolean {
  if(!canScramble(s,ctx))return false;
  const before=CONTEST_SEAL_MAX-scrambleSpent(s,ctx.sourceCardId),r=s.abilityRuntime!;
  r.abilityUsage[scrambleUsed(ctx.sourceCardId)]=CONTEST_SEAL_MAX-before+1;
  r.events.push({type:'chaos_contest_seal_spent',playerId:ctx.controllerId,visibility:ctx.controllerId,sourceCardId:ctx.sourceCardId,
    abilityId:BEAST_SCRAMBLE,before,after:before-1,delta:-1});
  return true;
}
export const BEAST_SCRAMBLE_TARGET='chaos-beast-scramble';
export function scrambleDecision(s:GameState,ctx:EffectContext,id:string,moves:string[]):PendingDecision|undefined {
  if(!/^chaos-beast-scramble-[1-9][0-9]*$/.test(id)||!canScramble(s,ctx))return;
  const bare={sourceCardId:ctx.sourceCardId,controllerId:ctx.controllerId,abilityId:BEAST_SCRAMBLE,variables:{},selections:{}};
  const candidates=['mana','victory',...(beastPlayCandidates(s,bare).length?['beast']:[]),...moves.map(x=>'move:'+x)];
  return {id,controllerId:ctx.controllerId,target:{id:BEAST_SCRAMBLE_TARGET,type:'choice',count:{min:1,max:1}},candidates,min:1,max:1,context:bare,remainingEffects:[]};
}
export function beastPlayCandidates(s:GameState,ctx:EffectContext):string[]{
  const p=provider(s,ctx.controllerId),r=s.abilityRuntime;
  if(!p||!r||ctx.event)return [];
  if(ctx.abilityId===BEAST_SCRAMBLE){if(!canScramble(s,ctx))return [];}
  else if(p.instanceId!==ctx.sourceCardId||ctx.abilityId!=='chaos.s1.play-beast'||
      s.round.activePhase!=='advance'||(r.abilityUsage[quotas(p.instanceId)]===s.round.roundNumber&&!revealedBeastAscension(s,ctx.controllerId)))return [];
  const hand=cardsIn(s,ctx.controllerId,PRIVATE[1]!);
  return hand.filter(c=>{const cost=costOf(s,c);return variableChoices(s,c).length>0||(cost!==undefined&&cost<hand.length);}).map(c=>c.instanceId);
}
const PLAY_TARGET='chaos-beast-play',PAY_TARGET='chaos-beast-pay';
export const BEAST_DEVOUR_TARGET='chaos-beast-devour', BEAST_WATCH_TARGET='chaos-beast-watch';
export function isBeastDecision(d:PendingDecision):boolean{return [PLAY_TARGET,PAY_TARGET,BEAST_DEVOUR_TARGET,BEAST_WATCH_TARGET,BEAST_SCRAMBLE_TARGET,BEAST_SHARK_TARGET,BEAST_X_TARGET,BEAST_X_ACTION_TARGET].includes(String(d.target.id));}
export function beastChooseX(s:GameState,ctx:EffectContext,id:string,selected:string):PendingDecision|undefined{
  if(!/^chaos-beast-x-[1-9][0-9]*$/.test(id)||!beastPlayCandidates(s,ctx).includes(selected))return;
  const c=s.cards.find(c=>c.instanceId===selected),choices=c?variableChoices(s,c):[];
  if(!choices.length)return;
  const context:EffectContext={sourceCardId:ctx.sourceCardId,controllerId:ctx.controllerId,abilityId:ctx.abilityId,variables:{},selections:{beast:[selected]}};
  return {id,controllerId:ctx.controllerId,target:{id:BEAST_X_TARGET,type:'choice',count:{min:1,max:1}},candidates:choices.map(x=>'x:'+x),
    min:1,max:1,context,remainingEffects:[]};
}
export function beastDecision(s:GameState,ctx:EffectContext,id:string,selected?:string,choiceX?:string):PendingDecision|undefined{
  if(!/^chaos-beast-(?:pick|pay)-[1-9][0-9]*$/.test(id))return;
  const potential=beastPlayCandidates(s,ctx);
  if(!potential.length)return;
  const isPayment=selected!==undefined;
  if(isPayment&&(!id.startsWith('chaos-beast-pay-')||!potential.includes(selected)))return;
  if(!isPayment&&!id.startsWith('chaos-beast-pick-'))return;
  const c=isPayment?s.cards.find(q=>q.instanceId===selected):undefined,n=c?costOf(s,c,choiceX):1;
  if(typeof n!=='number'||n<=0)return;
  const context:EffectContext={...ctx,selections:isPayment?{beast:[selected!],...(choiceX?{beastX:[choiceX]}:{})}:{}};
  return {id,controllerId:ctx.controllerId,target:{id:isPayment?PAY_TARGET:PLAY_TARGET,type:'card_instance',count:{min:n,max:n}},
    candidates:isPayment?cardsIn(s,ctx.controllerId,PRIVATE[1]!).filter(q=>q.instanceId!==selected).map(q=>q.instanceId):potential,
    min:n,max:n,context,remainingEffects:[]};
}
export function expectedBeastDecision(s:GameState,d:PendingDecision,moves:string[]=[]):PendingDecision|undefined {
  if(d.target.id===BEAST_SCRAMBLE_TARGET)return scrambleDecision(s,d.context,d.id,moves);
  if(d.target.id===BEAST_DEVOUR_TARGET||d.target.id===BEAST_WATCH_TARGET)return beastDiscardDecision(s,d.context,d.id);
  if(d.target.id===BEAST_X_TARGET)return beastChooseX(s,d.context,d.id,d.context.selections.beast?.[0]??'');
  return beastDecision(s,d.context,d.id,d.target.id===PAY_TARGET?d.context.selections.beast?.[0]:undefined,d.context.selections.beastX?.[0]);
}
export function commitBeastPlay(s:GameState,ctx:EffectContext,instanceId:string,payment:string[]):boolean{
  if(!beastPlayCandidates(s,ctx).includes(instanceId))return false;
  const hand=cardsIn(s,ctx.controllerId,PRIVATE[1]!),c=hand.find(q=>q.instanceId===instanceId)!;
  const n=costOf(s,c,ctx.selections.beastX?.[0]),r=s.abilityRuntime!;
  if(payment.length!==n||new Set(payment).size!==n||payment.some(id=>id===instanceId||!hand.some(q=>q.instanceId===id)))return false;
  for(const q of hand)if(payment.includes(q.instanceId))resetInPool(s,q,PRIVATE[2]!);
  joinAttackArea(s,c);c.visibility={scope:'public'};
  r.cardState[instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber,playedAtSequence:++r.sequence,paidManaOnPlay:0,revealedByFaceUpPlay:true};
  if(ctx.abilityId===BEAST_SCRAMBLE)consumeScramble(s,ctx);
  else r.abilityUsage[quotas(ctx.sourceCardId)]=s.round.roundNumber;
  const event={type:'definition_side_deck_played',playerId:ctx.controllerId,sourceCardId:ctx.sourceCardId,cardInstanceId:instanceId,
    ...(ctx.selections.beastX?.[0]?{details:{round:String(s.round.roundNumber),playSequence:String(r.sequence),chosenX:String(n),attackPlayIndex:String(r.attackPlayFacts?.length??0)}}:{})};
  if(event.details)appendCommittedAttackProof(s,event);else r.events.push(event);
  return true;
}
export function openEmperorSeal(s:GameState,ctx:EffectContext):void {
  const r=s.abilityRuntime,e=ctx.event,c=activeBeastSource(s,ctx);
  if(!r||!c||c.definitionId!==EMPEROR_ID||e?.type!=='on_card_played'||e.sourceCardId!==c.instanceId||e.playerId!==ctx.controllerId||
      !doHasProcessedEvent(r.processedEvents, e.id)||!r.attackPlayFacts?.some(p=>p.round===s.round.roundNumber&&p.instanceId===c.instanceId&&p.playerId===ctx.controllerId&&!p.faceDown))return;
  const pid=ctx.controllerId,scramble=s.cards.find(q=>q.definitionId===CHAOS+'.skill.s17'&&q.ownerPlayerId===pid&&q.controllerPlayerId===pid&&q.zone==='skill');
  const sealId=sealInstance(pid),old=s.cards.find(q=>q.instanceId===sealId);
  if(!scramble||scrambleSpent(s,scramble.instanceId)>=CONTEST_SEAL_MAX||old?.zone==='skill'||
     r.pack.cards[NORMAL_SEAL]?.cardType!=='command_spell')return;
  const player=s.players.find(p=>p.id===pid);
  if(!player||player.status!=='active')return;
  if(old){old.zone='skill';old.visibility={scope:'public'};old.generatedBy=c.instanceId;}
  else s.cards.push({instanceId:sealId,definitionId:NORMAL_SEAL,ownerPlayerId:pid,controllerPlayerId:pid,zone:'skill',visibility:{scope:'public'},generatedBy:c.instanceId});
  r.cardState[sealId]={active:false,faceDown:false,playedRound:s.round.roundNumber};
  scramble.zone='removed_from_game';
  scramble.visibility={scope:'public'};
  const tray=player as typeof player&{commandSpells?:number};
  const converted=CONTEST_SEAL_MAX-scrambleSpent(s,scramble.instanceId);
  tray.commandSpells=(tray.commandSpells??0)+converted;
  r.abilityUsage[sealId]=0;
  r.events.push({type:'chaos_emperor_seal_replaced',playerId:pid,sourceCardId:c.instanceId,abilityId:BEAST_EMPEROR,
    cardInstanceId:sealId,details:{scrambleId:scramble.instanceId,round:String(s.round.roundNumber),converted:String(converted)}});
}
function emperorSealLink(s:GameState,id:string){
  const r=s.abilityRuntime,c=s.cards.find(q=>q.instanceId===sealInstance(id)&&q.definitionId===NORMAL_SEAL&&q.ownerPlayerId===id&&q.controllerPlayerId===id&&q.zone==='skill');
  if(!r||!c)return;
  const src=s.cards.find(q=>q.instanceId===c.generatedBy&&q.definitionId===EMPEROR_ID&&q.ownerPlayerId===id&&q.controllerPlayerId===id&&
    evidence(s,q)&&ACTIVE.includes(q.zone)&&r.cardState[q.instanceId]?.active&&!r.cardState[q.instanceId]?.faceDown);
  if(!src)return;
  let receipt: typeof r.events[number] | undefined;
  for(let index=r.events.length-1;index>=0;index--){
    const event=r.events[index];
    if(event?.type==='chaos_emperor_seal_replaced'&&event.playerId===id&&event.sourceCardId===src.instanceId&&
       event.cardInstanceId===c.instanceId&&event.abilityId===BEAST_EMPEROR){
      receipt=event;break;
    }
  }
  const scramble=s.cards.find(q=>q.instanceId===receipt?.details?.scrambleId&&q.definitionId===CHAOS+'.skill.s17'&&q.ownerPlayerId===id&&q.controllerPlayerId===id&&q.zone==='removed_from_game');
  if(receipt&&scramble){
    const converted=Number(receipt.details?.converted??1);
    if(!Number.isSafeInteger(converted)||converted<1||converted>CONTEST_SEAL_MAX)return;
    const spent=r.abilityUsage[c.instanceId]??0;
    if(!Number.isSafeInteger(spent)||spent<0||spent>converted)return;
    return {seal:c,src,scramble,converted,spent};
  }
}
export function emperorResidueActive(s:GameState,c:CardInstance):boolean {
  return c.definitionId===EMPEROR_ID&&emperorSealLink(s,c.ownerPlayerId)?.src.instanceId===c.instanceId;
}
function retireEmperorSeal(s:GameState,id:string,used:boolean):CardInstance|undefined{
  const linked=emperorSealLink(s,id),r=s.abilityRuntime;if(!linked||!r)return;
  const {seal,src,scramble,converted,spent}=linked;
  seal.zone='removed_from_game';seal.visibility={scope:'public'};
  const player=s.players.find(p=>p.id===id);
  const tray=player as (typeof player&{commandSpells?:number})|undefined;
  if(tray)tray.commandSpells=Math.max(0,(tray.commandSpells??0)-(converted-spent));
  if(scrambleSpent(s,scramble.instanceId)<CONTEST_SEAL_MAX){
    scramble.zone='skill';scramble.visibility={scope:'public'};
  }
  delete r.abilityUsage[seal.instanceId];
  r.events.push({type:used?'chaos_emperor_seal_used':'chaos_emperor_seal_revoked',playerId:id,sourceCardId:src.instanceId,
    cardInstanceId:seal.instanceId,abilityId:BEAST_EMPEROR});
  return src;
}
export function noteEmperorActualUse(s:GameState,id:string,sealId:string,amount:number):void{
  if(sealId!==sealInstance(id)||amount<=0)return;
  const linked=emperorSealLink(s,id),r=s.abilityRuntime;if(!linked||!r)return;
  const spent=Math.min(linked.converted-linked.spent,amount);
  r.abilityUsage[sealId]=linked.spent+spent;
  r.abilityUsage[scrambleUsed(linked.scramble.instanceId)]=Math.min(CONTEST_SEAL_MAX,scrambleSpent(s,linked.scramble.instanceId)+spent);
}
export function closeEmperorAtActionEnd(s:GameState,id:string):void{
  if(!emperorSealLink(s,id)?.spent)return;
  const closed=retireEmperorSeal(s,id,true);
  if(closed)resetInPool(s,closed,PRIVATE[2]!);
}
export function returnBeastToDiscard(s:GameState,c:CardInstance):boolean {
  if(!evidence(s,c)||!ACTIVE.includes(c.zone))return false;
  if(emperorResidueActive(s,c))retireEmperorSeal(s,c.ownerPlayerId,false);
  resetInPool(s,c,PRIVATE[2]!);return true;
}
export function validBeastCustodyForRestore(s:GameState):boolean{
  for(const c of s.cards.filter(c=>c.definitionId===NORMAL_SEAL)){
    if(c.instanceId!==sealInstance(c.ownerPlayerId)||c.ownerPlayerId!==c.controllerPlayerId||
       c.visibility.scope!=='public'||!['skill','removed_from_game'].includes(c.zone))return false;
    if(c.zone==='skill'&&!emperorSealLink(s,c.ownerPlayerId))return false;
    if(c.zone==='removed_from_game'&&!s.abilityRuntime?.events.some(e=>e.cardInstanceId===c.instanceId&&
       e.sourceCardId===c.generatedBy&&e.playerId===c.ownerPlayerId&&['chaos_emperor_seal_used','chaos_emperor_seal_revoked'].includes(e.type)))return false;
  }
  for(const provider of s.cards.filter(c=>c.definitionId===BEAST_PROVIDER)){
    if(!IDS.every(definitionId=>s.cards.some(c=>c.instanceId===beastId(provider.ownerPlayerId,definitionId)&&c.generatedBy===provider.instanceId)))return false;
  }
  for(const c of s.cards){
    if(!c.instanceId.startsWith(prefix)&&!PRIVATE.includes(c.zone))continue;
    const p=s.cards.find(q=>q.instanceId===c.generatedBy&&q.definitionId===BEAST_PROVIDER&&q.ownerPlayerId===c.ownerPlayerId);
    if(!p||!s.players.some(q=>q.id===p.ownerPlayerId&&q.masterCardId===CHAOS)||!IDS.includes(c.definitionId)||
      c.instanceId!==beastId(c.ownerPlayerId,c.definitionId)||!s.abilityRuntime?.pack.cards[c.definitionId]||
      c.controllerPlayerId!==c.ownerPlayerId||![...PRIVATE,...ACTIVE].includes(c.zone))return false;
    const info=s.abilityRuntime.cardState[c.instanceId];
    if(!info|| (PRIVATE.includes(c.zone)? c.visibility.scope!=='owner_only'||c.visibility.ownerPlayerId!==c.ownerPlayerId||info.active||!info.faceDown :
      c.visibility.scope!=='public'||!info.active||info.faceDown))return false;
    if(IDS.some(id=>!s.cards.some(q=>q.instanceId===beastId(c.ownerPlayerId,id)&&q.generatedBy===p.instanceId)))return false;
  }
  return true;
}

export function activeBeastSource(s:GameState,ctx:EffectContext):CardInstance|undefined{
  const r=s.abilityRuntime,c=s.cards.find(q=>q.instanceId===ctx.sourceCardId);
  if(!r||!c||!provider(s,ctx.controllerId)||c.ownerPlayerId!==ctx.controllerId||c.controllerPlayerId!==ctx.controllerId||!evidence(s,c)||
     !ACTIVE.includes(c.zone)||r.cardState[c.instanceId]?.active!==true||r.cardState[c.instanceId]?.faceDown)return;
  const a=r.pack.cards[c.definitionId]?.abilities.find(q=>q.id===ctx.abilityId);
  if(a&&validBeastEnvelope(c.definitionId,a))return c;
}
const beastUse=(kind:string,source:string)=>'chaos-beast:'+kind+':'+source;
export function beastDiscardDecision(s:GameState,ctx:EffectContext,id:string):PendingDecision|undefined{
  const r=s.abilityRuntime;if(!r||ctx.event)return;
  const due=ctx.abilityId===BEAST_WATCH;
  const source=s.cards.find(c=>c.instanceId===ctx.sourceCardId);
  if(due){
    if(!/^chaos-beast-watch-[1-9][0-9]*$/.test(id)||s.round.activePhase!=='preparation'||!source||!provider(s,ctx.controllerId)||
       source.definitionId!==CHAOS+'.skill.s4'||source.ownerPlayerId!==ctx.controllerId||!evidence(s,source)||
       r.abilityUsage[beastUse('watch-drawn',ctx.sourceCardId)]!==s.round.roundNumber)return;
  }else if(ctx.abilityId!==BEAST_DEVOUR||!/^chaos-beast-devour-[1-9][0-9]*$/.test(id)||s.round.activePhase!=='action'||
    !activeBeastSource(s,ctx)||r.abilityUsage[beastUse('devour',ctx.sourceCardId)]===s.round.roundNumber)return;
  const candidates=cardsIn(s,ctx.controllerId,PRIVATE[1]!).map(c=>c.instanceId);
  const max=Math.min(due?2:3,candidates.length),min=due?max:0;if(!max)return;
  return {id,controllerId:ctx.controllerId,target:{id:due?BEAST_WATCH_TARGET:BEAST_DEVOUR_TARGET,type:'card_instance',count:{min,max}},
    candidates,min,max,context:{sourceCardId:ctx.sourceCardId,controllerId:ctx.controllerId,abilityId:ctx.abilityId,variables:{},selections:{}},remainingEffects:[]};
}
export function commitBeastDiscard(s:GameState,d:PendingDecision,selected:string[]):void{
  const ctx=d.context,r=s.abilityRuntime!;
  const due=d.target.id===BEAST_WATCH_TARGET;
  for(const c of cardsIn(s,ctx.controllerId,PRIVATE[1]!))if(selected.includes(c.instanceId))resetInPool(s,c,PRIVATE[2]!);
  if(due)delete r.abilityUsage[beastUse('watch-drawn',ctx.sourceCardId)];
  else r.abilityUsage[beastUse('devour',ctx.sourceCardId)]=s.round.roundNumber;
}
export function scheduleBeastWatch(s:GameState,ctx:EffectContext):void{
  const r=s.abilityRuntime!,e=ctx.event,c=activeBeastSource(s,ctx);
  if(!c||e?.type!=='on_card_played'||e.sourceCardId!==c.instanceId||e.playerId!==ctx.controllerId||
     !r.attackPlayFacts?.some(p=>p.round===s.round.roundNumber&&p.instanceId===c.instanceId&&p.playerId===ctx.controllerId&&!p.faceDown))return;
  const key=beastUse('watch-due',c.instanceId);
  if(!r.abilityUsage[key])r.abilityUsage[key]=s.round.roundNumber+1;
}
export function startBeastWatchPreparation(s:GameState,makeId:()=>string):void{
  const r=s.abilityRuntime,round=s.round.roundNumber;if(!r||r.pendingDecision||s.round.activePhase!=='preparation')return;
  for(const c of s.cards.filter(q=>q.definitionId===CHAOS+'.skill.s4'&&evidence(s,q))){
    const key=beastUse('watch-due',c.instanceId);if(r.abilityUsage[key]!==round)continue;
    delete r.abilityUsage[key];if(!provider(s,c.ownerPlayerId))continue;
    drawBeasts(s,c.ownerPlayerId,3);
    const drawn=beastUse('watch-drawn',c.instanceId);r.abilityUsage[drawn]=round;
    const d=beastDiscardDecision(s,{sourceCardId:c.instanceId,controllerId:c.ownerPlayerId,abilityId:BEAST_WATCH,variables:{},selections:{}},makeId());
    if(d){r.pendingDecision=d;return;}delete r.abilityUsage[drawn];
  }
}
function nextBeastBattleLossSource(s:GameState,ctx:EffectContext):CardInstance|undefined{
  const r=s.abilityRuntime!,e=ctx.event,c=activeBeastSource(s,ctx);
  if(!c||e?.type!=='after_controller_loses_battle'||!e.resultId||e.id!==e.resultId+':lose:'+ctx.controllerId||
     e.playerId!==ctx.controllerId||!doHasProcessedEvent(r.processedEvents, e.id))return;
  const f=r.trustedBattleResultSnapshots?.[e.resultId];
  if(!f||f.battlePhaseResolutionId!=='battle-phase:'+s.round.roundNumber||e.battlePhaseResolutionId!==f.battlePhaseResolutionId||
     e.battleId!==f.battleId||e.battlefieldId!==f.battlefieldId||
     !f.loserIds.includes(ctx.controllerId)||f.winners.includes(ctx.controllerId))return;
  return r.abilityUsage[beastUse('giant',c.instanceId)]===s.round.roundNumber?undefined:c;
}

export function canSettleBeastBattleLoss(s:GameState,ctx:EffectContext):boolean{
  return !!nextBeastBattleLossSource(s,ctx);
}

export function settleBeastBattleLoss(s:GameState,ctx:EffectContext):void{
  const c=nextBeastBattleLossSource(s,ctx);
  if(!c)return;
  s.abilityRuntime!.abilityUsage[beastUse('giant',c.instanceId)]=s.round.roundNumber;
  drawBeasts(s,ctx.controllerId,2);
}
export function settleBeast999(s:GameState,ctx:EffectContext):void{
  const r=s.abilityRuntime,e=ctx.event,c=activeBeastSource(s,ctx);
  if(!r||!c||e?.type!=='on_card_played'||e.sourceCardId!==c.instanceId||e.playerId!==ctx.controllerId||
     !doHasProcessedEvent(r.processedEvents, e.id)||
     !r.attackPlayFacts?.some(p=>p.round===s.round.roundNumber&&p.instanceId===c.instanceId&&p.playerId===ctx.controllerId&&!p.faceDown))return;
  const key=beastUse('beast999',c.instanceId);
  if(r.abilityUsage[key]===s.round.roundNumber)return;
  if(!beast999StoredPowerId(r.pack.cards[c.definitionId]))return;
  const hand=cardsIn(s,ctx.controllerId,PRIVATE[1]!);
  for(const q of hand)resetInPool(s,q,PRIVATE[2]!);
  (r.cardState[c.instanceId]!.values ??= Object.create(null))[BEAST_999_POWER]=Math.min(10,2*hand.length);
  r.abilityUsage[key]=s.round.roundNumber;
}
