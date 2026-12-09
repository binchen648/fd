import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,getLegalActions,initializeAbilityRuntime,initializeActionTurns,playAbilityCardBatch,projectAbilityState} from '../packages/rules/src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';

const read=(name:string)=>JSON.parse(readFileSync(new URL('./'+name,import.meta.url),'utf8'));
const draft=read('avicebron-crown.candidate.json');
const crown=draft.cards[0];
const fee=read('avicebron-golem-fee.partial.json').cards;
const num=read('avicebron-golem-closure.candidate.json').cards[0];
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-crown-battle',persistenceScope:'batch4:crown-battle'};
const battleZone='shinto';
function setup(opponentPower:number|null, includeCloseTargets=false){
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack;
 const copyTool={...fee[0],id:'fixture.crown-copier',name:'Crown copy test harness',playRequirements:[],cardFace:{basePower:0,cost:0,attributes:[]},
  abilities:[{id:'fixture.copy',kind:'phase_action',activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},
    targets:[{id:'attack',type:'card_instance',scope:{zone:'attack_area',owner:'any',controller:'any'},count:{min:1,max:1},
      constraints:[{type:'is_attack'},{type:'played_this_round'},{type:'not_source_card'}]}],
    effects:[{type:'copy_temporary_attack',target:'attack'}],execution:{mode:'automatic'}}]};
 const loaded=loadAuthoringJson({...draft,cards:[crown,num,...fee,copyTool]});
 expect(loaded.report).toEqual([]);
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'battle',prioritySeat:1,startingSeat:1};
 s.players.forEach((p,i)=>{p.locationId=i===0||(i===1&&opponentPower!==null)?battleZone:'magic_workshop';p.mana=5;});
 s.players[0]!.servantCardId=draft.id;
 const card=(instanceId:string, definitionId:string, zone:string, ownerPlayerId='p1',controllerPlayerId=ownerPlayerId)=>
   ({instanceId,definitionId,zone,ownerPlayerId,controllerPlayerId,visibility:zone==='attack_area'?{scope:'public' as const}:{scope:'owner_only' as const,ownerPlayerId}});
 s.cards=[
   card('crown',crown.id,'attack_area'),card('numerology',num.id,includeCloseTargets?'attack_area':'skill'),
   card('g-hand',fee[0].id,'hand'),card('g-deck',fee[1].id,'deck'),card('g-discard',fee[0].id,'discard'),
   card('other-hand','basic.luck','hand'),card('other-deck','basic.luck','deck'),card('foreign-discard',fee[0].id,'discard','p2'),
   ...(opponentPower!==null?[card('opposition','basic.luck','attack_area','p2')]:[]),
   ...(includeCloseTargets?[card('own-active',fee[1].id,'attack_area'),card('stolen',fee[0].id,'hand','p4'),
     card('copier',copyTool.id,'attack_area','p4')]:[]),
 ];
 const definitions={...base.cards,...loaded.cards};
 if(opponentPower!==null)definitions['basic.luck']={...definitions['basic.luck']!,cardFace:{...definitions['basic.luck']!.cardFace,basePower:opponentPower}};
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:definitions,characters:{...base.characters,...loaded.characters}});
 for(const c of s.cards)if(c.zone==='attack_area')s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:1};
 s.abilityRuntime!.abilityUsage['play:crown:sc-avicebron-2.reveal']=1;
 if(includeCloseTargets){
  s.round.activePhase='action';s.round.prioritySeat=4;
  s.players[3]!.locationId='fuyuki';
  initializeActionTurns(s);
  const skip=m.dispatchPlayerAction('p4',{type:'skip_normal_move'});
  expect(skip.ok,JSON.stringify(skip.rejection)).toBe(true);
  playAbilityCardBatch(s,'p4',[{cardInstanceId:'stolen',faceDown:false}]);
  const copy=m.dispatchPlayerAction('p4',{type:'activate_ability',cardInstanceId:'copier',abilityId:'fixture.copy'});
  expect(copy.ok,JSON.stringify(copy.rejection)).toBe(true);
  expect(decide(m,getPending(m)!.id,['stolen'],'p4').ok).toBe(true);
  const clone=s.cards.find(c=>c.generatedBy==='copier')!;
  expect(s.abilityRuntime!.cardState[clone.instanceId]?.temporaryAttack?.copiedFrom).toBe('stolen');
  // Transfer fixture: the original remains physical but is now under another player.
  s.cards.find(c=>c.instanceId==='stolen')!.controllerPlayerId='p3';
  s.players[3]!.locationId='magic_workshop';
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 }
 return m;
}
type Session=ReturnType<typeof setup>;
const zone=(m:Session,id:string)=>m.state.cards.find(c=>c.instanceId===id)?.zone;
const getPending=(m:Session)=>m.state.abilityRuntime!.pendingDecision;
const resultFacts=(m:Session)=>Object.values(m.state.abilityRuntime!.trustedBattleResultSnapshots??{}).find(r=>r.battlefieldId===battleZone);
function pass(m:Session){
 const actor=m.projectToClientState().priorityPlayerId!;
 const r=m.passPriority(actor);expect(r.ok,JSON.stringify({actor,rejection:r.rejection})).toBe(true);
}
function flush(m:Session){
 for(let i=0;i<25&&!getPending(m)&&m.state.round.activePhase==='battle';i++)pass(m);
}
const decide=(m:Session,id:string,selectedIds:string[],owner='p1')=>m.dispatchPlayerAction(owner,{type:'choose_target',decisionId:id,selectedIds});

it.each(['g-hand','g-deck','g-discard'])('official win joins only %s without paying or playing, including after restore',selected=>{
 let m=setup(2);
 flush(m);
 const d=getPending(m)!;
 expect(resultFacts(m)?.winners).toEqual(['p1']);
 expect(d).toMatchObject({controllerId:'p1',min:1,max:1,candidates:['g-hand','g-deck','g-discard']});
 expect(getLegalActions(m.state,'p2').some(a=>a.type==='choose_target')).toBe(false);
 expect(projectAbilityState(m.state,'p1').cards.filter(c=>c.zone==='deck')).toMatchObject([{instanceId:'g-deck',definitionId:fee[1].id}]);
 expect(projectAbilityState(m.state,'p2').cards.some(c=>c.zone==='deck')).toBe(false);
 m=restoreMatchSession(m.serializeSession(),cfg);
 expect(decide(m,d.id,['foreign-discard']).ok).toBe(false);
 expect(decide(m,d.id,[selected],'p2').ok).toBe(false);
 expect(decide(m,d.id,['g-hand','g-deck']).ok).toBe(false);
 const mana=m.state.players[0]!.mana;
 const result=decide(m,d.id,[selected]);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(zone(m,selected)).toBe('attack_area');
 expect(m.state.abilityRuntime!.cardState[selected]?.active).toBe(true);
 expect(m.state.players[0]!.mana).toBe(mana);
 expect(m.state.abilityRuntime!.events.some(e=>e.type==='on_card_played'&&e.cardInstanceId===selected)).toBe(false);
 expect(decide(m,d.id,[selected]).ok).toBe(false);
 m=restoreMatchSession(m.serializeSession(),cfg);
 expect(zone(m,selected)).toBe('attack_area');
 expect(getPending(m)).toBeUndefined();
 expect(projectAbilityState(m.state,'p1').cards.some(c=>c.zone==='deck')).toBe(false);
});

it('a true tied highest keeps Crown and still has the official win selection',()=>{
 const m=setup(9);
 flush(m);
 expect(resultFacts(m)?.battleParticipantPowers).toMatchObject({p1:9,p2:9});
 expect(resultFacts(m)?.winners).toEqual(expect.arrayContaining(['p1','p2']));
 expect(zone(m,'crown')).toBe('attack_area');
 expect(getPending(m)?.context.abilityId).toBe('sc-avicebron-2.join-golem');
});

it.each([false,true])('lower comparison closes Crown and all active Golems, including stolen and copied (%s retime)',delay=>{
 const m=setup(30,true);
 const copyId=m.state.cards.find(c=>c.generatedBy==='copier')!.instanceId;
 if(delay){
   const r=m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'numerology',abilityId:'sc-avicebron-1.defer-golem-close'});
   expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 }
 flush(m);
 expect(resultFacts(m)?.winners).toEqual(['p2']);
 expect(getPending(m)).toBeUndefined();
 expect(zone(m,'crown')).toBe('removed_from_game');
 expect(zone(m,'own-active')).toBe('discard');
 expect(zone(m,'stolen')).toBe('discard');
 expect(zone(m,copyId)).toBeUndefined();
 expect(zone(m,'g-hand')).toBe('hand');
 const closeIds=m.state.abilityRuntime!.events.filter(e=>e.type==='attack_closed').map(e=>e.sourceCardId);
 expect(closeIds.filter(id=>['crown','own-active','stolen',copyId].includes(id!)).sort()).toEqual(['crown','own-active','stolen',copyId].sort());
 expect(m.state.abilityRuntime!.events.find(e=>e.type==='attack_closed'&&e.sourceCardId==='opposition')).toBeUndefined();
});

it('only the exact owned three-zone move contract is admitted for Crown',()=>{
 const bad=structuredClone(draft);
 bad.cards[0].abilities.at(-1).targets[0].scope.owner='any';
 expect(loadAuthoringJson(bad).report).toEqual(expect.arrayContaining([expect.objectContaining({reason:'Unsupported exact Crown battle contract'})]));
});
