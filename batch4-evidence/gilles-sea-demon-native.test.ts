import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {projectAbilityState,initializeAbilityRuntime,initializeActionTurns,advanceAbilityPhase,processAbilitySystemEvent} from '../packages/rules/src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
const raw=JSON.parse(readFileSync(new URL('./gilles-sea-demon.candidate.json',import.meta.url),'utf8'));
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-sea',persistenceScope:'batch4:sea'};
function setup(){
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state, base=s.abilityRuntime!.pack;
 const loaded=loadAuthoringJson(raw);expect(loaded.report).toEqual([]);
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1,startingSeat:1};
 s.players.forEach((p,i)=>{p.locationId=i===0?'shinto':'magic_workshop';p.mana=12;});
 s.players[0]!.servantCardId=raw.id;
 const row=(instanceId:string,definitionId:string,zone:string,ownerPlayerId='p1')=>({instanceId,definitionId,zone,ownerPlayerId,
  controllerPlayerId:ownerPlayerId,visibility:zone==='attack_area'?{scope:'public' as const}:{scope:'owner_only' as const,ownerPlayerId}});
 s.cards=[row('sea',raw.cards[0].id,'skill'),row('pair','basic.luck','hand'),row('enemy','fixture.sea.enemy','attack_area','p2')];
 const enemy=loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'fixture.enemy',cards:[{id:'fixture.sea.enemy',name:'Strong opposition',cardType:'basic_attack',cardFace:{attributes:['力量'],basePower:30,cost:0},playTiming:{phase:'action',window:'controller_play_card_window'},abilities:[]}]});
 expect(enemy.report).toEqual([]);
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards,...enemy.cards},characters:{...base.characters,...loaded.characters}});
 s.abilityRuntime!.cardState.enemy={active:true,faceDown:false,playedRound:1};
 initializeActionTurns(s);
 for(const a of [{type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId:'sea'},{type:'stage_attack_card',cardInstanceId:'pair'},{type:'confirm_staged_attack'}] as const){
  const result=m.dispatchPlayerAction('p1',a);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 }
 expect(s.abilityRuntime!.pendingDecision?.candidates).toEqual(['place','close']);
 expect(s.abilityRuntime!.cardState.sea?.paidManaOnPlay).toBe(8);
 return m;
}
type M=ReturnType<typeof setup>;
const state=(m:M)=>m.state.abilityRuntime!.cardState.sea!;
const zone=(m:M)=>m.state.cards.find(c=>c.instanceId==='sea')?.zone;
function choose(m:M,selection:string,who='p1',oldId?:string){
 return m.dispatchPlayerAction(who,{type:'choose_target',decisionId:oldId??m.state.abilityRuntime!.pendingDecision!.id,selectedIds:[selection]});
}
function placed(m:M){
 const r=choose(m,'place');expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 expect(state(m).boardLocationId).toBe('shinto');
 expect(zone(m)).toBe('attack_area');
 expect(projectAbilityState(m.state,'p1').cards.find(c=>c.instanceId==='sea')?.attributeOverrides).toEqual(['力量']);
}
function move(m:M,to:'shinto'|'miyama_town'){
 m.state.players[0]!.locationId=to;
 processAbilitySystemEvent(m.state,'sea-enter',{type:'after_controller_enters_location',playerId:'p1',locationId:to,locationChanged:true});
}
it('restores the paid placement choice and leaves / rejoins without another play or payment',()=>{
 let m=setup();const mana=m.state.players[0]!.mana,id=m.state.abilityRuntime!.pendingDecision!.id;
 expect(choose(m,'place','p2').ok).toBe(false);expect(choose(m,'other').ok).toBe(false);
 m=restoreMatchSession(m.serializeSession(),cfg);
 placed(m);
 expect(choose(m,'place','p1',id).ok).toBe(false);
 move(m,'miyama_town');expect(zone(m)).toBe('field');expect(state(m).active).toBe(true);
 m=restoreMatchSession(m.serializeSession(),cfg);
 move(m,'shinto');expect(zone(m)).toBe('attack_area');
 expect(m.state.players[0]!.mana).toBe(mana);
 expect(m.state.abilityRuntime!.attackPlayFacts?.filter(f=>f.instanceId==='sea')).toHaveLength(1);
});
it('closing instead of placing sends the paid card back to skill without a refund',()=>{
 const m=setup();const mana=m.state.players[0]!.mana;
 const r=choose(m,'close');expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 expect(zone(m)).toBe('skill');expect(state(m).active).toBe(false);expect(state(m).boardLocationId).toBeUndefined();
 expect(m.state.players[0]!.mana).toBe(mana);
});
it.each([true,false])('official loss at the anchor (%s) closes only when at that battlefield',same=>{
 const m=setup();placed(m);
 if(!same) move(m,'miyama_town');
 m.state.players[1]!.locationId=m.state.players[0]!.locationId;
 const loc=m.state.players[0]!.locationId;
 advanceAbilityPhase(m.state,'battle');m.state.round.prioritySeat=1;
 for(let i=0;i<25&&m.state.round.activePhase==='battle';i++){
  const r=m.passPriority(m.projectToClientState().priorityPlayerId!);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 }
 const battle=Object.values(m.state.abilityRuntime!.trustedBattleResultSnapshots??{}).find(x=>x.battlefieldId===loc);
 expect(battle?.loserIds).toContain('p1');
 expect(zone(m)).toBe(same?'skill':'field');
 expect(state(m).active).toBe(!same);
});
it('closes when the tracked battlefield closes even with its controller away',()=>{
 const m=setup();placed(m);move(m,'miyama_town');
 m.state.modeState={...m.state.modeState,closedLocations:['shinto']};
 processAbilitySystemEvent(m.state,'sea-closed',{type:'after_controller_enters_location',playerId:'p2',locationId:'miyama_town',locationChanged:true});
 expect(zone(m)).toBe('skill'); expect(state(m).boardLocationId).toBeUndefined();
});


it('closes when the anchor stops being a battlefield, not merely because its controller moved',()=>{
 const m=setup();placed(m);move(m,'miyama_town');
 const map=m.state.map;
 m.state.map={...map,locations:map.locations.map(l=>l.id==='shinto'?{...l,tags:l.tags.filter(t=>t!=='battlefield')}:l)};
 processAbilitySystemEvent(m.state,'sea-not-field',{type:'after_controller_enters_location',playerId:'p2',locationId:'miyama_town',locationChanged:true});
 expect(zone(m)).toBe('skill');expect(state(m).active).toBe(false);
});
