import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';

const raw=JSON.parse(readFileSync(new URL('./kagetora-biten.partial.json',import.meta.url),'utf8'));
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-kagetora-biten-test',persistenceScope:'batch4:kagetora-biten'};
const seats=['p1','p2','p3','p4','p5','p6','p7'];
const scenarios=[
 {label:'hand below skill minimum',mana:10,hand:true,skill:false},
 {label:'no payable hand or skill',mana:10,hand:false,skill:false},
 {label:'exactly 8 remaining allows skill',mana:15,hand:false,skill:true},
 {label:'7 remaining denies skill',mana:14,hand:false,skill:false},
 {label:'both zones can appear together',mana:15,hand:true,skill:true},
];
it.each(scenarios)('Biten uses a separate face-up paid effect play: $label',({mana,hand,skill})=>{
 const postPlayMana=mana-7;
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:seats});
 const s=m.state,base=s.abilityRuntime!.pack;
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1};
 s.players[0]!.servantCardId=raw.id;
 s.players[0]!.mana=mana;
 s.players[0]!.locationId='shinto';s.players[1]!.locationId='shinto';
 const probe=(id:string,cost:number,basePower:number)=>({id,name:id,cardType:'basic_attack',
  cardFace:{cost,basePower,attributes:['力量']},playTiming:{phase:'action',window:'controller_play_card_window'},abilities:[]});
 const loaded=loadAuthoringJson({...raw,cards:[...raw.cards,probe('fixture.test-biten-3',2,3),
   probe('fixture.test-biten-4',0,4),probe('fixture.test-biten-companion',1,2),probe('fixture.test-biten-expensive',9,3),
   {...probe('fixture.test-biten-skill',2,3),cardType:'servant_skill',playRequirements:[{type:'skill_zone_mana_at_least',value:8}]}]});
 expect(loaded.report).toEqual([]);
 const add=(instanceId:string,definitionId:string,zone:string,ownerPlayerId='p1')=>s.cards.push({
  instanceId,definitionId,zone,ownerPlayerId,controllerPlayerId:ownerPlayerId,visibility:{scope:'owner_only',ownerPlayerId},
 });
 s.cards=s.cards.filter(c=>!['p1','p2'].includes(c.ownerPlayerId)||!['hand','skill','field','attack_area'].includes(c.zone));
 add('biten',raw.cards[0].id,'skill');
 add('pair','fixture.test-biten-companion','hand');
 add('only-legal','fixture.test-biten-3',hand?'hand':'deck');
 add('own-skill','fixture.test-biten-skill','skill');
 add('foreign-skill','fixture.test-biten-skill','skill','p2');
 add('too-strong','fixture.test-biten-4','hand');
 add('too-expensive','fixture.test-biten-expensive','hand');
 add('others','fixture.test-biten-3','hand','p2');
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 initializeActionTurns(s);
 const command=(a:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const got=m.dispatchPlayerAction('p1',a);expect(got.ok,JSON.stringify(got.rejection)).toBe(true);
 };
 command({type:'skip_normal_move'});
 command({type:'stage_attack_card',cardInstanceId:'biten'});
 command({type:'stage_attack_card',cardInstanceId:'pair'});
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 command({type:'confirm_staged_attack'});
 expect(s.players[0]!.mana).toBe(postPlayMana);
 if(!hand&&!skill){
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(s.cards.find(c=>c.instanceId==='own-skill')?.zone).toBe('skill');
  return;
 }
 const d=s.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toEqual([...(hand?['only-legal']:[]),...(skill?['own-skill']:[])]);
 const chosen=skill?'own-skill':'only-legal';
 expect([d.min,d.max]).toEqual([1,1]);
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 const choose=(playerId:string,selectedIds:string[])=>restored.dispatchPlayerAction(playerId,{type:'choose_target',decisionId:d.id,selectedIds});
 for(const wrong of [[],['too-strong'],['too-expensive'],['others'],['foreign-skill'],...(!skill?[['own-skill']]:[])])expect(choose('p1',wrong).ok).toBe(false);
 expect(choose('p2',[chosen]).ok).toBe(false);
 expect(restored.state.players[0]!.mana).toBe(postPlayMana);
 expect(choose('p1',[chosen]).ok).toBe(true);
 expect(restored.state.players[0]!.mana).toBe(postPlayMana-2);
 expect(restored.state.cards.find(c=>c.instanceId===chosen)?.zone).toBe('attack_area');
 expect(restored.state.abilityRuntime!.cardState[chosen]).toMatchObject({faceDown:false,paidManaOnPlay:2});
 expect(choose('p1',[chosen]).ok).toBe(false);
});
