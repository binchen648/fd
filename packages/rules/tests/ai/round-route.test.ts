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
