
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {stageBattleTerminalEvent,flushBattleTerminalEvent} from '../packages/rules/src/ability/battle-terminal';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
const id='servant.shuten.skill.sc-shuten-1';
it('places at another battlefield on paid confirmation, quotes +2 locally, and returns at round end',()=>{
 const raw=JSON.parse(readFileSync('batch3-evidence/shuten-source-bound.json','utf8'));
 const source=raw.cards.find((c:{id:string})=>c.id===id);

 const deck={id:'fixture.card',name:'Test',cardType:'basic_attack',cardFace:{attributes:['力量'],cost:1,basePower:1},
  playTiming:{phase:'action',window:'controller_play_card_window'},abilities:[]};
 const pack=rules.loadAuthoringJson({...raw,cards:[source,deck]});
 expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2,3,4]});
 s.players[0]!.servantCardId='servant.shuten';
 s.players[0]!.mana=4;s.players[0]!.locationId='miyama_town';
 s.players[1]!.locationId='shinto';s.players[2]!.locationId='miyama_town';s.players[3]!.locationId='shinto';
 s.round.activePhase='preparation';s.round.prioritySeat=1;
 s.cards=[['source',id,'p1'],['self',deck.id,'p1'],['guest',deck.id,'p2'],['away',deck.id,'p3']].map(([instanceId,def,owner])=>({
   instanceId:instanceId!,definitionId:def!,ownerPlayerId:owner!,controllerPlayerId:owner!,zone:instanceId==='source'?'skill':'hand',
   visibility:{scope:'owner_only',ownerPlayerId:owner!},
 }));
 rules.initializeAbilityRuntime(s,pack);
 const action={type:'activate_ability',cardInstanceId:'source',abilityId:'sc-shuten-1.place-banquet'} as const;
 const send=(a:Parameters<typeof rules.dispatchAbilityCommand>[2])=>{const r=rules.dispatchAbilityCommand(s,'p1',a);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
 expect(rules.getLegalActions(s,'p1')).toContainEqual(action);send(action);
 expect(s.players[0]!.mana).toBe(4);
 const d=s.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toContain('shinto');expect(d.candidates).not.toContain('magic_workshop');
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['magic_workshop']}).ok).toBe(false);
 send({type:'choose_target',decisionId:d.id,selectedIds:['shinto']});
 expect(s.players[0]!.mana).toBe(2);
 expect(s.abilityRuntime!.cardState.source?.boardLocationId).toBe('shinto');
 expect(['self','guest','away'].map(card=>rules.cardManaCost(s,card))).toEqual([1,3,1]);
 rules.advanceAbilityPhase(s,'battle');
 const read=()=>s.players.slice(0,4).map(p=>p.vp), before=read(), phase='battle-phase:'+s.round.roundNumber;
 rules.processAbilityEvent(s,{id:'fake-terminal',type:'after_battle_ended',battlePhaseResolutionId:phase});
 expect(read()).toEqual(before);
 const t=stageBattleTerminalEvent(s,{battlePhaseResolutionId:phase,battleIds:[],resultIds:[],scoringReceiptIds:[],
   battleParticipantIds:['p2'],battleOutcomes:[]})!;
 expect(flushBattleTerminalEvent(s)?.id).toBe(t.id);
 const after=before.map((vp,i)=>vp+(i===1||i===3?1:0));
 expect(read()).toEqual(after);
 rules.processAbilityEvent(s,t);expect(read()).toEqual(after);
 // A nominal phase event must not return the card before the actual phase.
 rules.processAbilityEvent(s,{id:'early-round-end',type:'round_end'});
 expect(s.cards.find(c=>c.instanceId==='source')?.zone).toBe('field');
 expect(s.abilityRuntime!.cardState.source?.active).toBe(true);
 rules.advanceAbilityPhase(s,'round_end');
 expect(s.cards.find(c=>c.instanceId==='source')?.zone).toBe('skill');
 expect(rules.cardManaCost(s,'guest')).toBe(1);
 expect(s.cards.find(c=>c.instanceId==='source')?.visibility).toEqual({scope:'owner_only',ownerPlayerId:'p1'});
 expect(s.abilityRuntime!.cardState.source?.active).toBe(false);
 expect(s.abilityRuntime!.cardState.source?.boardLocationId).toBeUndefined();
});
