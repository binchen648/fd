import { expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { finishOpening } from '../acceptance/seven-roster-test-helpers';
import { grantMana, previewDeploymentMana } from '../../src/core/rule-overrides';
import { SAKURA_CHALICE } from '../../src/ability/sakura-master';

it('uses the production gain gate for native workshop awards, active Chalice, and Serenity next-round suppression',()=>{
  const session=createMatchSession({seed:1216,preserveRosterOrder:true,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.kuzuki','master.ryuunosuke','master.sakura','master.dan','master.caren','master.bazett','master.fujino'],
    startingServantIds:['servant.hassanser','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
  finishOpening(session);
  let s=session.state;
  const activateSource=(owner:string,def:string)=>{
    const card=s.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===def)!;
    card.visibility={scope:'public'};
    s.abilityRuntime!.cardState[card.instanceId]={...s.abilityRuntime!.cardState[card.instanceId],active:true,faceDown:false,playedRound:1};
    return card;
  };
  activateSource('p3',SAKURA_CHALICE);
  for(const p of s.players){p.mana=1;p.locationId='magic_workshop';}
  for(const id of ['p1','p2','p3','p4']){
    const expected=id==='p4'?1:0;
    expect(previewDeploymentMana(s,id,1)).toBe(expected);
    expect(grantMana(s,id,1,{source:'deployment'}).actualAmount).toBe(expected);
    expect(grantMana(s,id,1,{source:'event'}).actualAmount).toBe(id==='p3'?0:1);
  }
  const np=activateSource('p1','servant.hassanser.skill.sc-hassanser-3');np.zone='attack_area';
  s.players[0]!.locationId='miyama_town';s.players[4]!.locationId='miyama_town';
  Object.assign(s.round,{roundNumber:1,activePhase:'battle',prioritySeat:1,startingSeat:1});
  const act=session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:np.instanceId,abilityId:np.definitionId+'.combat-next-round-workshop-forbid'});
  expect(act.ok,JSON.stringify(act.rejection)).toBe(true);
  s=session.state;
  expect(grantMana(s,'p4',1,{source:'event'}).actualAmount).toBe(1);
  s.round.roundNumber=2;
  for(const id of ['p2','p3','p4'])expect(grantMana(s,id,1,{source:'event'}).actualAmount).toBe(0);
  expect(previewDeploymentMana(s,'p4',1)).toBe(0);
  expect(grantMana(s,'p5',1,{source:'event'}).actualAmount).toBe(1);
  s.round.roundNumber=3;
  expect(grantMana(s,'p4',1,{source:'event'}).actualAmount).toBe(1);
},30000);
