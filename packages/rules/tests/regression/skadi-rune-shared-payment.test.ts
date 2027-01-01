import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, cardManaCost, initializeActionTurns } from '../../src/ability/interpreter';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import { quoteAmakusaMana, AMAKUSA_MANA_TARGET, AMAKUSA_MANA_SELF, AMAKUSA_MANA_CANCEL } from '../../src/ability/amakusa-mana-payment';
import { bazettSwordPrivileges } from '../../src/ability/logical-day-cycle';
import { finishOpeningSession } from '../../../../e2e/support/fixed-roster-fixture';

const auth={persistenceSecret:'skadi-rune-shared-payment',persistenceScope:'skadi-rune-shared-payment'};
const sourceDefinition='servant.skadi.skill.sc-skadi-1';
const abilityId='sc-skadi-1.staged-rune-choice';
type Room=ReturnType<typeof createMatchSession>;
function choose(room:Room,selectedIds:string[]){
  return room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:room.getPlayerView('p1').pendingDecision!.id,selectedIds});
}
function setup(mana:number,lender=4,akiha=false,gateOnly=false){
  const room=gateOnly?createMatchSession({persistenceSecret:'skadi-rune-shared-payment',persistenceScope:'skadi-rune-shared-payment',seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.bazett','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
    startingServantIds:['servant.skadi','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']}):akiha?createMatchSession({persistenceSecret:'skadi-rune-shared-payment',persistenceScope:'skadi-rune-shared-payment',seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.akiha','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
    startingServantIds:['servant.skadi','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']}):
    createMatchSession({persistenceSecret:'skadi-rune-shared-payment',persistenceScope:'skadi-rune-shared-payment',seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.sieg','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
    startingServantIds:['servant.skadi','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
  finishOpeningSession(room);
  const s=room.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';p.mana=10;}
  s.players[6]!.locationId='shinto';s.players[6]!.mana=lender;
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===sourceDefinition)!;
  const owned=s.cards.filter(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack');
  const agility=owned.find(c=>getEffectiveCardAttributes(s,c.instanceId).includes('\u8fc5\u6377'))!;
  const magic=owned.find(c=>c.instanceId!==agility?.instanceId&&getEffectiveCardAttributes(s,c.instanceId).includes('\u9b54\u672f'))!;
  const next=owned.find(c=>c.instanceId!==agility?.instanceId&&c.instanceId!==magic?.instanceId&&cardManaCost(s,c.instanceId)===1)!;
  expect(agility).toBeDefined();expect(magic).toBeDefined();expect(next).toBeDefined();
  for(const c of [agility,magic,next]){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
  advanceAbilityPhase(s,'action',1);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
  const send=(action:Parameters<Room['dispatchPlayerAction']>[1])=>{const res=room.dispatchPlayerAction('p1',action);expect(res.ok,JSON.stringify(res.rejection)).toBe(true);};
  send({type:'skip_normal_move'});
  for(const c of [agility,magic])send({type:'stage_attack_card',cardInstanceId:c.instanceId});
  send({type:'confirm_staged_attack'});
  for(let i=0;i<8;i++){
    const target=s.abilityRuntime!.pendingDecision?.target.id;
    if(target==='akiha-mana-payment')expect(choose(room,['akiha-pay-own-mana']).ok).toBe(true);
    else if(target===AMAKUSA_MANA_TARGET)expect(choose(room,[AMAKUSA_MANA_SELF]).ok).toBe(true);
    else break;
  }
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(s.abilityRuntime!.attackPlayFacts!.filter(f=>[agility.instanceId,magic.instanceId].includes(f.instanceId))).toHaveLength(2);
  if(gateOnly){
    // A bounded hand-availability premise after two genuine basic plays.
    // Preserve all original physical cards and histories.
    for(const c of s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')){
      c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};
    }
    expect(s.cards.some(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')).toBe(false);
    const sword=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.bazett.skill.s2')!;
    expect(sword.zone).toBe('skill');
    expect(bazettSwordPrivileges(s,sword.instanceId).dayTwo).toBe(false);
    expect(cardManaCost(s,sword.instanceId)).toBe(1);
  }
  s.players[0]!.mana=mana;s.players[6]!.mana=lender;
  if(lender)expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe('p7');
  return {room,source:source.instanceId,pair:[agility.instanceId,magic.instanceId],next:next.instanceId};
}
const launch=(room:Room,source:string)=>room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source,abilityId});
const pending=(room:Room)=>room.state.abilityRuntime!.pendingDecision!;
const balances=(room:Room)=>[room.state.players[0]!.mana,room.state.players[6]!.mana];

it('offers and pays a fixed rune with two own mana plus one actual Amakusa contribution; free dark attack remains available',()=>{
  let {room,source,pair,next}=setup(2);
  expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining({type:'activate_ability',cardInstanceId:source,abilityId}));
  expect(launch(room,source).ok).toBe(true);
  expect(pending(room).target.id).toBe('skadi_hurricane_rune_pair');
  expect(choose(room,pair).ok).toBe(true);
  expect(pending(room).target.id).toBe(AMAKUSA_MANA_TARGET);
  expect(balances(room)).toEqual([2,4]);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(choose(room,[AMAKUSA_MANA_SELF]).ok).toBe(false);
  expect(balances(room)).toEqual([2,4]);
  expect(choose(room,[AMAKUSA_MANA_CANCEL]).ok).toBe(true);
  expect(pending(room).target.id).toBe('skadi_hurricane_rune_pair');
  expect(choose(room,pair).ok).toBe(true);
  expect(choose(room,['p7']).ok).toBe(true);
  expect(balances(room)).toEqual([0,3]);
  expect(pending(room).target.id).toBe('skadi_hurricane_attack_to_play');
  expect(pending(room).candidates).toContain(next);
  expect(choose(room,[next]).ok).toBe(true);
  expect(pending(room).candidates).not.toContain('\u660e\u7f6e');
  expect(choose(room,['\u6697\u7f6e']).ok).toBe(true);
  expect(room.state.abilityRuntime!.cardState[next]).toMatchObject({faceDown:true,active:false,paidManaOnPlay:0});
  expect(room.state.abilityRuntime!.attackPlayFacts!.filter(f=>f.instanceId===next)).toHaveLength(1);
  expect(balances(room)).toEqual([0,3]);
  expect(launch(room,source).ok).toBe(false);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(balances(room)).toEqual([0,3]);
},20000);

it('uses the same single-payment maximum instead of summing mixed provider credit',()=>{
  const {room,source}=setup(1,4,true);
  expect(launch(room,source).ok).toBe(false);
  expect(balances(room)).toEqual([1,4]);
},20000);

it.each(['fixed-self','fixed-amakusa'] as const)('proves the two separate real payments cannot consume the same credit twice: %s',mode=>{
  let {room,source,pair,next}=setup(3);
  const countBefore=room.state.abilityRuntime!.playCounters!.attacksDeclaredByPlayer.p1;
  expect(cardManaCost(room.state,next)).toBe(1);
  expect(launch(room,source).ok).toBe(true);
  expect(choose(room,pair).ok).toBe(true);
  expect(pending(room).target.id).toBe(AMAKUSA_MANA_TARGET);
  expect(choose(room,[mode==='fixed-self'?AMAKUSA_MANA_SELF:'p7']).ok).toBe(true);
  expect(balances(room)).toEqual(mode==='fixed-self'?[0,4]:[1,3]);
  expect(pending(room).target.id).toBe('skadi_hurricane_attack_to_play');
  // The genuine 10-mana castle cannot enter via an insufficient ordinary skill-zone gate.
  const castle=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.skadi.skill.sc-skadi-3')!;
  expect(pending(room).candidates).not.toContain(castle.instanceId);
  expect(choose(room,[castle.instanceId]).ok).toBe(false);
  expect(choose(room,[next]).ok).toBe(true);
  expect(pending(room).target.id).toBe('skadi_hurricane_attack_face');
  expect(pending(room).candidates).toEqual(expect.arrayContaining(['\u660e\u7f6e','\u6697\u7f6e']));
  const faceDecision=pending(room).id;
  for(const viewer of ['p2','spectator:skadi-shared'])expect(room.getPlayerView(viewer).pendingDecision).toBeUndefined();
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(choose(room,['\u660e\u7f6e']).ok).toBe(true);
  if(mode==='fixed-self'){
    expect(pending(room).target.id).toBe(AMAKUSA_MANA_TARGET);
    expect(balances(room)).toEqual([0,4]);
    room=restoreMatchSession(room.serializeSession(),auth);
    expect(choose(room,[AMAKUSA_MANA_SELF]).ok).toBe(false);
    expect(choose(room,[AMAKUSA_MANA_CANCEL]).ok).toBe(true);
    expect(pending(room).id).toBe(faceDecision);
    expect(balances(room)).toEqual([0,4]);
    expect(choose(room,['\u660e\u7f6e']).ok).toBe(true);
    expect(choose(room,['p7']).ok).toBe(true);
  }
  expect(balances(room)).toEqual([0,3]);
  expect(room.state.abilityRuntime!.cardState[next]).toMatchObject({faceDown:false,active:true,paidManaOnPlay:mode==='fixed-self'?0:1});
  expect(room.state.abilityRuntime!.attackPlayFacts!.filter(f=>f.instanceId===next)).toHaveLength(1);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);
  expect(room.state.abilityRuntime!.playCounters!.attacksDeclaredByPlayer.p1).toBe(countBefore);
  expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:faceDecision,selectedIds:['\u660e\u7f6e']}).ok).toBe(false);
  expect(balances(room)).toEqual([0,3]);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(balances(room)).toEqual([0,3]);
},20000);

it('does not offer the fixed rune after its only credit ceases to be available',()=>{
  const {room,source}=setup(2,0);
  expect(room.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining({type:'activate_ability',cardInstanceId:source,abilityId}));
  expect(launch(room,source).ok).toBe(false);
  expect(balances(room)).toEqual([2,0]);
},20000);

it('revalidates the shared payer if its mana eligibility changes before the uncommitted rune choice',()=>{
  const {room,source,pair}=setup(2);
  expect(launch(room,source).ok).toBe(true);
  const decision=pending(room).id;
  // Bounded fixture: a credit disappears while the initial choice is open;
  // no fabricated payment or play fact is introduced.
  room.state.players[6]!.mana=0;
  expect(quoteAmakusaMana(room.state,'p1')).toBeUndefined();
  const before=room.getState();
  expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:decision,selectedIds:pair}).ok).toBe(false);
  expect(room.getState()).toEqual(before);
  expect(balances(room)).toEqual([2,0]);
},20000);

it.each([8,9])('never offers Hurricane when only a real eight-mana skill remains and the fixed fee necessarily leaves below eight: %s',mana=>{
  const {room,source}=setup(mana,4,false,true);
  expect(room.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining({type:'activate_ability',cardInstanceId:source,abilityId}));
  expect(launch(room,source).ok).toBe(false);
  expect(balances(room)).toEqual([mana,4]);
},20000);

it('keeps the actual gated sword when a legitimate fixed-fee contribution leaves exactly eight mana',()=>{
  let {room,source,pair}=setup(10,4,false,true);
  const sword=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.bazett.skill.s2')!;
  expect(launch(room,source).ok).toBe(true);
  expect(choose(room,pair).ok).toBe(true);
  expect(pending(room).target.id).toBe(AMAKUSA_MANA_TARGET);
  expect(choose(room,[AMAKUSA_MANA_SELF]).ok).toBe(false);
  expect(balances(room)).toEqual([10,4]);
  expect(choose(room,['p7']).ok).toBe(true);
  expect(balances(room)).toEqual([8,3]);
  expect(pending(room).candidates).toEqual([sword.instanceId]);
  expect(choose(room,[sword.instanceId]).ok).toBe(true);
  expect(pending(room).candidates).toEqual(['\u660e\u7f6e']);
  expect(choose(room,['\u660e\u7f6e']).ok).toBe(true);
  expect(balances(room)).toEqual([7,3]);
  expect(room.state.abilityRuntime!.attackPlayFacts!.filter(f=>f.instanceId===sword.instanceId)).toHaveLength(1);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(balances(room)).toEqual([7,3]);
},20000);
