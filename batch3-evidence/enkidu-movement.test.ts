import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';
it('plays Enkidu Battle Continuation and moves through the existing typed destination path',()=>{
 const archive=JSON.parse(readFileSync('batch3-evidence/enkidu-source-bound.json','utf8'));
 const id='servant.enkidu.skill.sc-enkidu-3', skill=archive.cards.find((c:{id:string})=>c.id===id);
 const loaded=loadAuthoringJson({...archive,cards:[skill]});
 expect(loaded.report).toEqual([]);
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,pack=s.abilityRuntime!.pack;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=20;p.locationId=p.id==='p1'?'shinto':'miyama_town';}
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 for(const [instanceId,definitionId,zone] of [['source',id,'skill'],['paired','basic.strength.3','hand']] as const)
  s.cards.push({instanceId,definitionId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone,visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});
 initializeActionTurns(s);
 const send=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>{const result=m.dispatchPlayerAction('p1',c);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);};
 send({type:'skip_normal_move'});
 send({type:'stage_attack_card',cardInstanceId:'source'});
 send({type:'stage_attack_card',cardInstanceId:'paired'});
 send({type:'confirm_staged_attack'});
 send({type:'activate_ability',cardInstanceId:'source',abilityId:'sc-enkidu-3.battle-continuation'});
 const w=m.getPlayerView('p1').pendingDecision!;
 expect(w.candidates).not.toContain('workshop');
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 const bad=m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:w.id,selectedIds:['workshop']});
 expect(bad.ok).toBe(false);
 const site=w.candidates.find(x=>x!=='shinto');
 expect(site).toBeDefined();
 const mana=m.state.players.find(p=>p.id==='p1')!.mana;
 send({type:'choose_target',decisionId:w.id,selectedIds:[site!]});
 expect(m.state.players.find(p=>p.id==='p1')!.locationId).toBe(site);
 expect(m.state.players.find(p=>p.id==='p1')!.mana).toBe(mana);
});
