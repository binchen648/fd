import {expect,it} from 'vitest';
import {restoreMatchSession} from '../../src/match-session';
import {initializeActionTurns} from '../../src/ability/interpreter';
import {commitVictoryPoints} from '../../src/core/victory-point-transaction';
import {listEventRuleCandidates,moveEventRuleCandidates} from '../../src/ability/event-rule';
import {createPostOpeningSession,referenceSevenServants,referenceSevenMasters,humans} from '../acceptance/seven-roster-test-helpers';

const NP='servant.hassan.skill.sc-hassan-np';
const DOUBLE=NP+'.double-win-vp';
function fixture(round=4,formalBenefits=false,sameField=false,playCarenAscension=true,withCaren=false){
  const room=createPostOpeningSession({seed:73,preserveRosterOrder:true,humanPlayerIds:humans,
    eventPoolId:'event-set.witch_on_the_holy_night',
    startingMasterIds:formalBenefits?['master.rin','master.caren',...referenceSevenMasters.slice(2)]:withCaren?['master.caren',...referenceSevenMasters.slice(1)]:referenceSevenMasters,
    startingServantIds:formalBenefits?['servant.hassan','servant.shakespeare',...referenceSevenServants.slice(2)]:['servant.hassan',...referenceSevenServants.slice(1)]});
  const s=room.state;
  Object.assign(s.round,{roundNumber:round,activePhase:'action',prioritySeat:1,startingSeat:1});
  s.eventPlacements=[];s.currentSituationModifiers=[];
  if(s.modeState)s.modeState.closedLocations=[];
  for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?(formalBenefits?'shinto':'miyama_town'):'magic_workshop';p.mana=12;p.vp=10;}
  initializeActionTurns(s);
  const source=s.cards.find(c=>c.definitionId===NP&&c.ownerPlayerId==='p1')!;
  expect(source.zone).toBe('skill');
  const dispatch=(cmd:Parameters<typeof room.dispatchPlayerAction>[1],actor='p1')=>{
    const result=room.dispatchPlayerAction(actor,cmd);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  if(formalBenefits){
    if(!sameField){
      s.players[1]!.locationId='magic_workshop';
      s.players[2]!.locationId='shinto';
    }
    s.round.prioritySeat=2;
    const unlockSource=s.cards.find(c=>c.controllerPlayerId==='p2' && c.zone==='skill' && s.abilityRuntime!.pack.cards[c.definitionId]?.abilities.some(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension')))!;
    const unlock=s.abilityRuntime!.pack.cards[unlockSource.definitionId]!.abilities.find(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension'))!;
    dispatch({type:'activate_ability',cardInstanceId:unlockSource.instanceId,abilityId:unlock.id},'p2');
    const carenAscension=s.cards.find(c=>c.definitionId==='master.caren.skill.ascension'&&c.controllerPlayerId==='p2'&&c.zone==='skill');
    expect(carenAscension).toBeDefined();
    if(playCarenAscension){
      dispatch({type:'skip_normal_move'},'p2');
      dispatch({type:'stage_attack_card',cardInstanceId:carenAscension!.instanceId,faceDown:false},'p2');
      const p2Hand=room.getPlayerView('p2').legalActions.find(a=>a.type==='stage_attack_card'&&s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));
      expect(p2Hand).toBeDefined();
      dispatch({...p2Hand!,faceDown:true},'p2');
      dispatch({type:'confirm_staged_attack'},'p2');
      expect(s.cards.find(c=>c.instanceId===carenAscension!.instanceId)?.zone).toBe('attack_area');
    }
    s.round.prioritySeat=1;
    const eventId='event.witch_on_the_holy_night.howl_at_moon';
    if(!s.eventDeck.includes(eventId))s.eventDeck.unshift(eventId);
    const pack=s.abilityRuntime!.pack;
    const event=listEventRuleCandidates(s,pack,['event_deck']).find(c=>c.eventCardId===eventId)!;
    moveEventRuleCandidates(s,pack,[event.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
    expect(s.eventPlacements.find(p=>p.eventCardId===eventId)?.victoryPoints).toBe(3);
    const seal=s.cards.find(c=>c.definitionId==='master.rin.command-spell'&&c.controllerPlayerId==='p1')!;
    for(let i=0;i<2;i++)dispatch({type:'activate_ability',cardInstanceId:seal.instanceId,abilityId:'command-spell.power-victory'});
    if(sameField&&playCarenAscension){
      s.players[0]!.mana=20;
      const gem=s.cards.find(c=>c.controllerPlayerId==='p1'&&c.definitionId==='master.rin.skill.gem'&&c.zone==='skill')!;
      dispatch({type:'activate_ability',cardInstanceId:gem.instanceId,abilityId:'rin.gem.gandr'});
    }
  }
  dispatch({type:'skip_normal_move'});
  dispatch({type:'stage_attack_card',cardInstanceId:source.instanceId,faceDown:false});
  const hassan1=sameField&&playCarenAscension?s.cards.find(c=>c.definitionId==='servant.hassan.skill.sc-hassan-1'&&c.ownerPlayerId==='p1'):undefined;
  const hand=hassan1?{type:'stage_attack_card' as const,cardInstanceId:hassan1.instanceId,faceDown:false}:room.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));
  expect(hand).toBeDefined();
  dispatch(hand!);
  dispatch({type:'confirm_staged_attack'});
  expect(s.cards.find(c=>c.instanceId===source.instanceId)?.zone).toBe('attack_area');
  Object.assign(s.round,{activePhase:'battle',prioritySeat:1,startingSeat:1});
  return {room,s,source,dispatch};
}

function terminal(room:ReturnType<typeof fixture>['room']){
  const s=room.state;
  for(let step=0;step<40&&s.round.activePhase!=='round_end';step++){
    const rt=s.abilityRuntime!;
    const id=rt.pendingDecision?.controllerId??rt.responseWindows[0]?.controllerId??room.projectToClientState('p1').priorityPlayerId!;
    const actions=room.getPlayerView(id).legalActions;
    if(!rt.pendingDecision&&!rt.responseWindows.length&&!actions.length&&room.runUntilHumanInputOrRoundEnd()==='round_end')break;
    const target=actions.find(a=>a.type==='choose_target');
    const decline=actions.find(a=>a.type==='decline_this_window');
    const result=target?room.dispatchPlayerAction(id,{type:'choose_target',decisionId:target.decisionId,selectedIds:target.candidates.slice(0,target.min)})
      :decline?room.dispatchPlayerAction(id,decline):room.passPriority(id);
    expect(result.ok,JSON.stringify({id,actions,rejection:result.rejection})).toBe(true);
  }
  expect(s.round.activePhase).toBe('round_end');
}

it('includes earlier actual credits rather than merely multiplying battlefield points',()=>{
  const value=(active:boolean)=>{
    const {room,s,source,dispatch}=fixture();
    const p=s.players[0]!;
    const before=p.vp;
    commitVictoryPoints(s,{playerId:'p1',after:p.vp+4,semantic:'rule'});
    if(active)dispatch({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:DOUBLE});
    terminal(room);
    const battle=room.logs.find(e=>e.type==='battle_resolved'&&e.payload?.battlefieldId==='miyama_town');
    expect(battle?.payload?.winnerPlayerIds).toContain('p1');
    return s.players[0]!.vp-before;
  };
  expect(value(true)).toBe(2*value(false));
},30000);

it('doubles the formal 13 only once, including another master’s rule and two equal paid seal credits',()=>{
  const value=(active:boolean)=>{
    const {room,s,source,dispatch}=fixture(4,true);
    if(active)dispatch({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:DOUBLE});
    terminal(room);
    const gained=s.abilityRuntime!.events.filter(e=>e.playerId==='p1'&&e.resource==='victory_points'&&Number(e.delta)>0);
    const seals=gained.filter(e=>e.type==='command_spell_victory_reward');
    expect(seals.map(e=>e.delta)).toEqual([2,2]);
    expect(gained.find(e=>e.abilityId==='caren.ascension.love-mark')).toMatchObject({playerId:'p1',controllerId:'p2',delta:3});
    const scoring=room.logs.find(e=>e.type==='battle_scored'&&e.payload?.battlefieldId==='shinto');
    expect(scoring?.payload?.scoringBreakdown).toContainEqual(expect.objectContaining({playerId:'p1',vpDelta:3}));
    expect(scoring?.payload?.winAwards).toContainEqual({playerId:'p1',amount:3});
    return s.players[0]!.vp-10;
  };
  expect(value(false)).toBe(13);
  expect(value(true)).toBe(26);
},30000);


it('uses retained credits after Caren reductions and applies her conversion to the award',()=>{
  const {room,s,source,dispatch}=fixture(4,true,true);
  dispatch({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:DOUBLE});
  terminal(room);
  expect(s.players[0]!.vp-10).toBe(9+4);
});
it('does not trigger caren.ascension.love-mark when Caren ascension is only unlocked in skill zone and not played',()=>{
  const {room,s}=fixture(4,true,false,false);
  terminal(room);
  const gained=s.abilityRuntime!.events.filter(e=>e.playerId==='p1'&&e.resource==='victory_points'&&Number(e.delta)>0);
  expect(gained.find(e=>e.abilityId==='caren.ascension.love-mark')).toBeUndefined();
});
it('preserves positive credits through spending and restore; no award for an uncontested field',()=>{
  for (const alone of [false,true]){
    const {room,s,source,dispatch}=fixture();
    if(alone)s.players[1]!.locationId='magic_workshop';
    commitVictoryPoints(s,{playerId:'p1',after:16,semantic:'rule'});
    commitVictoryPoints(s,{playerId:'p1',after:13,semantic:'cost'});
    dispatch({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:DOUBLE});
    const resumed=restoreMatchSession(room.serializeSession());
    terminal(resumed);
    const award=resumed.state.abilityRuntime!.events.filter(e=>e.abilityId===DOUBLE&&e.resource==='victory_points');
    expect(award.map(e=>e.delta)).toEqual(alone?[]:[9]);
  }
},30000);
it('resumes an incomplete old round with legacy scoring and starts tracking next round',()=>{
  const {room,s,source,dispatch}=fixture();
  commitVictoryPoints(s,{playerId:'p1',after:14,semantic:'rule'});
  dispatch({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:DOUBLE});
  delete s.roundVpCredits;
  const old=restoreMatchSession(room.serializeSession());
  expect(old.state.roundVpCredits).toBeUndefined();
  terminal(old);
  expect(old.state.players[0]!.vp).toBe(18);
  expect(old.state.abilityRuntime!.events.some(e=>e.abilityId===DOUBLE&&e.resource==='victory_points')).toBe(false);
  old.runUntilHumanInputOrStop();
  expect(old.state.round.roundNumber).toBe(5);
  expect(old.state.roundVpCredits).toBeDefined();
  const p=old.state.players[0]!;
  commitVictoryPoints(old.state,{playerId:p.id,after:p.vp+5,semantic:'rule'});
  expect(old.state.roundVpCredits!.at(-1)).toEqual({playerId:p.id,amount:5});
},30000);

it('ignores refunds and cannot award twice after terminal restore',()=>{
  const {room,s,source,dispatch}=fixture();
  commitVictoryPoints(s,{playerId:'p1',after:15,semantic:'refund'});
  dispatch({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:DOUBLE});
  terminal(room);
  const restored=restoreMatchSession(room.serializeSession());
  expect(restored.state.players[0]!.vp).toBe(21);
  expect(restored.runUntilHumanInputOrRoundEnd()).toBe('round_end');
  expect(restored.state.players[0]!.vp).toBe(21);
  expect(restored.state.abilityRuntime!.events.filter(e=>e.abilityId===DOUBLE&&e.resource==='victory_points')).toHaveLength(1);
},30000);

it('rejects a malformed recipient or negative gain at the signed session restore boundary',()=>{
  const {room,s}=fixture();
  for(const row of [{playerId:'not-seated',amount:4},{playerId:'p1',amount:-4}]){
    s.roundVpCredits=[row];
    expect(()=>restoreMatchSession(room.serializeSession())).toThrow(/Invalid MatchSession state container/);
  }
});

it('doubles retained converted earnings but neither pure corrections nor refunds',async()=>{
  const {room,s,source,dispatch}=fixture(4,false,false,true,true);
  const p=s.players[0]!;
  commitVictoryPoints(s,{playerId:p.id,after:p.vp+7,semantic:'correction'});
  commitVictoryPoints(s,{playerId:p.id,after:p.vp+5,semantic:'refund'});
  const {commitObservedAbilityVictoryPoints}=await import('../../src/ability/definition-resource-binding-capability');
  const recipient=s.players[1]!;
  const media=s.cards.find(c=>c.definitionId==='master.caren.skill.s2'&&c.controllerPlayerId===p.id)!;
  media.zone='skill';
  const seal=s.cards.find(c=>c.definitionId===recipient.masterCardId+'.command-spell'&&c.controllerPlayerId===recipient.id)!;
  const mana=p.mana;
  for(let i=0;i<2;i++)commitObservedAbilityVictoryPoints(s,{playerId:recipient.id,controllerId:recipient.id,after:recipient.vp+1,sourceCardId:seal.instanceId,abilityId:'command-spell.power-victory'});
  expect(p.mana).toBe(mana-2);
  expect(s.roundVpCredits!.filter(c=>c.playerId===p.id)).toEqual([{playerId:p.id,amount:1},{playerId:p.id,amount:1}]);
  dispatch({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:DOUBLE});
  const resumed=restoreMatchSession(room.serializeSession());
  terminal(resumed);
  const facts=resumed.state.abilityRuntime!.events.filter(e=>e.abilityId===DOUBLE&&e.resource==='victory_points');
  expect(facts.map(e=>e.delta)).toEqual([5]); // three from the contested field plus two separately earned credits
},30000);
