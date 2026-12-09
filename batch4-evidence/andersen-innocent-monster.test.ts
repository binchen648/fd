import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';
import {getTotalPowerBreakdowns} from '../packages/rules/src/core/combat-resolver';

const raw=JSON.parse(readFileSync(new URL('./andersen-innocent-monster.candidate.json',import.meta.url),'utf8'));
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-andersen-monster',persistenceScope:'batch4:andersen-monster'};
const use={type:'activate_ability',cardInstanceId:'monster',abilityId:'sc-andersen-3.action-power'} as const;
function fixture(){
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack;
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1};
 s.players[0]!.servantCardId=raw.id;
 s.players[0]!.mana=15;
 s.players[0]!.locationId='shinto';s.players[1]!.locationId='shinto';
 s.players[2]!.status='eliminated';
 const loaded=loadAuthoringJson(raw);
 expect(loaded.report).toEqual([]);
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['skill','hand','field','attack_area'].includes(c.zone));
 for (const [instanceId,definitionId,zone] of [['monster',raw.cards[0].id,'skill'],['pair','basic.luck','hand']]) {
  s.cards.push({instanceId,definitionId,zone,ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 }
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 initializeActionTurns(s);
 const act=(action:Parameters<typeof m.dispatchPlayerAction>[1],ok=true,pid='p1')=>{
  const result=m.dispatchPlayerAction(pid,action);expect(result.ok,JSON.stringify(result.rejection)).toBe(ok);
 };
 act(use,false);
 act({type:'skip_normal_move'});
 act({type:'stage_attack_card',cardInstanceId:'monster'});
 act({type:'stage_attack_card',cardInstanceId:'pair'});
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 act({type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 return {m,s,act};
}
const delta=(s:ReturnType<typeof fixture>['s'],playerId:string)=>
 getTotalPowerBreakdowns(s,{playerId,totalPower:0}).filter(x=>x.label==='monster.total_power').reduce((sum,x)=>sum+x.value,0);
it.each([{mana:15,amount:12,recipient:'p2'},{mana:4,amount:4,recipient:'p1'},{mana:7,amount:3,recipient:'p4'},{mana:0,amount:0,recipient:'p4'}])(
 'Innocent Monster pays $amount and gives exactly that total power only to $recipient', ({mana,amount,recipient})=>{
 const {m,s,act}=fixture();
 s.players[0]!.mana=mana;
 expect(delta(s,'p1')).toBe(0);expect(delta(s,recipient)).toBe(0);
 act(use,true);
 const first=s.abilityRuntime!.pendingDecision!;
 expect(first.candidates).toEqual(Array.from({length:Math.min(12,mana)+1},(_,n)=>'pay-'+n));
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 const choose=(session:typeof m,id:string,selection:string,pid='p1')=>session.dispatchPlayerAction(pid,{type:'choose_target',decisionId:id,selectedIds:[selection]});
 expect(choose(restored,first.id,'pay-13').ok).toBe(false);
 if(mana<12)expect(choose(restored,first.id,'pay-'+(mana+1)).ok).toBe(false);
 const a=choose(restored,first.id,'pay-'+amount);
 expect(a.ok,JSON.stringify(a.rejection)).toBe(true);
 const second=restored.state.abilityRuntime!.pendingDecision!;
 expect(second.target.id).toBe('recipient');
 expect(second.candidates).toContain('p1');expect(second.candidates).toContain('p2');expect(second.candidates).not.toContain('p3');
 expect(restored.state.players[0]!.mana).toBe(mana-amount);
 expect(delta(restored.state,recipient)).toBe(0);
 const final=restoreMatchSession(restored.serializeSession(),cfg);
 expect(choose(final,second.id,recipient,'p2').ok).toBe(false);
 expect(choose(final,second.id,'p3').ok).toBe(false);
 expect(final.state.players[0]!.mana).toBe(mana-amount);
 const b=choose(final,second.id,recipient);expect(b.ok,JSON.stringify(b.rejection)).toBe(true);
 expect(final.state.players[0]!.mana).toBe(mana-amount);
 for(const pid of ['p1','p2','p4','p5','p6','p7'])expect(delta(final.state,pid)).toBe(pid===recipient?amount:0);
 expect(choose(final,second.id,recipient).ok).toBe(false);
 expect(final.dispatchPlayerAction('p1',use).ok).toBe(false);
 const completed=restoreMatchSession(final.serializeSession(),cfg);
 expect(delta(completed.state,recipient)).toBe(amount);
 completed.state.round.roundNumber=2;
 advanceAbilityPhase(completed.state,'preparation');
 expect(delta(completed.state,recipient)).toBe(0);
});
it('cannot open the action during battle',()=>{
 const {s,act}=fixture();
 advanceAbilityPhase(s,'battle');
 act(use,false);
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
});
