import {readFileSync} from 'node:fs';
import {it,expect} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {calculateCardPower,initializeAbilityRuntime,initializeActionTurns,advanceAbilityPhase,validAngraVergState} from '../packages/rules/src/ability/interpreter';

const raw=JSON.parse(readFileSync(new URL('./angra-verg.candidate.json',import.meta.url),'utf8'));
const card=raw.cards[0];
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-angra-verg-test-only',persistenceScope:'batch4:angra-verg'};
const activate={type:'activate_ability',cardInstanceId:'verg',abilityId:'sc-angra-1.arm-for-battle-end'} as const;
const bindingRaw=JSON.parse(readFileSync(new URL('./angra-eternal-binding.candidate.json',import.meta.url),'utf8'));
function setup(mana:number,opponents:number,extras:string[]=[],binding=false,round=1){
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete mode.roundOpening;delete mode.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='action';s.round.prioritySeat=1;s.round.roundNumber=round;
 s.players.forEach((p,i)=>{p.mana=mana;p.locationId=i<=opponents?'shinto':'miyama_town'});
 s.players[0]!.servantCardId=raw.id;
 const loaded=loadAuthoringJson(binding?bindingRaw:raw);
 expect(loaded.report).toEqual([]);
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 for(const [instanceId,definitionId,zone] of [['verg',binding?bindingRaw.cards[0].id:card.id,'skill'],['companion','basic.luck','hand']] as const){
  s.cards.push({instanceId,definitionId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone,visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 }
 const make=(instanceId:string,definitionId:string,ownerPlayerId:string,zone:string)=>({
   instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,
   visibility:zone==='attack_area'?{scope:'public' as const}:{scope:'owner_only' as const,ownerPlayerId}});
 extras.forEach((id,i)=>{
   const [zone,who,def]=id.split('|') as [string,string,string];
   s.cards.push(make('extra'+i,def,who,zone));
 });
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 extras.forEach((id,i)=>{if(id.startsWith('attack_area|'))s.abilityRuntime!.cardState['extra'+i]={active:true,faceDown:false,playedRound:round};});
 initializeActionTurns(s);
 const command=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>m.dispatchPlayerAction('p1',c);
 const must=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>{const r=command(c);expect(r.ok,JSON.stringify(r.rejection)).toBe(true)};
 must({type:'skip_normal_move'});
 return {m,s,command,must};
}
function standardPair(must:ReturnType<typeof setup>['must']){
 must({type:'stage_attack_card',cardInstanceId:'verg'});
 must({type:'stage_attack_card',cardInstanceId:'companion'});
 must({type:'confirm_staged_attack'});
}

it('reveals on real face-up play and records the action declaration on the physical copy across restore',()=>{
 const {m,s,must}=setup(8,1);
 standardPair(must);
 expect(s.players[0]!.mana).toBe(6);
 expect(calculateCardPower(s,'verg').value).toBe(4);
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 expect(s.abilityRuntime!.cardState.verg.values?.angraArmedRound).toBeUndefined();
 must(activate);
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 expect(restored.state.abilityRuntime!.cardState.verg.values?.angraArmedRound).toBe(restored.state.round.roundNumber);
 expect(restored.dispatchPlayerAction('p1',activate).ok).toBe(false);
});
it('staging does not reveal or arm the unplayed skill',()=>{
 const {s,must,command}=setup(8,1);
 must({type:'stage_attack_card',cardInstanceId:'verg'});
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 expect(command(activate).ok).toBe(false);
 expect(s.abilityRuntime!.cardState.verg?.values?.angraArmedRound).toBeUndefined();
});

const avenger='card.x-avenger', common='basic.luck', large='card.cardb4';
it('native terminal settles an armed Verg, discards a short hand, offers theft only from the actual winner, and restores',()=>{
 const {m,s,must}=setup(8,1,['hand|p1|'+avenger,'hand|p1|'+common,
  'attack_area|p2|'+large,'attack_area|p2|'+large,'attack_area|p2|'+large]);
 standardPair(must);must(activate);
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 for(let i=0;i<25&&!m.state.abilityRuntime!.pendingDecision&&m.state.round.activePhase==='battle';i++) {
  const pid=m.projectToClientState().priorityPlayerId;
  const result=m.passPriority(pid);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 }
 expect(m.state.cards.find(c=>c.instanceId==='extra0')?.zone).toBe('discard');
 expect(m.state.cards.find(c=>c.instanceId==='extra1')?.zone).toBe('discard');
 const d=m.state.abilityRuntime!.pendingDecision!;
 expect(d.target.id).toBe('angra-verg-winner');
 expect(d.candidates).toEqual(['p2']);
 expect(validAngraVergState(m.state)).toBe(true);
 expect(m.serializeSession().replaySnapshots.every(x=>validAngraVergState(x.state))).toBe(true);
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 expect(restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['p3']}).ok).toBe(false);
 const vp=restored.state.players[0]!.vp, opponent=restored.state.players[1]!.vp;
 expect(restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']}).ok).toBe(true);
 expect(restored.state.players[0]!.vp-vp).toBe(Math.min(opponent,2));
 expect(opponent-restored.state.players[1]!.vp).toBe(Math.min(opponent,2));
 expect(restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']}).ok).toBe(false);
});

it.each([false,true])('Eternal Binding treats a trusted prior-round loss (%s) differently and only moves own matching discards', lost=>{
 const {m,s,must}=setup(8,1,['discard|p1|'+avenger,'discard|p1|'+avenger,'deck|p1|'+avenger,
  'discard|p1|'+common,'discard|p2|'+avenger],true,3);
 const r=s.abilityRuntime!,phaseId='battle-phase:'+(lost?2:1),battleId=phaseId+':battle:shinto:1',resultId=battleId+':result';
 r.trustedBattleResultSnapshots={[resultId]:{battlePhaseResolutionId:phaseId,battleId,resultId,
   battlefieldId:'shinto',battleParticipantIds:['p1','p2'],winners:['p2'],loserIds:['p1']}};
 r.processedEvents.push(resultId);
 standardPair(must);
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 const result=restored.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'verg',abilityId:'sc-angra-2.eternal-binding'});
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 const state=restored.state;
 expect(state.players[0]!.mana).toBe(2);
 const zones=(...ids:number[])=>ids.map(i=>state.cards.find(c=>c.instanceId==='extra'+i)?.zone);
 expect(zones(0,1,2,3,4)).toEqual([lost?'attack_area':'hand',lost?'attack_area':'hand','deck','discard','discard']);
 expect(state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId==='extra0'||f.instanceId==='extra1')??false).toBe(false);
 if(lost) expect(state.abilityRuntime!.cardState.extra0).toMatchObject({active:true,faceDown:false,paidManaOnPlay:0});
});

it('a long hand requires exactly four cards; two real Avengers give separate optional theft decisions',()=>{
 const {m,s,must}=setup(8,1,['hand|p1|'+avenger,'hand|p1|'+avenger,'hand|p1|'+avenger,
  'hand|p1|'+common,'hand|p1|'+common,'attack_area|p2|'+large,'attack_area|p2|'+large,'attack_area|p2|'+large]);
 standardPair(must);must(activate);
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 for(let i=0;i<25&&!m.state.abilityRuntime!.pendingDecision&&m.state.round.activePhase==='battle';i++) {
  const result=m.passPriority(m.projectToClientState().priorityPlayerId);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 }
 const d=m.state.abilityRuntime!.pendingDecision!;
 expect(d.target.id).toBe('angra-verg-discard');
 expect(d.candidates).toEqual(['extra0','extra1','extra2','extra3','extra4']);
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 const choose=(id:string,selectedIds:string[])=>restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:id,selectedIds});
 expect(choose(d.id,['extra0','extra1','extra3']).ok).toBe(false);
 expect(choose(d.id,['extra0','extra0','extra3','extra4']).ok).toBe(false);
 expect(choose(d.id,['extra0','extra1','extra3','extra4']).ok).toBe(true);
 expect(restored.state.cards.find(c=>c.instanceId==='extra2')?.zone).toBe('hand');
 const first=restored.state.abilityRuntime!.pendingDecision!;
 expect(first.candidates).toEqual(['p2']);
 expect(choose(first.id,[]).ok).toBe(true);
 const second=restored.state.abilityRuntime!.pendingDecision!;
 expect(second.id).not.toBe(first.id);
 const resume=restoreMatchSession(restored.serializeSession(),cfg);
 expect(resume.dispatchPlayerAction('p1',{type:'choose_target',decisionId:second.id,selectedIds:['p2']}).ok).toBe(true);
 expect(resume.state.abilityRuntime!.pendingDecision).toBeUndefined();
});
