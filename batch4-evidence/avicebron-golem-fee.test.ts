import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,initializeActionTurns,advanceAbilityPhase,cardManaCost} from '../packages/rules/src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';

const draft=JSON.parse(readFileSync(new URL('./avicebron-golem-fee.partial.json',import.meta.url),'utf8'));
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-golem-fee',persistenceScope:'batch4:golem-fee'};
function board(two:boolean){
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack;
 const loaded=loadAuthoringJson(draft);
 expect(loaded.report).toEqual([]);
 const [lesser,common]=draft.cards.map((c:{id:string})=>c.id);
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1,startingSeat:1};
 s.players[0]!.servantCardId=draft.id;s.players[0]!.locationId='shinto';s.players[1]!.locationId='shinto';
 s.players[0]!.mana=4;
 const add=(instanceId:string,definitionId:string,zone:string,ownerPlayerId='p1')=>
  ({instanceId,definitionId,zone,ownerPlayerId,controllerPlayerId:ownerPlayerId,visibility:{scope:'owner_only' as const,ownerPlayerId}});
 s.cards=[add('source',lesser,'hand'),add('pair',two?common:'basic.luck','hand'),add('next',common,'hand'),add('lesser-else',lesser,'hand'),
  add('spare','basic.luck','hand'),add('opponent',common,'hand','p2'),add('discarded',common,'discard'),add('in-skill',lesser,'skill')];
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 initializeActionTurns(s);
 return m;
}
function play(m:ReturnType<typeof board>,first:string,second:string){
 const act=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const got=m.dispatchPlayerAction('p1',c);expect(got.ok,JSON.stringify({c,rejection:got.rejection})).toBe(true);
 };
 act({type:'skip_normal_move'});
 act({type:'stage_attack_card',cardInstanceId:first});act({type:'stage_attack_card',cardInstanceId:second});
 act({type:'confirm_staged_attack'});
}
it.each([false,true])('actual first-round play leaves %s second fee source and inherited fees charge normally',(two)=>{
 const m=board(two),s=m.state;
 expect(cardManaCost(s,'next')).toBe(0);
 play(m,'source','pair');
 expect(s.players[0]!.mana).toBe(4);
 const quotes=(state:typeof s,n:number)=>{
  expect(cardManaCost(state,'next')).toBe(n);expect(cardManaCost(state,'lesser-else')).toBe(n);
  for(const id of ['opponent','discarded','in-skill','spare'])expect(cardManaCost(state,id)).toBe(0);
 };
 const n=two?2:1;
 quotes(s,n);
 const saved=restoreMatchSession(m.serializeSession(),cfg);
 quotes(saved.state,n);
 // Source cards were actually staged and have no battlefield anchor. Controller movement must not disable their hand aura.
 saved.state.players[0]!.locationId='miyama_town';
 quotes(saved.state,n);
 advanceAbilityPhase(saved.state,'round_end');
 advanceAbilityPhase(saved.state,'action',2);saved.state.round.prioritySeat=1;
 initializeActionTurns(saved.state);
 saved.state.players[0]!.mana=4;
 quotes(saved.state,n);
 play(saved,'next','spare');
 expect(saved.state.players[0]!.mana).toBe(4-n);
 expect(saved.state.abilityRuntime!.cardState.next?.paidManaOnPlay).toBe(n);
});
it('inactive, closed and anchored-at-a-different-location behavior of the existing scope',()=>{
 const m=board(false),s=m.state;
 play(m,'source','pair');
 expect(cardManaCost(s,'next')).toBe(1);
 const physical=s.abilityRuntime!.cardState.source!;
 physical.boardLocationId='miyama_town';
 expect(cardManaCost(s,'next')).toBe(0); // documented near-match limit, not an Avicebron ruling
 delete physical.boardLocationId;
 expect(cardManaCost(s,'next')).toBe(1);
 physical.active=false;
 expect(cardManaCost(s,'next')).toBe(0);
});
