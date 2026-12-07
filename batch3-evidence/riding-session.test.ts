import { readFileSync } from 'node:fs';
import { expect,it } from 'vitest';
import { createMatchSession } from '../packages/rules/src/match-session';
import { loadAuthoringJson } from '../packages/rules/src/ability/loader';
import { initializeAbilityRuntime,initializeActionTurns } from '../packages/rules/src/ability/interpreter';

it.each([['boudica',1],['boudica',3],['iskandar',1],['medusa',1]] as const)('executes %s riding for %i selected cards without exposing or accepting other hand cards', (slug,count)=>{
 const raw=JSON.parse(readFileSync('batch3-evidence/riding-servant.'+slug+'.json','utf8'));
 const riding=raw.cards.find((c:any)=>c.abilities.some((a:any)=>a.id.endsWith('summon-mount')));
 const abilityId=riding.abilities.find((a:any)=>a.id.endsWith('summon-mount')).id;
 const loaded=loadAuthoringJson({...raw,cards:[riding]});
 expect(loaded.report).toEqual([]);
 const session=createMatchSession({seed:20260914,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.kintoki','servant.tomoe'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=session.state,pack=s.abilityRuntime!.pack;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=18;p.locationId=p.id==='p1'?'shinto':'miyama_town';}
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 const add=(instanceId:string,definitionId:string,zone:'hand'|'skill'|'deck',ownerPlayerId='p1')=>s.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,visibility:{scope:'owner_only',ownerPlayerId}});
 add('source',riding.id,'skill');add('batch','basic.strength.3','hand');
 const ids=Array.from({length:count},(_,index)=>'legal-'+index);
 for(const id of ids)add(id,'basic.preparation','hand');
 add('overflow','basic.preparation','hand');
 add('over-power','basic.luck','hand');add('other','basic.preparation','hand','p2');
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});
 initializeActionTurns(s);
 const command=(c:Parameters<typeof session.dispatchPlayerAction>[1])=>{const r=session.dispatchPlayerAction('p1',c);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
 command({type:'skip_normal_move'});
 command({type:'stage_attack_card',cardInstanceId:'source'});
 command({type:'stage_attack_card',cardInstanceId:'batch'});
 command({type:'confirm_staged_attack'});
 command({type:'activate_ability',cardInstanceId:'source',abilityId});
 const decision=session.getPlayerView('p1').pendingDecision!;
 expect(decision.candidates).toEqual(expect.arrayContaining([...ids,'overflow']));
 expect(decision.candidates).not.toContain('over-power');
 expect(decision.candidates).not.toContain('other');
 expect(session.getPlayerView('p2').pendingDecision).toBeUndefined();
 const wrong=session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:decision.id,selectedIds:['other']});
 expect(wrong.ok).toBe(false);
 expect(session.getPlayerView('p1').pendingDecision?.id).toBe(decision.id);
 const mana=s.players.find(p=>p.id==='p1')!.mana;
 if(count===3){
  expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:decision.id,selectedIds:[...ids,'overflow']}).ok).toBe(false);
  expect(s.players.find(p=>p.id==='p1')!.mana).toBe(mana);
  expect(session.getPlayerView('p1').pendingDecision?.id).toBe(decision.id);
 }
 command({type:'choose_target',decisionId:decision.id,selectedIds:ids});
 for(const id of ids)expect(session.state.cards.find(c=>c.instanceId===id)?.zone).toBe('attack_area');
 expect(session.state.cards.find(c=>c.instanceId==='over-power')?.zone).toBe('hand');
 expect(session.state.cards.find(c=>c.instanceId==='other')?.zone).toBe('hand');
 expect(session.state.players.find(p=>p.id==='p1')?.mana).toBe(mana-count);
});
