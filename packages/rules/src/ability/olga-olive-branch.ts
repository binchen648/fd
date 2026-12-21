import { isAcceptedMasterAscensionUnlockAbility } from './master-ascension-unlock-capability';
import type { GameState } from '../schema/game';

export const OLGA_MASTER = 'master.olga-marie';
export const OLGA_OLIVE_BRANCH = 'master.olga-marie.skill.ascension';
export const ALIEN_GOD_MASTER = 'master.u-olga-marie';
const SOUL_DRAG = 'master.olga-marie.skill.trismegistus-grief';

export function oliveBranchSource(state: GameState, playerId: string) {
  const runtime=state.abilityRuntime;
  const definition=runtime?.pack.cards[OLGA_OLIVE_BRANCH];
  if(!definition || definition.cardType!=='master_skill' || !('ownerId' in definition) ||
    definition.ownerId!==OLGA_MASTER || !('initialPlacement' in definition) || definition.initialPlacement!=='outside_game' ||
    !state.players.some(p=>p.id===playerId&&p.status==='active'&&p.masterCardId===OLGA_MASTER)) return;
  return state.cards.find(card=>card.instanceId===`master-ascension:${playerId}:${OLGA_OLIVE_BRANCH}` &&
    card.definitionId===OLGA_OLIVE_BRANCH && card.ownerPlayerId===playerId && card.controllerPlayerId===playerId &&
    card.zone==='skill' && runtime?.cardState[card.instanceId]?.faceDown!==true &&
    state.cards.some(source=>source.instanceId===card.generatedBy&&source.ownerPlayerId===playerId&&
      source.controllerPlayerId===playerId&&runtime?.pack.cards[source.definitionId]?.abilities.some(ability=>
        isAcceptedMasterAscensionUnlockAbility(ability) && runtime.events.some(event=>event.type==='card_created' &&
          event.sourceCardId===source.instanceId && event.cardInstanceId===card.instanceId &&
          event.playerId===playerId && event.abilityId===ability.id && event.toZone==='skill' && event.movedCount===1))));
}

export function soulDragPrintedPower(state: GameState, playerId: string, activationRound: number): number {
  return oliveBranchSource(state,playerId) ? activationRound : Math.ceil(activationRound/2);
}

/** Unlocking after Soul Drag is already installed changes the same modifier, not its duration. */
export function refreshOliveSoulDrag(state: GameState, playerId: string, unlockedSource: string): void {
  const runtime=state.abilityRuntime;
  if(!runtime || oliveBranchSource(state,playerId)?.instanceId!==unlockedSource) return;
  for(const ongoing of runtime.ongoingEffects){
    if(ongoing.controllerId!==playerId || ongoing.abilityId!=='trismegistus.soul-drag') continue;
    const source=state.cards.find(card=>card.instanceId===ongoing.sourceCardId && card.definitionId===SOUL_DRAG &&
      card.ownerPlayerId===playerId && card.controllerPlayerId===playerId && ['attack_area','field'].includes(card.zone));
    const active=source && runtime.cardState[source.instanceId];
    if(!active?.active || active.faceDown || !Number.isSafeInteger(active.playedRound) ||
      active.playedRound<1 || active.playedRound>state.round.roundNumber) continue;
    for(const modifier of ongoing.ruleModifiers)
      if(modifier.definition.id==='soul_drag_power_bonus') modifier.definition.value=active.playedRound;
  }
}


export function registeredAlienGod(state: GameState) {
  const identity=state.abilityRuntime?.pack.characters?.[ALIEN_GOD_MASTER];
  return identity?.id===ALIEN_GOD_MASTER && identity.kind==='master' &&
    identity.publicInformation.role==='alien_god' ? identity : undefined;
}

export function oliveEliminationSubstitution(state: GameState, playerId: string) {
  if(state.round.activePhase!=='round_end' || !registeredAlienGod(state) ||
     !state.players.some(p=>p.status==='active'&&p.masterCardId===ALIEN_GOD_MASTER)) return;
  return oliveBranchSource(state,playerId);
}

/** Consumes only a card replacing an actual pending elimination, never a VP or status rewrite. */
export function settleOliveEliminationSubstitution(state: GameState, playerId: string): boolean {
  const protectedSource=oliveEliminationSubstitution(state,playerId);
  const runtime=state.abilityRuntime;
  if(!protectedSource||!runtime) return false;
  const wasPublic=protectedSource.visibility.scope==='public';
  protectedSource.zone='removed_from_game';
  protectedSource.visibility={scope:'public'};
  const sourceState=runtime.cardState[protectedSource.instanceId];
  if(sourceState){sourceState.active=false;sourceState.faceDown=false;}
  if(!wasPublic) runtime.events.push({type:'source_card_revealed',playerId,sourceCardId:protectedSource.instanceId,
    abilityId:'olga.olive-branch.elimination-substitution'});
  runtime.events.push({type:'olive_branch_elimination_replaced',playerId,sourceCardId:protectedSource.instanceId,
    abilityId:'olga.olive-branch.elimination-substitution',fromZone:'skill',toZone:'removed_from_game',
    details:{round:String(state.round.roundNumber)}});
  return true;
}


export const ALIEN_CLIMAX_IDS = [
  'situation.alien_god.blank_earth',
  'situation.alien_god.lostbelt_expansion',
  'situation.alien_god.fantasy_tree',
] as const;

type SituationRegistry = ReadonlyMap<string, {id:string; isClimax?:boolean; minimumRemainingPlayers?:number}>;
function realAlienClimaxSchedule(registry: SituationRegistry): boolean {
  return ALIEN_CLIMAX_IDS.every((id,index)=>{
    const row=registry.get(id);
    return row?.id===id && row.isClimax===true && row.minimumRemainingPlayers===4-index;
  });
}

export function alienClimaxAtRound(state: GameState, round: number, registry: SituationRegistry): string|undefined {
  if(round<9||round>11||!realAlienClimaxSchedule(registry)) return;
  const tail=state.situationDeck?.slice(-3);
  if(tail?.length===3 && tail[round-9]===ALIEN_CLIMAX_IDS[round-9]){
    if(state.startingAlienGod)return tail[round-9];
    const id=tail[round-9];
    const granted=state.abilityRuntime?.events.some(e=>e.type==='gravity_climax_replaced'&&e.abilityId==='uolga.gravity-circle.unlock'&&
      e.details?.situationId===id&&e.sourceCardId==='master-ascension:'+e.playerId+':'+ALIEN_GOD_MASTER+'.skill.ascension'&&
      state.cards.some(c=>c.instanceId===e.sourceCardId&&c.ownerPlayerId===e.playerId&&c.definitionId===ALIEN_GOD_MASTER+'.skill.ascension'));
    if(granted)return id;
  }
  if(tail?.length===3&&ALIEN_CLIMAX_IDS.every((id,index)=>tail[index]===id)) return ALIEN_CLIMAX_IDS[round-9];
}

export function settleOlgaRoundEightReplacement(state: GameState, registry: SituationRegistry, normalClimaxIds: readonly string[]) {
  if(state.round.activePhase!=='round_end'||state.round.roundNumber!==8||!registeredAlienGod(state) ||
     state.players.some(p=>p.status==='active'&&p.masterCardId===ALIEN_GOD_MASTER)||!realAlienClimaxSchedule(registry)) return;
  const deck=state.situationDeck;
  if(!deck || deck.length<3 || normalClimaxIds.length!==3 ||
     deck.slice(-3).some((id,index)=>id!==normalClimaxIds[index])) return;
  const player=state.players.find(p=>p.status==='active'&&p.masterCardId===OLGA_MASTER);
  const source=player&&oliveBranchSource(state,player.id);
  const runtime=state.abilityRuntime;
  const sealId=ALIEN_GOD_MASTER+'.command-spell';
  const seal=runtime?.pack.cards[sealId];
  if(!player||!source||!runtime||seal?.cardType!=='command_spell'||!('ownerId' in seal)||seal.ownerId!==ALIEN_GOD_MASTER)return;
  const newSealInstanceId=player.id+'-'+sealId;
  const existingSeal=state.cards.find(card=>card.instanceId===newSealInstanceId);
  if(existingSeal&&(existingSeal.definitionId!==sealId||existingSeal.ownerPlayerId!==player.id||
    existingSeal.controllerPlayerId!==player.id||existingSeal.zone!=='skill'))return;
  const retired=new Set<string>();
  for(const card of state.cards){
    if(card.ownerPlayerId!==player.id)continue;
    const definition=runtime.pack.cards[card.definitionId];
    if(!definition||!('ownerId' in definition)||definition.ownerId!==OLGA_MASTER||
      (definition.cardType!=='master_skill'&&definition.cardType!=='command_spell'))continue;
    retired.add(card.instanceId);
    card.zone='removed_from_game';
    const cardRuntime=runtime.cardState[card.instanceId];
    if(cardRuntime){cardRuntime.active=false;delete cardRuntime.boardLocationId;}
  }
  runtime.ongoingEffects=runtime.ongoingEffects.filter(effect=>!retired.has(effect.sourceCardId));
  if(runtime.transformedReturnSilenceSourceCardIds)
    runtime.transformedReturnSilenceSourceCardIds=runtime.transformedReturnSilenceSourceCardIds.filter(id=>!retired.has(id));
  if(!existingSeal){
    state.cards.push({instanceId:newSealInstanceId,definitionId:sealId,ownerPlayerId:player.id,controllerPlayerId:player.id,
      zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:player.id}});
    runtime.cardState[newSealInstanceId]={active:false,faceDown:false,playedRound:0};
  }
  // The same authoritative action gives the new identity and all three expansions.
  // No game-start event is emitted and no apostle or additional skill is granted.
  player.masterCardId=ALIEN_GOD_MASTER;
  state.situationDeck=[...deck.slice(0,-3),...ALIEN_CLIMAX_IDS];
  return { playerId:player.id, previousCardId:OLGA_MASTER, newCardId:ALIEN_GOD_MASTER,
    expansionSituationIds:[...ALIEN_CLIMAX_IDS], sourceCardId:source.instanceId };
}
