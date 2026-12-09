import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {advanceAbilityPhase,initializeAbilityRuntime,processAbilityEvent,isDeferredAbilityRuntimeProvenanceValidForRestore} from '../packages/rules/src/ability/interpreter';
const raw=JSON.parse(readFileSync(new URL('./andersen-innocent-monster.candidate.json',import.meta.url),'utf8'));
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'b4-scout',persistenceScope:'b4:scout'};
const use={type:'activate_ability',cardInstanceId:'monster',abilityId:'sc-andersen-3.scout-watch'} as const;
function fixture(mana=1) {
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:Array.from({length:7},(_,i)=>'p'+(i+1))});
 const s=m.state, base=s.abilityRuntime!.pack, loaded=loadAuthoringJson(raw);
 expect(loaded.report).toEqual([]);
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'advance',prioritySeat:1};
 s.players.forEach((p,i)=>{p.locationId=i===0||i===6?'magic_workshop':'shinto';p.vp=10;});
 s.players[0]!.mana=mana;s.players[0]!.servantCardId=raw.id;
 s.cards=[{instanceId:'monster',definitionId:raw.cards[0].id,zone:'skill',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}}];
 for(const id of ['p2','p3','p4','p5','p6']) {
  const count=id==='p2'?3:1;
  for(let i=0;i<count;i++)s.cards.push({instanceId:id+'-atk'+i,definitionId:id==='p2'?'card.cardb4':'card.cardq1',
   zone:'attack_area',ownerPlayerId:id,controllerPlayerId:id,visibility:{scope:'public'}});
 }
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 for (const c of s.cards.slice(1))s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:1};
 return m;
}
function arm(m:ReturnType<typeof fixture>,target:string){
 const got=m.dispatchPlayerAction('p1',use);expect(got.ok,JSON.stringify(got.rejection)).toBe(true);
 const s=m.state;
 expect(s.players[0]!.mana).toBe(0);expect(s.abilityRuntime!.revealedServants).toContain('p1');
 expect(s.cards[0]!.zone).toBe('skill');
 const d=s.abilityRuntime!.pendingDecision!;
 expect(d.candidates).not.toContain('p1');expect(d.candidates).toContain('p3');
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 const choose=(target:string,who='p1')=>restored.dispatchPlayerAction(who,{type:'choose_target',decisionId:d.id,selectedIds:[target]});
 expect(choose(target,'p2').ok).toBe(false);
 expect(choose('p1').ok).toBe(false);
 const selected=choose(target);expect(selected.ok,JSON.stringify({rejection:selected.rejection,phase:restored.state.round.activePhase,compiled:restored.state.abilityRuntime!.pack.cards[raw.cards[0].id]!.abilities.at(-1),pending:restored.state.abilityRuntime!.pendingDecision?.context})).toBe(true);
 expect(choose(target).ok).toBe(false);
 expect(restored.dispatchPlayerAction('p1',use).ok).toBe(false);
 expect(restored.state.players[0]!.mana).toBe(0);
 expect(restored.state.abilityRuntime!.pendingSelectedBattleLoss).toEqual([
  {sourceCardId:'monster',controllerId:'p1',selectedPlayerId:target,round:1},
 ]);
 return restoreMatchSession(restored.serializeSession(),cfg);
}
it.each([{target:'p3',reward:2},{target:'p2',reward:0},{target:'p7',reward:0},{target:null,reward:0}])(
 'pays only when the previously selected player actually loses: $target',({target,reward})=>{
 let m=fixture();if(target)m=arm(m,target);
 const s=m.state;
 processAbilityEvent(s,{id:'under-specified-unofficial-probe',type:'after_controller_loses_battle',playerId:target??'p3'});
 expect(s.players[0]!.vp).toBe(10);
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 for(let i=0;i<25&&m.state.round.activePhase==='battle';i++){
   const result=m.passPriority(m.projectToClientState().priorityPlayerId);
   expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 }
 const result=Object.values(s.abilityRuntime!.trustedBattleResultSnapshots??{}).find(r=>r.battlefieldId==='shinto');
 expect(result?.winners).toContain('p2');expect(result?.loserIds).toEqual(expect.arrayContaining(['p3','p4']));
 expect(s.players[0]!.vp).toBe(10+reward);
 expect(s.abilityRuntime!.pendingSelectedBattleLoss??[]).toEqual([]);
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 expect(restored.state.players[0]!.vp).toBe(10+reward);
 if(result)processAbilityEvent(restored.state,{id:result.resultId+':lose:p3',type:'after_controller_loses_battle',playerId:'p3',
   resultId:result.resultId,battleId:result.battleId,battlefieldId:result.battlefieldId,battlePhaseResolutionId:result.battlePhaseResolutionId});
 expect(restored.state.players[0]!.vp).toBe(10+reward);
});
it('rejects pre-declaration wrong player, wrong stage and insufficient mana without revealing',()=>{
 const poor=fixture(0);
 expect(poor.dispatchPlayerAction('p2',use).ok).toBe(false);
 expect(poor.dispatchPlayerAction('p1',use).ok).toBe(false);
 expect(poor.state.abilityRuntime!.revealedServants).not.toContain('p1');
 const late=fixture();
 advanceAbilityPhase(late.state,'battle');
 expect(late.dispatchPlayerAction('p1',use).ok).toBe(false);
 expect(late.state.players[0]!.mana).toBe(1);
});
it('restore validator rejects duplicate, self-target and wrong-round receipts',()=>{
 const m=arm(fixture(),'p3');
 const r=m.state.abilityRuntime!;
 const [row]=r.pendingSelectedBattleLoss!;
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(m.state)).toBe(true);
 r.pendingSelectedBattleLoss=[row!,{...row!}];
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(m.state)).toBe(false);
 r.pendingSelectedBattleLoss=[{...row!,selectedPlayerId:'p1'}];
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(m.state)).toBe(false);
 r.pendingSelectedBattleLoss=[{...row!,round:2}];
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(m.state)).toBe(false);
});

it('grant shape cannot be applied on another card or change the reward',()=>{
 const foreign=structuredClone(raw);
 foreign.cards[0].id='servant.andersen.skill.fixture-other';
 expect(loadAuthoringJson(foreign).report).toEqual(expect.arrayContaining([expect.objectContaining({reason:'Unsupported selected battle loss continuation'})]));
 const alteration=structuredClone(raw);
 alteration.cards[0].abilities.at(-1).effects[0].then[0].amount=3;
 expect(loadAuthoringJson(alteration).report).toEqual(expect.arrayContaining([expect.objectContaining({reason:'Unsupported selected battle loss continuation'})]));
});
it('elimination alone does not pay and a round jump expires the pending receipt',()=>{
 const m=arm(fixture(),'p3');
 processAbilityEvent(m.state,{id:'elimination-only',type:'on_any_player_defeated_or_eliminated',playerId:'p3'});
 expect(m.state.players[0]!.vp).toBe(10);
 expect(m.state.abilityRuntime!.pendingSelectedBattleLoss).toHaveLength(1);
 advanceAbilityPhase(m.state,'round_start',2);
 expect(m.state.abilityRuntime!.pendingSelectedBattleLoss).toEqual([]);
 expect(m.state.players[0]!.vp).toBe(10);
});
