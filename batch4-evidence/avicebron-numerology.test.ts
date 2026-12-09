import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,advanceAbilityPhase} from '../packages/rules/src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';

const raw=JSON.parse(readFileSync(new URL('./avicebron-numerology.partial.json',import.meta.url),'utf8'));
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-numerology',persistenceScope:'batch4:numerology'};
const use={type:'activate_ability',cardInstanceId:'s1',abilityId:'sc-avicebron-1.scout-numerology'} as const;
function fixture(eligible=4){
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack;
 const encoded=structuredClone(raw);
 encoded.cards.push({...raw.cards[0],id:'fixture.nonbasic-magecraft',name:'Nonbasic Magic',cardType:'servant_deck_card',
   cardFace:{typeLabel:'魔术',attributes:['魔术'],cost:1,basePower:2},abilities:[]});
 const loaded=loadAuthoringJson(encoded);
 expect(loaded.report).toEqual([]);
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'advance',prioritySeat:1,startingSeat:1};
 s.players[0]!.servantCardId=raw.id;
 s.players[0]!.mana=1;
 const add=(instanceId:string,definitionId:string,zone:string,ownerPlayerId='p1',controllerPlayerId=ownerPlayerId)=>
  ({instanceId,definitionId,zone,ownerPlayerId,controllerPlayerId,visibility:{scope:'owner_only' as const,ownerPlayerId}});
 s.cards=[add('s1',raw.cards[0].id,'skill'),...[
   add('spell1','card.carda1','hand'),add('spell2','card.carda2','hand'),
   add('remote1','basic.preparation','hand'),add('remote2','basic.preparation','hand'),
 ].slice(0,eligible),add('special','basic.luck','hand'),add('skill-magic','fixture.nonbasic-magecraft','hand'),
 add('foreign','card.carda1','hand','p2','p1'),add('not-hand','card.carda1','discard')];
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 return m;
}
it.each([['spell1','spell2'],['spell1','remote1'],['remote1','remote2']])('Scout discards %s + %s and awards 2 mana once',(first,second)=>{
 const m=fixture();
 const command=m.dispatchPlayerAction('p1',use);
 expect(command.ok,JSON.stringify(command.rejection)).toBe(true);
 const d=m.state.abilityRuntime!.pendingDecision!;
 expect(d.min).toBe(2);expect(d.max).toBe(2);
 expect([...d.candidates].sort()).toEqual(['remote1','remote2','spell1','spell2']);
 expect(m.state.players[0]!.mana).toBe(1);
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 const select=(selectedIds:string[],player='p1')=>restored.dispatchPlayerAction(player,{type:'choose_target',decisionId:d.id,selectedIds});
 expect(select([first,second],'p2').ok).toBe(false);
 for(const bad of [[first],[first,first],[first,'skill-magic'],[first,'special'],[first,'foreign'],[first,'not-hand']]){
  expect(select(bad).ok).toBe(false);
  expect(restored.state.players[0]!.mana).toBe(1);
 }
 const paid=select([first,second]);expect(paid.ok,JSON.stringify(paid.rejection)).toBe(true);
 expect(restored.state.players[0]!.mana).toBe(3);
 expect(restored.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='discard').map(c=>c.instanceId).sort()).toEqual([first,second,'not-hand'].sort());
 expect(restored.state.cards.find(c=>c.instanceId==='s1')?.zone).toBe('skill');
 expect(restored.state.abilityRuntime!.revealedServants).not.toContain('p1');
 expect(select([first,second]).ok).toBe(false);
 expect(restored.dispatchPlayerAction('p1',use).ok).toBe(false);
 expect(restoreMatchSession(restored.serializeSession(),cfg).state.players[0]!.mana).toBe(3);
});
it('cannot open with only one eligible card, wrong stage, or wrong controller',()=>{
 const short=fixture(1), ready=fixture();
 expect(short.dispatchPlayerAction('p1',use).ok).toBe(false);
 expect(short.state.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(ready.dispatchPlayerAction('p2',use).ok).toBe(false);
 advanceAbilityPhase(ready.state,'battle');
 expect(ready.dispatchPlayerAction('p1',use).ok).toBe(false);
 expect(ready.state.players[0]!.mana).toBe(1);
});
