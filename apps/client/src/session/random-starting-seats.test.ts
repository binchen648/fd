import { expect, it } from 'vitest';
import { LocalRoomRuntime } from './local-room-runtime';

it('uses actual randomized game seats on a real offline draft and never changes the host identity on restore',()=>{
  let runtime=LocalRoomRuntime.create({roomId:'random-local-seats',roomName:'Seat test',seed:4,hostClientId:'local-host',hostName:'Human',soloAiDifficulty:'standard'});
  expect(runtime.getProjection().viewer.playerId).toBe('p1');
  expect(runtime.getProjection().seats.find(s=>s.playerId==='p1')?.seat).toBe(1);
  runtime.dispatch({type:'client:start_draft',masterChoiceCount:3,servantChoiceCount:4});
  const first=runtime.getProjection().draft!.myDraft!;
  const chosenMaster=first.masterChoices[0]!;
  runtime.dispatch({type:'client:draft_pick_master',masterId:chosenMaster});
  const chosenServant=runtime.getProjection().draft!.myDraft!.servantChoices[0]!;
  runtime=LocalRoomRuntime.restore(JSON.parse(JSON.stringify(runtime.exportSnapshot())));
  runtime.dispatch({type:'client:draft_pick_servant',servantId:chosenServant});
  const p=runtime.getProjection();
  expect(p.status).toBe('running');
  expect(p.viewer.playerId).toBe('p1');
  expect(p.seats.filter(s=>s.controller==='ai')).toHaveLength(6);
  expect(p.match!.view.players.find(player=>player.id==='p1')).toMatchObject({seat:6,masterCardId:chosenMaster});
  expect(p.match!.view.cards.some(c=>c.ownerPlayerId==='p1'&&c.definitionId?.startsWith(chosenServant+'.'))).toBe(true);
  const map=Object.fromEntries(p.match!.view.players.map(player=>[player.id,player.seat]));
  expect(Object.fromEntries(p.seats.map(s=>[s.playerId,s.seat]))).toEqual(map);
  runtime=LocalRoomRuntime.restore(JSON.parse(JSON.stringify(runtime.exportSnapshot())));
  expect(Object.fromEntries(runtime.getProjection().match!.view.players.map(player=>[player.id,player.seat]))).toEqual(map);
  expect(runtime.getProjection().viewer.playerId).toBe('p1');
});
