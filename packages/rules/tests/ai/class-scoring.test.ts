import { expect, it } from 'vitest';
import { HeuristicPolicy, type AiDecisionInput } from '../../src/ai';
import { createPostOpeningSession, referenceSevenServants, type Session } from '../acceptance/seven-roster-test-helpers';

function setup(servant: 'tomoe' | 'kinggil', round: number) {
  const s = createPostOpeningSession({seed:394,humanPlayerIds:[],
    startingServantIds:referenceSevenServants.map(id=>servant==='kinggil' && id==='servant.tomoe'?'servant.kinggil':id)});
  const state = s.state;
  const me = state.players.find(p=>p.servantCardId==='servant.'+servant)!;
  const other = state.players.find(p=>p.id!==me.id)!;
  state.round.roundNumber=round;
  state.round.activePhase='action';
  state.round.startingSeat=me.seat;
  state.round.prioritySeat=me.seat;
  state.currentSituationModifiers=[];
  delete state.currentSituationCardId;
  state.eventPlacements=[];
  state.modeState={...state.modeState,cardPlayForbids:[],closedLocations:[],
    actionTurns:{version:1,round,byPlayer:Object.fromEntries(state.players.map(p=>[
      p.id,{movement:'skipped',regularPlay:p.id===me.id?'pending':'complete'},
    ]))}};
  for (const p of state.players) {p.locationId=p.id===me.id || p.id===other.id?'shinto':'magic_workshop';p.vp=9;}
  for (const c of state.cards.filter(c=>c.zone==='hand' && c.controllerPlayerId===me.id)) c.zone='deck';
  me.mana=8;
  me.commandSpells=0;
  const add=(id:string,owner:string,definitionId:string,zone:'hand'|'attack_area')=>{
    state.cards.push({instanceId:id,definitionId,ownerPlayerId:owner,controllerPlayerId:owner,zone,
      visibility:zone==='hand'?{scope:'owner_only',ownerPlayerId:owner}:{scope:'public'}});
    if(zone==='attack_area')state.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:round};
  };
  const source = state.cards.find(c=>c.definitionId===`servant.${servant}.skill.sc-${servant}-1`)!;
  return {s,state,me,other,source,add};
}

function step(s:Session) {
  const result=s.stepAiOnce();
  expect(result,JSON.stringify(result)).toMatchObject({acted:true});
  return result;
}

it.each([false,true])('evaluates Tomoe’s +3/-5 before committing the real ordinary play (doomed: %s)',doomed=>{
  const {s,state,me,other,source,add}=setup('tomoe',4);
  for (const c of state.cards.filter(c=>c.controllerPlayerId===me.id && c.zone==='skill' && c.instanceId!==source.instanceId))
    c.zone='deck';
  add('hand-a',me.id,'basic.strength.2','hand');
  add('hand-b',me.id,'basic.strength.3','hand');
  add('hand-c',me.id,'basic.strength.1','hand');
  add('rival-a',other.id,'basic.strength.5','attack_area');
  if (doomed) {
    add('rival-b',other.id,'basic.strength.5','attack_area');
    add('rival-c',other.id,'basic.strength.5','attack_area');
  }
  expect(s.getPlayerView(me.id).legalActions).toContainEqual({type:'stage_attack_card',cardInstanceId:source.instanceId});
  for(let i=0;i<3 && s.getPlayerView(me.id).actionTurn?.regularPlay!=='complete';i++)step(s);
  expect(s.getPlayerView(me.id).actionTurn?.regularPlay).toBe('complete');
  expect(state.cards.find(c=>c.instanceId===source.instanceId)?.zone).toBe(doomed?'skill':'attack_area');
  if(!doomed){
    expect(step(s).actionType).toBe('activate_ability');
    expect(state.players.find(p=>p.id===me.id)?.vp).toBe(12);
  } else {
    expect(state.players.find(p=>p.id===me.id)?.vp).toBe(9);
  }
});

it.each([true,false])('credits only an active Territory Creation on real deployment (active: %s)',territoryActive=>{
  const {s,state,me,source}=setup('kinggil',4);
  state.round.activePhase='advance';
  for (const p of state.players) delete p.locationId;
  me.vp=12;
  me.mana=12;
  state.eventPlacements=[{locationId:'shinto',eventCardId:state.eventDeck![0]!,victoryPoints:1,visibility:{scope:'public'}}];
  // Use the real policy with only two competing routes to isolate the scored tradeoff.
  const policy=new HeuristicPolicy();
  let inactive: AiDecisionInput | undefined;
  Object.assign(s,{aiPolicy:{decide(input:AiDecisionInput){
    const options = input.view.legalActions.filter(a=>a.type==='deploy_player' &&
      (a.locationId==='magic_workshop'||a.locationId==='shinto'));
    expect(options.map(a=>a.type==='deploy_player'&&a.locationId)).toEqual(expect.arrayContaining(['shinto','magic_workshop']));
    const candidate={...input,view:{...input.view,legalActions:options}};
    inactive={...candidate,workshopTerritorySources:0,view:structuredClone(candidate.view)};
    expect(policy.decide(inactive).command).toMatchObject({locationId:'shinto'});
    expect(input.workshopTerritorySources).toBe(territoryActive?1:0);
    return policy.decide(candidate);
  }}});
  source.zone='field';
  source.visibility={scope:'public'};
  state.abilityRuntime!.cardState[source.instanceId]={active:territoryActive,faceDown:false,playedRound:3};
  const others=state.players.filter(p=>p!==me);
  others.forEach((p,i)=>{p.vp=[40,30,24,14,6,5][i]!;});
  expect(step(s).actionType).toBe('deploy_player');
  expect(inactive).toBeDefined();
  expect(state.players.find(p=>p.id===me.id)).toMatchObject({locationId:territoryActive?'magic_workshop':'shinto',vp:territoryActive?14:12});
});

it('never values Territory Creation on normal movement or holding a position',()=>{
  const {s,state,me}=setup('kinggil',4);
  const matchView=s.getClientProjection(me.id);
  const view=matchView.view;
  view.legalActions=[{type:'skip_normal_move'},{type:'normal_move',locationId:'magic_workshop',manaCost:1}];
  view.actionTurn={movement:'pending',regularPlay:'pending'};
  expect(state.round.activePhase).toBe('action');
  const i:AiDecisionInput={view,matchView,playerId:me.id,seat:me.seat,seed:394,
    memory:{knownThreats:{}},config:{difficulty:'standard'}};
  const ai=new HeuristicPolicy();
  expect(ai.decide({...i,workshopTerritorySources:1})).toEqual(ai.decide({...i,workshopTerritorySources:0}));
});

it.each(['magic_workshop','recon'] as const)('plays Independent Action without spending blue for power at %s',location=>{
  const {s,state,me,source,add}=setup('tomoe',4);
  me.locationId=location;
  // Force real choice: the skill and one hand card can fit, but the
  // stronger hand cards are worth keeping for a battlefield next round.
  add('cheap-hand',me.id,'basic.strength.1','hand');
  add('saved-hand-a',me.id,'basic.strength.5','hand');
  add('saved-hand-b',me.id,'basic.agility.5','hand');
  const mana=me.mana;
  for (let i=0;i<3 && s.getPlayerView(me.id).actionTurn?.regularPlay!=='complete';i++)step(s);
  expect(s.getPlayerView(me.id).actionTurn?.regularPlay).toBe('complete');
  expect(state.cards.find(c=>c.instanceId===source.instanceId)?.zone).toBe('attack_area');
  expect(step(s).actionType).toBe('activate_ability');
  expect(state.players.find(p=>p.id===me.id)).toMatchObject({vp:12,mana});
  expect(state.cards.filter(c=>c.instanceId.startsWith('saved-hand-')).every(c=>c.zone==='hand')).toBe(true);
  state.round.activePhase='battle';
  (s as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect(state.players.find(p=>p.id===me.id)?.vp).toBe(location==='recon'?14:12);
});

it.each([10,9])('compares the true Scout route without counting the skill below its post-move mana gate (%s)',mana=>{
  const {s,state,me,other,add}=setup('tomoe',4);
  me.mana=mana;
  other.locationId='magic_workshop';
  state.modeState!.actionTurns!.byPlayer[me.id]!.movement='pending';
  state.eventPlacements=[{locationId:'shinto',eventCardId:state.eventDeck![0]!,
    victoryPoints:3,visibility:{scope:'public'}}];
  const scout=s.getPlayerView(me.id).legalActions.find(a=>a.type==='normal_move'&&a.locationId==='recon');
  expect(scout).toMatchObject({manaCost:2});
  add('weak-hand',me.id,'basic.strength.1','hand');
  const matchView=s.getClientProjection(me.id);
  const view={...matchView.view,playDiagnostics:[]};
  expect(new HeuristicPolicy().decide({view,matchView,playerId:me.id,seat:me.seat,seed:394,
    memory:{knownThreats:{}},config:{difficulty:'standard'}}).command.type).toBe('skip_normal_move');
  expect(step(s).actionType).toBe(mana===10?'normal_move':'skip_normal_move');
  expect(state.players.find(p=>p.id===me.id)?.locationId).toBe(mana===10?'recon':'shinto');
});
