import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,initializeAbilityRuntime,initializeActionTurns,calculateCardPower} from '../packages/rules/src/ability/interpreter';

it.each(['enough','short','yellow-not-in-skill'] as const)('Red Rose alternative has an atomic paid close and grants Yellow Rose without a play (%s)',modeCase=>{
 const raw=JSON.parse(readFileSync(new URL('./diarmuid-rose-pair.partial.json',import.meta.url),'utf8'));
 const np=raw.cards[0];
 const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-diarmuid-zero-test-only',persistenceScope:'batch4:diarmuid-zero-test'};
 const session=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=session.state, canonical=s.abilityRuntime!.pack;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete mode.roundOpening; delete mode.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=8;p.locationId=['p1','p2'].includes(p.id)?'shinto':'miyama_town';}
 s.players[0]!.servantCardId=raw.id;
 const row=(instanceId:string,definitionId:string,ownerPlayerId:string,zone:'skill'|'hand'|'attack_area')=>
   ({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,
   visibility:zone==='attack_area'?{scope:'public' as const}:{scope:'owner_only' as const,ownerPlayerId}});
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 s.cards.push(row('np',np.id,'p1','skill'),row('own-special','basic.luck','p1','hand'),
  row('yellow',raw.cards[1].id,'p1','skill'),row('other-special','servant.edison.skill.sc-edison-3','p2','attack_area'),row('other-normal','card.carda1','p2','attack_area'),row('outside','servant.edison.skill.sc-edison-3','p3','attack_area'));
 const loaded=loadAuthoringJson(raw);
 expect(loaded.report).toEqual([]);
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...canonical,cards:{...canonical.cards,...loaded.cards},characters:{...canonical.characters,...loaded.characters}});
 for(const id of ['other-special','other-normal','outside']) s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:1};
 initializeActionTurns(s);
 const must=(action:Parameters<typeof session.dispatchPlayerAction>[1])=>{
  const r=session.dispatchPlayerAction('p1',action);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 };
 must({type:'skip_normal_move'});
 must({type:'stage_attack_card',cardInstanceId:'np'});
 must({type:'stage_attack_card',cardInstanceId:'own-special'});
 must({type:'confirm_staged_attack'});
 expect(s.players[0]!.mana).toBe(4);
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 expect(calculateCardPower(s,'np').value).toBe(4);
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;

 const move={type:'activate_ability',cardInstanceId:'np',abilityId:'sc-diarmuid-2.pay-close-add-yellow'} as const;
 s.players[0]!.mana=modeCase==='short'?5:6;
 if(modeCase==='yellow-not-in-skill')s.cards.find(c=>c.instanceId==='yellow')!.zone='discard';
 const paidBefore=s.players[0]!.mana;
 const result=session.dispatchPlayerAction('p1',move);
 expect(result.ok,JSON.stringify(result.rejection)).toBe(modeCase==='enough');
 const yellow=()=>s.cards.find(c=>c.instanceId==='yellow')!;
 const red=()=>s.cards.find(c=>c.instanceId==='np')!;
 if(modeCase==='enough'){
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(red().zone).toBe('skill');
  expect(yellow().zone).toBe('attack_area');
  expect(s.players[0]!.mana).toBe(0);
  expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId==='yellow')).toBe(false);
  expect(calculateCardPower(s,'yellow').value).toBe(9);
  const restored=restoreMatchSession(session.serializeSession(),cfg);
  expect(restored.state.cards.find(c=>c.instanceId==='yellow')?.zone).toBe('attack_area');
  expect(restored.dispatchPlayerAction('p1',move).ok).toBe(false);
 }else{
  expect(red().zone).toBe('attack_area');
  expect(yellow().zone).not.toBe('attack_area');
  expect(s.players[0]!.mana).toBe(paidBefore);
 }
});
