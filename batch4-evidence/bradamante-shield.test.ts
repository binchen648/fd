import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {advanceAbilityPhase,initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';
const raw=JSON.parse(readFileSync(new URL('./bradamante-shield.partial.json',import.meta.url),'utf8'));
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-shield',persistenceScope:'batch4:shield'};
const fixture=(id:string,cardType:string,cost:number)=>({id,name:id,cardType,cardFace:{attributes:['力量'],cost,basePower:2},
 playTiming:{phase:'action',window:'controller_play_card_window'},abilities:[]});
it.each([6,5])('Shield combat face-up payment with %s mana, including remaining normal attack fee',mana=>{
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack;
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1};
 s.players[0]!.servantCardId=raw.id;s.players[0]!.mana=8;
 s.players[0]!.locationId='shinto';s.players[1]!.locationId='shinto';
 const loaded=loadAuthoringJson({...raw,cards:[...raw.cards,fixture('test.shield.basic','basic_attack',2),fixture('test.shield.nonbasic','servant_deck_card',0)]});
 expect(loaded.report).toEqual([]);
 s.cards=s.cards.filter(c=>!['p1','p2'].includes(c.ownerPlayerId)||!['hand','skill','field','attack_area'].includes(c.zone));
 const add=(instanceId:string,definitionId:string,zone:string,ownerPlayerId='p1')=>s.cards.push({
  instanceId,definitionId,zone,ownerPlayerId,controllerPlayerId:ownerPlayerId,visibility:{scope:'owner_only',ownerPlayerId},
 });
 add('shield',raw.cards[0].id,'skill');add('pair','basic.luck','hand');
 add('eligible','test.shield.basic','hand');add('nonbasic','test.shield.nonbasic','hand');add('foreign','test.shield.basic','hand','p2');
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 initializeActionTurns(s);
 const act=(a:Parameters<typeof m.dispatchPlayerAction>[1],ok=true)=>{const got=m.dispatchPlayerAction('p1',a);expect(got.ok,JSON.stringify(got.rejection)).toBe(ok);};
 const use={type:'activate_ability',cardInstanceId:'shield',abilityId:'sc-bradamante-3.activate-reveal-basic'} as const;
 act({type:'skip_normal_move'});act({type:'stage_attack_card',cardInstanceId:'shield'});act({type:'stage_attack_card',cardInstanceId:'pair'});
 act({type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 act(use,false);
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;s.players[0]!.mana=mana;
 act(use,mana===6);
 if(mana===5){
  expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
  expect(s.players[0]!.mana).toBe(5);
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  return;
 }
 expect(s.players[0]!.mana).toBe(2);
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 const pending=s.abilityRuntime!.pendingDecision!;
 expect(pending.candidates).toEqual(['eligible']);
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 const choose=(pid:string,selectedIds:string[])=>restored.dispatchPlayerAction(pid,{type:'choose_target',decisionId:pending.id,selectedIds});
 expect(choose('p2',['eligible']).ok).toBe(false);
 expect(choose('p1',['nonbasic']).ok).toBe(false);
 expect(choose('p1',['foreign']).ok).toBe(false);
 expect(choose('p1',['eligible']).ok).toBe(true);
 expect(restored.state.players[0]!.mana).toBe(0);
 expect(restored.state.cards.find(c=>c.instanceId==='eligible')?.zone).toBe('attack_area');
 expect(restored.state.abilityRuntime!.cardState.eligible).toMatchObject({faceDown:false,paidManaOnPlay:2});
 expect(choose('p1',['eligible']).ok).toBe(false);
});
