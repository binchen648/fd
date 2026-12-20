import { expect, it } from 'vitest';
import { createPostOpeningSession, dispatch, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { restoreMatchSession } from '../../src/match-session';
import { fouSharedWinners } from '../../src/ability/fou-elimination-rescue';
import type { AutomaticFact } from '../../src/projection/automatic-settlement';

const auth={persistenceSecret:'p08-fou-rescue-test',persistenceScope:'p08-fou-rescue'};
const abilityId='fou.force-of-providence';

it.each(['swap','equal','self','decline'] as const)('Fou formal rescue records only real signed VP movements: %s', mode=>{
  const table=createPostOpeningSession({...auth,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.fou',...referenceSevenMasters.slice(1)],
    startingServantIds:['servant.shakespeare',...referenceSevenServants.slice(1)]});
  const state=table.state;
  const owner=state.players[0]!;
  const target=state.players[1]!;
  const observer=state.players[2]!;
  const shakespeare=state.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  owner.mana=12; owner.locationId='miyama_town';
  state.round.activePhase='action';state.round.prioritySeat=owner.seat;
  state.eventPlacements=[];state.currentSituationModifiers=[];
  state.modeState={...state.modeState,closedLocations:[],cardPlayForbids:[],
    actionTurns:{version:1,round:state.round.roundNumber,byPlayer:{[owner.id]:{movement:'skipped',regularPlay:'pending'}}}};
  dispatch(table,owner.id,{type:'activate_ability',cardInstanceId:shakespeare.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  const source=state.cards.find(c=>c.definitionId==='master.fou.skill.ascension'&&c.ownerPlayerId===owner.id)!;
  expect(source.generatedBy).toBe(shakespeare.instanceId);
  state.round.roundNumber=8;state.round.activePhase='round_end';
  state.players.forEach((p,i)=>p.vp=[mode==='equal'||mode==='self'?2:20,2,18,16,14,8,4][i]!);
  (table as unknown as {finalizeStandardRoundEnd():void}).finalizeStandardRoundEnd();
  const saved=restoreMatchSession(table.serializeSession(),auth);
  const choice=saved.getPlayerView(owner.id).pendingDecision!;
  const selected=mode==='self'?owner.id:target.id;
  expect(choice.candidates).toContain(selected);
  for(const viewer of [target.id,observer.id,'spectator'])
    expect(JSON.stringify(saved.projectToClientState(viewer))).not.toContain(choice.id);
  const command={type:'choose_target' as const,decisionId:choice.id,selectedIds:mode==='decline'?[]:[selected]};
  dispatch(saved,owner.id,command);
  const players=saved.state.players;
  const ownerAfter=players.find(p=>p.id===owner.id)!;
  const targetAfter=players.find(p=>p.id===target.id)!;
  expect(ownerAfter).toMatchObject({status:mode==='equal'?'eliminated':'active',vp:mode==='decline'?20:2});
  expect(targetAfter).toMatchObject({status:mode==='decline'||mode==='self'?'eliminated':'active',vp:mode==='swap'?20:2});
  expect(fouSharedWinners(saved.state,[owner.id])).toEqual(mode==='swap'||mode==='equal'?[owner.id,target.id]:[owner.id]);
  const replay=restoreMatchSession(saved.serializeSession(),auth);
  expect(replay.dispatchPlayerAction(owner.id,command).ok).toBe(false);
  const balanceMoves=mode==='swap'?[
    {playerId:owner.id,before:20,after:2,delta:-18},
    {playerId:target.id,before:2,after:20,delta:18},
  ]:[];
  const expected=balanceMoves.map(m=>expect.objectContaining({...m,resource:'victory_points',controllerId:owner.id,
    sourceCardId:source.instanceId,abilityId,details:expect.objectContaining({vpSemantic:'transfer'})}));
  for(const match of [saved,replay]){
    const receipts=match.state.abilityRuntime!.events.filter(e=>e.resource==='victory_points'&&e.sourceCardId===source.instanceId&&e.abilityId===abilityId);
    expect.soft(receipts).toHaveLength(expected.length);
    expect.soft(receipts).toEqual(expect.arrayContaining(expected));
    for(const viewer of [owner.id,target.id,'spectator']){
      const reports=match.projectToClientState(viewer).logs.flatMap(row=>
        Array.isArray(row.payload?.automaticFacts)?row.payload.automaticFacts as AutomaticFact[]:[])
        .filter(f=>f.stage==='elimination'&&f.source.id===source.instanceId&&f.source.abilityId===abilityId);
      expect.soft(reports).toHaveLength(expected.length);
      expect.soft(reports).toEqual(expect.arrayContaining(balanceMoves.map(({playerId,...movement})=>
        expect.objectContaining({playerId,audience:'public',change:{kind:'resource',resource:'vp',...movement}}))));
    }
  }
});
