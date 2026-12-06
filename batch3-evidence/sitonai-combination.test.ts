import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,initializeActionTurns,calculateCardPower,advanceAbilityPhase,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
const archive=JSON.parse(readFileSync('batch3-evidence/sitonai-combination-pilot.json','utf8'));
const id='servant.sitonai.skill.sc-sitonai-1', ability='sc-sitonai-1.combination-join';
function setup(mode:string){
 const loaded=loadAuthoringJson({...archive,cards:archive.cards.filter((c:{id:string})=>c.id===id)});
 expect(loaded.report).toEqual([]);
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,pack=s.abilityRuntime!.pack;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=20;p.locationId='shinto';}
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 const add=(instanceId:string,definitionId:string,zone:string,owner='p1',controller=owner)=>s.cards.push({instanceId,definitionId,ownerPlayerId:owner,controllerPlayerId:controller,zone,visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId:owner}});
 add('source',id,'skill'); add('left','card.cardb1','hand'); add('right',mode==='wrong'?'card.cardq1':'card.carda1','hand');
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});
 initializeActionTurns(s);
 const send=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>{const result=m.dispatchPlayerAction('p1',c);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);};
 send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:'left'});
 send({type:'stage_attack_card',cardInstanceId:'right'});send({type:'confirm_staged_attack'});
 function extra(instanceId:string,def:string,owner:string,controller:string,active=true,faceDown=false){
   add(instanceId,def,'attack_area',owner,controller);s.abilityRuntime!.cardState[instanceId]={active,faceDown,playedRound:s.round.roundNumber};
 }
 if(mode==='closed')extra('ignore-closed','card.cardq1','p1','p1',false);
 if(mode==='hidden')extra('ignore-dark','card.cardq1','p1','p1',false,true);
 if(mode==='extra')extra('extra','card.cardq1','p1','p1'); if(mode==='duplicate')extra('duplicate','card.cardb2','p1','p1');
 if(mode==='opponent')extra('opponent','card.carda1','p2','p2');
 if(mode==='controlled'){
   const right=s.cards.find(c=>c.instanceId==='right')!;right.ownerPlayerId='p2';
 }
 if(mode==='dual')s.cards.find(c=>c.instanceId==='left')!.definitionId=id;
 if(mode==='poor')s.players[0]!.mana=2;
 return {m,send};
}
const pick=(m:ReturnType<typeof setup>['m'])=>m.getPlayerView('p1').legalActions.find(a=>'abilityId' in a&&a.abilityId===ability);
it.each(['normal','closed','hidden','opponent','controlled','extra'])('pays three and puts the real source in the attack area (%s)',mode=>{
 const {m,send}=setup(mode);
 const mana=m.state.players[0]!.mana;
 const action=pick(m);expect(action).toBeDefined();
 send(action!);
 expect(m.state.players[0]!.mana).toBe(mana-3);
 expect(m.state.cards.find(c=>c.instanceId==='source')).toMatchObject({zone:'attack_area',visibility:{scope:'public'}});
 expect(m.state.abilityRuntime!.cardState.source).toMatchObject({active:true,faceDown:false,playedRound:0});
 expect(calculateCardPower(m.state,'source').value).toBe(5);
 expect(pick(m)).toBeUndefined();
});
it.each(['wrong','duplicate','dual','poor'])('does not expose an illegal combination (%s)',mode=>{
 const {m}=setup(mode);const mana=m.state.players[0]!.mana;
 expect(pick(m)).toBeUndefined();
 expect(m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'source',abilityId:ability}).ok).toBe(false);
 expect(m.state.players[0]!.mana).toBe(mana);
 expect(m.state.cards.find(c=>c.instanceId==='source')!.zone).toBe('skill');
});

it.each([['reversed-win',4],['plain-win',0],['reversed-loss',0]] as const)('applies reversal VP only on a win (%s)',(mode,gain)=>{
 const {m,send}=setup('normal');send(pick(m)!);
 advanceAbilityPhase(m.state,'battle');
 m.state.abilityRuntime!.cardState.source!.reversed=mode!=='plain-win';
 const before=m.state.players[0]!.vp;
 processAbilityEvent(m.state,{type:'after_battle_result_determined',id:'sitonai-test-result',battlefieldId:'shinto',
  battleParticipantIds:['p1','p2'],battleResult:{winners:[mode==='reversed-loss'?'p2':'p1'],loserIds:[mode==='reversed-loss'?'p1':'p2']}});
 expect(m.state.players[0]!.vp).toBe(before+gain);
});
