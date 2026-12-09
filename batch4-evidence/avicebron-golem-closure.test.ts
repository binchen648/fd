import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,isCanonicalGenericPendingDecisionForRestore,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';

const read=(n:string)=>JSON.parse(readFileSync(new URL('./'+n,import.meta.url),'utf8'));
const raw=read('avicebron-golem-closure.candidate.json');
const crown=read('avicebron-crown.partial.json').cards[0];
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-golem-close',persistenceScope:'batch4:golem-close'};
const retime={type:'activate_ability',cardInstanceId:'numerology',abilityId:'sc-avicebron-1.defer-golem-close'} as const;
function board(opponents=2,copies=3){
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack,loaded=loadAuthoringJson({...raw,cards:[...raw.cards,crown]});
 expect(loaded.report).toEqual([]);
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'battle',prioritySeat:1,startingSeat:1};
 s.players.forEach((p,i)=>{p.locationId=i<=opponents?'shinto':'magic_workshop';p.mana=5;});
 s.players[0]!.servantCardId=raw.id;
 const make=(instanceId:string,definitionId:string,ownerPlayerId='p1')=>({instanceId,definitionId,zone:'attack_area',
  ownerPlayerId,controllerPlayerId:ownerPlayerId,visibility:{scope:'public' as const}});
 s.cards=[make('numerology',raw.cards[0].id),make('crown',crown.id),make('unrelated','card.carda1'),
  ...['g1','g2','g3'].slice(0,copies).map((id,i)=>make(id,raw.cards[1+i%2].id))];
 s.players.filter(p=>p.id!=='p1'&&p.locationId==='shinto').forEach(p=>s.cards.push(make(p.id+'-attack','card.cardq1',p.id)));
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 for (const c of s.cards)s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:1};
 return m;
}
function pass(m:ReturnType<typeof board>){
 const actor=m.projectToClientState().priorityPlayerId!;
 const result=m.passPriority(actor);
 expect(result.ok,JSON.stringify({actor,rejection:result.rejection})).toBe(true);
}
const isActive=(m:ReturnType<typeof board>,id:string)=>m.state.abilityRuntime!.cardState[id]?.active===true;
const remaining=(m:ReturnType<typeof board>)=>['g1','g2','g3'].filter(id=>isActive(m,id));
const pending=(m:ReturnType<typeof board>)=>m.state.abilityRuntime!.pendingDecision!;
function choose(m:ReturnType<typeof board>,id:string,selectedIds:string[],who='p1'){
 return m.dispatchPlayerAction(who,{type:'choose_target',decisionId:id,selectedIds});
}
it.each([false,true])('golem counts two opponents once; delay changes only the close boundary (%s)',delayed=>{
 let m=board();
 if(delayed){
  const r=m.dispatchPlayerAction('p1',retime);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  expect(m.dispatchPlayerAction('p1',retime).ok).toBe(false);
  m=restoreMatchSession(m.serializeSession(),cfg);
 }
 pass(m);
 if(delayed){
  expect(pending(m)).toBeUndefined();
  expect(remaining(m)).toEqual(['g1','g2','g3']);
  processAbilityEvent(m.state,{id:'unverified-terminal',type:'after_battle_ended'});
  expect(remaining(m)).toHaveLength(3);
  for(let i=0;i<16&&!pending(m)&&m.state.round.activePhase==='battle';i++)pass(m);
  expect(Object.values(m.state.abilityRuntime!.trustedBattleResultSnapshots??{}).some(x=>x.battlefieldId==='shinto')).toBe(true);
 }else{
  expect(Object.values(m.state.abilityRuntime!.trustedBattleResultSnapshots??{})).toHaveLength(0);
 }
 const d=pending(m)!;
 expect(d).toMatchObject({controllerId:'p1',min:2,max:2,candidates:['g1','g2','g3']});
 expect(remaining(m)).toHaveLength(3);
 const altered=structuredClone(d);altered.max=1;
 expect(isCanonicalGenericPendingDecisionForRestore(m.state,altered)).toBe(false);
 m=restoreMatchSession(m.serializeSession(),cfg);
 for(const [ids,who] of [[['g1'],'p1'],[['g1','g1'],'p1'],[['g1','crown'],'p1'],[['g1','g2'],'p2']] as const){
  expect(choose(m,d.id,[...ids],who).ok).toBe(false);
  expect(remaining(m)).toHaveLength(3);
 }
 const settled=choose(m,d.id,['g1','g2']);
 expect(settled.ok,JSON.stringify(settled.rejection)).toBe(true);
 expect(remaining(m)).toEqual(['g3']);
 expect(choose(m,d.id,['g1','g2']).ok).toBe(false);
 expect(isActive(m,'crown')).toBe(true);
 if(!delayed){
  for(let i=0;i<16&&m.state.round.activePhase==='battle';i++)pass(m);
 }
 expect(m.state.round.activePhase).toBe('round_end');
 const again=restoreMatchSession(m.serializeSession(),cfg);
 expect(remaining(again)).toEqual(['g3']);
 expect(again.state.cards.find(c=>c.instanceId==='g1')?.zone).toBe('discard');
});
it('zero engaged opponents closes nothing, and if fewer cards than opponents all eligible non-skills close',()=>{
 const alone=board(0);pass(alone);
 expect(pending(alone)).toBeUndefined();expect(remaining(alone)).toHaveLength(3);
 const short=board(2,1);pass(short);
 expect(pending(short)).toBeUndefined();expect(remaining(short)).toHaveLength(0);
 expect(isActive(short,'crown')).toBe(true);
});

it('closed battlefield does not create engagement quota or a cleanup request',()=>{
 const m=board(2,3);
 m.state.modeState={closedLocations:['shinto']};
 pass(m);
 expect(pending(m)).toBeUndefined();expect(remaining(m)).toHaveLength(3);
 expect(m.state.abilityRuntime!.abilityUsage['golem-close:1:p1:due']).toBeUndefined();
});
it('loader does not broaden generic own-close or allow changing the approved Golem scope',()=>{
 const bad=structuredClone(raw);
 const closure=bad.cards[1].abilities.at(-1);
 closure.targets[0].count.max=7;
 const retiming=bad.cards[0].abilities.at(-1);
 retiming.effects=[{type:'adjust_mana',amount:1}];
 expect(loadAuthoringJson(bad).report).toEqual(expect.arrayContaining([
  expect.objectContaining({reason:'Close requires a declared card target and an accepted selector/envelope'}),
  expect.objectContaining({reason:'Invalid Golem retiming declaration'}),
 ]));
});
