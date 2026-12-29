import { describe, expect, it } from 'vitest';
import { createAiPublicMemory, HeuristicPolicy, type AiDecisionInput } from '../../src/ai';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';
import type { AbilityPlayerView, LegalAction } from '../../src/ability/types';

const workshop = {type:'deploy_player',locationId:'magic_workshop'} as const;
const recon = {type:'deploy_player',locationId:'recon'} as const;
const miyama = {type:'deploy_player',locationId:'miyama_town'} as const;
const shinto = {type:'deploy_player',locationId:'shinto'} as const;
function fixture(round: number, vp: number, contenders: number[], actions: LegalAction[]): AiDecisionInput {
  const players = [vp,...contenders].map((points,i) => ({
    id:'p'+(i+1),seat:i+1,vp:points,mana:i===0?1:8,manaCap:12,handCount:i===0?2:1,
    deckCount:8,masterCardId:'m'+(i+1),...(i===0?{}:{locationId:'magic_workshop'}),
  }));
  const view: AbilityPlayerView = { revision:42,round,phase:'advance',players,legalActions:actions,cards:[
    {instanceId:'a',ownerPlayerId:'p1',zone:'hand',currentPower:4,currentManaCost:0},
    {instanceId:'b',ownerPlayerId:'p1',zone:'hand',currentPower:2,currentManaCost:0},
  ] };
  return {view,playerId:'p1',seat:1,seed:1,config:{difficulty:'standard',archetype:'builder'},memory:createAiPublicMemory(),
    matchView:{view,round,phase:'advance',matchId:'routes',priorityPlayerId:'p1',humanPlayerId:'p1',
      directives:[],interactionWindows:[],zones:[],logs:[],battleBreakdowns:[],replay:[],finalRanking:[],
      publicRouteFacts:{ activePlayerIds:players.map(p=>p.id), locations:{
        magic_workshop:{eventVp:0},recon:{reconVp:2,eventVp:0},
        miyama_town:{competitionVp:2,eventVp:1},shinto:{competitionVp:3,eventVp:2},
      } },
      contentPack:{id:'test',version:1,definitionHash:'test'},
    },
  };
}
const decide = (i: AiDecisionInput) => new HeuristicPolicy().decide(i);
describe('public round goals', () => {
  it('changes the tradeoff from mana to staying at the inclusive cutoff with the same hand', () => {
    const i = fixture(4,12,[22,19,16,14,9,4],[workshop,recon]);
    expect(decide(i).command).toEqual(workshop);
    i.view.round = i.matchView.round = 8;
    expect(decide(i)).toMatchObject({command:recon, reasonCode:'route.survival'});
  });

  it('does not treat exposed battle rewards as guaranteed and contests when Recon is not enough', () => {
    const i = fixture(8,12,[22,19,16,15,9,4],[workshop,recon,shinto]);
    Object.assign(i.view.players[5]!,{locationId:'shinto',totalPower:3});
    expect(decide(i).command).toEqual(shinto);
    i.view.players[5]!.totalPower = 14;
    expect(decide(i).command).toEqual(recon);
  });

  it('chooses a unique Miyama tie-break over a same-VP Recon line and never invents a destination', () => {
    const i = fixture(11,18,[20],[recon,miyama]);
    i.matchView.publicRouteFacts!.locations.miyama_town!.eventVp = 2;
    expect(decide(i)).toMatchObject({command:miyama,reasonCode:'route.grail'});
    i.view.legalActions = [recon];
    expect(decide(i).command).toEqual(recon);
  });

  it('ignores eliminated high scorers and does not promise a Grail when both tied leaders win Miyama', () => {
    const i = fixture(11,18,[20,20,99],[miyama]);
    i.matchView.publicRouteFacts!.activePlayerIds = ['p1','p2','p3'];
    i.matchView.publicRouteFacts!.locations.miyama_town!.eventVp=2;
    expect(decide(i).score).toBeGreaterThan(600);

    Object.assign(i.view.players[1]!,{vp:18,locationId:'miyama_town',totalPower:6});
    i.view.players[2]!.vp=0;
    expect(decide(i).score).toBeLessThan(100);
  });

  it('does not mix forecast scoring with fallback scoring when an expansion route is offered', () => {
    const i = fixture(11,18,[20],[recon,miyama,{type:'deploy_player',locationId:'moon_holy_grail'}]);
    expect(decide(i).reasonCode).toBe('deploy.position');
  });

  it('replans after a legal move changes or a public event is revealed', () => {
    const i = fixture(8,12,[22,19,16,15,9,4],[]);
    i.view.phase=i.matchView.phase='action';
    i.view.players[0]!.locationId='recon';
    i.view.legalActions=[{type:'skip_normal_move'},{type:'normal_move',locationId:'shinto',manaCost:1}];
    const field=i.matchView.publicRouteFacts!.locations.shinto!;
    field.eventVp=0;
    expect(decide(i).command.type).toBe('skip_normal_move');
    field.eventVp=3;
    expect(decide(i).command).toMatchObject({type:'normal_move',locationId:'shinto'});
  });
});

it('publishes known event VP by field without leaking face-down reward, and refreshes upon reveal', () => {
  const session = createPostOpeningSession({seed:20260904,humanPlayerIds:humans});
  const state = session.state;
  state.round.activePhase='advance';
  state.round.prioritySeat=1;
  for (const p of state.players) delete p.locationId;
  const eventCardId=state.eventDeck![0]!;
  state.eventPlacements=[{locationId:'shinto',eventCardId,victoryPoints:3,visibility:{scope:'hidden_until_trigger'}}];
  const first=session.getClientProjection('p1').publicRouteFacts;
  expect(first?.locations.shinto).toMatchObject({eventVp:0,eventVpIncomplete:true});
  state.eventPlacements[0]!.victoryPoints=9;
  state.eventPlacements[0]!.locationId='miyama_town';
  expect(session.getClientProjection('p1').publicRouteFacts).toEqual(first);
  state.eventPlacements[0]!.locationId='shinto';
  state.eventPlacements[0]!.visibility={scope:'public'};
  expect(session.getClientProjection('p1').publicRouteFacts?.locations.shinto).toEqual({eventVp:9,competitionVp:3});
});


it('deploys to pursue an affordable follow-through, but not if the actual optional-action budget closes it',()=>{
  const i=fixture(4,10,[9,8],[recon,shinto]);
  const me=i.view.players[0]!;
  me.commandSpells=3;
  Object.assign(i.view.players[1]!,{locationId:'shinto',totalPower:7});
  i.matchView.publicRouteFacts!.locations.shinto!.eventVp=6;
  i.view.cards.push({instanceId:'seal',definitionId:'master.test.command-spell',ownerPlayerId:me.id,zone:'skill'});
  const reachable={...i,optionalActionsRemaining:1};
  expect(decide(reachable).command).toEqual(shinto);
  expect(decide({...i,optionalActionsRemaining:0}).command).toEqual(recon);
  me.commandSpells=1; // early reserve keeps the final seal
  expect(decide(reachable).command).toEqual(recon);
});

it('switches to recon for visible counterplay headroom, but does not read a hidden card',()=>{
  const i=fixture(4,8,[10,3],[recon,shinto]);
  i.matchView.publicRouteFacts!.locations.shinto!.eventVp=2;
  i.matchView.publicRouteFacts!.locations.recon!.reconVp=4;
  const rival=i.view.players[1]!;
  Object.assign(rival,{locationId:'shinto',handCount:1,mana:0,commandSpells:0});
  expect(decide(i).command).toEqual(shinto);
  i.view.cards.push({instanceId:'opaque-slot',ownerPlayerId:rival.id,zone:'attack_area',faceDown:true,currentPower:99});
  expect(decide(i).command).toEqual(shinto);
  rival.commandSpells=3;
  expect(decide(i).command).toEqual(recon);
  // Once their regular action is published, don't add an invented future ordinary seal.
  rival.totalPower=5;
  expect(decide(i).command).toEqual(shinto);
});

it('does not pay for an expensive card just because it has the highest ceiling when cheap cards already win',()=>{
  const i=fixture(4,9,[10,11],[shinto]);
  i.view.players[0]!.mana=8;
  Object.assign(i.view.players[1]!,{locationId:'shinto',totalPower:4});
  const before=decide(i);
  i.view.cards.push({instanceId:'costly',ownerPlayerId:'p1',zone:'hand',currentPower:9,currentManaCost:7});
  expect(decide(i)).toEqual(before);
});

it('keeps the safe recon route when an unfinished seat has already shown enough power',()=>{
  const i=fixture(8,12,[22,19,16,14,9,4],[recon,shinto]);
  const rival=i.view.players[5]!;
  Object.assign(rival,{locationId:'shinto',mana:0,handCount:1,commandSpells:0});
  expect(decide(i).command).toEqual(shinto);
  i.view.cards.push({instanceId:'remaining-attack',ownerPlayerId:rival.id,zone:'attack_area',
    publiclyVisible:true,faceDown:false,currentPower:5});
  i.view.cards.push({instanceId:'kept-attack',ownerPlayerId:rival.id,zone:'attack_area',
    publiclyVisible:true,faceDown:false,currentPower:5});
  expect(decide(i).command).toEqual(recon);
  i.view.cards.push({instanceId:'opaque',ownerPlayerId:rival.id,zone:'attack_area',faceDown:true,currentPower:99});
  expect(decide(i).command).toEqual(recon);
});

import { decisionContext } from '../../src/ai/context';
import { projectedHandLines } from '../../src/ai/evaluators/round-route';

it('replans the affordable frontier including eligible skill attacks and the option of saving mana',()=>{
  const i=fixture(4,2,[3],[shinto]);
  i.view.cards.push({...i.view.cards[0]!,instanceId:'s',zone:'skill',currentPower:5,currentManaCost:1});
  i.view.playDiagnostics=i.view.cards.map(c=>({cardInstanceId:c.instanceId,faceDown:false,playKind:'attack',destinationZone:'attack_area'}));
  const lines=(used:number,budget=1)=>{
    i.view.playSummary={cardsPlayedThisRound:used,attacksDeclaredThisRound:used,attackAreaOccupancy:used,attackAllowance:3};
    return projectedHandLines(decisionContext(i),budget,'shinto');
  };
  expect(lines(0)).toEqual([{mana:0,power:6},{mana:1,power:11}]);
  expect(lines(2)).toEqual([{mana:0,power:4},{mana:1,power:5}]);
  expect(lines(2,0)).toEqual([{mana:0,power:4}]);
  expect(lines(3)).toEqual([{mana:0,power:0}]);
  i.view.playDiagnostics[2]!.reasonCode='skill_zone_mana_at_least';
  expect(lines(0)).toEqual([{mana:0,power:6}]);
});

it('forecasts an ordinary attack from the actual advance projection despite current timing',()=>{
  const game=createPostOpeningSession({seed:20260904,humanPlayerIds:humans});
  game.state.round.activePhase='advance';
  game.state.round.prioritySeat=1;
  game.state.cards.push({instanceId:'route-basic',definitionId:'basic.strength.5',zone:'hand',
    ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
  const matchView=game.getClientProjection('p1');
  const view=matchView.view;
  expect(view.playDiagnostics).toContainEqual(expect.objectContaining({cardInstanceId:'route-basic',faceDown:false,reasonCode:'illegal_timing'}));
  const ctx=decisionContext({...fixture(1,0,[0],[shinto]),matchView,view});
  expect(projectedHandLines(ctx,ctx.self.mana,'shinto').some(l=>l.power>0)).toBe(true);
});

function pressure(){
  const i=fixture(5,10,[12,8],[shinto,miyama,recon]);
  i.config={difficulty:'advanced',archetype:'balanced'};
  i.humanOpponentIds=['p2'];
  i.view.players[0]!.mana=8;
  Object.assign(i.view.players[1]!,{locationId:'shinto',totalPower:2});
  return i;
}
it('avoids becoming the third player for public Presence Concealment',()=>{
  const i=pressure();
  i.view.players[2]!.locationId='shinto';
  i.view.cards.push({instanceId:'assassin',ownerPlayerId:'p2',zone:'attack_area',publiclyVisible:true,definitionId:'servant.hassan.skill.sc-hassan-1'});
  const score=()=>new HeuristicPolicy().inspect(i).candidates.find(c=>c.command.type==='deploy_player' && c.command.locationId==='shinto')!.score!;
  const known=score();
  i.view.cards[2]!.faceDown=true;
  expect(score()).toBeGreaterThan(known+10);
});
it('covers the empty battlefield against a revealed caster and leaves recon to a weaker seat',()=>{
  const i=pressure();
  Object.assign(i.view.players[1]!,{servantPackage:{class:'Caster'},locationId:'magic_workshop'});
  Object.assign(i.view.players[2]!,{locationId:'shinto',totalPower:10});
  expect(decide(i).command).toEqual(miyama);
  i.view.cards=[];
  expect(decide(i).command).toEqual(recon);
});
it('stops feeding a stronger human when leaving is legal, stays with no exit',()=>{
  const i=pressure();
  i.view.phase='action';
  i.view.players[0]!.locationId='shinto';
  i.view.players[1]!.totalPower=20;
  const stay={type:'skip_normal_move'} as const;
  const leave={type:'normal_move',locationId:'miyama_town',manaCost:1} as const;
  i.view.legalActions=[stay,leave];
  expect(decide(i).command).toEqual(leave);
  i.view.legalActions=[stay];
  expect(decide(i).command).toEqual(stay);
});
it('advanced route scoring denies an extra human qualification at the round-eight cutoff',()=>{
  const i=fixture(8,30,[27,22,15,14,10,3],[shinto,miyama]);
  i.config={difficulty:'advanced'};
  i.humanOpponentIds=['p5'];
  Object.assign(i.view.players[4]!,{locationId:'shinto',totalPower:4,mana:0,commandSpells:0});
  i.matchView.publicRouteFacts!.locations.miyama_town!.eventVp=16;
  expect(decide(i).command).toEqual(shinto);
  expect(decide({...i,humanOpponentIds:[]}).command).toEqual(miyama);
  // A tie at the cutoff qualifies. Taking Shinto can no longer knock p5 out.
  i.view.players[4]!.pseudoVp=1;
  expect(decide(i).command).toEqual(miyama);
  // With a smaller alternative reward, protecting the tied AI seat still matters.
  i.matchView.publicRouteFacts!.locations.miyama_town!.eventVp=11;
  expect(decide(i).command).toEqual(shinto);
});

it('advanced route scoring contests a solo leading non-Caster human in early rounds when competitive',()=>{
  const i=fixture(3,10,[12,8,7,6,18,5],[shinto,miyama]);
  i.config={difficulty:'advanced'};
  i.humanOpponentIds=['p5'];
  Object.assign(i.view.players[4]!,{locationId:'shinto',totalPower:4,mana:0,commandSpells:0});
  i.matchView.publicRouteFacts!.locations.miyama_town!.eventVp=5;
  i.matchView.publicRouteFacts!.locations.shinto!.eventVp=3;
  expect(decide(i).command).toEqual(shinto);
});

it('defeat/ambush Master/Servant profiles still contest a stronger leading human instead of fleeing',()=>{
  const i=fixture(3,10,[12,8,7,20,6,5],[shinto,miyama]);
  i.config={difficulty:'advanced'};
  i.humanOpponentIds=['p5'];
  i.view.players[0]!.mana=6;
  Object.assign(i.view.players[4]!,{locationId:'shinto',totalPower:8,mana:0,commandSpells:0});
  i.matchView.publicRouteFacts!.locations.miyama_town!.eventVp=1;
  i.matchView.publicRouteFacts!.locations.shinto!.eventVp=4;
  // Without defeat/ambush profile, AI avoids the stronger human and takes miyama_town
  expect(decide(i).command).toEqual(miyama);
  // With ownServant defeat profile, AI contests the leading human at shinto
  i.ownServant={id:'servant.hassan',class:'Assassin',tags:['defeat'],sources:{defeat:['sc-hassan.defeat']}};
  expect(decide(i).command).toEqual(shinto);
});
