import {readFileSync} from 'node:fs';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {compileLoadedPlaytestPack,loadPlaytestContentPack} from '@fd/content';
import type {createMatchSession} from '../../src/match-session';
import {validateOpeningDeckMembership} from '../../src/ability/opening-deck-members';
import {compileExecutableCardPack,assertExecutableCardPack} from '../../src/ability/executable-card-pack';
import {loadAuthoringJson} from '../../src/ability/loader';
import {dissolveTemporaryAttacks} from '../../src/ability/temporary-attacks';
import {rotateSeiBasicHistory} from '../../src/ability/sei-shonagon-abilities';
import {calculateCardPower,initializeActionTurns,resolveEffect,processAbilityEvent,evaluateFormula} from '../../src/ability/interpreter';
const S1='servant.oberon.skill.sc-oberon-1',S2='servant.oberon.skill.sc-oberon-2';
const X={formulaRef:'card.storedValue',id:'first_activation_round'};
function input(withPower=true,nested=false){
 const input=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()})).library;
 const obe=input.rules.archives.find(a=>a.id==='servant.oberon')!;
 const s2=obe.cards.find(c=>c.id===S2)!;s2.cardFace.cost=3;if(withPower)s2.cardFace.basePower={formula:X,printedExpression:'X'};
 if(nested)s2.abilities![0]!.effects=[{type:'branch',branches:[{else:structuredClone(s2.abilities![0]!.effects)}]}];
 const s1=obe.cards.find(c=>c.id===S1)!;s1.cardFace.cost=5;s1.cardFace.basePower=10;
 // Explicit test-only reveal fixture. B's S1 currently lacks a declaration_reveal mapping.
 s1.abilities!.push({id:'fixture.oberon-x.reveal',kind:'declaration_reveal',printedClause:'Test-only controller true-name disclosure',activation:{trigger:'on_use_declared'},conditions:[],targets:[],effects:[{type:'reveal_information',subject:'controller.servant',scope:'servant_package'}],cost:[],ruleModifiers:[],creates:[],lifecycle:{},responseWindow:{},limit:{},visibility:{},execution:{mode:'automatic',allowedOperations:[]}});
 s1.abilities!.push({id:'fixture.oberon-x.copy',kind:'phase_action',printedClause:'Test-only temporary copy consumer',activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},conditions:[{type:'source_active'}],targets:[{id:'attack',type:'card_instance',scope:{zone:'attack_area',controller:'any',owner:'any'},constraints:[{type:'is_attack'},{type:'played_this_round'},{type:'not_source_card'}],count:{min:1,max:1}}],effects:[{type:'copy_temporary_attack',target:'attack'}],cost:[],creates:[],ruleModifiers:[],lifecycle:{},responseWindow:{},limit:{type:'per_round',uses:1,scope:'this_card'},visibility:{},execution:{mode:'automatic',allowedOperations:[]}});
 return input;
}
function actionRound(session:ReturnType<typeof createMatchSession>,round:number,playerId:string){
 const s=session.state,p=s.players.find(p=>p.id===playerId)!;
 // Emulate the production round transition for real recorded basic plays before resetting fixture-local state.
 if(round!==s.round.roundNumber)rotateSeiBasicHistory(s,round);
 const seiBasicHistory=s.modeState?.seiBasicHistory;
 s.round={roundNumber:round,activePhase:'action',prioritySeat:p.seat};s.modeState=seiBasicHistory===undefined?{}:{seiBasicHistory};
 const r=s.abilityRuntime!;r.hostRequests=[];r.responseWindows=[];delete r.pendingDecision;r.attackPlayFacts=[];r.playCounters={round,cardsPlayedByPlayer:{},faceUpCardsPlayedByPlayer:{},attacksDeclaredByPlayer:{}};
 initializeActionTurns(s);expect(session.dispatchPlayerAction(playerId,{type:'skip_normal_move'}).ok).toBe(true);
}
afterEach(()=>{vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();});
async function setup(withPower=true,round=2,mana=12,nested=false){
 const library=input(withPower,nested),pack=compileExecutableCardPack(library);
 // Install the actual compiled fixture BEFORE Session genesis, so every
 // native opening/replay checkpoint records the same immutable pack identity.
 vi.resetModules();
 vi.doMock('../../../../data/generated/fd-playtest-v1.content-library.json',()=>({default:{...library,rules:pack}}));
 const {createHistoricalFixtureSession}=await import('../acceptance/seven-roster-test-helpers');
 const {restoreMatchSession}=await import('../../src/match-session');
 const session=createHistoricalFixtureSession({startingServantIds:['oberon','achilles','artoriac','drake','kinggil','medea','kintoki'].map(id=>'servant.'+id),humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],seed:20261130});
 const s=session.state;
 expect(s.abilityRuntime!.pack.contentIdentity).toEqual(pack.contentIdentity);
 expect(s.abilityRuntime!.openingDeckMembership).toMatchObject({status:'finalized',witness:{packIdentity:pack.contentIdentity}});
 expect(validateOpeningDeckMembership(s)).toBe(true);
 const source=s.cards.find(c=>c.definitionId===S2)!,actor=s.players.find(p=>p.id===source.controllerPlayerId)!;
 for(const p of s.players){p.locationId='shinto';p.mana=12;}actor.mana=mana;s.eventPlacements=[];s.currentSituationModifiers=[];
 s.abilityRuntime!.revealedServants=s.abilityRuntime!.revealedServants.filter(id=>id!==actor.id);source.zone='hand';actionRound(session,round,actor.id);
 return {session,s,source:s.cards.find(c=>c.instanceId===source.instanceId)!,actor:s.players.find(p=>p.id===actor.id)!,restoreMatchSession};
}
function play(session:ReturnType<typeof createMatchSession>,playerId:string,instanceId:string,faceDown=false){
 const s=session.state,r=s.abilityRuntime!;
 const basic=s.cards.find(c=>c.controllerPlayerId===playerId&&c.instanceId!==instanceId&&r.pack.cards[c.definitionId]?.cardType==='basic_attack'&&r.pack.cards[c.definitionId]!.cardFace.cost===0)!;basic.zone='hand';
 const first=session.dispatchPlayerAction(playerId,{type:'stage_attack_card',cardInstanceId:instanceId,faceDown});if(!first.ok)return first;
 expect(session.dispatchPlayerAction(playerId,{type:'stage_attack_card',cardInstanceId:basic.instanceId,faceDown:false}).ok).toBe(true);
 return session.dispatchPlayerAction(playerId,{type:'confirm_staged_attack'});
}
describe('native first activation fixes permanent round X',()=>{
 it('records a normal early activation before any later true-name event (existing numeric source, no new formula dependency)',async()=>{
  const {session,s,source,actor}=await setup(false);expect(play(session,actor.id,source.instanceId).ok).toBe(true);
  expect(s.abilityRuntime!.cardState[source.instanceId]?.active).toBe(true);
  expect(s.abilityRuntime!.firstActivationRoundByCard?.[source.instanceId]).toBe(2);
 });
 it('accepts the existing stored-value AST for this native permanent initializer',()=>{
  const archive=input().rules.archives.find(a=>a.id==='servant.oberon')!;
  expect(loadAuthoringJson(archive).report).toEqual([]);
  expect(compileExecutableCardPack(input()).cards[S2]!.cardFace.basePower).toEqual({formula:X,printedExpression:'X'});
 });
 it('pays printed3mana, fixes actual power2, and keeps2 after round3 and restore',async()=>{
  const {session,s,source,actor,restoreMatchSession}=await setup(true,2,3);expect(play(session,actor.id,source.instanceId).ok).toBe(true);expect(s.players.find(p=>p.id===actor.id)!.mana).toBe(0);
  expect(calculateCardPower(s,source.instanceId).value).toBe(2);
  const playedHistory=structuredClone(s.modeState!.seiBasicHistory as {current:{round:number;rows:unknown[]}});
  expect(playedHistory.current.round).toBe(2);expect(playedHistory.current.rows).toHaveLength(1);
  actionRound(session,3,actor.id);expect(calculateCardPower(s,source.instanceId).value).toBe(2);
  expect(s.modeState!.seiBasicHistory).toEqual({previous:playedHistory.current});
  const snapshot=JSON.parse(JSON.stringify(session.serializeSession()));
  expect(()=>assertExecutableCardPack(snapshot.state.abilityRuntime.pack,JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json','utf8')))).not.toThrow();
  expect(snapshot.replaySnapshots.length).toBeGreaterThan(0);
  for(const [index,checkpoint] of snapshot.replaySnapshots.entries()) {
    const runtime=checkpoint.state.abilityRuntime;
    expect(runtime.pack.contentIdentity).toEqual(snapshot.state.abilityRuntime.pack.contentIdentity);
    expect(runtime.openingDeckMembership).toBeDefined();
    if(runtime.openingDeckMembership.status==='finalized')expect(runtime.openingDeckMembership.witness.packIdentity).toEqual(runtime.pack.contentIdentity);
    expect(()=>assertExecutableCardPack(checkpoint.state.abilityRuntime.pack,JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json','utf8'))),`replay pack ${index}`).not.toThrow();
  }
  const restored=restoreMatchSession(snapshot);
  expect(calculateCardPower(restored.state,source.instanceId).value).toBe(2);
  expect(restored.state.modeState!.seiBasicHistory).toEqual({previous:playedHistory.current});
  expect(restored.state.abilityRuntime!.openingDeckMembership).toEqual(snapshot.state.abilityRuntime.openingDeckMembership);
  expect(validateOpeningDeckMembership(restored.state)).toBe(true);
 });
 it('refuses an unaffordable3mana play without capture or resource/zone writes',async()=>{
  const {session,s,source,actor}=await setup(true,2,2);const basic=s.cards.find(c=>c.controllerPlayerId===actor.id&&c.instanceId!==source.instanceId&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&s.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.cost===0)!;basic.zone='hand';const before=JSON.stringify(s);
  expect(play(session,actor.id,source.instanceId).ok).toBe(false);expect(JSON.stringify(s)).toBe(before);
 });
 it('does not capture a prepared face-down card; its legal face-up activation fixes the current round',async()=>{
  const {s,source,actor}=await setup();
  // Minimal inactive-card boundary fixture; ordinary skills do not gain free face-down permission.
  source.zone='attack_area';s.abilityRuntime!.cardState[source.instanceId]={active:false,faceDown:true,playedRound:2};
  s.round.activePhase='battle';s.round.roundNumber=4;
  expect(s.abilityRuntime!.firstActivationRoundByCard?.[source.instanceId]).toBeUndefined();
  resolveEffect(s,{controllerId:actor.id,sourceCardId:source.instanceId,abilityId:'servant.oberon.skill.sc-oberon-2.on-true-name-revealed',selections:{target:[source.instanceId]}},{type:'activate_facedown_attack_in_combat',target:'target',fixedManaCost:0});
  expect(s.abilityRuntime!.firstActivationRoundByCard?.[source.instanceId]).toBe(4);expect(calculateCardPower(s,source.instanceId).value).toBe(4);
 });
 it('contract-fixture declaration play at round8 activates S2 and awards/powers8',async()=>{
  const {session,s,source,actor}=await setup(true,8);source.zone='skill';
  const reveal=s.cards.find(c=>c.definitionId===S1)!;reveal.zone='hand';const before=s.players.find(p=>p.id===actor.id)!.vp;
  expect(play(session,actor.id,reveal.instanceId).ok).toBe(true);
  expect(s.abilityRuntime!.revealedServants).toContain(actor.id);
  expect(s.cards.find(c=>c.instanceId===source.instanceId)!.zone).toBe('attack_area');
  expect(s.abilityRuntime!.firstActivationRoundByCard?.[source.instanceId]).toBe(8);
  expect(calculateCardPower(s,source.instanceId).value).toBe(8);expect(s.players.find(p=>p.id===actor.id)!.vp-before).toBe(8);
 });
 it('earlier ordinary activation survives closure, later disclosure and another reopen',async()=>{
  const {session,s,source,actor}=await setup();expect(play(session,actor.id,source.instanceId).ok).toBe(true);
  resolveEffect(s,{controllerId:actor.id,sourceCardId:source.instanceId,abilityId:'servant.oberon.skill.sc-oberon-2.on-true-name-revealed',selections:{}},{type:'close_source_card'});
  expect(s.cards.find(c=>c.instanceId===source.instanceId)!.zone).toBe('skill');
  expect(calculateCardPower(s,source.instanceId).value).toBe(2);
  actionRound(session,8,actor.id);const reveal=s.cards.find(c=>c.definitionId===S1)!;reveal.zone='hand';const before=s.players.find(p=>p.id===actor.id)!.vp;
  expect(play(session,actor.id,reveal.instanceId).ok).toBe(true);
  expect(s.abilityRuntime!.firstActivationRoundByCard?.[source.instanceId]).toBe(2);expect(s.players.find(p=>p.id===actor.id)!.vp-before).toBe(2);expect(calculateCardPower(s,source.instanceId).value).toBe(2);
  expect(s.abilityRuntime!.cardState[source.instanceId]).toMatchObject({playedRound:8,paidManaOnPlay:0});
 });
 it('effect activation by definition records before a later true-name disclosure',async()=>{
  const {session,s,source,actor}=await setup(true,3);source.zone='skill';
  resolveEffect(s,{controllerId:actor.id,sourceCardId:source.instanceId,abilityId:'servant.oberon.skill.sc-oberon-2.on-true-name-revealed',selections:{}},{type:'activate_card_by_id',definitionId:S2});
  expect(s.cards.find(c=>c.instanceId===source.instanceId)!.zone).toBe('field');expect(calculateCardPower(s,source.instanceId).value).toBe(3);
  actionRound(session,8,actor.id);const reveal=s.cards.find(c=>c.definitionId===S1)!;reveal.zone='hand';const before=s.players.find(p=>p.id===actor.id)!.vp;
  expect(play(session,actor.id,reveal.instanceId).ok).toBe(true);expect(s.players.find(p=>p.id===actor.id)!.vp-before).toBe(3);expect(calculateCardPower(s,source.instanceId).value).toBe(3);
 });
 it('read-only power queries never initialize an unactivated source',async()=>{
  const {session,s,source,actor}=await setup();const before=JSON.stringify(s);
  expect(()=>session.getPlayerView(actor.id)).not.toThrow();
  expect(()=>session.getPlayerView(s.players.find(p=>p.id!==actor.id)!.id)).not.toThrow();
  expect(()=>calculateCardPower(s,source.instanceId)).toThrow();expect(JSON.stringify(s)).toBe(before);
 });
 it('rejects an active first-X source with a missing or future ledger during restore',async()=>{
  const {session,s,source,actor,restoreMatchSession}=await setup();expect(play(session,actor.id,source.instanceId).ok).toBe(true);
  const missing=JSON.parse(JSON.stringify(session.serializeSession()));delete missing.state.abilityRuntime.firstActivationRoundByCard;
  expect(()=>restoreMatchSession(missing)).toThrow();
  const future=JSON.parse(JSON.stringify(session.serializeSession()));future.state.abilityRuntime.firstActivationRoundByCard[source.instanceId]=8;
  expect(()=>restoreMatchSession(future)).toThrow();
 });
 it('does not overwrite X or reward twice when the same actual reveal event is redelivered',async()=>{
  const {session,s,source,actor}=await setup(true,8);source.zone='skill';const reveal=s.cards.find(c=>c.definitionId===S1)!;reveal.zone='hand';
  expect(play(session,actor.id,reveal.instanceId).ok).toBe(true);
  const eventId=s.abilityRuntime!.processedEvents.find(id=>id.includes('true-name-revealed'))!;expect(eventId).toBeDefined();
  const before=JSON.stringify(s);processAbilityEvent(s,{id:eventId,type:'on_true_name_revealed',playerId:actor.id});expect(JSON.stringify(s)).toBe(before);
 });
 it('a newly activated physical copy gets its own round and dissolution cleans only its ledger',async()=>{
  const {session,s,source,actor}=await setup();expect(play(session,actor.id,source.instanceId).ok).toBe(true);
  resolveEffect(s,{controllerId:actor.id,sourceCardId:source.instanceId,abilityId:'servant.oberon.skill.sc-oberon-2.on-true-name-revealed',selections:{}},{type:'close_source_card'});
  actionRound(session,4,actor.id);expect(play(session,actor.id,source.instanceId).ok).toBe(true);
  const producer=s.cards.find(c=>c.definitionId===S1)!;producer.zone='attack_area';s.abilityRuntime!.cardState[producer.instanceId]={active:true,faceDown:false,playedRound:4};
  resolveEffect(s,{controllerId:actor.id,sourceCardId:producer.instanceId,abilityId:'fixture.oberon-x.copy',selections:{attack:[source.instanceId]}},{type:'copy_temporary_attack',target:'attack'});
  const copy=s.cards.find(c=>c.instanceId.startsWith('temporary-attack-'))!;expect(copy).toBeDefined();
  expect(s.abilityRuntime!.firstActivationRoundByCard?.[copy.instanceId]).toBe(4);expect(calculateCardPower(s,copy.instanceId).value).toBe(4);
  expect(s.abilityRuntime!.firstActivationRoundByCard?.[source.instanceId]).toBe(2);
  s.round.activePhase='round_end';dissolveTemporaryAttacks(s);
  expect(s.abilityRuntime!.firstActivationRoundByCard?.[copy.instanceId]).toBeUndefined();expect(s.abilityRuntime!.firstActivationRoundByCard?.[source.instanceId]).toBe(2);
 });
 it('nested native effects retain earliest X, award finite VP through actual declaration and restore',async()=>{
  const {session,s,source,actor,restoreMatchSession}=await setup(true,2,12,true);expect(play(session,actor.id,source.instanceId).ok).toBe(true);
  actionRound(session,8,actor.id);const reveal=s.cards.find(c=>c.definitionId===S1)!;reveal.zone='hand';const before=s.players.find(p=>p.id===actor.id)!.vp;
  expect(play(session,actor.id,reveal.instanceId).ok).toBe(true);
  expect(s.players.find(p=>p.id===actor.id)!.vp-before).toBe(2);expect(calculateCardPower(s,source.instanceId).value).toBe(2);
  const restored=restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));expect(calculateCardPower(restored.state,source.instanceId).value).toBe(2);
  expect(restored.state.abilityRuntime!.openingDeckMembership).toEqual(s.abilityRuntime!.openingDeckMembership);
  expect(validateOpeningDeckMembership(restored.state)).toBe(true);
 });
 it('native markers in metadata do not declare an executable initializer',()=>{
  const archive=input().rules.archives.find(a=>a.id==='servant.oberon')!;const source=archive.cards.find(c=>c.id===S2)!;
  (source as any).phase3Evidence={unexecuted:structuredClone(source.abilities![0]!.effects)};source.abilities![0]!.effects=[];
  expect(loadAuthoringJson(archive).report.some(issue=>issue.path.startsWith('cardFace.basePower'))).toBe(true);
 });
 it('numeric legacy sources with nested native effects emit finite rewards instead of NaN',async()=>{
  const {session,s,source,actor}=await setup(false,2,12,true);expect(play(session,actor.id,source.instanceId).ok).toBe(true);
  actionRound(session,8,actor.id);const reveal=s.cards.find(c=>c.definitionId===S1)!;reveal.zone='hand';const before=s.players.find(p=>p.id===actor.id)!.vp;
  expect(play(session,actor.id,reveal.instanceId).ok).toBe(true);
  expect(Number.isFinite(s.players.find(p=>p.id===actor.id)!.vp)).toBe(true);expect(s.players.find(p=>p.id===actor.id)!.vp-before).toBe(2);
  expect(s.abilityRuntime!.firstActivationRoundByCard?.[source.instanceId]).toBe(2);
 });
 it('undeclared native effect execution is rejected without publishing NaN or mutating the card',async()=>{
  const {s,actor}=await setup();const other=s.cards.find(c=>c.definitionId===S1)!;other.zone='skill';const before=JSON.stringify(s);
  expect(()=>resolveEffect(s,{controllerId:actor.id,sourceCardId:other.instanceId,abilityId:'fixture.oberon-x.reveal',selections:{}},{type:'activate_source_skill_and_gain_first_activation_round_vp'})).toThrow();
  expect(JSON.stringify(s)).toBe(before);
 });
});
