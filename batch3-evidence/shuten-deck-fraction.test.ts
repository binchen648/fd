
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
const id='servant.shuten.skill.sc-shuten-3';
function setup(opening:number,remaining:number) {
 const raw=JSON.parse(readFileSync('batch3-evidence/shuten-source-bound.json','utf8'));
 const builtin={id:'fixture.deck',name:'Deck card',cardType:'basic_attack',cardFace:{typeLabel:'力量',attributes:['力量'],cost:0,basePower:2},playTiming:{phase:'action',window:'controller_play_card_window'},abilities:[]};
 const pack=rules.loadAuthoringJson({...raw,cards:[raw.cards.find((c:{id:string})=>c.id===id),builtin]});
 expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2,3]});
 s.cards=[];s.players[0]!.servantCardId='servant.shuten';
 s.players[0]!.locationId='shinto';s.players[1]!.locationId='shinto';s.players[2]!.locationId='miyama_town';
 function add(instanceId:string,definitionId:string,p:string,zone:'deck'|'skill'|'attack_area'){
   s.cards.push({instanceId,definitionId,ownerPlayerId:p,controllerPlayerId:p,zone,visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId:p}});
 }
 add('shuten',id,'p1','skill');
 add('remote','fixture.deck','p3','deck');
 for(let j=0;j<opening;j++)add('deck-'+j,'fixture.deck','p2','deck');
 rules.initializeAbilityRuntime(s,pack);
 s.round.activePhase='battle';s.round.prioritySeat=1;
 const source=s.cards.find(c=>c.instanceId==='shuten')!;
 source.zone='attack_area';source.visibility={scope:'public'};
 s.abilityRuntime!.cardState.shuten={active:true,faceDown:false,playedRound:s.round.roundNumber};
 s.cards.filter(c=>c.ownerPlayerId==='p2').slice(remaining).forEach(c=>c.zone='discard');
 const send=(a:Parameters<typeof rules.dispatchAbilityCommand>[2])=>{const r=rules.dispatchAbilityCommand(s,'p1',a);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
 send({type:'activate_ability',cardInstanceId:'shuten',abilityId:'sc-shuten-3.bone-collector'});
 const d=s.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toEqual(['p2']);
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p3']}).ok).toBe(false);
 send({type:'choose_target',decisionId:d.id,selectedIds:['p2']});
 return s;
}
it.each([[13,9,4,false],[8,1,1,true]])('removes only top cards based on the %s-card starting deck, remaining %s',(start,left,removed,defeat)=>{
 const s=setup(start,left);
 expect(s.cards.filter(c=>c.zone==='removed_from_game').map(c=>c.instanceId)).toEqual(Array.from({length:removed},(_,n)=>'deck-'+n));
 expect(s.cards.find(c=>c.instanceId==='remote')?.zone).toBe('deck');
 expect(s.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone==='discard')).toHaveLength(start-left);
 expect(s.abilityRuntime!.effectDefeats?.some(e=>e.targetPlayerIds.includes('p2'))??false).toBe(defeat);
});
