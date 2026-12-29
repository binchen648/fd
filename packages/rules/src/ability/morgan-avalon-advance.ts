import {effectiveCardDefinition} from './temporary-attacks';
import { processedKeysWithPrefix, doHasProcessedEvent, appendProcessedKey } from '../do-incremental-capture';
import type {GameState} from '../schema/game';
import type {AuthoringAbility, RuleNode, RulerSealBinding, SafeEvent} from './types';
import {hostOperations} from './types';
import {unspentRulerSealBindings} from './ruler-seal';
import { getEffectiveCardAttributes } from './card-instance-state';
import { cardMatchesSourceAttribute, sameColorTokenAttribute } from './color-token';

export const MORGAN_AVALON='servant.morgan.skill.sc-morgan-2';
export const MORGAN_AVALON_ABILITY=MORGAN_AVALON+'.advance-veil';
export const MORGAN_AVALON_PRINT='被动/前哨阶段：花费一枚令咒或裁决者令咒，本回合摩根成为【狂战士】且她的魔术攻击与【远隔操作】获得宝具属性和+3威力。';
const RECEIPT='morgan_avalon_seal_paid';
const DISTANT_OPERATION='basic.preparation';

function isExactMarker(a:AuthoringAbility):boolean {
  return a.id===MORGAN_AVALON_ABILITY && a.printedClause===MORGAN_AVALON_PRINT && a.kind==='phase_action' &&
    a.activation.phase==='advance' && a.activation.opens==='controller_action_window' && Object.keys(a.activation).length===2 &&
    a.lifecycle.duration==='this_round' && Object.keys(a.lifecycle).length===1 &&
    a.execution.mode==='automatic' && Object.keys(a.execution).length===2 &&
    (a.execution.allowedOperations.length===0 || (a.execution.allowedOperations.length===hostOperations.length &&
      hostOperations.every((op,i)=>a.execution.allowedOperations[i]===op))) &&
    !a.cost.length && !a.targets.length && !a.effects.length && !a.conditions.length && !a.creates.length &&
    !a.ruleModifiers.length && !a.bindings?.length && Object.keys(a.limit).length===0 && Object.keys(a.visibility).length===0 &&
    Object.keys(a.responseWindow).length===2 && a.responseWindow.order==='turn_order' && a.responseWindow.passBehavior==='decline_this_window';
}

function authenticSource(s:GameState, actor:string) {
  const r=s.abilityRuntime, d=r?.pack.cards[MORGAN_AVALON];
  if(!r || d?.cardType!=='servant_skill' || d.playTiming.mode!=='ability_only' ||
     d.cardFace.cost!==undefined || d.cardFace.basePower!==undefined ||
     !Array.isArray(d.cardFace.attributes) || d.cardFace.attributes.length!==1 || d.cardFace.attributes[0]!=='宝具' ||
     d.abilities.length!==1 || !d.abilities.some(isExactMarker) ||
     !s.players.some(p=>p.id===actor && p.servantCardId==='servant.morgan')) return;
  const matches=s.cards.filter(c=>c.definitionId===MORGAN_AVALON && c.ownerPlayerId===actor &&
    c.generatedBy===undefined && r.cardState[c.instanceId]?.temporaryAttack===undefined);
  return matches.length===1 ? matches[0] : undefined;
}

function stamp(e:SafeEvent):string {
  return 'morgan-avalon-seal:'+JSON.stringify([e.playerId,e.sourceCardId,e.abilityId,e.resource,e.delta,e.before,e.after,e.details?.round,
    ...(e.details?.rulerSealId ? [e.details.rulerSealId,e.details.boundPlayerId] : [])]);
}

function validReceipt(s:GameState,e:SafeEvent):boolean {
  const source=e.playerId && authenticSource(s,e.playerId), round=Number(e.details?.round);
  if (!source || e.sourceCardId!==source.instanceId || e.abilityId!==MORGAN_AVALON_ABILITY ||
      e.delta!==-1 || !Number.isSafeInteger(round) || round<1 || round>s.round.roundNumber ||
      String(round)!==e.details?.round || !s.abilityRuntime || !doHasProcessedEvent(s.abilityRuntime.processedEvents, stamp(e))) return false;
  if(e.resource==='command_seals') return Number.isSafeInteger(e.before) && (e.before??0)>0 &&
    e.after===e.before!-1 && Object.keys(e.details).length===1;
  if(e.resource!==undefined || e.before!==undefined || e.after!==undefined || Object.keys(e.details).length!==3 ||
     !e.details.rulerSealId || !e.details.boundPlayerId) return false;
  const b=s.abilityRuntime.rulerSealBindings.find(b=>b.id===e.details?.rulerSealId);
  return !!b && b.issuerPlayerId===e.playerId && b.boundPlayerId===e.details.boundPlayerId &&
    b.spent && b.spentRound===round && b.grantedRound<=round;
}


export function validateMorganAvalonHistory(s:GameState):boolean {
  const r=s.abilityRuntime, receipts=(r?.events??[]).filter(e=>e.type===RECEIPT);
  const witness=processedKeysWithPrefix(r?.processedEvents,'morgan-avalon-seal:');
  return new Set(receipts.map(e=>JSON.stringify([e.playerId,e.details?.round]))).size===receipts.length &&
    witness.length===receipts.length && new Set(witness).size===witness.length && receipts.every(e=>validReceipt(s,e)) &&
    new Set(receipts.flatMap(e=>e.details?.rulerSealId?[e.details.rulerSealId]:[])).size===
      receipts.filter(e=>e.details?.rulerSealId).length;
}

export function morganAvalonWasPaid(s: GameState, actor: string, round: number): boolean {
  const receipt=s.abilityRuntime?.events.find(e=>e.type===RECEIPT && e.playerId===actor && e.details?.round===String(round));
  return !!receipt && validReceipt(s,receipt);
}

export function morganAvalonActive(s:GameState,actor:string):boolean {
  return morganAvalonWasPaid(s,actor,s.round.roundNumber);
}

export const MORGAN_AVALON_PAYMENT = 'morgan-avalon-payment';
export const MORGAN_ORDINARY_SEAL = 'ordinary-command-seal';

export function morganAvalonSealQuote(s:GameState,actor:string,sourceId:string,a:AuthoringAbility,canConsume:(binding:RulerSealBinding)=>boolean) {
  const p=s.players.find(p=>p.id===actor), source=authenticSource(s,actor);
  const seals=Number((p as {commandSpells?:number}|undefined)?.commandSpells??3);
  if(!p || p.status!=='active' || !source || source.instanceId!==sourceId || source.controllerPlayerId!==actor ||
     !['hand','skill'].includes(source.zone) || s.abilityRuntime?.cardState[sourceId]?.faceDown ||
     s.round.activePhase!=='advance' || s.round.prioritySeat!==p.seat || s.abilityRuntime?.preventEffects ||
     !isExactMarker(a) || !Number.isSafeInteger(seals) || seals<0 || morganAvalonActive(s,actor)) return;
  // The caller supplies the shared live-consumption authority. Historical bindings remain in the ledger.
  const ruler=unspentRulerSealBindings(s,actor).filter(canConsume);
  if(seals>0||ruler.length) return {ordinary:seals,ruler};
}

export function morganAvalonPaymentTarget(s:GameState, quote:NonNullable<ReturnType<typeof morganAvalonSealQuote>>): RuleNode {
  const indexed=new Map<string,number>();
  const rulerOptions=quote.ruler.map(binding=>{
    const seat=s.players.find(p=>p.id===binding.boundPlayerId)?.seat;
    const ordinal=(indexed.get(binding.boundPlayerId)??0)+1;
    indexed.set(binding.boundPlayerId,ordinal);
    return {id:binding.id,label:`裁决者令咒 · P${seat} 第${ordinal}枚`};
  });
  return { id:MORGAN_AVALON_PAYMENT, type:'choice', count:{min:1,max:1},
    options:[...(quote.ordinary>0?[{id:MORGAN_ORDINARY_SEAL,label:'普通令咒 ×1'}]:[]),...rulerOptions] };
}

export function recordMorganAvalonPayment(s:GameState,actor:string,sourceId:string,payment:number|RulerSealBinding):void {
  const r=s.abilityRuntime!;
  const details={round:String(s.round.roundNumber)};
  const e:SafeEvent={type:RECEIPT,playerId:actor,sourceCardId:sourceId,abilityId:MORGAN_AVALON_ABILITY,delta:-1,
    ...(typeof payment==='number'?{resource:'command_seals' as const,before:payment,after:payment-1,details}:
      {details:{...details,rulerSealId:payment.id,boundPlayerId:payment.boundPlayerId}})};
  appendProcessedKey(r.processedEvents, stamp(e));
  r.events.push(e);
}


export function morganAvalonSourceCardId(s: GameState, actor: string): string | undefined {
  const receipt = s.abilityRuntime?.events.find(e => e.type === RECEIPT && e.playerId === actor && e.details?.round === String(s.round.roundNumber));
  return receipt && validReceipt(s, receipt) ? receipt.sourceCardId : undefined;
}

const AVALON_CARD_QUALIFIED_PREFIX = 'morgan-avalon-qualified:';
function avalonCardQualifiedKey(round: number, actor: string, cardId: string, definitionId: string): string {
  return AVALON_CARD_QUALIFIED_PREFIX + JSON.stringify([round, actor, cardId, definitionId]);
}

export function recordMorganAvalonCardQualification(s: GameState, actor: string, cardId: string, definitionId: string): void {
  const r = s.abilityRuntime;
  if (!r || !morganAvalonActive(s, actor)) return;
  const key = avalonCardQualifiedKey(s.round.roundNumber, actor, cardId, definitionId);
  if (!doHasProcessedEvent(r.processedEvents, key)) appendProcessedKey(r.processedEvents, key);
}

export function hasMorganAvalonCardQualification(s: GameState, round: number, actor: string, cardId: string, definitionId: string): boolean {
  const r = s.abilityRuntime;
  if (!r) return false;
  return doHasProcessedEvent(r.processedEvents, avalonCardQualifiedKey(round, actor, cardId, definitionId));
}

export function morganAvalonQualifyingAttack(s:GameState,cardId:string):boolean {
  const r=s.abilityRuntime, c=s.cards.find(c=>c.instanceId===cardId);
  if(!r || !c || c.zone!=='attack_area' || r.cardState[cardId]?.active!==true || r.cardState[cardId]?.faceDown) return false;
  const avalonSourceId=morganAvalonSourceCardId(s,c.controllerPlayerId);
  if(!avalonSourceId) return false;
  if(c.definitionId===DISTANT_OPERATION || (r.cardState[cardId]?.basicAttackConversion && effectiveCardDefinition(s,cardId)?.id===DISTANT_OPERATION)) return true;
  const grantedByAvalon=r.cardState[cardId]?.avalonGrantedAttribute;
  const effective=getEffectiveCardAttributes(s,cardId);
  // Exclude Avalon's own granted attribute so S2 cannot self-qualify recursively.
  const baseAttrs=grantedByAvalon ? effective.filter(a=>!sameColorTokenAttribute(a,grantedByAvalon)) : effective;
  return cardMatchesSourceAttribute(s,avalonSourceId,baseAttrs,'魔术');
}
