import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { loadAuthoringJson } from '../packages/rules/src/ability/loader';
import { advanceAbilityPhase, cardManaCost, initializeAbilityRuntime, initializeActionTurns, projectAbilityState } from '../packages/rules/src/ability/interpreter';
import { createMatchSession, restoreMatchSession } from '../packages/rules/src/match-session';

const raw = JSON.parse(readFileSync(new URL('./bradamante-ring.partial.json', import.meta.url), 'utf8'));
const cfg = { restorePackKind: 'trusted_authoring_fixture' as const, persistenceSecret: 'batch4-ring', persistenceScope: 'batch4:ring' };
const power = (id:string,cost:unknown,attribute='魔术')=>({id,name:id,cardType:'basic_attack',
 cardFace:{attributes:[attribute],basePower:2,cost},playTiming:{phase:'action',window:'controller_play_card_window'},abilities:[]});
const use = {type:'activate_ability',cardInstanceId:'ring',abilityId:'sc-bradamante-2.magecraft-close'} as const;

function board(){
 const m = createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s = m.state, base=s.abilityRuntime!.pack;
 s.modeState={}; s.eventPlacements=[]; s.currentSituationModifiers=[];
 s.round={roundNumber:5,activePhase:'action',prioritySeat:1};
 s.players.forEach((p,i)=>{p.locationId=i<2?'shinto':'miyama_town';});
 s.players[0]!.servantCardId=raw.id; s.players[0]!.mana=8; s.players[1]!.mana=4;
 const loaded=loadAuthoringJson({...raw,cards:[...raw.cards,power('test.ring.native.one',1),
   power('test.ring.native.dynamic',{formula:{op:'add',args:[{var:'round.number'},-1]}}),
   power('test.ring.native.zero',0),power('test.ring.native.expensive',11),power('test.ring.native.strength',2,'力量')]});
 expect(loaded.report).toEqual([]);
 s.cards=s.cards.filter(c=>!s.players.slice(0,3).some(p=>p.id===c.ownerPlayerId)||!['hand','skill','field','attack_area'].includes(c.zone));
 const row=(instanceId:string,definitionId:string,zone:string,ownerPlayerId='p1')=>s.cards.push({
  instanceId,definitionId,zone,ownerPlayerId,controllerPlayerId:ownerPlayerId,
  visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId},
 });
 row('ring',raw.cards[0].id,'skill');row('pair','basic.luck','hand');
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 initializeActionTurns(s);
 const act=(a:Parameters<typeof m.dispatchPlayerAction>[1],ok=true)=>{
  const got=m.dispatchPlayerAction('p1',a);expect(got.ok,JSON.stringify(got.rejection)).toBe(ok);
 };
 act({type:'skip_normal_move'});act({type:'stage_attack_card',cardInstanceId:'ring'});act({type:'stage_attack_card',cardInstanceId:'pair'});act({type:'confirm_staged_attack'});
 act(use,false);
 const add=(id:string,def:string,owner='p2',faceDown=false,active=true)=>{
   row(id,'test.ring.native.'+def,'attack_area',owner);
   s.abilityRuntime!.cardState[id]={active,faceDown,playedRound:5,paidManaOnPlay:0};
 };
 add('own','one','p1');add('opponent','dynamic');add('zero','zero');add('expensive','expensive');
 add('nonmagic','strength');add('hidden','one','p2',true);add('inactive','one','p2',false,false);add('outside','one','p3');
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;s.players[0]!.mana=6;
 expect(cardManaCost(s,'opponent')).toBe(4);
 return {m,s,act};
}

it('projects current costs privately and restores an actual combat choice without double charge',()=>{
 const {m,s,act}=board();act(use);
 const p=s.abilityRuntime!.pendingDecision!;
 expect([...p.candidates].sort()).toEqual(['opponent','own']);
 expect(projectAbilityState(s,'p1').pendingDecision?.playBudget).toEqual({mana:6,costs:{opponent:4,own:1}});
 expect(projectAbilityState(s,'p2').pendingDecision).toBeUndefined();
 expect(s.players[0]!.mana).toBe(6);
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 const choose=(who:string,selectedIds:string[])=>restored.dispatchPlayerAction(who,{type:'choose_target',decisionId:p.id,selectedIds});
 expect(choose('p2',['opponent']).ok).toBe(false);
 for(const ids of [[],['zero'],['expensive'],['nonmagic'],['hidden'],['inactive'],['outside'],['own','opponent'],['own','own']]){
  expect(choose('p1',ids).ok).toBe(false);
  expect(restored.state.players[0]!.mana).toBe(6);
 }
 const result=choose('p1',['opponent']);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(restored.state.players[0]!.mana).toBe(2);
 expect(restored.state.abilityRuntime!.cardState.opponent?.active).toBe(false);
 expect(restored.state.abilityRuntime!.cardState.own?.active).toBe(true);
 const settled=restoreMatchSession(restored.serializeSession(),cfg);
 expect(settled.dispatchPlayerAction('p1',{type:'choose_target',decisionId:p.id,selectedIds:['opponent']}).ok).toBe(false);
 expect(settled.state.players[0]!.mana).toBe(2);
});

it.each([3,0])('rechecks the selected attack current cost at commit (%i)',cost=>{
 const {m,s,act}=board();act(use); const p=s.abilityRuntime!.pendingDecision!;
 s.round.roundNumber=cost+1;
 const result=m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:p.id,selectedIds:['opponent']});
 expect(result.ok,JSON.stringify(result.rejection)).toBe(cost>0);
 expect(s.players[0]!.mana).toBe(cost>0?6-cost:6);
 expect(s.abilityRuntime!.cardState.opponent?.active).toBe(cost===0);
});

it('lets the controller pay for their own Magic; no activation if no legal target remains',()=>{
 const {s,act}=board();
 s.abilityRuntime!.cardState.opponent!.active=false;act(use);
 const p=s.abilityRuntime!.pendingDecision!;expect(p.candidates).toEqual(['own']);
 act({type:'choose_target',decisionId:p.id,selectedIds:['own']});expect(s.players[0]!.mana).toBe(5);
 expect(s.abilityRuntime!.cardState.own?.active).toBe(false);
 act(use,false);
});

it('rejects broader use of selected-card costs at authoring time',()=>{
 const archive=structuredClone(raw);
 archive.cards[0].abilities[0].targets[0].count.min=0;
 expect(loadAuthoringJson(archive).report).not.toEqual([]);
});
