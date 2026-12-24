import { expect, it } from 'vitest';
import { createPostOpeningSession, dispatch, humans, referenceSevenMasters, referenceSevenServants, playPair } from '../acceptance/seven-roster-test-helpers';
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
import { advanceAbilityPhase, initializeActionTurns, cardManaCost, calculateCardPower } from '../../src/ability/interpreter';
import { controllerSpentCommandSealThisRound, fouReturnedSkill, fouTuningCount } from '../../src/ability/permanent-skill-tuning-capability';

it('Beast Mark offers only a real returned red skill, not its native Fou ability cards',()=>{
 const table=createPostOpeningSession({preserveRosterOrder:true,seed:20261223,humanPlayerIds:humans,
   startingMasterIds:['master.fou',...referenceSevenMasters.slice(1)],
   startingServantIds:['servant.drake','servant.shakespeare',...referenceSevenServants.slice(2)]});
 const s=table.state;
 Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});
 s.eventPlacements=[];s.currentSituationModifiers=[];
 Object.assign(s.modeState,{cardPlayForbids:[],closedLocations:[]});
 const owner=s.players[0]!;
 owner.mana=12;owner.locationId='miyama_town';
 initializeActionTurns(s);
 const source=s.cards.find(c=>c.controllerPlayerId===owner.id&&c.definitionId==='master.fou.skill.s1')!;
 const red=s.cards.find(c=>c.controllerPlayerId===owner.id&&c.definitionId==='servant.drake.skill.sc-drake-1')!;
 const seal=s.cards.find(c=>c.controllerPlayerId===owner.id&&c.definitionId==='master.fou.command-spell')!;
 dispatch(table,owner.id,{type:'skip_normal_move'});
 dispatch(table,owner.id,{type:'activate_ability',cardInstanceId:seal.instanceId,abilityId:'command-spell.power-victory'});
 expect(controllerSpentCommandSealThisRound(s,owner.id)).toBe(true);
 playPair(table,owner.id,red.instanceId);
 expect(s.cards.find(c=>c.instanceId===red.instanceId)?.zone).toBe('attack_area');
 // Invoke the existing production cleanup; no synthetic return receipts or fake skill zones.
 (table as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
 expect(fouReturnedSkill(s,red.instanceId,owner.id)).toBe(true);
 expect(fouReturnedSkill(s,source.instanceId,owner.id)).toBe(false);
 advanceAbilityPhase(s,'round_end',s.round.roundNumber);
 const decision=s.abilityRuntime!.pendingDecision!;
 expect(decision.context.abilityId).toBe('fou.mark-of-beast');
 expect(decision.candidates).toEqual([red.instanceId]);
 const before=structuredClone(s);
 expect(table.dispatchPlayerAction(owner.id,{type:'choose_target',decisionId:decision.id,selectedIds:[source.instanceId]}).ok).toBe(false);
 expect(s).toEqual(before);
 expect(cardManaCost(s,red.instanceId)).toBe(3);
 expect(calculateCardPower(s,red.instanceId,0).value).toBe(0);
 dispatch(table,owner.id,{type:'choose_target',decisionId:decision.id,selectedIds:[red.instanceId]});
 expect(cardManaCost(s,red.instanceId)).toBe(2);
 expect(calculateCardPower(s,red.instanceId,0).value).toBe(1);
 expect(fouTuningCount(s,red.instanceId)).toBe(1);
 expect(fouTuningCount(s,source.instanceId)).toBe(0);
});
