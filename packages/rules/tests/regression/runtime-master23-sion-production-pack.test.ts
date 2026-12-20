import {expect,it} from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import {createMatchSession,restoreMatchSession,type MatchSession} from '../../src/match-session';
it('naturally draws Sion from the default local pack, with no Black Barrel before Mash is admitted',()=>{
 expect(pack.masters).toHaveLength(31);
 expect(pack.servants).toHaveLength(102);
 expect(pack.masters.some(m=>m.id==='master.sion')).toBe(true);
 expect(pack.servants.some(x=>x.id==='servant.mash')).toBe(false);
 const auth={persistenceSecret:'sion-admission-fixture',persistenceScope:'sion-admission-fixture'};
 let s:MatchSession|undefined;
 for(let seed=1;seed<22;seed++){
  const g=createMatchSession({eventPoolId:'event-set.witch_on_the_holy_night',seed,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],...auth});
  if(g.state.players.some(p=>p.masterCardId==='master.sion')){s=g;break;}
 }
 if(!s) throw new Error('Sion absent from default selection');
 const p=s.state.players.find(p=>p.masterCardId==='master.sion')!;
 expect(s.state.players).toHaveLength(7);
 expect(s.state.cards.some(c=>c.definitionId==='master.sion.skill.s17')).toBe(false);
 for(let i=1;i<=3;i++){
  for(let n=0;n<50;n++){
   const r=s.state.abilityRuntime!;
   const d=r.pendingDecision;
   if(d?.controllerId===p.id && d.context.abilityId==='sion.s1.training')break;
   const w=r.responseWindows[0];
   if(!d&&!w)break;
   const result=d
    ? s.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)})
    : s.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
   expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  const d=s.getPlayerView(p.id).legalActions.find(a=>a.type==='choose_target');
  expect(d?.candidates.length,JSON.stringify({p,others:s.state.players.map(p=>p.masterCardId),phase:s.state.round,pending:s.state.abilityRuntime?.pendingDecision?.context,events:s.state.abilityRuntime?.events.slice(0,12),skills:s.state.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='skill').map(c=>c.definitionId)})).toBe(4-i);
  if(!d)throw new Error('No setup decision');
  const reply=s.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:d.decisionId,selectedIds:d.candidates.slice(0,d.min)});
  expect(reply.ok,JSON.stringify(reply.rejection)).toBe(true);
  s=restoreMatchSession(s.serializeSession(),auth);
 }
 expect(s.state.cards.filter(c=>c.ownerPlayerId===p.id&&s!.state.abilityRuntime?.cardState[c.instanceId]?.trainingCover)).toHaveLength(3);
});

