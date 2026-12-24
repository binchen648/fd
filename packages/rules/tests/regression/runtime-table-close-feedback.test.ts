import type { AbilityCommand, SafeEvent } from '../../src/ability/types';
import { expect,it } from 'vitest';
import { createPostOpeningSession, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const cases = [
  { servant:'servant.scathach', definition:'servant.scathach.skill.sc-scathach-2',
    ability:'sc-scathach-2.piercing-spear-close', selected:'public-b', closed:['public-b'] },
  { servant:'servant.astolfo', definition:'servant.astolfo.skill.sc-astolfo-1',
    ability:'panic-flute-close-to-one', selected:'public-a', closed:['public-b','public-c'] },
] as const;

it.each(cases)('projects committed public feedback from $servant, not its private choice', scenario=>{
  const s=createPostOpeningSession({ humanPlayerIds:humans,preserveRosterOrder:true,
    startingServantIds:[scenario.servant,...referenceSevenServants.slice(1)] });
  const state=s.state;
  const me=state.players[0]!, subject=state.players[1]!, peer=state.players[2]!;
  const source=state.cards.find(c=>c.definitionId===scenario.definition && c.controllerPlayerId===me.id)!;
  expect(source).toBeDefined();
  state.round.activePhase='battle';state.round.prioritySeat=me.seat;
  state.eventPlacements=[];state.currentSituationModifiers=[];state.modeState={...state.modeState,cardPlayForbids:[]};
  for(const p of state.players) p.locationId=p===me||p===subject?'miyama_town':'magic_workshop';
  source.zone='attack_area';source.visibility={scope:'public'};
  state.abilityRuntime!.cardState[source.instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber};
  for(const id of ['public-a','public-b','public-c','dark-other']) {
    const dark=id==='dark-other';
    state.cards.push({instanceId:id,definitionId:'basic.strength.3',ownerPlayerId:subject.id,
      controllerPlayerId:subject.id,zone:'attack_area',
      visibility:dark?{scope:'owner_only',ownerPlayerId:subject.id}:{scope:'public'}});
    state.abilityRuntime!.cardState[id]={active:true,faceDown:dark,playedRound:state.round.roundNumber};
  }
  const use=s.dispatchPlayerAction(me.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:scenario.ability});
  expect(use.ok,JSON.stringify(use.rejection)).toBe(true);
  const pick=s.getPlayerView(subject.id).pendingDecision!;
  expect(pick.candidates.sort()).toEqual(['public-a','public-b','public-c']);
  expect(s.getPlayerView(peer.id).pendingDecision).toBeUndefined();
  expect(s.getPlayerView(peer.id).activeChain?.nodes.some(n=>n.targetCardInstanceIds?.length)).toBe(false);
  const before=s.projectToClientState(peer.id).latestVisualEventSeq!;
  const result=s.dispatchPlayerAction(subject.id,{type:'choose_target',decisionId:pick.id,selectedIds:[scenario.selected]});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  for(const id of scenario.closed) expect(s.state.abilityRuntime!.cardState[id]).toMatchObject({active:false,faceDown:true});
  expect(s.state.abilityRuntime!.cardState['public-a']).toMatchObject({active:true,faceDown:false});
  for(const viewer of [subject.id,me.id,peer.id,'spectator']) {
    const terminals=s.projectToClientState(viewer).recentVisualEvents?.filter(event=>event.seq>before && event.kind==='chain_node_updated');
    expect(terminals?.some(event=>event.effectOutcome==='applied' && event.resolutionStatus==='resolved'
      && JSON.stringify(event.targetCardInstanceIds?.slice().sort())===JSON.stringify(scenario.closed))).toBe(true);
    expect(JSON.stringify(terminals)).not.toContain('dark-other');
    expect(JSON.stringify(terminals)).not.toContain(pick.id);
  }
});

it.each([
  { visibility:'public', expected:'applied', privateNode:false },
  { visibility:'p1', expected:'applied', privateNode:true },
  { visibility:'p2', expected:'no_change', privateNode:true },
  { visibility:'unknown_permission', expected:'no_change', privateNode:true },
])('attributes transition feedback for visibility $visibility', ({visibility,expected,privateNode})=>{
  const s=createPostOpeningSession({humanPlayerIds:humans});
  const card=s.state.cards.find(c=>c.controllerPlayerId==='p1'&&c.zone==='skill')!;
  expect(card).toBeDefined();
  const ability='localhost.fixture.move';
  type Outcome={terminalNodes:Array<{effectOutcome?:string;privateToActor?:boolean;targetCardInstanceIds?:string[]}>};
  const update=(s as unknown as {updateResolutionChainAfterCommand(
    actor:string,command:AbilityCommand,events:readonly SafeEvent[],snapshot:{
      beforeDecisionId:undefined;beforeResponseIds:Set<string>;beforePublicCardIds:Set<string>;
    }):Outcome|undefined}).updateResolutionChainAfterCommand.bind(s);
  const outcome=update('p1',{type:'activate_ability',abilityId:ability,cardInstanceId:card.instanceId},[{
    type:'visual_card_transition_committed',visibility,playerId:'p1',sourceCardId:card.instanceId,
    abilityId:ability,cardInstanceId:'transition-target',fromZone:'attack_area',toZone:'deck',
    details:{transitionKind:'return_to_deck',locationId:'shinto'},
  }],{beforeDecisionId:undefined,beforeResponseIds:new Set(),beforePublicCardIds:new Set([card.instanceId,'transition-target'])});
  expect(outcome?.terminalNodes[0]?.effectOutcome).toBe(expected);
  expect(Boolean(outcome?.terminalNodes[0]?.privateToActor)).toBe(privateNode);
  if(expected==='no_change') expect(outcome?.terminalNodes[0]?.targetCardInstanceIds).toBeUndefined();
});
