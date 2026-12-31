import { isProtectedFromOpponentEffects } from '../../src/ability/interpreter';
import { createPostOpeningSession, finishOpening, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { expect, it } from 'vitest';
import { validCreationDestructionState } from '../../src/ability/event-creation-destruction';
import { situationById } from '../../src/core/match-situations';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import { cardBattleEnvironment, resolveBattlefield } from '../../src/core/combat-resolver';

const eventId = 'event.alien_god.creation_destruction_cycle';
const regular = 'basic.strength.3';
const special = 'basic.luck';
const nonRegular = 'master.sion.skill.s8';

it('awards the printed +4 once only to qualifying regular-play hand attacks at the public battlefield', () => {
  const state = createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true}).state;
  const player = state.players[0]!;
  player.locationId = 'miyama_town';
  const runtime = state.abilityRuntime!;
  const round = state.round.roundNumber;
  state.eventPlacements = [{eventCardId:eventId,locationId:'miyama_town',visibility:{scope:'public'},battleModifiers:[]}];
  for (const id of [regular,special,nonRegular]) {
    expect(runtime.pack.cards[id]).toBeDefined();
    state.cards.push({instanceId:id,definitionId:id,ownerPlayerId:player.id,controllerPlayerId:player.id,zone:'attack_area',visibility:{scope:'public'}});
    runtime.cardState[id] = {active:true,faceDown:false,playedRound:round};
  }
  runtime.attackPlayFacts = [
    {instanceId:regular,definitionId:regular,playerId:player.id,round,faceDown:false,regularHand:true},
    {instanceId:special,definitionId:special,playerId:player.id,round,faceDown:false,regularHand:true},
    {instanceId:nonRegular,definitionId:nonRegular,playerId:player.id,round,faceDown:false},
  ];
  const environment = (id: string, field: 'miyama_town'|'shinto' = 'miyama_town') =>
    cardBattleEnvironment(state,field,player.id,id).rows.filter(row=>row.payload?.sourceId===eventId);
  expect(environment(regular)).toMatchObject([{value:4,eventDisclosure:{definitionId:eventId,placementLocationId:'miyama_town',name:'创世灭亡轮回'}}]);
  expect(environment(regular)).toHaveLength(1);
  expect(environment(special)).toEqual([]);
  expect(environment(nonRegular)).toEqual([]);
  expect(environment(regular,'shinto')).toEqual([]);
  const result = resolveBattlefield(state,{battlefieldId:'miyama_town'}).nextState.battleResults.at(-1);
  expect(result?.participantBreakdowns.find(row=>row.playerId===player.id)?.modifiers.filter(row=>row.payload?.sourceId===eventId))
    .toMatchObject([{value:4}]);
  state.eventPlacements[0]!.visibility={scope:'hidden_until_trigger'};
  expect(environment(regular)).toEqual([]);
});

it('assigns ordinary action-end defeat but still lets this player use formal Luck during battle', () => {
  const auth = {persistenceSecret:'lostbelt-controlled-print-test',restorePackKind:'trusted_authoring_fixture' as const};
  // Freeze the actual 9afbae97 seed-31 lineup: the p1 Muramasa deck contains the formal Luck used below.
  const session = new MatchSession({seed:31,...auth,preserveRosterOrder:true,
    startingMasterIds:['master.dan','master.ryuunosuke','master.shinji','master.kuzuki','master.tokiomi','master.zouken','master.shirou-emiya'],
    startingServantIds:['servant.muramasa','servant.bb','servant.corday','servant.cu','servant.nitocris','servant.drake','servant.bradamante']});
  finishOpening(session);
  const runtime = session.state.abilityRuntime!;
  runtime.pack={...runtime.pack,eventCatalog:{...runtime.pack.eventCatalog,[eventId]:{id:eventId,name:'创世灭亡轮回',tags:[],eventSetIds:[],printedReward:4}}};
  const state = session.state;
  const [target, opponent] = state.players;
  target!.locationId = 'miyama_town';
  opponent!.locationId = 'magic_workshop';
  state.round.activePhase = 'action';
  state.round.startingSeat = state.players[0]!.seat;
  state.round.prioritySeat = state.players.at(-1)!.seat;
  const mode = state as typeof state & {modeState: Record<string, unknown>};
  mode.modeState.actionTurns = {version:1,round:state.round.roundNumber,byPlayer:{[state.players.at(-1)!.id]:{movement:'skipped',regularPlay:'complete'}}};
  state.eventPlacements = [{eventCardId:eventId,locationId:'miyama_town',visibility:{scope:'public'},battleModifiers:[],ruleInstanceId:'lostbelt-public-fixture'}];
  const luck=state.cards.find(card=>card.ownerPlayerId===target!.id && ['basic.luck','card.luck'].includes(card.definitionId))!;
  expect(luck).toBeDefined();
  const id=luck.instanceId;
  luck.zone='attack_area';
  luck.visibility={scope:'public'};
  state.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:state.round.roundNumber};
  session.advanceToNextDecision();
  expect(state.round.activePhase).toBe('battle');
  expect(session.getPlayerView(target!.id).players.find(p=>p.id===target!.id)?.effectDefeated).toBe(true);
  expect(session.getPlayerView(opponent!.id).players.find(p=>p.id===opponent!.id)?.effectDefeated).not.toBe(true);
  for (const viewer of [target!.id, opponent!.id, 'spectator:lostbelt-defeat']) {
    const raw=JSON.stringify(session.getClientProjection(viewer));
    expect(raw).not.toContain('creationDestructionNobleUsers');
    expect(raw).not.toContain('creationDestructionOutcome');
  }
  const signed=session.serializeSession();
  expect(validCreationDestructionState(signed.state)).toBe(true);
  // Until all eight official event rules are admitted, the existing whole-pile restore gate stays closed.
  expect(()=>restoreMatchSession(signed,auth)).toThrow('Invalid MatchSession state container');
  state.round.prioritySeat = target!.seat;
  const command={type:'activate_ability' as const,cardInstanceId:id,abilityId:'basic.luck.immune-to-defeat'};
  expect(session.getPlayerView(target!.id).legalActions).toContainEqual(expect.objectContaining(command));
  expect(session.dispatchPlayerAction(target!.id,command).ok).toBe(true);
  expect(session.getPlayerView(target!.id).players.find(p=>p.id===target!.id)?.effectDefeated).not.toBe(true);
  const after=session.serializeSession();
  expect(validCreationDestructionState(after.state)).toBe(true);
  expect(after.state.abilityRuntime!.events.filter(event=>event.type==='lostbelt_creation_destruction_defeat_committed')).toHaveLength(1);
  const competition = state.players[2]!;
  competition.locationId='miyama_town';
  const battle = () => resolveBattlefield(state,{battlefieldId:'miyama_town',participants: [
    {playerId:target!.id,totalPower:20},{playerId:competition.id,totalPower:1},
  ]}).nextState.battleResults.at(-1);
  expect(battle()?.winnerPlayerIds).toContain(target!.id);
  state.abilityRuntime!.cardState[id]!.active=false;
  expect(session.getPlayerView(target!.id).players.find(p=>p.id===target!.id)?.effectDefeated).toBe(true);
  expect(battle()?.winnerPlayerIds).not.toContain(target!.id);
});

it.each(['play','activate','reject','move-only'] as const)('derives Noble Phantasm exemption from committed semantics (%s)', kind => {
  const session = createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true,startingServantIds:['servant.artoria-alt',...referenceSevenServants.filter(id=>id!=='servant.artoria-alt')]});
  const state = session.state;
  const target = state.players[0]!;
  const last = state.players.at(-1)!;
  target.locationId='miyama_town';
  target.mana=20;
  state.round.activePhase='action';
  state.round.startingSeat = target.seat;
  state.round.prioritySeat = target.seat;
  const progress = {movement:'skipped',regularPlay:'complete'};
  const mode = state as typeof state & {modeState: Record<string, unknown>};
  mode.modeState.actionTurns = {version:1,round:state.round.roundNumber,byPlayer:{[last.id]:progress,[target.id]:{
    ...progress,regularPlay:kind==='play'?'pending':'complete',
  }}};
  state.eventPlacements=[{eventCardId:eventId,locationId:'miyama_town',visibility:{scope:'public'},battleModifiers:[],ruleInstanceId:'lostbelt-public-fixture'}];
  // Isolate committed-use exemption from the independently tested Noble-use ban.
  // The official event placement is preserved; derive forbids from the fixed legal situation.
  const situation = situationById.get('situation.calm_before_storm')!;
  state.currentSituationCardId = situation.id;
  state.currentSituationModifiers = situation.battleModifiers;
  delete state.currentSituationColorToken;
  refreshDerivedCardPlayForbids(state);
  const definitionId='servant.artoria-alt.skill.sc-artoria-alt-1';
  const id='creation-noble-fixture';
  const action=kind==='play';
  state.cards.push({instanceId:id,definitionId,ownerPlayerId:target.id,controllerPlayerId:target.id,
    zone:action?'skill':'attack_area',visibility:{scope:'public'}});
  state.abilityRuntime!.cardState[id] = {active:!action,faceDown:false,playedRound:0};
  if (kind==='activate' || kind==='reject') {
    if (kind==='reject') target.mana=0;
    const command={type:'activate_ability' as const,cardInstanceId:id,abilityId:'sc-artoria-alt-1.chain-of-wind-king'};
    const result=session.dispatchPlayerAction(target.id,command);
    expect(result.ok,JSON.stringify(result.rejection)).toBe(kind==='activate');
  } else if (action) {
    // Only the chosen official attack is in this controlled hand/skill fixture.
    for (const card of state.cards) if(card.ownerPlayerId===target.id && card.zone==='hand') card.zone='discard';
    const stage=session.dispatchPlayerAction(target.id,{type:'stage_attack_card',cardInstanceId:id});
    expect(stage.ok,JSON.stringify(stage.rejection)).toBe(true);
    const confirmed=session.dispatchPlayerAction(target.id,{type:'confirm_staged_attack'});
    expect(confirmed.ok,JSON.stringify(confirmed.rejection)).toBe(true);
  }
  // Later closure or removal does not erase a real earlier use.
  const attack=state.cards.find(p=>p.instanceId===id)!;
  attack.zone='discard';
  state.abilityRuntime!.cardState[id]!.active=false;
  state.round.prioritySeat=last.seat;
  session.advanceToNextDecision();
  expect(state.round.activePhase).toBe('battle');
  expect(Boolean(session.getPlayerView(target.id).players.find(p=>p.id===target.id)?.effectDefeated))
    .toBe(kind==='reject'||kind==='move-only');
});

it('keeps Gatou’s actual command-spell protection specific to opponents, not a neutral printed event',()=>{
  const masters=['master.gatou',...referenceSevenMasters.filter(id=>id!=='master.gatou')];
  const session=new MatchSession({seed:6027,preserveRosterOrder:true,startingMasterIds:masters,
    startingServantIds:[referenceSevenServants[0],'servant.nitocris',...referenceSevenServants.slice(2)],humanPlayerIds:humans});
  finishOpening(session);
  const state=session.state;
  state.modeState={...state.modeState,cardPlayForbids:[]};
  const [gatou, actor, control]=state.players;
  const last=state.players.at(-1)!;
  gatou!.locationId='miyama_town';
  actor!.locationId='miyama_town';
  control!.locationId='miyama_town';
  state.round.activePhase='action';
  state.round.startingSeat=gatou!.seat;
  state.round.prioritySeat=gatou!.seat;
  const mode = state as typeof state & {modeState: Record<string, unknown>};
  mode.modeState.actionTurns={version:1,round:state.round.roundNumber,byPlayer:{[last.id]:{movement:'skipped',regularPlay:'complete'}}};
  const seal=state.cards.find(card=>card.ownerPlayerId===gatou!.id&&card.definitionId==='master.gatou.command-spell')!;
  const command={type:'activate_ability' as const,cardInstanceId:seal.instanceId,abilityId:'command-spell.gain-mana'};
  expect(isProtectedFromOpponentEffects(state,gatou!.id,actor!.id)).toBe(false);
  const used=session.dispatchPlayerAction(gatou!.id,command);
  expect(used.ok,JSON.stringify(used.rejection)).toBe(true);
  expect(isProtectedFromOpponentEffects(state,gatou!.id,actor!.id)).toBe(true);
  expect(isProtectedFromOpponentEffects(state,gatou!.id,gatou!.id)).toBe(false);
  state.eventPlacements=[{eventCardId:eventId,locationId:'miyama_town',visibility:{scope:'public'},battleModifiers:[],ruleInstanceId:'lostbelt-neutral-fixture'}];
  state.round.prioritySeat=last.seat;
  session.advanceToNextDecision();
  const projected=session.getPlayerView(gatou!.id).players.find(player=>player.id===gatou!.id);
  expect(projected?.effectDefeated).toBe(true);
  const status=(pid:string,viewer:string)=>(session.getClientProjection(viewer).view.players.find(p=>p.id===pid)?.tokens??[]).filter(t=>t.id==='status.effect_defeat');
  const viewers=[gatou!.id,actor!.id,'spectator:neutral-defeat'];
  for(const viewer of viewers)expect(status(gatou!.id,viewer)).toEqual([expect.objectContaining({labelZh:'败北',tone:'debuff',visibility:'public',stacks:1,summaryZh:expect.stringContaining('创世灭亡轮回')})]);
  const source=state.cards.find(card=>card.ownerPlayerId===actor!.id && card.definitionId==='servant.nitocris.skill.sc-nitocris-2')!;
  expect(source).toBeDefined();
  source.zone='attack_area';
  source.visibility={scope:'public'};
  state.abilityRuntime!.cardState[source.instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber};
  state.round.prioritySeat=actor!.seat;
  const opponentDefeat=session.dispatchPlayerAction(actor!.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-nitocris-2.combat-defeat-all'});
  expect(opponentDefeat.ok,JSON.stringify(opponentDefeat.rejection)).toBe(true);
  const fact=state.abilityRuntime!.effectDefeats?.find(entry=>entry.sourceCardId===source.instanceId);
  expect(fact?.targetPlayerIds).toContain(control!.id);
  expect(fact?.targetPlayerIds).not.toContain(gatou!.id);
  for(const viewer of viewers) {
    expect(status(gatou!.id,viewer)).toEqual([expect.objectContaining({tone:'debuff',summaryZh:expect.stringContaining('创世灭亡轮回')})]);
    expect(status(gatou!.id,viewer)[0]!.summaryZh).not.toContain('玩家能力');
    expect(status(control!.id,viewer)).toEqual([expect.objectContaining({stacks:1,tone:'debuff',summaryZh:expect.stringContaining('玩家能力')})]);
  }
});
