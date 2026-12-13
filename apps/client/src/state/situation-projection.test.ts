import {describe,expect,it} from 'vitest';
import type {MatchRoomProjection} from '@fd/rules/match-room';
import {createPostOpeningSession,referenceSevenServants,humans,finishOpening} from '../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';
import {projectRemoteRoomFixture} from './remote-room-fixture';
import {projectSevenAuthoringSessionFixture} from './seven-authoring-smoke-fixture';
import {deriveArcaneTableViewModel} from './arcane-table-adapter';
describe('actual Session situation projection into local and remote tables',()=>{
 it.each([5,28,2,11])('uses identical source text, art and public effect descriptors (seed %s)',seed=>{
  const session=createPostOpeningSession({seed,startingServantIds:referenceSevenServants,humanPlayerIds:humans});
  if(seed===11){(session as any).startRound(11);finishOpening(session);}
  const dto=session.projectToClientState('p1');
  const envelope={viewer:{playerId:'p1'},seats:session.state.players.map(p=>({playerId:p.id,displayName:p.id,ready:true})),match:JSON.parse(JSON.stringify(dto))} as unknown as MatchRoomProjection;
  const local=projectSevenAuthoringSessionFixture(session,'p1');
  const remote=projectRemoteRoomFixture(envelope)!;
  expect(remote.situation).toEqual(local.situation);
  expect(remote.situation?.effects).toEqual(dto.currentSituation!.effects);
  const card=remote.cards.find(c=>c.instanceId===remote.situation?.cardId)!;
  expect(card).toMatchObject({definitionId:dto.currentSituation!.id,name:dto.currentSituation!.name,rulesSummaryZh:dto.currentSituation!.rulesText});
  expect(card.imageUrl).toContain('/assets/fd/situations/');
  expect(remote.publicCardIds).toContain(card.instanceId);
  expect(deriveArcaneTableViewModel({fixture:remote,usingNonPriorityView:false,dismissedAbilityPrompts:{},canAdjudicate:false}).situation?.effects).toEqual(dto.currentSituation!.effects);
  (session as any).discardRoundSituationAndEvents();
  envelope.match=session.projectToClientState('p1');
  expect(projectRemoteRoomFixture(envelope)!.situation).toBeUndefined();
  expect(projectSevenAuthoringSessionFixture(session,'p1').situation).toBeUndefined();
 });
});
