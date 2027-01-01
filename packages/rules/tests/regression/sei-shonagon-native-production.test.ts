import { readFileSync } from 'node:fs';
import { quoteAmakusaMana } from '../../src/ability/amakusa-mana-payment';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { describe, expect, it } from 'vitest';
import {
  SEI,
  SEI_FULL_MOON_ABILITY,
  SEI_FULL_MOON_TARGET,
  SEI_INHERIT_ABILITY_TARGET,
  SEI_PILLOW_BOOK_ABILITY,
  SEI_S1,
  SEI_S2,
  SEI_S3,
  seiCopyPerGameKey,
  isNativeSeiS1Source, hasActiveSeiFullMoonAura, hasActiveSeiPillowBookCap, drainSeiPendingInherits, validSeiSpringChoices, validSeiStoredValues,
  SEI_SPRING_WIN_ABILITY,
  seiComputeSpringInheritance, validSeiBasicHistory, validSeiPillowHistory,
} from '../../src/ability/sei-shonagon-abilities';
import {
  advanceAbilityPhase,
  calculateCardPower, cardManaCost,
  getLegalActions,
  initializeActionTurns,
  processAbilityEvent,
  projectAbilityState,
} from '../../src/ability/interpreter';
import { getEffectiveCardAttributes, clearTransientCardTransformState } from '../../src/ability/card-instance-state';
import { declaredStoredCardValueIds, loadAuthoringJson } from '../../src/ability/loader';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, humans } from '../acceptance/seven-roster-test-helpers';

const AUTH = {
  persistenceSecret: 'sei-shonagon-native-production-test',
  persistenceScope: 'sei-shonagon-native-production-test',
};

function createSeiSession(seed: number) {
  // Each explicit native scenario retains its originally observed ordered roster.
  let session:ReturnType<typeof createMatchSession>;
  switch(seed){
    case 20261321: session=createMatchSession({
      seed, preserveRosterOrder:true, randomizeInitialSeats:false, humanPlayerIds:humans,
      startingMasterIds:['master.sieg','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.waver'],
      startingServantIds:['servant.sei-shonagon','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],
      persistenceSecret:AUTH.persistenceSecret,persistenceScope:AUTH.persistenceScope,
    });break;
    case 20261322: session=createMatchSession({
      seed, preserveRosterOrder:true, randomizeInitialSeats:false, humanPlayerIds:humans,
      startingMasterIds:['master.shinji','master.iliya','master.kayneth','master.maiya','master.gatou','master.irisviel','master.waver'],
      startingServantIds:['servant.sei-shonagon','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],
      persistenceSecret:AUTH.persistenceSecret,persistenceScope:AUTH.persistenceScope,
    });break;
    case 20261323:
    case 20261324:
    case 20261325: session=createMatchSession({
      seed, preserveRosterOrder:true, randomizeInitialSeats:false, humanPlayerIds:humans,
      startingMasterIds:['master.shinji','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.waver'],
      startingServantIds:['servant.sei-shonagon','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],
      persistenceSecret:AUTH.persistenceSecret,persistenceScope:AUTH.persistenceScope,
    });break;
    case 20261326: session=createMatchSession({
      seed, preserveRosterOrder:true, randomizeInitialSeats:false, humanPlayerIds:humans,
      startingMasterIds:['master.iliya','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
      startingServantIds:['servant.sei-shonagon','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],
      persistenceSecret:AUTH.persistenceSecret,persistenceScope:AUTH.persistenceScope,
    });break;
    case 20261327: session=createMatchSession({
      seed, preserveRosterOrder:true, randomizeInitialSeats:false, humanPlayerIds:humans,
      startingMasterIds:['master.shinji','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.waver'],
      startingServantIds:['servant.sei-shonagon','servant.nursery','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],
      persistenceSecret:AUTH.persistenceSecret,persistenceScope:AUTH.persistenceScope,
    });break;
    default:throw new Error('Unregistered Sei native scenario');
  }
  finishOpening(session);
  session.state.abilityRuntime!.responseWindows = [];
  session.state.eventPlacements = [];
  session.state.currentSituationModifiers = [];
  delete session.state.currentSituationCardId;
  delete session.state.currentSituationColorToken;
  Object.assign(session.state.modeState!,{cardPlayForbids:[],closedLocations:[]});
  refreshDerivedCardPlayForbids(session.state);
  return session;
}

function playNativePair(session: ReturnType<typeof createMatchSession>, actor:string, sourceId:string) {
  const s=session.state,p=s.players.find(x=>x.id===actor)!;
  s.round.prioritySeat=p.seat;p.mana=12;
  let hand=s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==sourceId);
  if(!hand){hand=s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='deck'&&c.instanceId!==sourceId)!;hand.zone='hand';hand.visibility={scope:'owner_only',ownerPlayerId:actor};}
  for(const cmd of [{type:'skip_normal_move'} as const,
    {type:'stage_attack_card',cardInstanceId:sourceId} as const,
    {type:'stage_attack_card',cardInstanceId:hand.instanceId,faceDown:true} as const,
    {type:'confirm_staged_attack'} as const]) {
    const out=session.dispatchPlayerAction(actor,cmd);
    expect(out.ok,JSON.stringify({actor,cmd,rejection:out.rejection})).toBe(true);
  }
}
function generateRealPillowBookCopies(session:ReturnType<typeof createMatchSession>,phaseOptions=false) {
  const s=session.state;
  for(const p of s.players)p.locationId=['p1','p2','p3'].includes(p.id)?'miyama_town':'recon';
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===SEI_S3)!;
  advanceAbilityPhase(s,'action',1);s.round.startingSeat=1;initializeActionTurns(s);
  s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
  playNativePair(session,'p1',source.instanceId);
  const options=(id:string)=>s.abilityRuntime!.pack.cards[id]?.abilities.filter(a=>a.kind==='phase_action').map(a=>id+'::'+a.id)??[];
  const basic=s.cards.find(c=>c.ownerPlayerId==='p2'&&(phaseOptions?options(c.definitionId).length>0:s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower)>=3)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  expect(basic).toBeDefined();
  basic.zone='hand';basic.visibility={scope:'owner_only',ownerPlayerId:'p2'};playNativePair(session,'p2',basic.instanceId);
  let second:typeof basic|undefined;
  if(phaseOptions){second=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId!==basic.definitionId&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&options(c.definitionId).length>0)!;expect(second).toBeDefined();second.zone='hand';second.visibility={scope:'owner_only',ownerPlayerId:'p3'};playNativePair(session,'p3',second.instanceId);}
  advanceAbilityPhase(s,'battle',1);s.round.prioritySeat=1;
  const out=session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:SEI_PILLOW_BOOK_ABILITY});
  expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
  const copies=['p2','p3'].map(id=>s.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===SEI_S1&&c.zone==='skill')!);
  expect(copies.every(Boolean)).toBe(true);
  return {sourceId:source.instanceId,copies:copies.map(c=>c.instanceId),priorPower:Number(s.abilityRuntime!.pack.cards[basic.definitionId]?.cardFace.basePower),priorOptions:[options(basic.definitionId),second?options(second.definitionId):[]],secondPower:second?Number(s.abilityRuntime!.pack.cards[second.definitionId]?.cardFace.basePower):0};
}

it('rejects unauthenticated active S2/S3 lookalikes while recognizing native cards',()=>{
  const session=createSeiSession(20261321),s=session.state,p=s.players[0]!,r=s.abilityRuntime!;
  for(const [defId,active] of [[SEI_S2,()=>hasActiveSeiFullMoonAura(s)],[SEI_S3,()=>hasActiveSeiPillowBookCap(s,p.id)]] as const){
    const real=s.cards.find(c=>c.definitionId===defId&&c.ownerPlayerId===p.id)!;
    const fake={...real,instanceId:'unauthenticated-'+defId,zone:'attack_area' as const};
    s.cards.push(fake);r.cardState[fake.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
    expect(active()).toBe(false);
    s.cards.pop();delete r.cardState[fake.instanceId];
    real.zone='attack_area';r.cardState[real.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
    expect(active()).toBe(true);
    // An unproven controller change must not grant the passive to another player.
    real.controllerPlayerId=s.players[1]!.id;
    if(defId===SEI_S2)expect(hasActiveSeiFullMoonAura(s)).toBe(false);
    else expect(hasActiveSeiPillowBookCap(s,s.players[1]!.id)).toBe(false);
    real.controllerPlayerId=p.id;
    r.cardState[real.instanceId]!.active=false;expect(active()).toBe(false);
  }
});
describe('Sei Shonagon (Archer) native production admission', () => {
  it('loads exact Sei Shonagon authoring archive with 12-card deck, attribute-less S1, and canonical 8-mana skill gates', () => {
    const raw = JSON.parse(readFileSync('data/authoring/servants/servant.sei-shonagon.playtest.json', 'utf8'));
    const loaded = loadAuthoringJson(raw);
    const lib = JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json', 'utf8'));
    expect(lib.rules.characters[SEI]?.class).toBe('Archer');
    expect(lib.rules.decks[SEI]).toHaveLength(12);
    expect(loaded.cards[SEI_S1]?.cardFace.attributes).toEqual([]);
    expect(loaded.cards[SEI_S1]?.cardFace.cost).toBe(2);
    expect(loaded.cards[SEI_S1]?.cardFace.basePower).toBe(0);
    expect(loaded.cards[SEI_S2]?.cardFace.cost).toBe(1);
    expect(loaded.cards[SEI_S2]?.cardFace.basePower).toBe(4);
    expect(loaded.cards[SEI_S3]?.cardFace.cost).toBe(3);
    expect(loaded.cards[SEI_S3]?.cardFace.basePower).toBe(8);
    for (const id of [SEI_S1, SEI_S2, SEI_S3]) {
      expect(loaded.cards[id]?.playRequirements).toEqual([{ type: 'skill_zone_mana_at_least', value: 8 }]);
    }
  });

  it.each([
    {ids:['card.cardq4','card.carda3','card.cardb1'],power:10,attrs:['力量','迅捷','魔术'],pick:false},
    {ids:['card.cardq4','card.carda3','basic.luck'],power:10,attrs:['迅捷','魔术','特殊'],pick:true},
    {ids:['card.cardq4','card.carda3','basic.luck'],power:10,attrs:['迅捷','魔术','特殊'],pick:'decline'},
  ])('uses only genuine previous-round native plays (power $power, inherited phase $pick)',({ids,power,attrs,pick})=>{
    const session=createSeiSession(20261321),s=session.state;
    s.players[0]!.locationId='miyama_town';s.players[1]!.locationId='miyama_town';s.players[0]!.mana=12;
    advanceAbilityPhase(s,'action',1);s.round.prioritySeat=1;s.round.startingSeat=1;initializeActionTurns(s);
    const cards=ids.map(id=>s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===id)!);
    for(const c of cards){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
    expect(session.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
    for(const c of cards)expect(session.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:c.instanceId}).ok).toBe(true);
    const play=session.dispatchPlayerAction('p1',{type:'confirm_staged_attack'});expect(play.ok,JSON.stringify(play.rejection)).toBe(true);
    expect(s.abilityRuntime!.attackPlayFacts!.filter(f=>f.playerId==='p1'&&!f.faceDown)).toHaveLength(3);
    expect(validSeiBasicHistory(s)).toBe(true);
    advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;initializeActionTurns(s);
    expect(s.abilityRuntime!.attackPlayFacts).toEqual([]);
    const inherited=seiComputeSpringInheritance(s,'p1');expect(inherited.power).toBe(power);expect(inherited.attributes).toEqual(expect.arrayContaining(attrs));
    const bad=structuredClone(s);const h=bad.modeState!.seiBasicHistory as {previous:{round:number;rows:unknown[]}};
    h.previous.rows.pop();expect(validSeiBasicHistory(bad)).toBe(false);
    const duplicate=structuredClone(s);const dup=(duplicate.modeState!.seiBasicHistory as typeof h).previous;
    dup.rows[1]=structuredClone(dup.rows[0]);expect(validSeiBasicHistory(duplicate)).toBe(false);
    const wrongRound=structuredClone(s);(wrongRound.modeState!.seiBasicHistory as typeof h).previous.round=2;
    expect(validSeiBasicHistory(wrongRound)).toBe(false);
    const s1=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===SEI_S1)!;
    playNativePair(session,'p1',s1.instanceId);
    if(pick) {
      const pending=s.abilityRuntime!.pendingDecision!;
      expect(pending.target.id).toBe(SEI_INHERIT_ABILITY_TARGET);
      expect(pending.candidates).toContain('basic.luck::basic.luck.immune-to-defeat');
      const selected=session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:pick==='decline'?[]:['basic.luck::basic.luck.immune-to-defeat']});
      expect(selected.ok,JSON.stringify(selected.rejection)).toBe(true);
    }
    expect(calculateCardPower(s,s1.instanceId).value).toBe(power);
    expect(getEffectiveCardAttributes(s,s1.instanceId)).toEqual(expect.arrayContaining(attrs));
    advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;
    if(pick===true){
      expect(getLegalActions(s,'p1').some(a=>a.type==='activate_ability'&&a.cardInstanceId===s1.instanceId&&a.abilityId==='basic.luck.immune-to-defeat')).toBe(true);
      const activated=session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:s1.instanceId,abilityId:'basic.luck.immune-to-defeat'});
      expect(activated.ok,JSON.stringify(activated.rejection)).toBe(true);
      expect(s.abilityRuntime!.ongoingEffects.some(e=>e.sourceCardId===s1.instanceId&&e.ruleModifiers.some(m=>m.definition.rule==='immune_to_defeat'))).toBe(true);
    }
    if(pick==='decline'){
      expect(getLegalActions(s,'p1').some(a=>a.type==='activate_ability'&&a.cardInstanceId===s1.instanceId&&a.abilityId==='basic.luck.immune-to-defeat')).toBe(false);
      expect(restoreMatchSession(session.serializeSession(),AUTH).state.abilityRuntime!.pendingDecision).toBeUndefined();
    }
    const vp=s.players.find(p=>p.id==='p1')!.vp;
    processAbilityEvent(s,{id:'test-sei-self-win',type:'after_controller_wins_battle',playerId:'p1',battlefieldId:'miyama_town'});
    expect(s.players.find(p=>p.id==='p1')!.vp).toBe(vp+2);
  });

  it('S3 cap stays 0 with a later modifier; real S2 uses the new controller quote and printed <8 gate exception',()=>{
    const session=createSeiSession(20261322),s=session.state;
    const {copies,priorPower}=generateRealPillowBookCopies(session);
    const own=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===SEI_S1)!;
    // Bounded power-only active S1 input: the real S3 is active from an actual play above.
    own.zone='attack_area';s.abilityRuntime!.cardState[own.instanceId]={active:true,faceDown:false,playedRound:1,values:{'sei-spring-power':6}};
    s.abilityRuntime!.ongoingEffects.push({id:'sei-test-buff',sourceCardId:own.instanceId,abilityId:'test',controllerId:'p1',startRound:1,expiresAtRound:2,publicZones:[],
      ruleModifiers:[{id:'sei-test-add',sourceCardId:own.instanceId,controllerId:'p1',definition:{id:'sei-test-add',rule:'attack.currentPower',operation:'add',value:5,scope:{object:'source_card'}}}]});
    expect(calculateCardPower(s,own.instanceId).value).toBe(0);
    s.abilityRuntime!.ongoingEffects=s.abilityRuntime!.ongoingEffects.filter(e=>e.id!=='sei-test-buff');own.zone='skill';s.abilityRuntime!.cardState[own.instanceId]={active:false,faceDown:false,playedRound:0};
    (session as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
    advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;initializeActionTurns(s);
    const s2=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===SEI_S2)!;
    playNativePair(session,'p1',s2.instanceId);
    s.players[0]!.mana=3;
    expect(cardManaCost(s,copies[0]!)).toBe(1); // true original owner's Iliya discount
    const offered=session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:s2.instanceId,abilityId:SEI_FULL_MOON_ABILITY});
    expect(offered.ok,JSON.stringify(offered.rejection)).toBe(true);
    const pending=s.abilityRuntime!.pendingDecision!;
    expect(pending.target.id).toBe(SEI_FULL_MOON_TARGET);
    const view=projectAbilityState(s,'p1'),legal=getLegalActions(s,'p1').find(a=>a.type==='choose_target');
    expect(view.pendingDecision?.playBudget?.mana).toBe(3);
    expect(view.pendingDecision?.playBudget?.costs[copies[0]!]).toBe(2);
    expect(view.pendingDecision?.playBudget?.costs[copies[1]!]).toBe(2);
    expect(view.pendingDecision?.max).toBe(1);expect(legal?.max).toBe(1);
    const over=session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:copies});
    expect(over.ok).toBe(false);expect(s.players[0]!.mana).toBe(3);
    const choose=session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:[copies[0]!]});
    expect(choose.ok,JSON.stringify(choose.rejection)).toBe(true);
    expect(s.players[0]!.mana).toBe(1);expect(s.cards.find(c=>c.instanceId===copies[0])).toMatchObject({zone:'attack_area',controllerPlayerId:'p1'});
    expect(s.abilityRuntime!.cardState[copies[0]!]!.removeAtRoundEnd).toBe(true);
    expect(calculateCardPower(s,copies[0]!).value).toBe(priorPower+3);
  });

  it('S1 opponent win grants +2 VP to winner and caps Sei Shonagon at 3 VP per round across multiple wins', () => {
    const session=createSeiSession(20261323),s=session.state;
    const {copies}=generateRealPillowBookCopies(session);
    advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;initializeActionTurns(s);
    s.players.find(p=>p.id==='p3')!.locationId='shinto';
    playNativePair(session,'p2',copies[0]!);
    playNativePair(session,'p3',copies[1]!);
    advanceAbilityPhase(s,'battle',2);
    const vp=(id:string)=>s.players.find(p=>p.id===id)!.vp;
    const p1Start=vp('p1'),p2Start=vp('p2'),p3Start=vp('p3');
    processAbilityEvent(s,{id:'opp-win-1',type:'after_controller_wins_battle',playerId:'p2',battlefieldId:'miyama_town'});
    expect(vp('p2')).toBe(p2Start+2);
    expect(vp('p1')).toBe(p1Start+2);
    processAbilityEvent(s,{id:'opp-win-2',type:'after_controller_wins_battle',playerId:'p3',battlefieldId:'shinto'});
    expect(vp('p3')).toBe(p3Start+2);
    expect(vp('p1')).toBe(p1Start+3);
  });

  it('serializes two actual Full Moon Spring Trees with independent opponent phase choices',()=>{
    let room=createSeiSession(20261325),s=room.state;
    const {copies,priorOptions,priorPower,secondPower}=generateRealPillowBookCopies(room,true);
    (room as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
    advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;initializeActionTurns(s);
    const s2=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===SEI_S2)!;playNativePair(room,'p1',s2.instanceId);
    s.players[0]!.mana=4;
    const a=room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:s2.instanceId,abilityId:SEI_FULL_MOON_ABILITY});
    expect(a.ok,JSON.stringify(a.rejection)).toBe(true);
    const choose=(ids:string[])=>{const d=s.abilityRuntime!.pendingDecision!;const out=room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:ids});expect(out.ok,JSON.stringify(out.rejection)).toBe(true);};
    expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual(copies.slice().sort());
    choose(copies);
    const first=s.abilityRuntime!.pendingDecision!;
    expect(first.target.id).toBe(SEI_INHERIT_ABILITY_TARGET);expect(first.context.sourceCardId).toBe(copies[0]);
    expect(first.candidates).toEqual(priorOptions[0]!.slice().sort());
    expect(s.abilityRuntime!.cardState[first.context.sourceCardId]!.values).toMatchObject({'sei-spring-power':priorPower});
    expect(declaredStoredCardValueIds(s.abilityRuntime!.pack.cards[SEI_S1]!)).toContain('sei-spring-power');
    // Real first-window reconnect. Each malformed signed snapshot is independent:
    // mutate exactly one field, reject actual restore, then restore and compare all bytes.
    room=restoreMatchSession(room.serializeSession(),AUTH);s=room.state;
    const firstBytes=JSON.stringify(room.serializeSession());
    const isolated=(change:()=>void,rollback:()=>void)=>{
      change();try {expect(()=>restoreMatchSession(room.serializeSession(),AUTH)).toThrow();}
      finally{rollback();}
      expect(JSON.stringify(room.serializeSession())).toBe(firstBytes);
    };
    const power=s.abilityRuntime!.cardState[first.context.sourceCardId]!.values!;
    isolated(()=>{power['sei-spring-power']=priorPower+1;},()=>{power['sei-spring-power']=priorPower;});
    const sourceMap=s.modeState!.seiFullMoonSources as Record<string,string>,key=first.context.sourceCardId+':2',originalOwner=sourceMap[key]!;
    isolated(()=>{sourceMap[key]='p3';},()=>{sourceMap[key]=originalOwner;});
    const custom=(s.modeState as {seiPendingInherits?:Array<{ctx:{sourceCardId:string}}>})?.seiPendingInherits;
    if(custom?.length){const entry=custom.at(-1)!;isolated(()=>{custom.pop();},()=>{custom.push(entry);});}
    else {const frame=s.abilityRuntime!.pendingCurseGuardPlayQueue?.find(e=>!Array.isArray(e));expect(frame).toBeDefined();
      const entry=frame!.pairs.at(-1)!;expect(entry).toBeDefined();isolated(()=>{frame!.pairs.pop();},()=>{frame!.pairs.push(entry);});}
    expect(s.abilityRuntime!.pendingDecision?.id).toBe(first.id);
    expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:first.id,selectedIds:priorOptions[1]!.slice(0,1)}).ok).toBe(false);
    choose([first.candidates[0]!]);
    const second=s.abilityRuntime!.pendingDecision!;
    expect(second.target.id).toBe(SEI_INHERIT_ABILITY_TARGET);expect(second.context.sourceCardId).toBe(copies[1]);
    expect(second.candidates).toEqual(priorOptions[1]!.slice().sort());
    // Real second-window reconnect, same isolated corruption and byte-for-byte rollback.
    room=restoreMatchSession(room.serializeSession(),AUTH);s=room.state;
    const secondBytes=JSON.stringify(room.serializeSession()),selectedMap=s.modeState!.seiInheritedAbilities as Record<string,string>,originalChoice=selectedMap[key]!;
    selectedMap[key]=second.candidates[0]!;
    try {expect(()=>restoreMatchSession(room.serializeSession(),AUTH)).toThrow();}
    finally{selectedMap[key]=originalChoice;}
    expect(JSON.stringify(room.serializeSession())).toBe(secondBytes);
    expect(s.abilityRuntime!.pendingDecision?.id).toBe(second.id);
    // Bounded scheduling fixture: both Spring Trees above came from real paid Full Moon
    // play. Move only the second genuine active offer to the idle continuation slot;
    // this does not claim a naturally reproduced third-party blocking window.
    for(const sourceClosed of [false,true]){
      const queued=structuredClone(s),qr=queued.abilityRuntime!,offer=qr.pendingDecision!;
      queued.modeState!.seiPendingInherits=[{ctx:offer.context,options:[...offer.candidates]}];
      delete qr.pendingDecision;
      expect(validSeiSpringChoices(queued)).toBe(true);
      const originalCount=qr.cardPlayCountByInstance?.[offer.context.sourceCardId];
      if(sourceClosed)qr.cardState[offer.context.sourceCardId]!.active=false;
      expect(drainSeiPendingInherits(queued,()=>offer.id)).toBe(true);
      expect(queued.modeState!.seiPendingInherits).toBeUndefined();
      expect(qr.cardPlayCountByInstance?.[offer.context.sourceCardId]).toBe(originalCount);
      expect(validSeiSpringChoices(queued)).toBe(true);
      if(sourceClosed){
        expect(qr.pendingDecision).toBeUndefined();
        expect(qr.events.filter(e=>e.type==='sei_spring_selection_committed'&&e.sourceCardId===offer.context.sourceCardId)).toMatchObject([{details:{choice:''}}]);
        expect((queued.modeState!.seiInheritedAbilities as Record<string,string>)[offer.context.sourceCardId+':2']).toBeUndefined();
      }else{
        expect(qr.pendingDecision).toMatchObject({id:offer.id,candidates:offer.candidates});
      }
    }
    expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:first.id,selectedIds:[first.candidates[0]!]}).ok).toBe(false);
    choose([second.candidates[0]!]);
    expect(s.abilityRuntime!.pendingDecision).toBeUndefined();expect(s.players[0]!.mana).toBe(0);
    expect(calculateCardPower(s,copies[0]!).value).toBe(priorPower+3);expect(calculateCardPower(s,copies[1]!).value).toBe(secondPower+3);
  },20000);

  it('revalidates a real paid Full Moon inheritance queue when restoring and expiring its source',()=>{
    const room=createSeiSession(20261325),s=room.state;
    const {copies}=generateRealPillowBookCopies(room,true);
    (room as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
    advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;initializeActionTurns(s);
    const s2=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===SEI_S2)!;playNativePair(room,'p1',s2.instanceId);
    s.players[0]!.mana=4;
    expect(room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:s2.instanceId,abilityId:SEI_FULL_MOON_ABILITY}).ok).toBe(true);
    const fullMoon=s.abilityRuntime!.pendingDecision!;
    expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:fullMoon.id,selectedIds:[copies[0]!]}).ok).toBe(true);
    const rr=s.abilityRuntime!,offer=rr.pendingDecision!;
    expect(offer.target.id).toBe(SEI_INHERIT_ABILITY_TARGET);
    // Only the scheduling slot is bounded. All origin, payment, play, and option rows above are real.
    const entry={ctx:structuredClone(offer.context),options:[...offer.candidates]};
    s.modeState!.seiPendingInherits=[entry];delete rr.pendingDecision;
    expect(validSeiSpringChoices(s)).toBe(true);
    const reopened=restoreMatchSession(room.serializeSession(),AUTH);
    expect(reopened.state.modeState!.seiPendingInherits).toBeDefined();
    const original=entry.ctx.event!;
    for(const bad of [{...original,type:'on_source_card_closed' as const},{...original,playerId:'p7'},{...original,sourceCardId:copies[1]!}]){
      entry.ctx.event=bad;
      expect(()=>restoreMatchSession(room.serializeSession(),AUTH)).toThrow();
      entry.ctx.event=original;
    }
    // Bounded closure mirrors the actual non-residual servant close path. Never invent a
    // close event or rewrite the genuine paid play receipt.
    const physical=s.cards.find(c=>c.instanceId===offer.context.sourceCardId)!;
    rr.cardState[physical.instanceId]!.active=false;delete rr.cardState[physical.instanceId]!.residualUntilBattleLoss;
    clearTransientCardTransformState(s,physical.instanceId);
    physical.zone='skill';physical.controllerPlayerId=physical.ownerPlayerId;
    physical.visibility={scope:'owner_only',ownerPlayerId:physical.ownerPlayerId};
    expect(validSeiStoredValues(s)).toBe(true);
    expect(drainSeiPendingInherits(s,()=>offer.id)).toBe(true);
    expect(validSeiSpringChoices(s)).toBe(true);
    expect(validSeiPillowHistory(s)).toBe(true);
    expect(()=>restoreMatchSession(room.serializeSession(),AUTH)).not.toThrow();
  },20000);
  it('a real Nursery restart closes a borrowed one-game Spring Trees without stale Full Moon authority',()=>{
    const session=createSeiSession(20261327),s=session.state;
    const {copies}=generateRealPillowBookCopies(session);
    (session as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
    for(const p of s.players)p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';
    advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;initializeActionTurns(s);
    const s2=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===SEI_S2)!;
    playNativePair(session,'p1',s2.instanceId);
    const activate=(actor:string,id:string,ability:string)=>{
      const result=session.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:id,abilityId:ability});
      expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
    };
    activate('p1',s2.instanceId,SEI_FULL_MOON_ABILITY);
    const offer=s.abilityRuntime!.pendingDecision!;
    const borrowed=copies[0]!;
    expect(offer.candidates).toContain(borrowed);
    expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:offer.id,selectedIds:[borrowed]}).ok).toBe(true);
    while(s.abilityRuntime!.pendingDecision?.target.id===SEI_INHERIT_ABILITY_TARGET){
      const d=s.abilityRuntime!.pendingDecision!;
      expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[]}).ok).toBe(true);
    }
    expect(s.cards.find(c=>c.instanceId===borrowed)).toMatchObject({zone:'attack_area',controllerPlayerId:'p1'});
    const nursery=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.nursery.skill.sc-nursery-1')!;
    playNativePair(session,'p2',nursery.instanceId);
    // Bounded battle entry, real legal attack and genuine Nursery before-defeat trigger.
    advanceAbilityPhase(s,'battle',2);s.round.startingSeat=1;s.round.prioritySeat=7;
    (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
    expect(s.round).toMatchObject({roundNumber:2,activePhase:'preparation'});
    expect(s.abilityRuntime!.events.filter(e=>e.type==='round_restarted_from_preparation')).toHaveLength(1);
    const after=s.cards.find(c=>c.instanceId===borrowed)!;
    expect(after.zone).not.toBe('attack_area');
    const restored=restoreMatchSession(session.serializeSession(),AUTH);
    expect(restored.state.round.roundNumber).toBe(2);
    expect(restored.state.abilityRuntime!.cardPlayCountByInstance?.[borrowed]).toBe(1);
    delete restored.state.abilityRuntime!.cardPlayCountByInstance![borrowed];
    expect(()=>restoreMatchSession(restored.serializeSession(),AUTH)).toThrow();
    // Bounded second action entry: Nursery's real cancellation has already committed above.
    for(const p of s.players)p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';
    advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;initializeActionTurns(s);
    playNativePair(session,'p1',s2.instanceId);
    activate('p1',s2.instanceId,SEI_FULL_MOON_ABILITY);
    const second=s.abilityRuntime!.pendingDecision;
    expect(second?.candidates??[],JSON.stringify({zone:after.zone,candidates:second?.candidates,
      playedRound:s.abilityRuntime!.cardState[borrowed]?.playedRound,perGame:s.abilityRuntime!.abilityUsage[seiCopyPerGameKey(borrowed)]})).not.toContain(borrowed);
    expect(second?.candidates).toContain(copies[1]);
    expect(projectAbilityState(s,'p1').pendingDecision?.candidates).toEqual(second?.candidates);
    const legal=getLegalActions(s,'p1').find(a=>a.type==='choose_target');expect(legal?.candidates).toEqual(second?.candidates);
    const before=s.players[0]!.mana,revision=s.abilityRuntime!.revision;
    expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:second!.id,selectedIds:[borrowed]}).ok).toBe(false);
    expect(s.players[0]!.mana).toBe(before);expect(s.abilityRuntime!.revision).toBe(revision);
    expect(s.abilityRuntime!.pendingDecision?.id).toBe(second!.id);
    expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:second!.id,selectedIds:[copies[1]!]}).ok).toBe(true);
    expect(s.cards.find(c=>c.instanceId===copies[1])).toMatchObject({zone:'attack_area',controllerPlayerId:'p1'});
    expect(s.abilityRuntime!.cardPlayCountByInstance?.[copies[1]!]).toBe(1);
  },15000);

  it.each([false,true])('Full Moon with true Iliya discount and Amakusa contribution at zero own mana (cancel $0)',(cancel)=>{
    let room=createSeiSession(20261326),s=room.state;
    const {copies}=generateRealPillowBookCopies(room);
    (room as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
    advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;initializeActionTurns(s);
    const s2=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===SEI_S2)!;playNativePair(room,'p1',s2.instanceId);
    s.players[0]!.mana=0;s.players[6]!.locationId='shinto';s.players[6]!.mana=4;
    expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe('p7');
    const a=room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:s2.instanceId,abilityId:SEI_FULL_MOON_ABILITY});
    expect(a.ok,JSON.stringify(a.rejection)).toBe(true);
    const choose=(ids:string[])=>{const d=s.abilityRuntime!.pendingDecision!,out=room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:ids});expect(out.ok,JSON.stringify(out.rejection)).toBe(true);};
    const original=s.abilityRuntime!.pendingDecision!.id;
    expect(projectAbilityState(s,'p1').pendingDecision?.playBudget?.costs[copies[0]!]).toBe(1);
    choose([copies[0]!]);expect(s.abilityRuntime!.pendingDecision?.target.id).toBe('amakusa-borrow-mana-payment');
    expect(s.players[0]!.mana).toBe(0);expect(s.players[6]!.mana).toBe(4);
    expect(s.cards.find(c=>c.instanceId===copies[0])?.zone).toBe('skill');
    room=restoreMatchSession(room.serializeSession(),AUTH);s=room.state;
    expect(s.abilityRuntime!.pendingDecision?.target.id).toBe('amakusa-borrow-mana-payment');
    if(cancel){
      choose(['amakusa-cancel-payment']);expect(s.abilityRuntime!.pendingDecision?.id).toBe(original);
      expect(s.players[6]!.mana).toBe(4);expect(s.cards.find(c=>c.instanceId===copies[0])?.zone).toBe('skill');
      choose([copies[0]!]);
    }
    choose(['p7']);
    expect(s.players[0]!.mana).toBe(0);expect(s.players[6]!.mana).toBe(3);
    expect(s.cards.find(c=>c.instanceId===copies[0])).toMatchObject({zone:'attack_area',controllerPlayerId:'p1'});
    expect(s.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);
  },20000);

  it('requires a real S3 creation receipt and refuses an unregistered generated S1 even with a per-game key',()=>{
    const room=createSeiSession(20261324),s=room.state;
    const {sourceId,copies}=generateRealPillowBookCopies(room);
    const bad=structuredClone(s),r=bad.abilityRuntime!;
    const valid=bad.cards.find(c=>c.instanceId===copies[0])!;
    const id=valid.instanceId+'-unregistered';
    bad.cards.push({...valid,instanceId:id,zone:'attack_area'});
    r.cardState[id]={active:true,faceDown:false,playedRound:1};
    r.abilityUsage[seiCopyPerGameKey(id)]=1;
    expect(isNativeSeiS1Source(bad,id,'p2',SEI_SPRING_WIN_ABILITY)).toBe(false);
    const receipt=s.abilityRuntime!.events.find(e=>e.type==='sei_pillow_book_copy_created'&&e.cardInstanceId===copies[0]);
    expect(receipt).toMatchObject({sourceCardId:sourceId,controllerId:'p1',playerId:'p2',roundNumber:1});
    expect(validSeiPillowHistory(s)).toBe(true);
    const saved=room.serializeSession();
    expect(saved.replaySnapshots.every(cp=>validSeiBasicHistory(cp.state)&&validSeiPillowHistory(cp.state))).toBe(true);
    const legit=restoreMatchSession(saved,AUTH);
    expect(legit.state.cards.find(c=>c.instanceId===copies[0])?.zone).toBe('skill');
    const missing=restoreMatchSession(room.serializeSession(),AUTH);
    missing.state.abilityRuntime!.events=missing.state.abilityRuntime!.events.filter(e=>e.cardInstanceId!==copies[0]||e.type!=='sei_pillow_book_copy_created');
    expect(()=>restoreMatchSession(missing.serializeSession(),AUTH)).toThrow();
  },20000);
});
