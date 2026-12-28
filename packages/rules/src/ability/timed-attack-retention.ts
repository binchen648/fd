import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import type { AuthoringAbility, AuthoringCard, OngoingEffect, RuleNode, SafeEvent } from './types';
import { liveGrantedMasterSource } from './native-master-granted-source';
import { isAcceptedMasterAscensionUnlockAbility } from './master-ascension-unlock-capability';
import { isActiveAbilitySource, isActiveCardSource } from '../core/card-source-state';

export const IRISVIEL_RETAIN_ATTACK = 'irisviel.ascension.retain-basic';
export const TIMED_RETENTION_TARGET = 'retain_played_attacks';
export const TIMED_RETENTION_EFFECT = 'retain_played_attacks_until_next_round_end';
export const IRISVIEL_MAGIC_ATTACK = 'irisviel.ascension.magic-power';
export const IRISVIEL_MAGIC_ATTACK_EFFECT = 'add_irisviel_magic_and_attack_power';
export const KAYNETH_RETAIN_ATTACK = 'kayneth.ascension.retain-attacks';
const providers = {
  [IRISVIEL_RETAIN_ATTACK]: 'master.irisviel',
  [KAYNETH_RETAIN_ATTACK]: 'master.kayneth',
} as const;
type Provider = keyof typeof providers;

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value==='object') return Object.fromEntries(Object.entries(value)
    .sort(([a],[b])=>a.localeCompare(b)).map(([key,entry])=>[key,canonical(entry)]));
  return value;
}
const same = (a: unknown,b: unknown) => JSON.stringify(canonical(a))===JSON.stringify(canonical(b));

export function mentionsTimedRetention(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(mentionsTimedRetention);
  if (!value || typeof value!=='object') return false;
  const node=value as RuleNode;
  return node.id===TIMED_RETENTION_TARGET || node.type===TIMED_RETENTION_EFFECT ||
    node.type===IRISVIEL_MAGIC_ATTACK_EFFECT || Object.values(node).some(mentionsTimedRetention);
}

export function acceptsTimedRetentionAbility(definitionId: string, ability: AuthoringAbility): boolean {
  const ken = definitionId==='master.kayneth.skill.ascension' && ability.id===KAYNETH_RETAIN_ATTACK;
  const iris = definitionId==='master.irisviel.skill.ascension' && ability.id===IRISVIEL_RETAIN_ATTACK;
  const magic = definitionId==='master.irisviel.skill.ascension' && ability.id===IRISVIEL_MAGIC_ATTACK;
  if (!ken && !iris && !magic) return false;
  return ability.execution.mode==='automatic' && ability.kind===(ken?'optional_trigger':'phase_action') &&
    same(ability.activation, ken ? {trigger:'phase_changed',requiresSourceState:'active'} :
      {phase:iris?'action':'combat',opens:iris?'controller_action_window':'controller_combat_action_window',requiresSourceState:'active'}) &&
    same(ability.targets, magic?[]:[{id:TIMED_RETENTION_TARGET,type:'card_instance',scope:{zone:'attack_area',controller:'self'},
      count:{min:ken?0:1,max:ken?Number.MAX_SAFE_INTEGER:1}}]) &&
    same(ability.conditions, magic?[{type:'source_owned'}]:[{type:'source_owned'},{type:'exists_target',targetRef:TIMED_RETENTION_TARGET}]) &&
    same(ability.effects, [magic?{type:IRISVIEL_MAGIC_ATTACK_EFFECT}:{type:TIMED_RETENTION_EFFECT,target:TIMED_RETENTION_TARGET}]) &&
    same(ability.limit, {type:'per_round',scope:'this_card',uses:1,...(!ken?{groupId:'irisviel-life-grant-modes'}:{})}) &&
    !ability.cost.length && !ability.creates.length && !ability.ruleModifiers.length && !ability.bindings?.length &&
    same(ability.lifecycle,{}) && same(ability.visibility,{}) &&
    Object.keys(ability.responseWindow).every(key=>key==='opens' && ken && ability.responseWindow.opens==='phase_changed' || key==='order' && ability.responseWindow.order==='turn_order' ||
      key==='passBehavior' && ability.responseWindow.passBehavior==='decline_this_window');
}

const hasNativeRetention = (definition: AuthoringCard | undefined) => definition?.abilities.some(ability =>
  ability.kind === 'residual' &&
  (!['discard_at_round_end','close_at_round_end'].includes(String(ability.lifecycle.cleanup)) ||
    ability.lifecycle.duration === 'round_count' && Number(ability.lifecycle.rounds) >= 2)) === true;

function markerId(targetId: string, sequence: number) { return 'next-round-attack-retention:'+sequence+':'+targetId; }

function markerFor(state: GameState, target: CardInstance): OngoingEffect | undefined {
  const r = state.abilityRuntime, cs = r?.cardState[target.instanceId];
  if (!r || !cs || !cs.playedAtSequence || !Number.isSafeInteger(cs.playedAtSequence) ||
      target.zone !== 'attack_area' || target.visibility.scope !== 'public' || !isActiveCardSource(state,target.instanceId) ||
      cs.temporaryAttack || cs.removeAtRoundEnd) return undefined;
  return r.ongoingEffects.find(mark => {
    if (mark.id !== markerId(target.instanceId,cs.playedAtSequence!) || mark.controllerId !== target.controllerPlayerId ||
        mark.startRound !== cs.playedRound || mark.expiresAtRound !== mark.startRound + 2 || mark.starts !== 'immediate' ||
        mark.cleanup !== 'expire_after_duration' || mark.duration !== 'round_count' || mark.sourceMustRemainActive !== false ||
        mark.ruleModifiers.length || mark.publicZones.length || mark.startRound > state.round.roundNumber ||
        state.round.roundNumber >= mark.expiresAtRound) return false;
    const source = state.cards.find(card => card.instanceId === mark.sourceCardId);
    const master = providers[mark.abilityId as Provider];
    return master !== undefined && source?.definitionId === master + '.skill.ascension' &&
      r.pack.cards[source.definitionId]?.abilities.some(ability => ability.id === mark.abilityId) === true;
  });
}

const TWELVE_RETENTION_GRANT = 'twelve_labors_retention_granted';
const isTrialDefinition = (id:string) => /^servant\.herc\.skill\.sc-herc-[123]$/.test(id);

/** Durable grant is tied to the actual accepted provider, exact play sequence,
 * and earlier native entry. Do not infer historical retention from current flags. */
export function twelveLaborsRetentionGrantFor(state:GameState,target:Pick<CardInstance,'instanceId'|'definitionId'|'controllerPlayerId'>,
  round:number,before=state.abilityRuntime?.events.length??0,requireLive=false):SafeEvent|undefined {
  const r=state.abilityRuntime;
  if(!r||!isTrialDefinition(target.definitionId))return;
  const card=state.cards.find(c=>c.instanceId===target.instanceId&&c.definitionId===target.definitionId);
  const events=r.events;
  const grants=events.slice(0,before).filter(e=>e.type===TWELVE_RETENTION_GRANT&&e.cardInstanceId===target.instanceId&&e.roundNumber===round);
  if(grants.length!==1||!card)return;
  const grant=grants[0]!, d=grant.details, sequence=Number(d?.playedAtSequence), source=state.cards.find(c=>c.instanceId===grant.sourceCardId);
  const master=providers[grant.abilityId as Provider];
  if(!master||!source?.generatedBy||source.instanceId!=='master-ascension:'+target.controllerPlayerId+':'+master+'.skill.ascension'||
      source.definitionId!==master+'.skill.ascension'||source.ownerPlayerId!==target.controllerPlayerId||
      !r.pack.cards[source.definitionId]?.abilities.some(a=>a.id===grant.abilityId&&acceptsTimedRetentionAbility(source.definitionId,a))||
      grant.controllerId!==target.controllerPlayerId||grant.playerId!==target.controllerPlayerId||!Number.isSafeInteger(sequence)||sequence<1||
      !d||!same(Object.keys(d).sort(),['definitionId','markerId','ownerId','playedAtSequence'])||
      d.definitionId!==target.definitionId||d.ownerId!==card.ownerPlayerId||d.playedAtSequence!==String(sequence)||
      d.markerId!==markerId(target.instanceId,sequence))return;
  const grantPos=events.indexOf(grant);
  const earlier=events.slice(0,grantPos);
  const creator=state.cards.find(c=>c.instanceId===source.generatedBy&&c.ownerPlayerId===target.controllerPlayerId);
  const unlock=earlier.filter(e=>e.type==='card_created'&&e.cardInstanceId===source.instanceId&&e.sourceCardId===creator?.instanceId&&
    e.playerId===target.controllerPlayerId&&e.toZone==='skill'&&e.movedCount===1&&
    creator&&r.pack.cards[creator.definitionId]?.abilities.some(a=>a.id===e.abilityId&&isAcceptedMasterAscensionUnlockAbility(a)));
  if(unlock.length!==1||!earlier.some(e=>e.type==='twelve_labors_attack_entered'&&e.cardInstanceId===target.instanceId&&
      e.sourceCardId===target.instanceId&&e.playerId===target.controllerPlayerId&&e.controllerId===target.controllerPlayerId&&
      e.roundNumber===round&&e.details?.definitionId===target.definitionId&&e.details.ownerId===card.ownerPlayerId&&
      e.details.playSequence===String(sequence)&&['play','join','activate'].includes(e.details.kind??'')))return;
  if(requireLive){
    const mark=markerFor(state,card);
    if(!mark||mark.id!==d.markerId||mark.sourceCardId!==source.instanceId||mark.abilityId!==grant.abilityId||mark.startRound!==round)return;
  }
  return grant;
}
/** Residual protection applies to the exact play during N and N+1. */
export function hasTimedAttackRetention(state: GameState, target: CardInstance): boolean {
  return markerFor(state,target) !== undefined;
}

/** The original cleanup must still close/discard the card at the end of N+1. */
export function shouldKeepTimedAttackAtCleanup(state: GameState,target: CardInstance): boolean {
  return markerFor(state,target)?.startRound === state.round.roundNumber;
}

export function timedAttackRetentionCandidates(state: GameState, sourceId: string, controllerId: string, abilityId: string): string[] {
  const r = state.abilityRuntime, master = providers[abilityId as Provider];
  if (!r || !master || r.preventEffects ||
      !state.players.some(p => p.id === controllerId && p.masterCardId === master && p.status === 'active')) return [];
  const source = state.cards.find(c => c.instanceId === sourceId && c.definitionId === master + '.skill.ascension' &&
    c.ownerPlayerId === controllerId && c.controllerPlayerId === controllerId);
  const definition = source && r.pack.cards[source.definitionId];
  if (!source || !definition?.abilities.some(a=>a.id===abilityId) ||
      (abilityId === IRISVIEL_RETAIN_ATTACK ? state.round.activePhase !== 'action' || !isActiveCardSource(state,sourceId) :
        state.round.activePhase !== 'cleanup' || !isActiveAbilitySource(state,sourceId))) return [];
  return state.cards.filter(card => {
    const cs = r.cardState[card.instanceId], def = r.pack.cards[card.definitionId];
    return card.zone === 'attack_area' && card.visibility.scope === 'public' && card.controllerPlayerId === controllerId &&
      cs?.playedRound === state.round.roundNumber && Number.isSafeInteger(cs.playedAtSequence) && cs.playedAtSequence! > 0 &&
      cs.active === true && !cs.faceDown && !cs.temporaryAttack && !cs.removeAtRoundEnd && !(cs as {residual?:boolean}).residual &&
      cs.residualUntilBattleLoss !== true && !hasNativeRetention(def) && !markerFor(state,card) &&
      (abilityId === IRISVIEL_RETAIN_ATTACK ? def?.cardType === 'basic_attack' :
        def && ('playKind' in def ? def.playKind === 'attack' : ['basic_attack','servant_attack','servant_deck_card','master_deck_card'].includes(def.cardType)));
  }).map(c=>c.instanceId);
}

export function installTimedAttackRetention(state: GameState, sourceId: string, controllerId: string, abilityId: string, selected: readonly string[]): boolean {
  const r = state.abilityRuntime;
  if (!r || !state.cards.some(c=>c.instanceId===sourceId && c.visibility.scope==='public') ||
      new Set(selected).size !== selected.length || (abilityId === IRISVIEL_RETAIN_ATTACK && selected.length !== 1)) return false;
  const candidates = new Set(timedAttackRetentionCandidates(state,sourceId,controllerId,abilityId));
  if (selected.some(id=>!candidates.has(id))) return false;
  const round = state.round.roundNumber;
  for (const id of selected) {
    r.ongoingEffects.push({
      id:markerId(id,r.cardState[id]!.playedAtSequence!),sourceCardId:sourceId,abilityId,controllerId,
      starts:'immediate',duration:'round_count',startRound:round,expiresAtRound:round+2,
      cleanup:'expire_after_duration',ruleModifiers:[],publicZones:[],sourceMustRemainActive:false,
    });
    // Only the three exact physical trials need a historical grant after this live marker expires.
    const target=state.cards.find(c=>c.instanceId===id)!;
    if(isTrialDefinition(target.definitionId)&&liveGrantedMasterSource(state,controllerId,
        state.cards.find(c=>c.instanceId===sourceId)!.definitionId,a=>a.id===abilityId)===state.cards.find(c=>c.instanceId===sourceId)){
      const playedAtSequence=r.cardState[id]!.playedAtSequence!;
      if(!r.events.some(e=>e.type==='twelve_labors_attack_entered'&&e.cardInstanceId===id&&e.sourceCardId===id&&e.playerId===controllerId&&e.controllerId===controllerId&&
          e.roundNumber===round&&e.details?.definitionId===target.definitionId&&e.details.playSequence===String(playedAtSequence)&&['play','join','activate'].includes(e.details.kind??'')))continue;
      r.events.push({type:TWELVE_RETENTION_GRANT,sourceCardId:sourceId,abilityId,cardInstanceId:id,
        playerId:controllerId,controllerId,roundNumber:round,visibility:controllerId,
        details:{definitionId:target.definitionId,ownerId:target.ownerPlayerId,playedAtSequence:String(playedAtSequence),markerId:markerId(id,playedAtSequence)}});
    }
  }
  return true;
}
