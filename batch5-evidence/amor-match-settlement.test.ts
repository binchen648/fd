import {it,expect} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {MatchSession} from '../packages/rules/src/match-session';
import {restoreTrustedAuthoringFixtureSession} from '../packages/rules/tests/trusted-authoring-fixture';
import {arrowScene} from './amor-arrow-scene';
import {getTotalPowerBreakdowns} from '../packages/rules/src/core/combat-resolver';
it('real battle ability sets only current same-battlefield holders of at least three unspent seals to zero',()=>{
 const {s}=arrowScene(true),r=s.abilityRuntime!;
 delete r.pendingDecision;
 s.round.activePhase='battle';s.players[1]!.locationId='shinto';s.players[2]!.locationId='recon';
 s.cards.push({instanceId:'s3',definitionId:'servant.amor.skill.sc-amor-3',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});
 r.cardState.s3={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const b=r.rulerSealBindings[0]!;
 for(const id of ['p2','p3','p4'])for(let i=0;i<(id==='p4'?2:3);i++)
   r.rulerSealBindings.push({...b,id:id+'-'+i,boundPlayerId:id,spent:id==='p2'&&i===2});
 const session=new MatchSession({humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3','p4']});session.state=s;
 const res=session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'s3',abilityId:'sc-amor-3.total-surrender'});
 expect(res.ok,JSON.stringify(res)).toBe(true);
 const total=(id:string)=>getTotalPowerBreakdowns(session.state,{playerId:id,totalPower:7}).reduce((n,m)=>n+m.value,7);
 expect(['p1','p2','p3','p4'].map(total)).toEqual([7,0,7,7]);
});
it('signed MatchSession restore preserves one spend and private free play after the forced move',()=>{
 const {s,choose}=arrowScene(true);expect(choose('move','free_play_reward').ok).toBe(true);
 expect(choose('p2').ok).toBe(true);
 const session=new MatchSession({humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3','p4']});
 session.state=s;rules.initializeActionTurns(s);
 const restored=restoreTrustedAuthoringFixtureSession(session.serializeSession());
 const before=restored.state.abilityRuntime!,d=before.pendingDecision!;
 expect(d.controllerId).toBe('p2');expect(d.interaction?.kind).toBe('ruler_seal_free_play_v1');
 const cmd={type:'choose_target' as const,decisionId:d.id,selectedIds:[]};
 expect(restored.dispatchPlayerAction('p2',cmd).ok).toBe(true);
 expect(restored.dispatchPlayerAction('p2',cmd).ok).toBe(false);
 expect(restored.state.abilityRuntime!.rulerSealBindings.filter(b=>b.spent)).toHaveLength(1);
});
