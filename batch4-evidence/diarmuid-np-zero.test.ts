import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,initializeAbilityRuntime,initializeActionTurns,calculateCardPower} from '../packages/rules/src/ability/interpreter';

it('uses Red Rose original face and zeros only opposing active NP attacks in battle',()=>{
 const raw=JSON.parse(readFileSync(new URL('./diarmuid-np-zero.partial.json',import.meta.url),'utf8'));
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
  row('other-special','servant.edison.skill.sc-edison-3','p2','attack_area'),row('other-normal','card.carda1','p2','attack_area'),row('outside','servant.edison.skill.sc-edison-3','p3','attack_area'));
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
 expect(calculateCardPower(s,'other-special').value).toBeGreaterThan(0);
 must({type:'activate_ability',cardInstanceId:'np',abilityId:np.abilities[0].id});
 for(const state of [s,restoreMatchSession(session.serializeSession(),cfg).state]){
  expect(calculateCardPower(state,'other-special').value).toBe(0);
  expect(calculateCardPower(state,'other-normal').value).toBeGreaterThan(0);
  expect(calculateCardPower(state,'outside').value).toBeGreaterThan(0);
  expect(calculateCardPower(state,'own-special').value).toBeGreaterThan(0);
  expect(calculateCardPower(state,'np').value).toBe(4);
 }
});
