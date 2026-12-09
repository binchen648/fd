import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';

const raw=JSON.parse(readFileSync(new URL('./gilles-water-demon.partial.json',import.meta.url),'utf8'));
const source=raw.cards[0];
const drawId='sc-gilles-1.same-batch-magecraft-draw';
const companionId='fixture.gilles-test-companion';
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-gilles-water-test',persistenceScope:'batch4:gilles-water-test'};
const seats=['p1','p2','p3','p4','p5','p6','p7'];
const scenarios=[
 {label:'basic Magecraft',attrs:['魔术'],type:'basic_attack',faceDown:false,draws:1},
 {label:'servant deck Magecraft',attrs:['魔术'],type:'servant_deck_card',faceDown:false,draws:1},
 {label:'non-Magecraft (including earlier own and opponent Magic)',attrs:['力量'],type:'basic_attack',faceDown:false,draws:0},
 {label:'face-down Magecraft',attrs:['魔术'],type:'basic_attack',faceDown:true,draws:0},
] as const;

it.each(scenarios)('Water Demon draws only with a face-up Magecraft companion in the same play: $label',(c)=>{
 const session=createMatchSession({...cfg,seed:20261206,humanPlayerIds:seats});
 const s=session.state, pack=s.abilityRuntime!.pack;
 s.modeState={};
 s.eventPlacements=[];
 s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1};
 s.players[0]!.mana=8;
 s.players[0]!.servantCardId=raw.id;
 s.players[0]!.locationId='shinto';
 s.players[1]!.locationId='shinto';
 const loaded=loadAuthoringJson(raw);
 expect(loaded.report).toEqual([]);
 const companion=loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'fixture.gilles-water-pair',cards:[
   {id:companionId,name:'Rule test companion',cardType:c.type,cardFace:{cost:1,basePower:2,attributes:c.attrs},playTiming:{phase:'action',window:'controller_play_card_window'},abilities:[]},
   {id:'fixture.gilles-prior-magecraft',name:'Earlier unrelated Magic',cardType:'basic_attack',cardFace:{cost:0,basePower:2,attributes:['魔术']},playTiming:{phase:'action',window:'controller_play_card_window'},abilities:[]},
 ]});
 expect(companion.report).toEqual([]);
 const row=(instanceId:string,definitionId:string,zone:'skill'|'hand'|'deck'|'attack_area',ownerPlayerId='p1')=>({
   instanceId,definitionId,zone,ownerPlayerId,controllerPlayerId:ownerPlayerId,
   visibility:zone==='attack_area'?{scope:'public' as const}:{scope:'owner_only' as const,ownerPlayerId},
 });
 s.cards=s.cards.filter(card=>card.ownerPlayerId!=='p1'||!['skill','hand','deck','attack_area'].includes(card.zone));
 s.cards.push(row('water',source.id,'skill'),row('companion',companionId,'hand'),row('draw-exact',companionId,'deck'),
   row('prior','fixture.gilles-prior-magecraft','attack_area'),row('other','fixture.gilles-prior-magecraft','attack_area','p2'));
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards,...companion.cards},characters:{...pack.characters,...loaded.characters}});
 for(const id of ['prior','other'])s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:1};
 initializeActionTurns(s);
 const command=(action:Parameters<typeof session.dispatchPlayerAction>[1])=>{
  const result=session.dispatchPlayerAction('p1',action);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 };
 command({type:'skip_normal_move'});
 command({type:'stage_attack_card',cardInstanceId:'water'});
 command({type:'stage_attack_card',cardInstanceId:'companion',faceDown:c.faceDown});
 expect(s.cards.find(card=>card.instanceId==='draw-exact')?.zone).toBe('deck');
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 command({type:'confirm_staged_attack'});
 expect(s.players[0]!.mana).toBe(c.faceDown?4:3);
 expect(s.cards.find(card=>card.instanceId==='water')?.zone).toBe('attack_area');
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 const check=(state:typeof s)=>{
  expect(state.cards.find(card=>card.instanceId==='draw-exact')?.zone).toBe(c.draws?'hand':'deck');
  expect(state.abilityRuntime!.events.filter(e=>e.type==='cards_drawn'&&e.abilityId===drawId)).toHaveLength(c.draws);
 };
 check(s);
 const restored=restoreMatchSession(session.serializeSession(),cfg);
 check(restored.state);
 expect(restored.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}).ok).toBe(false);
 check(restored.state);
});


const colorProbeId='fixture.gilles.water-extra-color';
it('the old color override can finish early or recolor unrelated attacks, even when given the play target',()=>{
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:seats});
 const s=m.state, pack=s.abilityRuntime!.pack;
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1};
 s.players[0]!.servantCardId=raw.id;s.players[0]!.mana=10;
 s.players[0]!.locationId='shinto';s.players[1]!.locationId='shinto';
 const attack={id:companionId,name:'Magecraft probe',cardType:'basic_attack',
  cardFace:{cost:1,basePower:2,attributes:['魔术']},
  playTiming:{phase:'action',window:'controller_play_card_window'},abilities:[]};
 const probe={id:colorProbeId,kind:'phase_action',printedClause:'Proof only; not admitted',
  activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},
  targets:[{id:'extra',type:'card_instance',scope:{owner:'controller',zone:'hand'},count:{min:0,max:3},constraints:[{type:'has_attribute',attribute:'魔术'}]}],
  effects:[{type:'play_selected_cards',target:'extra'},
   {type:'override_card_attributes_until_round_end',target:'extra',attributes:['力量','敏捷'],maxAssignments:3}],
  execution:{mode:'automatic'}};
 const archive=(ability:unknown)=>({...raw,cards:[{...source,abilities:[...source.abilities,ability]},attack]});
 expect(loadAuthoringJson(archive(probe)).report).toEqual(expect.arrayContaining([
  expect.objectContaining({path:'interaction.gateway',reason:'Unsupported private optional hand-play interaction semantic shape'}),
 ]));
 // Exercise the old recolor step separately on cards that are already in the attack area.
 const loaded=loadAuthoringJson(archive({...probe,targets:[],effects:[probe.effects[1]]}));
 expect(loaded.report).toEqual([]);
 const row=(instanceId:string,definitionId:string,zone:'hand'|'attack_area',ownerPlayerId='p1')=>({
  instanceId,definitionId,zone,ownerPlayerId,controllerPlayerId:ownerPlayerId,
  visibility:zone==='attack_area'?{scope:'public' as const}:{scope:'owner_only' as const,ownerPlayerId}});
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['hand','skill','field','attack_area'].includes(c.zone));
 s.cards.push(row('water',source.id,'attack_area'),row('unrelated','basic.luck','attack_area','p2'),
  row('spell-one',companionId,'attack_area'),row('spell-two',companionId,'attack_area'));
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards},characters:{...pack.characters,...loaded.characters}});
 initializeActionTurns(s);
 for(const id of ['water','unrelated','spell-one','spell-two'])s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:1};
 const command=(action:Parameters<typeof m.dispatchPlayerAction>[1])=>{
   const result=m.dispatchPlayerAction('p1',action);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 };
 command({type:'skip_normal_move'});
 command({type:'activate_ability',cardInstanceId:'water',abilityId:colorProbeId});
 const choose=(selectedIds:string[])=>command({type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds});
 expect(s.players[0]!.mana).toBe(10);
 expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual(expect.arrayContaining(['water','unrelated','spell-one','spell-two','done']));
 choose(['done']);
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(s.abilityRuntime!.pendingColorTokenAssignments).toBeUndefined();
});


it.each([0,1,3])('Water Demon plays and recolors exactly %i chosen hand attacks', count=>{
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:seats});
 const s=m.state, pack=s.abilityRuntime!.pack;
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1};
 s.players[0]!.servantCardId=raw.id;s.players[0]!.mana=3;
 s.players[0]!.locationId='shinto';s.players[1]!.locationId='shinto';
 const basic={id:companionId,name:'Magecraft',cardType:'basic_attack',
  cardFace:{cost:1,basePower:2,attributes:['魔术']},playTiming:{phase:'action',window:'controller_play_card_window'},abilities:[]};
 const loaded=loadAuthoringJson({...raw,cards:[...raw.cards,basic]});
 expect(loaded.report).toEqual([]);
 const row=(instanceId:string,definitionId:string,zone:'hand'|'attack_area',ownerPlayerId='p1')=>({
  instanceId,definitionId,zone,ownerPlayerId,controllerPlayerId:ownerPlayerId,
  visibility:zone==='attack_area'?{scope:'public' as const}:{scope:'owner_only' as const,ownerPlayerId}});
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['hand','skill','field','attack_area'].includes(c.zone));
 const own=['one','two','three','four'];
 s.cards.push(row('water',source.id,'attack_area'),row('earlier',companionId,'attack_area'),row('opponent',companionId,'hand','p2'),
  row('nonmagic','basic.luck','hand'),...own.map(id=>row(id,companionId,'hand')));
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards},characters:{...pack.characters,...loaded.characters}});
 initializeActionTurns(s);
 for(const id of ['water','earlier'])s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:1};
 let session=m;
 const cmd=(a:Parameters<typeof m.dispatchPlayerAction>[1],ok=true,who='p1')=>{
   const got=session.dispatchPlayerAction(who,a);expect(got.ok,JSON.stringify([a,got.rejection])).toBe(ok);
 };
 const pending=()=>session.state.abilityRuntime!.pendingDecision!;
 const choose=(selectedIds:string[],ok=true,who='p1')=>cmd({type:'choose_target',decisionId:pending().id,selectedIds},ok,who);
 cmd({type:'skip_normal_move'});
 cmd({type:'activate_ability',cardInstanceId:'water',abilityId:'sc-gilles-1.hand-magecraft-recolor'});
 expect([...pending().candidates].sort()).toEqual([...own].sort());
 choose(own,false);choose(['opponent'],false);choose(['nonmagic'],false);choose(['one','one'],false);
 if(count===3){
  s.players[0]!.mana=2;choose(own.slice(0,3),false);
  expect(s.players[0]!.mana).toBe(2);
  expect(s.cards.find(c=>c.instanceId==="one")?.zone).toBe("hand");
  s.players[0]!.mana=3;
 }
 choose(own.slice(0,count));
 if(count){
  const id=pending().id;
  expect([...pending().candidates].sort()).toEqual(['力量','敏捷'].sort());
  expect(session.state.players[0]!.mana).toBe(3);
  expect(session.state.cards.find(c=>c.instanceId==='one')?.zone).toBe('hand');
  session=restoreMatchSession(session.serializeSession(),cfg);
  expect(pending().id).toBe(id);
  choose([],false);choose(['done'],false);choose(['魔术'],false);choose(['力量'],false,'p2');
  for(let i=0;i<count;i++)choose([i===1?'敏捷':'力量']);
  cmd({type:'choose_target',decisionId:id,selectedIds:['力量']},false);
 }
 expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(session.state.players[0]!.mana).toBe(3-count);
 for(let i=0;i<own.length;i++){
  expect(session.state.cards.find(c=>c.instanceId===own[i])?.zone).toBe(i<count?'attack_area':'hand');
  expect(session.state.abilityRuntime!.cardState[own[i]!]?.attributeOverrides).toEqual(i<count?[i===1?'敏捷':'力量']:undefined);
 }
 expect(session.state.abilityRuntime!.cardState.earlier?.attributeOverrides).toBeUndefined();
});
