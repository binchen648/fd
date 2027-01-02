import { committedTerrainEffect, committedEffectDefeat, committedResourceEffect, committedRoundPowerEffect } from './committed-resource-effect';
import { committedPublicP05SelfClose, committedPublicVolunteerSkillClose } from './committed-card-close';
import type { GameState } from '../schema/game';
import { committedTableObservation, type CommittedTableObservation } from './committed-table-observations';
import type { AbilityCommand, InternalResolutionNode, SafeEvent } from '../ability/types';

// These legacy Runtime locations are private even in saves without visibility.
const privateFields = new Set(['alice_ability_battlefield','alice_outcome_battlefield','alice_battle_reward_location']);
export function isPrivateTableFieldChoice(decision?: {target:Record<string,unknown>;interaction?:{visibility?:string}}): boolean {
  if (!decision) return false;
  const {target, interaction} = decision;
  return (typeof target.id === 'string' && privateFields.has(target.id)) || (target.type === 'location' &&
    (interaction?.visibility === 'owner_only' || target.visibility === 'private_to_controller' || target.visibility === 'owner_only'));
}

type AbilityJournalFact = {
  kind: 'event_activation' | 'move' | 'play' | 'hidden' | 'activation' | 'response' | 'trigger' | 'passive' | 'resolution';
  actor: string;
  source?: string;
  eventName?: string;
  publicSourceName?: string;
  sourceOwnerPlayerId?: string;
  abilityNumber?: number;
  outcome?: InternalResolutionNode['effectOutcome'];
  players?: string[];
  cards?: string[];
  moves?: {player:string;from:string;to:string;pawn:'phantom'|'body'}[];
  closures?: {player:string;card:string;name?:string}[];
  closedCards?: { instanceId: string; cardName: string }[];
  locations?: string[];
  defeatedPlayers?: string[];
  immunePlayers?: string[];
  zeroedPlayers?: string[];
  rulerTransferCount?: number;
  privateAbility?: 'caren_cloth' | 'amor_love' | 'alice_tesla_mana' | 'facedown_activation_forbidden';
  deltas?: { player: string; amount: number; resource?: 'mana' | 'command_seals' | 'power' | 'terrain' }[];
  nodes?: string[];
};
type Fact = AbilityJournalFact | CommittedTableObservation;

function committedAmorTransfers(state:GameState,events:readonly SafeEvent[],actor:string) {
  const results=new Map<string,{source:string;recipient:string;count:number}>();
  const seen=new Set<string>();
  for (const e of events) {
    const id=e.details?.bindingId, from=e.details?.from, recipient=e.playerId;
    if (e.type!=='ruler_seal_transferred' || e.abilityId!=='sc-amor-3.lords-love' ||
        e.visibility!==actor || e.controllerId!==actor || !e.sourceCardId || !id || seen.has(id) || !from || !recipient ||
        e.triggerEventId!=='any-player-eliminated:'+state.round.roundNumber+':'+from) continue;
    const c=state.cards.find(c=>c.instanceId===e.sourceCardId&&c.controllerPlayerId===actor);
    if (c?.definitionId!=='servant.amor.skill.sc-amor-3' ||
        !state.players.some(p=>p.id===from&&p.status==='eliminated') ||
        !state.players.some(p=>p.id===recipient&&p.status==='active') ||
        !state.abilityRuntime?.rulerSealBindings.some(b=>b.id===id&&b.boundPlayerId===recipient&&!b.spent)) continue;
    seen.add(id);
    const key=JSON.stringify([e.sourceCardId,e.triggerEventId,recipient]);
    const previous=results.get(key);
    if (previous) previous.count++;
    else results.set(key,{source:e.sourceCardId,recipient,count:1});
  }
  return [...results.values()];
}

/** Authorized actor's private history only, distilled from committed effects. */
export function ownerTableJournal(state:GameState,actor:string,events:readonly SafeEvent[],
  privateField?:{source:string;ability:string}):Fact[] {
  const result:Fact[]=committedAmorTransfers(state,events,actor).map(({recipient,count})=>(
    {kind:'resolution',actor,players:[recipient],rulerTransferCount:count,privateAbility:'amor_love'}
  ));
  // A committed blind selection failed its activation gate. The actor gets a
  // reason code only, never the selected card's id, name or attributes.
  for (const e of events) {
    if (e.type==='carmilla_torture_combat_blocked' && e.visibility===actor && e.playerId===actor &&
        e.abilityId==='servant.carmilla.skill.sc-carmilla-2.activate-opponent-dark-attack' &&
        e.details?.round===String(state.round.roundNumber) && e.details?.reason==='facedown_activation_forbidden' &&
        !e.cardInstanceId && state.cards.some(c=>c.instanceId===e.sourceCardId&&c.controllerPlayerId===actor&&
          c.definitionId==='servant.carmilla.skill.sc-carmilla-2')) {
      result.push({kind:'resolution',actor,privateAbility:'facedown_activation_forbidden'});
    }
  }
  const teslaMana:NonNullable<AbilityJournalFact['deltas']>=[];
  if (privateField && ['sc-tesla-3.on-play-grant','sc-tesla-3.combat-grant'].includes(privateField.ability) &&
      state.players.some(p=>p.id===actor&&p.masterCardId==='master.alice'&&p.servantCardId==='servant.tesla') &&
      state.cards.some(c=>c.instanceId===privateField.source&&c.controllerPlayerId===actor&&
        c.definitionId==='servant.tesla.skill.sc-tesla-3'&&c.visibility.scope==='public')) {
    for (const e of events) {
      if (e.type!=='same_location_opponent_mana_granted' || e.controllerId!==actor ||
          e.sourceCardId!==privateField.source || e.abilityId!==privateField.ability) continue;
      const v=committedResourceEffect(e);
      if (v?.resource==='mana' && v.amount>0 && v.amount<=2 && !teslaMana.some(d=>d.player===v.player))
        teslaMana.push({player:v.player,amount:v.amount,resource:'mana'});
    }
    if (teslaMana.length) result.push({kind:'resolution',actor,players:teslaMana.map(d=>d.player),
      deltas:teslaMana,privateAbility:'alice_tesla_mana'});
  }
  for (const e of events) {
    if (e.type!=='bound_opponent_round_rule_applied' || e.abilityId!=='caren.s3.bind-opponent' ||
        e.visibility!==actor || e.controllerId!==actor || e.details?.round!==String(state.round.roundNumber) ||
        !state.players.some(p=>p.id===e.playerId) ||
        !state.cards.some(c=>c.instanceId===e.sourceCardId&&c.controllerPlayerId===actor&&c.definitionId==='master.caren.skill.s3')) continue;
    const power=committedRoundPowerEffect(e);
    if (!power) continue;
    result.push({kind:'resolution',actor,players:[power.player],deltas:[power],privateAbility:'caren_cloth'});
  }
  return result;
}

// Immutable at dispatch. Do not serialize choices, snapshots of hidden cards, text,
// arbitrary details, or use a card becoming public later to upgrade an old row.
export function publicTableJournal(
  state: GameState, actor: string, command: AbilityCommand, events: readonly SafeEvent[],
  previous: { publicEventDefinition?: string | undefined; attacks: number; sequence: number; beforePublicCardIds: ReadonlySet<string> },
  terminals: readonly InternalResolutionNode[], privateCommand: boolean,
): Fact[] {
  const runtime = state.abilityRuntime;
  if (!runtime) return [];
  const facts: Fact[] = events.flatMap(event=>committedTableObservation(state,event)??[]);
  for (const event of events) {
    const to=event.details?.locationId, from=event.details?.fromLocationId;
    // The paid-entry command may be private; its settled location is public.
    if (event.type==='amakusa_entry_moved' && event.visibility==='public' && from && to && from!==to &&
        event.playerId && state.players.some(p=>p.id===event.playerId))
      facts.push({kind:'move',actor:event.playerId,locations:[to]});
  }
  for (const event of events) {
    if (event.type!=='command_seals_adjusted' || event.details?.sealSemantic!=='forced_removal' ||
        event.abilityId!=='zouken.ascension.drain-seals' || event.controllerId!==actor ||
        !event.playerId || event.playerId===actor ||
        (event.visibility!==undefined && event.visibility!=='public')) continue;
    const effect=committedResourceEffect(event);
    if (effect?.resource==='command_seals' && effect.amount<0)
      facts.push({kind:'resolution',actor,players:[effect.player],outcome:'applied',
        deltas:[{player:effect.player,resource:'command_seals',amount:effect.amount}]});
  }
  for (const event of events) {
    const close = committedPublicP05SelfClose(state,event,previous.beforePublicCardIds);
    if (!close) continue;
    facts.push({kind:'resolution',actor:close.controllerId,source:close.sourceCardId,players:[close.playerId],
      cards:[close.cardInstanceId],closedCards:[{instanceId:close.cardInstanceId,cardName:close.cardName}],outcome:'applied'});
  }
  const physical = (id: string) => state.cards.find(c => c.instanceId === id);
  const publicNow = (id: string, playedAscension=false) => {
    const c = physical(id);
    return c?.visibility.scope === 'public' && !runtime.cardState[id]?.faceDown &&
      !['hand','deck','looked_cards','outside_game'].includes(c.zone) && (!id.startsWith('master-ascension:') || (playedAscension && c.zone==='attack_area'));
  };
  // Invoked only after an accepted command. Use the committed board position.
  if (command.type==='normal_move' && !privateCommand &&
      state.players.find(player=>player.id===actor)?.locationId===command.locationId) {
    facts.push({kind:'move',actor,locations:[command.locationId]});
  }
  const plays = (runtime.attackPlayFacts ?? []).slice(previous.attacks);
  for (const p of plays) {
    if (p.round !== state.round.roundNumber) continue;
    if (p.faceDown) facts.push({kind:'hidden', actor:p.playerId});
    else if (publicNow(p.instanceId,true) && physical(p.instanceId)?.definitionId === p.definitionId) facts.push({
      kind:'play', actor:p.playerId,
      // Keep the public play without linking a private choice to its physical card.
      ...(privateCommand && command.type==='choose_target' ? {} : {source:p.instanceId}),
    });
  }
  // Only a genuine play, not a card put into the attack area by an effect.
  if (command.type === 'play_card' && !command.faceDown && !plays.some(p=>p.instanceId === command.cardInstanceId)
    && (runtime.cardState[command.cardInstanceId]?.playedAtSequence ?? 0) > previous.sequence && publicNow(command.cardInstanceId)) {
    facts.push({kind:'play', actor, source:command.cardInstanceId});
  }
  // Public event actions have no ordinary physical card. Require the same
  // committed placement on both sides of the accepted command. Its arguments
  // (including any selected attack or private follow-up) remain redacted.
  if (command.type==='activate_ability' && previous.publicEventDefinition && command.cardInstanceId) {
    const placement=state.eventPlacements.find(e=>e.ruleInstanceId===command.cardInstanceId &&
      e.visibility.scope==='public' && e.eventCardId===previous.publicEventDefinition);
    const event=placement && runtime.pack.eventRules?.[placement.eventCardId];
    if (placement && event?.name && event.id===placement.eventCardId && event.name!==event.id) {
      facts.push({kind:'event_activation',actor,eventName:event.name,locations:[placement.locationId]});
    }
  }
  if (command.type === 'decline_this_window') return facts;
  // Private choices don't identify their subject. Only the committed visible close
  // (never the kept card, other candidates or the chooser's command) can be shared.
  const isClose = (e:SafeEvent) => e.type === 'opponent_card_closed' || e.type === 'opponent_card_closed_to_one';
  const attributed=(e:SafeEvent)=>e.type==='affected_mana_committed'&&e.visibility==='public'&&!!e.details?.receiptId&&
    !!e.sourceCardId&&publicNow(e.sourceCardId)&&physical(e.sourceCardId)?.controllerPlayerId===e.controllerId&&!!committedResourceEffect(e);
  const revealed=(source:string,ability:string)=>events.some(e=>e.type==='source_card_revealed'&&e.sourceCardId===source&&
    e.abilityId===ability&&(e.visibility===undefined||e.visibility==='public'));
  const paidImmunity=(e:SafeEvent)=>!!e.playerId &&
    (e.type==='paid_effect_defeat_immunity'||e.type==='carmilla_bloodbath_paid') &&
    runtime.effectDefeatImmunityRoundByPlayer?.[e.playerId]===state.round.roundNumber &&
    e.details?.round===String(state.round.roundNumber);
  // The resulting guard is public. Never upgrade the identity of a previously private response.
  for (const e of events) {
    if (!paidImmunity(e) || e.playerId!==actor || (e.visibility && e.visibility!=='public')) continue;
    if (privateCommand || !e.sourceCardId || !previous.beforePublicCardIds.has(e.sourceCardId) || !publicNow(e.sourceCardId))
      facts.push({kind:'resolution',actor,players:[actor],immunePlayers:[actor],outcome:'applied'});
  }
  const publicConsequence=(e:SafeEvent)=>{
    if (attributed(e)) return true;
    if (isClose(e)) return Boolean(e.cardInstanceId && previous.beforePublicCardIds.has(e.cardInstanceId));
    // A public independent reaction is observable without disclosing the
    // command or a privately managed action that happened to trigger it.
    return Boolean(e.sourceCardId && previous.beforePublicCardIds.has(e.sourceCardId) &&
      (committedEffectDefeat(state,e) || e.type==='mana_storage_overflow_power_added' && committedRoundPowerEffect(e)));
  };
  const sealedTransfers=committedAmorTransfers(state,events,actor);
  for (const transfer of sealedTransfers) {
    const source=physical(transfer.source);
    if (!source || !publicNow(source.instanceId) || !previous.beforePublicCardIds.has(source.instanceId)) continue;
    // Announce the actual transfer without its private recipient or the internal binding ID.
    facts.push({kind:'trigger',actor,source:source.instanceId,abilityNumber:1,rulerTransferCount:transfer.count});
  }
  if (privateCommand && !events.some(publicConsequence)) return facts;
  const publicEvents = events.filter(e => (e.visibility === undefined || e.visibility === 'public') &&
    (!privateCommand || publicConsequence(e)));
  const observed = new Map<string,AbilityJournalFact>();
  const multipleTerminals = new Set<string>();
  const keyed=(source:string,ability:string)=>JSON.stringify([source,ability]);
  function add(source: string, ability: string, kind: AbilityJournalFact['kind'], by: string, terminalKey?: string) {
    const c = physical(source);
    if (!c || !publicNow(source) || !(previous.beforePublicCardIds.has(source) ||
      (events.some(e=>e.sourceCardId===source&&e.abilityId===ability&&attributed(e)) && revealed(source,ability)) ||
      facts.some(f => f.kind === 'play' && f.source === source))) return;
    const def = runtime!.pack.cards[c.definitionId];
    const n = def?.abilities.findIndex(a=>a.id === ability) ?? -1;
    if (!def || n < 0) return;
    const key = terminalKey===undefined ? keyed(source,ability) : JSON.stringify([source,ability,terminalKey]);
    const existing = observed.get(key);
    if (existing) return existing;
    const fact: AbilityJournalFact = { kind, actor:by, source, ...(def.abilities.length > 1 ? {abilityNumber:n+1} : {}) };
    observed.set(key,fact);
    facts.push(fact);
    return fact;
  }
  if (command.type === 'activate_ability' || command.type === 'resolve_response') {
    add(command.cardInstanceId,command.abilityId,command.type === 'resolve_response' ? 'response' : 'activation',actor);
  }
  const eligible = new Map(terminals.flatMap(node=>{
    const id=node.kind==='response' ? node.responseCardInstanceId : node.sourceCardInstanceId;
    if (!id || !node.abilityId || node.privateToActor || !node.effectOutcome ||
        (node.status!=='resolved' && node.status!=='negated')) return [];
    const controller=node.kind==='decision' ? physical(id)?.controllerPlayerId : node.actorPlayerId;
    if (!controller) return [];
    return [[node.nodeId,{node,id,ability:node.abilityId,controller}] as const];
  }));
  const childCount=new Map<string,number>();
  for (const {node} of eligible.values()) if (node.parentNodeId) {
    childCount.set(node.parentNodeId,(childCount.get(node.parentNodeId)??0)+1);
  }
  function terminalRoot(term:NonNullable<ReturnType<typeof eligible.get>>) {
    let item=term;
    const seen=new Set<string>([term.node.nodeId]);
    while(item.node.kind==='decision' && item.node.parentNodeId && !seen.has(item.node.parentNodeId)) {
      const parent=eligible.get(item.node.parentNodeId);
      if (!parent || childCount.get(parent.node.nodeId)!==1 || item.id!==parent.id ||
          item.ability!==parent.ability || item.controller!==parent.controller) break;
      seen.add(parent.node.nodeId);
      item=parent;
    }
    return item.node.nodeId;
  }
  const firstRootBySource = new Map<string,string>();
  for (const term of eligible.values()) {
    const {id,ability,controller,node}=term;
    const key=keyed(id,ability);
    const root=terminalRoot(term);
    const first=firstRootBySource.get(key);
    if (first && first!==root) multipleTerminals.add(key);
    else if (!first) firstRootBySource.set(key,root);
    const row = add(id,ability,'resolution',controller,first && first!==root ? root : undefined);
    if (!row) continue;
    row.outcome = node.effectOutcome;
    (row.nodes ??= []).push(node.nodeId);
    if (node.effectOutcome !== 'no_change') {
      if (node.targetCardInstanceIds) row.cards = node.targetCardInstanceIds.filter(cid=>previous.beforePublicCardIds.has(cid) && publicNow(cid));
      if (node.affectedLocationIds) row.locations = node.affectedLocationIds.slice();
    }
  }
  const seenAffected=new Set<string>();
  for (const e of publicEvents) {
    if (e.type==='affected_mana_committed'&&!attributed(e)) continue;
    if (!e.sourceCardId || !e.abilityId ||
        (e.abilityId==='zouken.ascension.drain-seals' && e.details?.sealSemantic==='forced_removal')) continue;
    const c = physical(e.sourceCardId);
    if (!c) continue;
    const a = runtime.pack.cards[c.definitionId]?.abilities.find(a=>a.id === e.abilityId);
    if (!a) continue;
    if (e.type === 'effect_resolved' && (a.kind === 'passive' || a.kind === 'forced_trigger')) {
      add(c.instanceId,a.id,a.kind === 'passive' ? 'passive' : 'trigger',c.controllerPlayerId);
    }
    if (!e.playerId) continue;
    const moved = e.type === 'ability_player_moved' && e.details?.locationId && e.details.locationId !== e.details.fromLocationId;
    const closed = (e.type === 'opponent_card_closed' || e.type === 'opponent_card_closed_to_one') &&
      e.cardInstanceId && previous.beforePublicCardIds.has(e.cardInstanceId);
    const resource=committedResourceEffect(e);
    const power=committedRoundPowerEffect(e);
    const terrain=committedTerrainEffect(e);
    const defeat=committedEffectDefeat(state,e);
    const immunity=paidImmunity(e) && !privateCommand && previous.beforePublicCardIds.has(c.instanceId);
    const zeroed=e.type==='amor_surrender_power_zeroed' && c.definitionId==='servant.amor.skill.sc-amor-3' &&
      a.id==='sc-amor-3.total-surrender' && !!e.battlefieldId;
    if (!moved && !closed && !resource && !power && !terrain && !defeat && !immunity && !zeroed) continue;
    // This event does not carry a matching terminal node ID. Never pin an
    // aggregate numeric effect onto one of several proven distinct activations.
    if (multipleTerminals.has(keyed(c.instanceId,a.id))) continue;
    const kind:AbilityJournalFact['kind']=a.kind==='passive' || a.kind==='residual' ? 'passive' : a.kind==='forced_trigger' ? 'trigger' : 'resolution';
    const row = add(c.instanceId,a.id,kind,e.controllerId ?? c.controllerPlayerId);
    if (!row) continue;
    row.players = [...new Set([...(row.players ?? []),e.playerId])];
    if (attributed(e)) {
      const id=e.details!.receiptId!;
      if(seenAffected.has(id))continue;
      seenAffected.add(id);
      row.outcome='applied';
    }
    if (moved && e.details?.fromLocationId && e.details.locationId)
      (row.moves??=[]).push({player:e.playerId,from:e.details.fromLocationId,to:e.details.locationId,
        pawn:e.details.pawn==='phantom'?'phantom':'body'});
    if (moved || closed || resource || defeat || immunity || power || terrain || zeroed) {
      // add() required an authorized, publicly visible source at this exact dispatch.
      if (['attack_area','field','skill','discard'].includes(c.zone) && !runtime.cardState[c.instanceId]?.temporaryAttack) {
        row.publicSourceName=runtime.pack.cards[c.definitionId]!.name;
        row.sourceOwnerPlayerId=c.ownerPlayerId;
      }
    }
    if (resource) {
      (row.deltas ??= []).push({player:resource.player,amount:resource.amount,
        ...(resource.resource==='victory_points' ? {} : {resource:resource.resource})});
    }
    // The receipt proves a card already public when it was closed, even if it has since returned to a private skill zone.
    if (closed && e.cardInstanceId) {
      row.cards = [...new Set([...(row.cards ?? []),e.cardInstanceId])];
      const target=physical(e.cardInstanceId);
      const name=target && publicNow(target.instanceId) ? runtime.pack.cards[target.definitionId]?.name : undefined;
      (row.closures??=[]).push({player:e.playerId,card:e.cardInstanceId,...(name?{name}:{})});
    }
    const volunteerClose = committedPublicVolunteerSkillClose(e, previous.beforePublicCardIds);
    if (volunteerClose && !row.outcome) row.outcome = 'applied';
    if (volunteerClose?.cardName && !row.closedCards?.some(card => card.instanceId === volunteerClose.cardInstanceId)) {
      (row.closedCards ??= []).push({instanceId: volunteerClose.cardInstanceId, cardName: volunteerClose.cardName});
    }
    if (power) (row.deltas ??= []).push(power);
    if (terrain) (row.deltas ??= []).push(terrain);
    if (immunity) row.immunePlayers=[...new Set([...(row.immunePlayers??[]),e.playerId])];
    if (defeat) row.defeatedPlayers=[...new Set([...(row.defeatedPlayers??[]),defeat.player])];
    if (zeroed) row.zeroedPlayers=[...new Set([...(row.zeroedPlayers??[]),e.playerId])];
    const place = defeat?.location ?? e.battlefieldId ?? e.details?.locationId;
    if (place) row.locations = [...new Set([...(row.locations ?? []),place])];
  }
  return facts;
}
