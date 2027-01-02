import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import type { AiDecisionInput } from '../../src/ai/types';
import { expect,it } from 'vitest';
import content from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { advanceAbilityPhase,calculateCardPower,dispatchAbilityCommand,getLegalActions,initializeAbilityRuntime,initializeActionTurns,projectAbilityState } from '../../src/ability/interpreter';
import { createSeededGameState } from '../../src/tools/seeded-state';
import type { CardInstance } from '../../src/schema/card';
import type { ExecutableCardPack } from '../../src/ability/executable-card-pack';

const pack=content.rules as unknown as ExecutableCardPack;
const tortureCard='servant.carmilla.skill.sc-carmilla-2', torture=tortureCard+'.activate-opponent-dark-attack';
const physical=(instanceId:string,definitionId:string,playerId:string,zone:CardInstance['zone']):CardInstance=>({
 instanceId,definitionId,ownerPlayerId:playerId,controllerPlayerId:playerId,zone,
 visibility:zone==='hand'?{scope:'owner_only',ownerPlayerId:playerId}:{scope:'public'},
});
const definitions=[
 ['card.cardb4','servant.achilles',true,1,5],
 ['card.carda4','servant.artoriac',true,1,5],
 ['card.cardq4','servant.achilles',true,1,5],
 ['card.cardb5','servant.ibaraki',false,3,7],
 ['card.cardb6','servant.ibaraki',false,5,9],
 ['card.carda5','servant.ibaraki',false,3,7],
 ['card.cardq5','servant.xiangyu',false,3,7],
 ['card.x-berserker','servant.ibaraki',false,0,8],
 ['basic.preparation','servant.ereshkigal',true,1,2],
 ['basic.surveil','servant.achilles',true,1,3],
 ['basic.luck','servant.achilles',true,0,4],
 ['card.luck','servant.achilles',true,0,4],
] as const;
it.each(definitions)('%s remains a legal attack; only printed Basic Attacks transfer on Torture', (definitionId,owner,isBasic,cost,power)=>{
 const s=createSeededGameState({activeSeats:[1,2,3]});
 s.round.activePhase='action';s.round.prioritySeat=2;
 const [carmilla,defender,third]=s.players;
 carmilla!.servantCardId='servant.carmilla';
 defender!.servantCardId=owner;
 carmilla!.locationId=defender!.locationId='miyama_town';
 third!.locationId='shinto';defender!.mana=12;
 const filler=pack.decks[owner]!.find(id=>id!==definitionId && !id.startsWith('basic.') && pack.cards[id]?.cardFace.cost===0)!;
 expect(filler).toBeDefined();
 s.cards=[
  physical('carmilla-native',tortureCard,'p1','attack_area'),
  physical('target',definitionId,'p2','hand'),
  physical('filler',filler,'p2','hand'),
 ];
 initializeAbilityRuntime(s,pack);
 initializeActionTurns(s);
 s.abilityRuntime!.cardState['carmilla-native']={active:true,faceDown:false,playedRound:1};
 const dispatch=(id:string,cmd:Parameters<typeof dispatchAbilityCommand>[2])=>{
   const result=dispatchAbilityCommand(s,id,cmd);
   expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 };
 expect(pack.cards[definitionId]).toMatchObject({playKind:'attack',cardFace:definitionId==='card.x-berserker'?{}:{cost,basePower:power}});
 if(!['card.x-berserker','card.luck'].includes(definitionId))expect(pack.decks[owner],owner).toContain(definitionId);
 dispatch('p2',{type:'skip_normal_move'});
 expect(getLegalActions(s,'p2')).toContainEqual(expect.objectContaining({type:'stage_attack_card',cardInstanceId:'target',faceDown:true}));
 dispatch('p2',{type:'stage_attack_card',cardInstanceId:'target',faceDown:true});
 dispatch('p2',{type:'stage_attack_card',cardInstanceId:'filler'});
 dispatch('p2',{type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.attackPlayFacts).toEqual(expect.arrayContaining([
  expect.objectContaining({instanceId:'target',definitionId,playerId:'p2',faceDown:true}),
  expect.objectContaining({instanceId:'filler',playerId:'p2',faceDown:false}),
 ]));
 advanceAbilityPhase(s,'battle',1);s.round.prioritySeat=1;
 const legal=projectAbilityState(s,'p1');
 expect(legal.legalActions).toContainEqual(expect.objectContaining({type:'activate_ability',cardInstanceId:'carmilla-native',abilityId:torture}));
 expect(legal.cards.find(c=>c.instanceId==='hidden-field-1')?.definitionId).toBeUndefined();
 dispatch('p1',{type:'activate_ability',cardInstanceId:'carmilla-native',abilityId:torture});
 const decision=s.abilityRuntime!.pendingDecision!;
 expect(decision.candidates).toEqual(['hidden-field-1']);
 dispatch('p1',{type:'choose_target',decisionId:decision.id,selectedIds:[decision.candidates[0]!]});
 expect(s.abilityRuntime!.cardState.target).toMatchObject({active:true,faceDown:false});
 expect(s.cards.find(card=>card.instanceId==='target')).toMatchObject({definitionId,ownerPlayerId:'p2',
  controllerPlayerId:isBasic?'p1':'p2',zone:'attack_area',visibility:{scope:'public'}});
});
it('qualifies only the three printed color families at 2–5 and the three Special identities',()=>{
 for(const color of ['strength','agility','magecraft']){
  expect(pack.cards['basic.'+color+'.1']).toMatchObject({cardType:'servant_deck_card',playKind:'attack',cardFace:{basePower:1,cost:0}});
  for(let power=2;power<=5;power++)expect(pack.cards['basic.'+color+'.'+power]).toMatchObject({cardType:'basic_attack',playKind:'attack'});
 }
 for(const id of ['basic.preparation','basic.surveil','basic.luck','card.luck'])expect(pack.cards[id]).toMatchObject({cardType:'basic_attack',playKind:'attack',cardFace:{attributes:['特殊']}});
});


it.each([['card.cardb5',3,7],['card.cardb6',5,9]] as const)('plays ordinary face-up %s with printed payment and two slots', (definitionId,cost,power)=>{
 const session=createPostOpeningSession({eventPoolId:'event-set.midsummer',humanPlayerIds:humans,preserveRosterOrder:true,
  startingServantIds:['servant.ibaraki',...referenceSevenServants.slice(1)]});
 const s=session.state;
 Object.assign(s.round,{activePhase:'action',prioritySeat:1});s.eventPlacements=[];s.currentSituationModifiers=[];
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
 s.players[0]!.locationId='shinto';s.players[0]!.mana=cost;
 const target=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===definitionId)!;
 const filler=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.cardq1')!;
 target.zone=filler.zone='hand';
 expect(session.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
 expect(session.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:target.instanceId}).ok).toBe(true);
 expect(session.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:filler.instanceId}).ok).toBe(true);
 session.state.players[0]!.mana=cost-1;
 expect(session.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}).ok).toBe(false);
 expect(session.state.players[0]!.mana).toBe(cost-1);
 expect(session.state.cards.find(c=>c.instanceId===target.instanceId)?.zone).toBe('hand');
 session.state.players[0]!.mana=cost;
 expect(session.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(session.state.players[0]!.mana).toBe(0);
 expect(session.state.abilityRuntime!.playCounters!.cardsPlayedByPlayer.p1).toBe(2);
 expect(calculateCardPower(s,target.instanceId).value).toBe(power);
});

it.each([
 ['servant.iskandar','servant.iskandar.skill.sc-iskandar-np','sc-iskandar-np.create-army',2,5,true],
 ['servant.okita','servant.okita.skill.sc-okita-2','sc-okita-2.create-attacks',4,2,false],
] as const)('keeps %s native temporary basic flag without depending on the old strength-1 template',(servant,source,abilityId,power,count,isBasic)=>{
 const auth={persistenceSecret:'basic-attack-native-temporary',persistenceScope:servant};
 const session=createPostOpeningSession({...auth,eventPoolId:'event-set.midsummer',humanPlayerIds:humans,preserveRosterOrder:true,
  startingServantIds:[servant,...referenceSevenServants.slice(1)]});
 const s=session.state, r=s.abilityRuntime!;
 Object.assign(s.round,{activePhase:'action',prioritySeat:1});s.eventPlacements=[];s.currentSituationModifiers=[];
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
 s.players[0]!.locationId='shinto';s.players[0]!.mana=12;
 const row=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===source)!;
 row.zone='attack_area';row.visibility={scope:'public'};
 r.cardState[row.instanceId]={active:true,faceDown:false,playedRound:1};
 expect(session.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
 const action=session.getPlayerView('p1').legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===abilityId)!;
 expect(action).toBeDefined();
 expect(session.dispatchPlayerAction('p1',action).ok).toBe(true);
 const decision=s.abilityRuntime!.pendingDecision;
 if(decision){
  const strengths=decision.candidates.find(x=>x==='strength-5')??decision.candidates[0]!;
  expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:decision.id,selectedIds:[strengths]}).ok).toBe(true);
 }
 const temps=Object.entries(s.abilityRuntime!.cardState).filter(([,st])=>st.temporaryAttack?.abilityId===abilityId);
 expect(temps).toHaveLength(count);
 for(const [id,data] of temps){
  expect(data.temporaryAttack).toMatchObject({basic:isBasic,basePower:power});
  expect(s.cards.find(c=>c.instanceId===id)).toMatchObject({zone:'attack_area',definitionId:'basic.strength.2'});
  expect(calculateCardPower(s,id).value).toBe(power);
 }
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())),auth);
 expect(temps.map(([id])=>restored.state.abilityRuntime!.cardState[id]?.temporaryAttack?.basic)).toEqual(Array(count).fill(isBasic));
});

it('quotes original high attack stats to no-key AI but does not expose Basic eligibility or another seat’s concealed card',()=>{
 let seen:AiDecisionInput|undefined;
 const session=createMatchSession({
  eventPoolId:'event-set.midsummer',seed:20260904,humanPlayerIds:['p2','p3','p4','p5','p6','p7'],manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,
  startingMasterIds:['master.shirou-emiya','master.goredolf','master.fiore','master.irisviel','master.sion','master.celenike','master.caules'],
  startingServantIds:['servant.ibaraki','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
  aiPolicy:{decide(input){
   seen=input;
   return {command:input.view.legalActions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId==='ai-high'&&!a.faceDown)!,reasonCode:'test'};
  }},
 });
 const s=session.state, r=s.abilityRuntime!;
 s.round.activePhase='action';s.round.prioritySeat=1;delete r.pendingDecision;r.responseWindows=[];r.hostRequests=[];
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});s.eventPlacements=[];s.currentSituationModifiers=[];
 s.players[0]!.locationId='shinto';s.players[0]!.mana=5;
 s.cards.push(physical('ai-high','card.cardb6','p1','hand'),physical('ai-basic','card.cardb1','p1','hand'),physical('ai-opponent-hand','card.carda5','p2','hand'));
 expect(session.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
 expect(session.stepAiOnce()).toMatchObject({acted:true,playerId:'p1',actionType:'stage_attack_card'});
 expect(seen?.ownCardFacts?.['ai-high']).toMatchObject({basic:false,printedBasePower:9,attributes:['力量']});
 expect(seen?.ownCardFacts?.['ai-basic']).toMatchObject({basic:true,printedBasePower:2});
 expect(JSON.stringify(seen)).not.toContain('ai-opponent-hand');
});


it('renders disclosed high attacks with their original colors, printed cost and assets, without mislabeling them Basic or Special',async()=>{
 const { createMatchRoom }=await import('../../src/match-room');
 const { projectRemoteRoomFixture }=await import('../../../../apps/client/src/state/remote-room-fixture');
 const { projectSevenAuthoringSessionFixture }=await import('../../../../apps/client/src/state/seven-authoring-smoke-fixture');
 const { resolvePrintedAttackFace }=await import('../../../../apps/client/src/state/fd-asset-registry');
 const room=createMatchRoom({eventPoolId:'event-set.midsummer',seed:331,hostClientId:'host',manualAiSteps:true,preserveRosterOrder:true,
  startingMasterIds:referenceSevenMasters,startingServantIds:['servant.ibaraki',...referenceSevenServants.slice(1)]});
 room.selectSeat('host',1);
 room.joinRoom({clientId:'viewer',displayName:'旁观者',role:'spectator'});
 room.startMatch('host');
 const live=room.session!;
 const high=live.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.cardb6')!;
 const mage=live.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.carda5')!;
 high.zone='hand';mage.zone='hand';
 high.visibility=mage.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 const luck=physical('owner-generated-luck-alias','card.luck','p1','hand');
 const printedLuck=physical('owner-native-luck','basic.luck','p1','hand');
 const local=projectSevenAuthoringSessionFixture(live,'p1');
 live.state.cards.push(luck,printedLuck);
 expect(resolvePrintedAttackFace('card.cardq5')).toMatchObject({isBasic:false,attribute:'迅捷',power:7,cost:3,imageUrl:expect.stringContaining('agility-7')});
 const remote=projectRemoteRoomFixture(room.getProjection('host'))!;
 for(const [row,attribute,power,cost] of [[high,'力量',9,5],[mage,'魔术',7,3]] as const){
  const face=remote.cards.find(c=>c.instanceId===row.instanceId)!;
  expect(face).toMatchObject({definitionId:row.definitionId,power,cost,keywords:[attribute],imageUrl:expect.stringContaining('-'+power+'.png')});
  expect(face.rulesSummaryZh).toMatch(/^攻击牌/);
  expect(face.rulesSummaryZh).not.toContain('基础攻击');
 }
 const nativeFace=remote.cards.find(c=>c.instanceId===printedLuck.instanceId)!;
 expect(nativeFace.imageUrl).toContain('/basic-luck.png');
 const aliasFace=remote.cards.find(c=>c.instanceId===luck.instanceId)!;
 expect(aliasFace).toMatchObject({
  name:nativeFace.name, power:4, cost:0, imageUrl:nativeFace.imageUrl,
 });
 expect(aliasFace.keywords).toEqual(nativeFace.keywords);
 const spectator=JSON.stringify(projectRemoteRoomFixture(room.getProjection('viewer')));
 for(const row of [high,luck,printedLuck])expect(spectator).not.toContain(row.instanceId);

 expect(local.self.deck.attributeCounts).toEqual({strength:5,agility:2,magecraft:3,special:2});
 expect(local.self.deck.entries).toEqual(expect.arrayContaining([
  expect.objectContaining({entryType:'named',cardId:'card.cardb6',attribute:'strength',printedValue:9}),
  expect.objectContaining({entryType:'named',cardId:'card.carda5',attribute:'magecraft',printedValue:7}),
 ]));
});
