
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson, initializeAbilityRuntime, initializeActionTurns, cardManaCost, calculateCardPower,isDeferredAbilityRuntimeProvenanceValidForRestore} from '../packages/rules/src/index';
import {createMatchSession} from '../packages/rules/src/match-session';
const id='servant.arthur.skill.sc-arthur-1', abilityId='sc-arthur-1.excalibur';
const archive=JSON.parse(readFileSync('batch3-evidence/arthur-source-bound.json','utf8'));
function setup(){
 const originals=archive.cards.map((c:any)=>({...c,abilities:c.abilities.filter((a:any)=>a.id!=='sc-arthur-2.hidden-name')}));
 const loaded=loadAuthoringJson({...archive,cards:originals});
 expect(loaded.report).toEqual([]);
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,pack=s.abilityRuntime!.pack;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=30;p.locationId='shinto';}
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill','deck','discard'].includes(c.zone));
 for(const [instanceId,definitionId,zone,ownerPlayerId] of [
   ['sword',id,'skill','p1'],['other','card.cardb3','hand','p1'],['wind','servant.arthur.skill.sc-arthur-2','skill','p1'],
   ['resistance','servant.arthur.skill.sc-arthur-3','discard','p1'],['foreign','servant.arthur.skill.sc-arthur-2','skill','p2'],
 ] as const) s.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,visibility:{scope:'owner_only',ownerPlayerId}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});
 initializeActionTurns(s);
 const send=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>{const result=m.dispatchPlayerAction('p1',c);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);};
 send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:'sword'});send({type:'stage_attack_card',cardInstanceId:'other'});send({type:'confirm_staged_attack'});
 send({type:'activate_ability',cardInstanceId:'sword',abilityId});
 return {m,send};
}
it('removes only actual chosen own skills, increases both quotes, and keeps the gain across round and saved state',()=>{
 const {m,send}=setup(), d=m.getPlayerView('p1').pendingDecision!;
 expect(d.candidates.slice().sort()).toEqual(['resistance','sword','wind']);
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 const base=calculateCardPower(m.state,'sword').value, mana=m.state.players[0]!.mana;
 expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['wind','foreign']}).ok).toBe(false);
 expect(cardManaCost(m.state,'sword')).toBe(4);
 send({type:'choose_target',decisionId:d.id,selectedIds:['wind','resistance']});
 expect(m.state.cards.filter(c=>c.zone==='removed_from_game').map(c=>c.instanceId).sort()).toEqual(['resistance','wind']);
 expect(m.state.players[0]!.mana).toBe(mana);
 expect(cardManaCost(m.state,'sword')).toBe(8);
 expect(calculateCardPower(m.state,'sword').value).toBe(base+10);
 const saved=JSON.parse(JSON.stringify(m.serializeSession())).state;
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(saved)).toBe(true);
 saved.round.roundNumber++;
 expect(cardManaCost(saved,'sword')).toBe(8);
 expect(calculateCardPower(saved,'sword').value).toBe(base+10);
 saved.cards.find((c:any)=>c.instanceId==='wind').zone='skill';
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(saved)).toBe(false);
});
it('permits zero without adding power, cost, or an extra card removal',()=>{
 const {m,send}=setup();
 const before=calculateCardPower(m.state,'sword').value;
 send({type:'choose_target',decisionId:m.getPlayerView('p1').pendingDecision!.id,selectedIds:[]});
 expect(m.state.cards.some(c=>c.zone==='removed_from_game')).toBe(false);
 expect(cardManaCost(m.state,'sword')).toBe(4);
 expect(calculateCardPower(m.state,'sword').value).toBe(before);
});


it('does not accept a broadened zone or an unrelated skill as the growth source',()=>{
 const source=archive.cards.find((c:any)=>c.id===id);
 const changed=structuredClone(source);
 changed.abilities.find((a:any)=>a.id===abilityId).targets[0].scope.zone.push('field');
 expect(loadAuthoringJson({...archive,cards:[changed]}).report.length).toBeGreaterThan(0);
 expect(loadAuthoringJson({...archive,cards:[{...source,id:'fixture.not-excalibur'}]}).report.length).toBeGreaterThan(0);
});
