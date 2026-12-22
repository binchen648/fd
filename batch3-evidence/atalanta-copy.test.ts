import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,initializeActionTurns,advanceAbilityPhase,calculateCardPower} from '../packages/rules/src/ability/interpreter';
const archive=JSON.parse(readFileSync('batch3-evidence/sources/servant.atalanta.json','utf8'));
const id='servant.atalanta.skill.sc-atalanta-2', abilityId='sc-atalanta-2.copy';
function setup(hasTerrain=true){
 const partial=loadAuthoringJson({...archive,cards:archive.cards.filter((c:{id:string})=>c.id===id)});
 expect(partial.report).toEqual([]);
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,pack=s.abilityRuntime!.pack;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=20;p.locationId='shinto';}
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 for(const [instanceId,definitionId,zone] of [['atalanta',id,'skill'],['own','card.cardb2','hand']] as const)
   s.cards.push({instanceId,definitionId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone,visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...partial.cards}});
 initializeActionTurns(s);
 const send=(a:Parameters<typeof m.dispatchPlayerAction>[1])=>{const r=m.dispatchPlayerAction('p1',a);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
 send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:'atalanta'});send({type:'stage_attack_card',cardInstanceId:'own'});send({type:'confirm_staged_attack'});
 const mode=m.state as typeof m.state&{modeState:{terrainAssignments:Record<string,string[]>}};
 mode.modeState.terrainAssignments={shinto:hasTerrain?['p1']:['p2']};
 m.state.cards.push({instanceId:'other',definitionId:'card.cardb2',ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'attack_area',visibility:{scope:'public'}});
 m.state.abilityRuntime!.cardState.other={active:true,faceDown:false,playedRound:m.state.round.roundNumber};
 return {m,send,mode};
}
const pick=(m:ReturnType<typeof setup>['m'])=>m.getPlayerView('p1').legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===abilityId);
it('checks actual terrain and only offers another attack the player physically played this round',()=>{
 const {m,send}=setup();
 expect(pick(m)).toBeDefined();
 const original=m.state.cards.find(c=>c.instanceId==='own')! as unknown as {powerModifiers:unknown[]};
 original.powerModifiers=[{kind:'add',value:8}];
 expect(calculateCardPower(m.state,'own').value).toBe(11);
 const before=m.state.abilityRuntime!.attackPlayFacts!.length;
 send(pick(m)!);
 const d=m.getPlayerView('p1').pendingDecision!;
 expect(d.candidates).toEqual(['own']);
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 send({type:'choose_target',decisionId:d.id,selectedIds:['own']});
 const copy=m.state.cards.find(c=>c.generatedBy==='atalanta')!;
 expect(copy).toBeDefined();
 expect(calculateCardPower(m.state,copy.instanceId).value).toBe(3);
 expect(m.state.abilityRuntime!.attackPlayFacts).toHaveLength(before);
 expect(pick(m)).toBeUndefined();
 advanceAbilityPhase(m.state,'round_end');
 // A pending unrelated round-end decision keeps all copies alive until settlement.
 const pending=m.state.abilityRuntime!.pendingDecision;
 if(pending){
  expect(pending.context.abilityId).toBe('peperoncino.era.unexpanded');
  expect(m.state.cards.some(c=>c.instanceId===copy.instanceId)).toBe(true);
  expect(m.dispatchPlayerAction(pending.controllerId,{type:'choose_target',decisionId:pending.id,selectedIds:[pending.candidates[0]!]}).ok).toBe(true);
 }
 expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(m.state.cards.some(c=>c.instanceId===copy.instanceId)).toBe(false);
});
it('does not activate from opponent terrain and rejects a now-stale choice without creating anything',()=>{
 const {m}=setup(false);expect(pick(m)).toBeUndefined();
 const yes=setup();yes.send(pick(yes.m)!);
 const d=yes.m.getPlayerView('p1').pendingDecision!;
 (yes.m.state as typeof yes.mode).modeState.terrainAssignments={shinto:['p2']};
 expect(yes.m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['own']}).ok).toBe(false);
 expect(yes.m.state.cards.some(c=>c.generatedBy==='atalanta')).toBe(false);
});
