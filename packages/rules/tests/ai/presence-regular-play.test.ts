import { expect, it } from 'vitest';
import { createPostOpeningSession, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { createAiPublicMemory, HeuristicPolicy } from '../../src/ai';

it('stages the production Corday skill face up and the required hand card face down in a real seven-seat action turn', () => {
  const session = createPostOpeningSession({
    seed:20260904, humanPlayerIds:humans, startingServantIds:['servant.corday', ...referenceSevenServants.slice(1)],
  });
  const state = session.state;
  const source = state.cards.find(c => c.definitionId === 'servant.corday.skill.sc-corday-1')!;
  expect(source,state.players.map(p=>p.servantCardId).join(',')).toBeDefined();
  const actor = state.players.find(p=>p.id===source.controllerPlayerId)!;
  const [peer,leader] = state.players.filter(p=>p.id!==actor.id);
  state.round.activePhase = 'action';
  state.round.prioritySeat = actor.seat;
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  state.modeState = { ...state.modeState, cardPlayForbids:[], closedLocations:[],
    actionTurns: { version:1, round:state.round.roundNumber, byPlayer:{
      [actor.id]:{movement:'skipped',regularPlay:'pending'},
      [peer!.id]:{movement:'skipped',regularPlay:'complete'},
      [leader!.id]:{movement:'skipped',regularPlay:'complete'},
    } },
  };
  for (const p of state.players) p.locationId = [actor.id,peer!.id,leader!.id].includes(p.id) ? 'shinto' : 'magic_workshop';
  actor.mana = 8;
  const hand = state.cards.filter(c => c.ownerPlayerId === actor.id && c.zone === 'hand');
  expect(hand.length).toBeGreaterThan(0);
  for (const c of hand.slice(1)) c.zone = 'deck';
  hand[0]!.definitionId = 'basic.strength.5';

  const add = (instanceId: string, definitionId: string, ownerPlayerId: string) => {
    state.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,
      zone:'attack_area',visibility:{scope:'public'}});
    state.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber};
  };
  add('peer4','basic.strength.4',peer!.id);
  add('leader5a','basic.strength.5',leader!.id);
  add('leader5b','basic.strength.5',leader!.id);

  const next = () => {
    const matchView = session.getClientProjection(actor.id);
    return new HeuristicPolicy().decide({playerId:actor.id,seat:actor.seat,seed:1,view:matchView.view,matchView,
      config:{difficulty:'standard'},memory:createAiPublicMemory(matchView)}).command;
  };
  const execute = (command: ReturnType<typeof next>) => {
    if (command.type === 'pass_turn') throw new Error('Regular play cannot pass');
    const result = session.dispatchPlayerAction(actor.id,command);
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  const first = next();
  expect(first).toMatchObject({type:'stage_attack_card',cardInstanceId:source.instanceId});
  execute(first);
  const second = next();
  expect(second).toMatchObject({type:'stage_attack_card',cardInstanceId:hand[0]!.instanceId,faceDown:true});
  execute(second);
  const third = next();
  expect(third).toEqual({type:'confirm_staged_attack'});
  execute(third);
  const players = session.getPlayerView(actor.id).players;
  expect([actor,peer!,leader!].map(p => players.find(row=>row.id===p.id)?.totalPower)).toEqual([4,4,10]);
  expect(state.players.find(p=>p.id===actor.id)?.mana).toBe(5);
});
