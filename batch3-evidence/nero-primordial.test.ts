import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,initializeActionTurns,isCanonicalGenericPendingDecisionForRestore} from '../packages/rules/src/ability/interpreter';
const id='servant.nero.skill.sc-nero-2',abilityId='sc-nero-2.primordial-fire';
const archive=JSON.parse(readFileSync('batch3-evidence/nero-source-bound.json','utf8'));
import {createMatchSession} from '../packages/rules/src/match-session';
function setup(){
 const loaded=loadAuthoringJson({...archive,cards:archive.cards.filter((c:{id:string})=>c.id===id)});
 expect(loaded.report).toEqual([]);
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,pack=s.abilityRuntime!.pack;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=20;p.locationId='shinto';}
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill','deck','discard'].includes(c.zone));
 for(const [instanceId,definitionId,zone] of [['nero',id,'skill'],['other','card.cardb3','hand'],['existing','card.cardb4','deck'],['draw1','card.carda4','deck'],['draw2','card.cardb5','deck'],['left-deck','card.cardq1','deck']] as const)
   s.cards.push({instanceId,definitionId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone,visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});
 initializeActionTurns(s);
 const send=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>{const result=m.dispatchPlayerAction('p1',c);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);};
 send({type:'skip_normal_move'});
 // Exactly two ordinary slots: play source alone only if the second physical card is also staged.
 send({type:'stage_attack_card',cardInstanceId:'nero'});
 send({type:'stage_attack_card',cardInstanceId:'other'});
 send({type:'confirm_staged_attack'});
 m.state.cards.find(c=>c.instanceId==='existing')!.zone='hand';
 const before=m.state.players[0]!.mana;
 send({type:'activate_ability',cardInstanceId:'nero',abilityId});
 return {m,send,before};
}
const zone=(m:ReturnType<typeof setup>['m'],id:string)=>m.state.cards.find(c=>c.instanceId===id)!.zone;
it('draws both cards first, rejects equal basic power atomically and allows a corrected private batch',()=>{
 const {m,send,before}=setup();
 const d=m.getPlayerView('p1').pendingDecision!;
 expect(d.candidates.slice().sort()).toEqual(['draw1','draw2','existing']);
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 expect(zone(m,'draw1')).toBe('hand');
 expect(zone(m,'draw2')).toBe('hand');
 expect(zone(m,'left-deck')).toBe('deck');
 const bad=m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['draw1','existing']});
 expect(bad).toMatchObject({ok:false,rejection:{code:'illegal_target'}});
 expect(zone(m,'draw1')).toBe('hand');expect(zone(m,'existing')).toBe('hand');
 expect(m.state.players[0]!.mana).toBe(before);
 expect(m.getPlayerView('p1').pendingDecision?.id).toBe(d.id);
 send({type:'choose_target',decisionId:d.id,selectedIds:['draw1','draw2']});
 expect(zone(m,'draw1')).toBe('attack_area');expect(zone(m,'draw2')).toBe('attack_area');
 expect(zone(m,'existing')).toBe('removed_from_game');expect(zone(m,'left-deck')).toBe('deck');
 expect(m.state.players[0]!.mana).toBe(before-4);
});
it('accepts playing zero and removes only the hand to finish the original effect',()=>{
 const {m,send,before}=setup();
 const d=m.getPlayerView('p1').pendingDecision!;
 send({type:'choose_target',decisionId:d.id,selectedIds:[]});
 expect(['draw1','draw2','existing'].map(id=>zone(m,id))).toEqual(Array(3).fill('removed_from_game'));
 expect(zone(m,'left-deck')).toBe('deck');expect(m.state.players[0]!.mana).toBe(before);
});



it('resumes the serialized private continuation without redrawing or trusting altered target metadata',()=>{
 const {m,before}=setup();
 const beforeDecision=m.getPlayerView('p1').pendingDecision!;
 const fork=structuredClone(m.state), d=fork.abilityRuntime!.pendingDecision!;
 expect(isCanonicalGenericPendingDecisionForRestore(fork,d)).toBe(true);
 d.target.distinctBasePower=false;
 expect(isCanonicalGenericPendingDecisionForRestore(fork,d)).toBe(false);
 const durable=JSON.parse(JSON.stringify(m.serializeSession())); const resumed=m; resumed.state=durable.state;
 const after=resumed.getPlayerView('p1').pendingDecision!;
 expect(after.id).toBe(beforeDecision.id);
 expect(after.candidates).toEqual(beforeDecision.candidates);
 expect(resumed.getPlayerView('p2').pendingDecision).toBeUndefined();
 expect(zone(resumed,'left-deck')).toBe('deck');
 expect(resumed.dispatchPlayerAction('p1',{type:'choose_target',decisionId:after.id,selectedIds:['draw1','existing']}).ok).toBe(false);
 expect(resumed.state.players[0]!.mana).toBe(before);
 expect(resumed.dispatchPlayerAction('p1',{type:'choose_target',decisionId:after.id,selectedIds:['draw1','draw2']}).ok).toBe(true);
 expect(zone(resumed,'left-deck')).toBe('deck');
 expect(resumed.state.players[0]!.mana).toBe(before-4);
});
