
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';
import {resolveBattlefield} from '../packages/rules/src/core/combat-resolver';

it('runs original Medusa Riding and Mystic Eyes together through one native seven-seat action without enabling Bellerophon',()=>{
 const read=(p:string)=>JSON.parse(readFileSync('batch3-evidence/'+p,'utf8'));
 const archive=read('riding-servant.medusa.json');
 const eyes=read('medusa-original-eyes-probe.json').cards[0];
 const rider=archive.cards[0], np=archive.cards[2];
 const loaded=loadAuthoringJson({...archive,cards:[rider,eyes]});
 expect(loaded.report).toEqual([]);
 const session=createMatchSession({seed:20260914,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.kintoki','servant.tomoe'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=session.state,pack=s.abilityRuntime!.pack;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=18;p.locationId=p.id==='p1'||p.id==='p2'?'shinto':'miyama_town';}
 s.players[0]!.servantCardId=archive.id;
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 const add=(instanceId:string,definitionId:string,zone:'hand'|'skill')=>
   s.cards.push({instanceId,definitionId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone,visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 add('medusa-riding',rider.id,'skill');add('medusa-eyes',eyes.id,'skill');
 for(let i=0;i<3;i++) add('mount-'+i,'basic.preparation','hand');
 add('mount-too-strong','basic.luck','hand');
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});
 initializeActionTurns(s);
 const command=(c:Parameters<typeof session.dispatchPlayerAction>[1])=>{
   const r=session.dispatchPlayerAction('p1',c);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 };
 command({type:'skip_normal_move'});
 expect(loaded.cards[np.id]).toBeUndefined();
 for(const id of ['medusa-riding','medusa-eyes']) command({type:'stage_attack_card',cardInstanceId:id});
 command({type:'confirm_staged_attack'});
 expect(session.state.players[0]!.mana).toBe(11);
 expect(session.state.abilityRuntime!.revealedServants).toContain('p1');
 command({type:'activate_ability',cardInstanceId:'medusa-eyes',abilityId:eyes.abilities[0].id});
 expect(session.state.abilityRuntime!.pendingPreBattleDefeats??[]).toEqual([]);
 command({type:'activate_ability',cardInstanceId:'medusa-riding',abilityId:'sc-medusa-1.summon-mount'});
 const decision=session.getPlayerView('p1').pendingDecision!;
 expect(decision.candidates.sort()).toEqual(['mount-0','mount-1','mount-2']);
 expect(session.getPlayerView('p2').pendingDecision).toBeUndefined();
 command({type:'choose_target',decisionId:decision.id,selectedIds:['mount-0','mount-1','mount-2']});
 expect(session.state.players[0]!.mana).toBe(8);
 for(let i=0;i<3;i++) expect(session.state.cards.find(c=>c.instanceId==='mount-'+i)?.zone).toBe('attack_area');
 expect(session.state.cards.some(c=>c.ownerPlayerId==='p1'&&c.definitionId===np.id)).toBe(false);
 advanceAbilityPhase(session.state,'battle');
 const settled=resolveBattlefield(session.state,{battlefieldId:'shinto'}).nextState;
 expect(settled.battleResults.at(-1)?.excludedPlayerIds).toEqual(['p2']);
});
