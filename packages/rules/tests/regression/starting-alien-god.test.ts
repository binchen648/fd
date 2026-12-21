import { describe, expect, it } from 'vitest';
import { MatchSession } from '../../src/match-session';
import { ALIEN_GOD_MASTER, ALIEN_CLIMAX_IDS, alienClimaxAtRound } from '../../src/ability/olga-olive-branch';
import { additionalStartingAlienElimination } from '../../src/ability/starting-alien-god';

describe('direct-start U-Olga identity (not Olive Branch replacement)',()=>{
  it('only a registered opening seat without an expansion is subject to the R8 elimination',()=>{
    const s=new MatchSession({seed:17}).state;
    const p=s.players[0]!;
    p.masterCardId=ALIEN_GOD_MASTER;
    s.round.activePhase='round_end';s.round.roundNumber=8;
    expect(additionalStartingAlienElimination(s)).toEqual([]);
    s.startingAlienGod={playerId:p.id,expandedBattleIds:[]};
    expect(additionalStartingAlienElimination(s)).toEqual([p.id]);
    s.round.roundNumber=7; expect(additionalStartingAlienElimination(s)).toEqual([]);
    s.round.roundNumber=8;s.startingAlienGod.expandedBattleIds.push('battle:1');
    expect(additionalStartingAlienElimination(s)).toEqual([]);
  });
  it('reads the actual replacement at its corresponding climax slot without requiring all three replacements',()=>{
    const s=new MatchSession({seed:17}).state;
    const r=new Map(ALIEN_CLIMAX_IDS.map((id,i)=>[id,{id,isClimax:true,minimumRemainingPlayers:4-i}]));
    s.startingAlienGod={playerId:s.players[0]!.id,expandedBattleIds:['battle:1']};
    s.situationDeck=['original9',ALIEN_CLIMAX_IDS[1],'original11'];
    expect(alienClimaxAtRound(s,9,r)).toBeUndefined();
    expect(alienClimaxAtRound(s,10,r)).toBe(ALIEN_CLIMAX_IDS[1]);
    expect(alienClimaxAtRound(s,11,r)).toBeUndefined();
  });
});
import { commitStartingAlienExpansion, startingAlienExpansionDecision } from '../../src/ability/starting-alien-god';
import {climaxSituations, nonClimaxSituations} from '../../src/core/match-situations';
import { dispatchAbilityCommand } from '../../src/ability/interpreter';
it('uses formal co-winners, ignores lone or unresolved wins, permits out-of-order slots and consumes each winning battle once',()=>{
  const s=new MatchSession({seed:17}).state,p=s.players[0]!,other=s.players[1]!,r=s.abilityRuntime!;
  p.masterCardId=ALIEN_GOD_MASTER;s.startingAlienGod={playerId:p.id,expandedBattleIds:[]};
  s.round.roundNumber=6;s.round.activePhase='battle';s.currentSituationCardId=nonClimaxSituations[0]!.id;
  s.situationDeck=climaxSituations.map(x=>x.id);
  function add(place:string,participants:string[],winners:string[]){
    const phase='battle-phase:6', battleId=phase+':battle:'+place+':1', resultId=battleId+':result';
    (r.trustedBattleResultSnapshots??={})[resultId]={battlePhaseResolutionId:phase,battleId,resultId,battlefieldId:place,battleParticipantIds:participants,winners,loserIds:[]};
  }
  add('miyama_town',[p.id],[p.id]);
  expect(startingAlienExpansionDecision(s)).toBeUndefined();
  add('miyama_town',[p.id,other.id],[other.id,p.id]);
  add('shinto',[p.id,other.id],[p.id]);
  let d=startingAlienExpansionDecision(s)!;expect(d.candidates).toEqual(ALIEN_CLIMAX_IDS);
  r.pendingDecision=d;
  expect(dispatchAbilityCommand(s,other.id,{type:'choose_target',decisionId:d.id,selectedIds:[ALIEN_CLIMAX_IDS[2]]}).ok).toBe(false);
  expect(dispatchAbilityCommand(s,p.id,{type:'choose_target',decisionId:d.id,selectedIds:[ALIEN_CLIMAX_IDS[2]]}).ok).toBe(true);
  expect(s.situationDeck).toEqual([climaxSituations[0]!.id,climaxSituations[1]!.id,ALIEN_CLIMAX_IDS[2]]);
  expect(commitStartingAlienExpansion(s,d,[ALIEN_CLIMAX_IDS[0]])).toBe(false);
  d=startingAlienExpansionDecision(s)!;expect(d.candidates).toEqual(ALIEN_CLIMAX_IDS.slice(0,2));
  s.abilityRuntime!.pendingDecision=d;
  expect(commitStartingAlienExpansion(s,d,[ALIEN_CLIMAX_IDS[2]])).toBe(false);
  expect(commitStartingAlienExpansion(s,d,[ALIEN_CLIMAX_IDS[0]])).toBe(true);
  expect(startingAlienExpansionDecision(s)).toBeUndefined();
});
