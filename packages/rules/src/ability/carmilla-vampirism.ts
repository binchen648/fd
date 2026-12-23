import { cloneDoExecutionState, doHasProcessedEvent } from '../do-incremental-capture';
import type { GameState } from '../schema/game';
import type { AbilityEvent, AuthoringAbility, EffectContext } from './types';
import { grantMana } from '../core/rule-overrides';

export const CARMILLA_S1='servant.carmilla.skill.sc-carmilla-1';
export const CARMILLA_VAMPIRISM=CARMILLA_S1+'.vampirism';
export const CARMILLA_WINNER='vampirism_winner';
export function rawCarmillaVampirism() {
  return {
    id:CARMILLA_VAMPIRISM, kind:'optional_trigger',
    printedClause:'\u6218\u6597\u9636\u6bb5\uff1a\u4ece\u4e00\u540d\u4f60\u6218\u6597\u4e2d\u7684\u80dc\u8005\u5904\u5077\u53d62\u70b9\u9b54\u529b\u3002',
    activation:{phase:'combat',trigger:'after_battle_result_determined',requiresSourceState:'active'},
    targets:[{id:CARMILLA_WINNER,type:'player',selector:'all_opponents',count:{min:1,max:1},visibility:'owner_only'}],
    effects:[{type:'adjust_mana',targetRef:CARMILLA_WINNER,amount:-2},{type:'adjust_mana',player:'controller',amount:2}],
    conditions:[], cost:[], creates:[], ruleModifiers:[], lifecycle:{}, limit:{}, visibility:{},
    responseWindow:{opens:'after_battle_result_determined',order:'turn_order',passBehavior:'decline_this_window'},
    execution:{mode:'automatic',allowedOperations:[]},
  };
}
export function isCarmillaVampirismAbilityId(id:string):boolean {
  return id===CARMILLA_VAMPIRISM||id===CARMILLA_VAMPIRISM+'.settle';
}
function canon(value:unknown):unknown {
  if(Array.isArray(value))return value.map(canon);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value)
    .filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canon(v)]));
  return value;
}
export function isCarmillaVampirism(a:AuthoringAbility):boolean {
  if (JSON.stringify(canon(a))===JSON.stringify(canon(rawCarmillaVampirism()))) return true;
  if (!isCarmillaVampirismAbilityId(a.id) || a.execution.mode !== 'automatic') return false;
  const sourceGate = { type: 'source_phase_ability_used_this_round', abilityId: CARMILLA_VAMPIRISM };
  const winnerTarget = { id: CARMILLA_WINNER, type: 'player', selector: 'all_opponents', count: { min: 1, max: 1 }, visibility: 'owner_only' };
  const effects = [{ type: 'adjust_mana', targetRef: CARMILLA_WINNER, amount: -2 }, { type: 'adjust_mana', player: 'controller', amount: 2 }];
  const common = a.targets.length === 0 || (a.targets.length === 1 && JSON.stringify(a.targets[0]) === JSON.stringify(winnerTarget));
  if (!common || a.cost.length || a.creates.length || a.ruleModifiers.length || Object.keys(a.limit).length ||
      Object.keys(a.visibility).length || Object.keys(a.lifecycle).length ||
      !Object.keys(a.responseWindow).every(key => ['order', 'passBehavior'].includes(key))) return false;
  if (a.id === CARMILLA_VAMPIRISM && a.kind === 'phase_action') {
    const activation = a.activation;
    return activation.phase === 'combat' && activation.opens === 'controller_combat_action_window' &&
      activation.requiresSourceState === 'active' && Object.keys(activation).every(key => ['phase', 'opens', 'requiresSourceState'].includes(key)) &&
      a.conditions.length === 0 && a.targets.length === 0 && a.effects.length === 0;
  }
  if (a.id === CARMILLA_VAMPIRISM + '.settle' && a.kind === 'forced_trigger') {
    const activation = a.activation;
    return activation.trigger === 'after_battle_result_determined' && activation.requiresSourceState === 'active' &&
      Object.keys(activation).every(key => ['trigger', 'requiresSourceState'].includes(key)) &&
      a.conditions.length === 1 && JSON.stringify(a.conditions[0]) === JSON.stringify(sourceGate) &&
      a.targets.length === 1 && JSON.stringify(a.targets[0]) === JSON.stringify(winnerTarget) &&
      a.effects.length === 2 && JSON.stringify(a.effects) === JSON.stringify(effects);
  }
  return false;
}
export function vampirismReceiptKey(s:GameState,sourceId:string,controllerId:string):string {
  return 'carmilla-vampirism:'+sourceId+':'+controllerId+':round:'+s.round.roundNumber;
}
export function vampirismTrustedWinners(s:GameState,sourceId:string,actor:string,event?:AbilityEvent):string[] {
  const runtime=s.abilityRuntime, source=s.cards.find(c=>c.instanceId===sourceId);
  const definition=runtime?.pack.cards[CARMILLA_S1];
  if(!runtime || runtime.preventEffects || s.round.activePhase!=='battle' || source?.definitionId!==CARMILLA_S1 ||
     source.zone!=='attack_area' || source.ownerPlayerId!==actor || source.controllerPlayerId!==actor ||
     !definition || !('ownerId' in definition) || definition.ownerId!=='servant.carmilla' ||
     runtime.cardState[sourceId]?.active!==true || runtime.cardState[sourceId]?.faceDown===true ||
     !s.players.some(p=>p.id===actor&&p.status==='active') || runtime.abilityUsage[vampirismReceiptKey(s,sourceId,actor)])return [];
  const phase='battle-phase:'+s.round.roundNumber;
  const terminal=runtime.pendingBattleTerminalEvent;
  if(event?.type!=='after_battle_result_determined'||!event.resultId||event.id!==event.resultId||
     event.battlePhaseResolutionId!==phase||terminal?.battlePhaseResolutionId!==phase||
     terminal.id!==phase+':after_battle_ended'||!doHasProcessedEvent(runtime.processedEvents, event.id))return [];
  const ordinal=terminal.resultIds?.indexOf(event.resultId)??-1;
  const outcome=ordinal>=0?terminal.battleOutcomes?.[ordinal]:undefined;
  const result=runtime.trustedBattleResultSnapshots?.[event.resultId];
  const participants=outcome?.participantPlayerIds;
  if(!outcome||!participants||!result||terminal.battleIds?.[ordinal]!==event.battleId||
     terminal.scoringReceiptIds?.[ordinal]!==phase+':score:'+outcome.battlefieldId||
     result.resultId!==event.resultId||result.battleId!==event.battleId||result.battlePhaseResolutionId!==phase||
     result.battlefieldId!==event.battlefieldId||outcome.battlefieldId!==event.battlefieldId||
     !participants.includes(actor)||
     JSON.stringify(outcome.winnerPlayerIds)!==JSON.stringify(result.winners)||
     JSON.stringify(result.winners)!==JSON.stringify(event.battleResult?.winners))return [];
  return outcome.winnerPlayerIds.filter(id=>id!==actor&&participants.includes(id));
}
/** Quote normal receive rules on an isolated state. The live grant is only for the credited amount. */
export function vampirismTransferAmount(s:GameState,ctx:EffectContext,liveDonorMana:number):number {
  if(!Number.isSafeInteger(liveDonorMana)||liveDonorMana<=0)return 0;
  const supplied=Math.min(2,liveDonorMana);
  const preview=cloneDoExecutionState(s) ?? structuredClone(s);
  const quoted=grantMana(preview,ctx.controllerId,supplied,{source:'generic'});
  if(!Number.isSafeInteger(quoted.actualAmount)||quoted.actualAmount<0||quoted.actualAmount>supplied)return 0;
  return quoted.actualAmount;
}
