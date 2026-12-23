import {expect,it} from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession,listPlayableStartingMasterIds,listPlayableStartingServantIds,restoreMatchSession } from '../../src/match-session';
import { finishOpening,referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { ALIEN_CLIMAX_IDS,ALIEN_GOD_MASTER } from '../../src/ability/olga-olive-branch';
import { startingAlienExpansionDecision, STARTING_ALIEN_APOSTLES } from '../../src/ability/starting-alien-god';
import { climaxSituations, nonClimaxSituations } from '../../src/core/match-situations';
import {advanceAbilityPhase,processAbilityEvent} from '../../src/ability/interpreter';

it('allows a direct-start owner to finish a restored expansion without a second grant',()=>{
  expect(pack.rules.characters[ALIEN_GOD_MASTER].publicInformation.initialRoster).toBe('starting');
  const session=new MatchSession({seed:17,preserveRosterOrder:true,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:[ALIEN_GOD_MASTER,'master.olga-marie','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],startingServantIds:referenceSevenServants});
  finishOpening(session);
  const s=session.state;expect(s.cards.filter(c=>STARTING_ALIEN_APOSTLES.includes(c.definitionId)&&c.zone==='skill')).toHaveLength(3);
  const restoredOpening=restoreMatchSession(session.serializeSession());
  expect(restoredOpening.state.startingAlienGod).toEqual(s.startingAlienGod);
  s.round={...s.round,roundNumber:6,activePhase:'battle'};s.currentSituationCardId=nonClimaxSituations[0]!.id;s.situationDeck=climaxSituations.map(x=>x.id);
  const phase='battle-phase:6',battleId=phase+':battle:miyama_town:1',resultId=battleId+':result';
  processAbilityEvent(s,{id:resultId,type:'after_battle_result_determined',battlePhaseResolutionId:phase,battleId,resultId,battlefieldId:'miyama_town',battleParticipantIds:['p1','p2'],battleResult:{winners:['p1'],loserIds:['p2']}});
  s.abilityRuntime!.pendingDecision=startingAlienExpansionDecision(s)!;
  const id=s.abilityRuntime!.pendingDecision.id;
  const resumed=restoreMatchSession(session.serializeSession());
  expect(resumed.state.abilityRuntime!.pendingDecision?.id).toBe(id);
  expect(resumed.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining({type:'choose_target',decisionId:id,candidates:[...ALIEN_CLIMAX_IDS]}));
  expect(resumed.getPlayerView('p2').legalActions.some(a=>a.type==='choose_target'&&a.decisionId===id)).toBe(false);
  expect(JSON.stringify(resumed.getClientProjection('spectator:starting-alien')).includes(id)).toBe(false);
  const command={type:'choose_target' as const,decisionId:id,selectedIds:[ALIEN_CLIMAX_IDS[2]]};
  expect(resumed.dispatchPlayerAction('p2',command).ok).toBe(false);
  expect(resumed.state.startingAlienGod?.expandedBattleIds).toEqual([]);
  const result=resumed.dispatchPlayerAction('p1',command);
  expect(result.ok,result.rejection?.message).toBe(true);
  expect(resumed.state.situationDeck?.at(-1)).toBe(ALIEN_CLIMAX_IDS[2]);
  const after=restoreMatchSession(resumed.serializeSession());
  expect(after.state.startingAlienGod?.expandedBattleIds).toEqual([resultId]);
  expect(after.dispatchPlayerAction('p1',command).ok).toBe(false);
});

it('does not grant start-only apostles or an opening origin when ordinary Olga transforms and restores',()=>{
  const session=new MatchSession({seed:17,preserveRosterOrder:true,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.olga-marie','master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:['servant.shakespeare',...referenceSevenServants.slice(1)]});
  finishOpening(session);
  const s=session.state;advanceAbilityPhase(s,'action',8);
  const p=s.players[0]!;p.locationId='miyama_town';s.round.prioritySeat=p.seat;
  const shakespeare=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  expect(session.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:shakespeare.instanceId,abilityId:'sc-shakespeare-2.role-reversal'}).ok).toBe(true);
  s.situationDeck=climaxSituations.map(c=>c.id);s.round.activePhase='round_end';
  expect(session.stepAiOnce()).toEqual({acted:true,actionType:'settle_round'});
  const after=restoreMatchSession(session.serializeSession());
  for(const candidate of [s,after.state]){
    expect(candidate.players[0]!.masterCardId).toBe(ALIEN_GOD_MASTER);
    expect(candidate.startingAlienGod).toBeUndefined();
    expect(candidate.cards.some(c=>STARTING_ALIEN_APOSTLES.includes(c.definitionId))).toBe(false);
  }
});

it('keeps current-pack seed pairings deterministic and restores the actual assigned roster',()=>{
  const masters=listPlayableStartingMasterIds();
  const servants=listPlayableStartingServantIds();
  const seed=20260904;
  const pairings=(session:MatchSession)=>session.state.players.map(p=>[p.seat,p.masterCardId,p.servantCardId] as const);
  const first=new MatchSession({seed});
  const replay=new MatchSession({seed});
  expect(masters).toContain(ALIEN_GOD_MASTER);
  expect(first.state.startingAlienGod).toBeUndefined();
  expect(replay.state.startingAlienGod).toBeUndefined();
  expect(first.state.abilityRuntime!.pack).toMatchObject({contentIdentity:pack.rules.contentIdentity});
  expect(replay.state.abilityRuntime!.pack).toMatchObject({contentIdentity:pack.rules.contentIdentity});
  expect(pairings(first)).toEqual(pairings(replay));
  expect(pairings(first)).toHaveLength(7);
  expect(new Set(pairings(first).map(([,master])=>master)).size).toBe(7);
  expect(new Set(pairings(first).map(([, ,servant])=>servant)).size).toBe(7);
  for(const [,master,servant] of pairings(first)){
    expect(masters).toContain(master);
    expect(servants).toContain(servant);
  }
  const assigned=first.state.players.slice().reverse();
  const explicit=new MatchSession({
    seed,preserveRosterOrder:true,
    startingMasterIds:assigned.map(p=>p.masterCardId),
    startingServantIds:assigned.map(p=>p.servantCardId),
  });
  expect(pairings(explicit)).not.toEqual(pairings(first));
  const restored=restoreMatchSession(JSON.parse(JSON.stringify(explicit.serializeSession())));
  expect(pairings(restored)).toEqual(pairings(explicit));
  expect(restored.logs.find(log=>log.type==='session_start')?.payload?.pairings)
    .toEqual(explicit.logs.find(log=>log.type==='session_start')?.payload?.pairings);
});
