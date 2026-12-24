import { expect, it } from 'vitest';
import { createPostOpeningSession, humans, referenceSevenServants, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, calculateCardPower, cardManaCost, initializeActionTurns } from '../../src/ability/interpreter';
import { dissolveTemporaryAttacks, temporaryCopySource, validTemporaryAttackState } from '../../src/ability/temporary-attacks';
import { fujinoInjuryKey } from '../../src/ability/fujino-injury-draw';

const auth={persistenceSecret:'atalanta-boar-stacks',persistenceScope:'atalanta-boar-stacks'};
const boar='servant.atalanta.skill.sc-atalanta-1', arrow='servant.atalanta.skill.sc-atalanta-2', independent='servant.atalanta.skill.sc-atalanta-3';
function setup(fujino=false,stheno=false,sieg=false) {
  const m=createPostOpeningSession({...auth,eventPoolId:'event-set.midsummer',humanPlayerIds:humans,preserveRosterOrder:true,
    startingMasterIds:fujino?['master.fujino',...referenceSevenMasters.slice(1)]:sieg?['master.sieg',...referenceSevenMasters.slice(1)]:referenceSevenMasters,
    startingServantIds:stheno?['servant.atalanta','servant.stheno',...referenceSevenServants.slice(2)]:['servant.atalanta',...referenceSevenServants.slice(1)]});
  const prep=()=>{
    const s=m.state;Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});
    s.eventPlacements=[];s.currentSituationModifiers=[];
    Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{shinto:['p1']}});
    s.players[0]!.locationId='shinto';s.players[0]!.mana=12;
  };
  prep();
  const find=(id:string)=>m.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===id)!;
  const send=(cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>{
    const out=m.dispatchPlayerAction('p1',cmd);expect(out.ok,JSON.stringify([cmd,out.rejection])).toBe(true);return out;
  };
  const play=(a:string,b:string,secondDark=false)=>{
    send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:a});
    send({type:'stage_attack_card',cardInstanceId:b,...(secondDark?{faceDown:true}:{})});send({type:'confirm_staged_attack'});
  };
  const copy=(id:string)=>{
    const source=find(arrow);
    send({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-atalanta-2.copy'});
    const d=m.getPlayerView('p1').pendingDecision!;expect(d.candidates).toContain(id);
    expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
    send({type:'choose_target',decisionId:d.id,selectedIds:[id]});
    return m.state.cards.find(c=>c.generatedBy===source.instanceId)!;
  };
  const probe=(id:string)=>({power:calculateCardPower(m.state,id,0).value,cost:cardManaCost(m.state,id)});
  return {m,find,send,play,copy,probe,prep};
}
it('counts exactly one or two live native Boar sources for other original attacks, preserving paid batch and temporary copy',()=>{
  const {m,find,play,copy,probe}=setup();
  const b=find(boar), a=find(arrow), basic=find('card.cardb2');
  expect(probe(basic.instanceId)).toEqual({power:3,cost:0});
  play(b.instanceId,a.instanceId);
  const paid=m.state.players[0]!.mana;
  expect(paid).toBe(5);
  expect.soft(probe(basic.instanceId)).toEqual({power:7,cost:3});
  expect.soft(probe(a.instanceId)).toEqual({power:8,cost:6});
  const c=copy(b.instanceId);
  expect(m.state.players[0]!.mana).toBe(paid);
  expect(m.state.abilityRuntime!.cardState[c.instanceId]!.paidManaOnPlay).toBe(0);
  expect.soft(probe(basic.instanceId)).toEqual({power:11,cost:6});
  expect.soft(probe(a.instanceId)).toEqual({power:12,cost:10});
  expect(probe(b.instanceId)).toEqual({power:4,cost:5});
  expect(probe(c.instanceId)).toEqual({power:4,cost:5});
  expect(probe(find(independent).instanceId)).toEqual({power:14,cost:12});
  expect(validTemporaryAttackState(m.state)).toBe(true);
  const restored=restoreMatchSession(m.serializeSession(),auth);
  for(const viewer of ['p1','p2','spectator']) {
    const v=restored.getPlayerView(viewer);
    expect(v.cards.find(x=>x.instanceId===c.instanceId)?.temporaryAttack).toMatchObject({kind:'copy',basePower:0});
    expect(JSON.stringify(v)).not.toContain('atalantaOpeningOrigin');
  }
  expect.soft(calculateCardPower(restored.state,basic.instanceId,0).value).toBe(11);
  expect.soft(cardManaCost(restored.state,basic.instanceId)).toBe(6);
  advanceAbilityPhase(restored.state,'round_end');
  expect(restored.state.cards.some(x=>x.instanceId===c.instanceId)).toBe(false);
  expect(cardManaCost(restored.state,basic.instanceId)).toBe(3);
  advanceAbilityPhase(restored.state,'action',2);
  expect(restored.state.round.roundNumber).toBe(2);
  expect(restored.state.cards.some(x=>x.instanceId===c.instanceId)).toBe(false);
  expect(restored.state.abilityRuntime!.cardState[b.instanceId]!.active).toBe(true);
  expect(calculateCardPower(restored.state,b.instanceId,0).value).toBe(0);
  expect(calculateCardPower(restored.state,basic.instanceId,0).value).toBe(7);
  expect(cardManaCost(restored.state,basic.instanceId)).toBe(3);
  // Controlled source-invalidity witness; closing an original must leave the genuine temporary copy live.
  m.state.abilityRuntime!.cardState[b.instanceId]!.active=false;
  expect.soft(probe(basic.instanceId)).toEqual({power:7,cost:3});
  expect(probe(c.instanceId)).toEqual({power:0,cost:5});
  const independentAction={type:'activate_ability' as const,cardInstanceId:find(independent).instanceId,abilityId:'servant.atalanta.skill.sc-atalanta-3.gain-vp'};
  expect(m.dispatchPlayerAction('p1',independentAction).ok).toBe(false);
  // An opposing darkening or closure invalidates only that copy; no stored ongoing bonus survives deletion.
  m.state.abilityRuntime!.cardState[c.instanceId]!.faceDown=true;
  expect(probe(basic.instanceId)).toEqual({power:3,cost:0});
  dissolveTemporaryAttacks(m.state,{expireAtRoundEnd:false});
  expect(m.state.cards.some(x=>x.instanceId===c.instanceId)).toBe(false);
});
it('does not boost borrowed foreign basics; genuine basic copied in round two retains original opening ancestry and actual one-Boar payment',()=>{
  const {m,find,play,copy,probe,prep}=setup();
  const b=find(boar),a=find(arrow);
  const first=m.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&c.definitionId.startsWith('card.card'))!;
  play(b.instanceId,first.instanceId);
  advanceAbilityPhase(m.state,'round_end');advanceAbilityPhase(m.state,'action',2);initializeActionTurns(m.state);prep();
  expect(m.state.abilityRuntime!.cardState[b.instanceId]!.active).toBe(true);
  const basic=m.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&m.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  const printed=m.state.abilityRuntime!.pack.cards[basic.definitionId]!.cardFace;
  expect(typeof printed.basePower).toBe('number');
  const base=Number(printed.basePower),cost=Number(printed.cost);
  const quote=probe(basic.instanceId);expect(quote).toEqual({power:base+4,cost:cost+base});
  play(a.instanceId,basic.instanceId);
  expect(m.state.abilityRuntime!.cardState[basic.instanceId]!.paidManaOnPlay).toBe(cost+base);
  expect.soft(m.state.players[0]!.mana).toBe(12-6-cost-base);
  const paid=m.state.players[0]!.mana;
  const c=copy(basic.instanceId);
  expect(m.state.players[0]!.mana).toBe(paid);
  expect.soft(probe(c.instanceId)).toEqual({power:base+4,cost:cost+base});
  const meta=m.state.abilityRuntime!.cardState[c.instanceId]!.temporaryAttack!;
  expect(validTemporaryAttackState(m.state)).toBe(true);
  const foreign=m.state.cards.find(x=>x.ownerPlayerId!=='p1'&&x.definitionId===basic.definitionId)!;
  expect(foreign).toBeDefined();
  foreign.controllerPlayerId='p1';
  expect(probe(foreign.instanceId)).toEqual({power:base,cost});
  const native=m.state.cards.find(x=>x.instanceId===basic.instanceId)!;
  native.ownerPlayerId='p2';native.controllerPlayerId='p2';
  expect(probe(native.instanceId)).toEqual({power:base,cost});
  native.controllerPlayerId='p1';
  expect(probe(native.instanceId)).toEqual({power:base+4,cost:cost+base});
  const fact=m.state.abilityRuntime!.attackPlayFacts![meta.copiedPlayIndex!]!;
  expect(temporaryCopySource(m.state,'p1',a.instanceId,basic.instanceId)?.index).toBe(meta.copiedPlayIndex);
  m.state.abilityRuntime!.attackPlayFacts!.push({...fact});
  expect(temporaryCopySource(m.state,'p1',a.instanceId,basic.instanceId,meta.abilityId,meta.copiedPlayIndex)?.index).toBe(meta.copiedPlayIndex);
  expect(temporaryCopySource(m.state,'p1',a.instanceId,basic.instanceId,meta.abilityId,0)).toBeUndefined();
  // Later play history does not invalidate the original certified copy.
  expect.soft(probe(c.instanceId)).toEqual({power:base+4,cost:cost+base});
  const bad=structuredClone(m.state);bad.abilityRuntime!.attackPlayFacts![meta.copiedPlayIndex!]!.playerId='p2';
  expect(validTemporaryAttackState(bad)).toBe(false);
  expect.soft(calculateCardPower(bad,c.instanceId,0).value).toBe(base);
});
it('charges printed base power rather than the shoulder-injury adjusted power',()=>{
  const {m,find,play,probe}=setup(true);
  const b=find(boar),a=find(arrow),basic=find('card.cardb2');
  play(b.instanceId,a.instanceId);
  m.state.abilityRuntime!.abilityUsage[fujinoInjuryKey('p1','acquired')]=2;
  expect(probe(basic.instanceId)).toEqual({power:6,cost:3});
});

it.each([
  {affordable:true,close:'arrow',count:2},
  {affordable:false,close:'arrow',count:2},
  {affordable:true,close:'native',count:1},
  {affordable:true,close:'copy',count:1},
] as const)('native Stheno closes $close before a paid basic (affordable: $affordable)', ({affordable,close,count})=>{
  const {m,find,play,copy,probe}=setup(false,true);
  const b=find(boar),a=find(arrow);
  play(b.instanceId,a.instanceId);const c=copy(b.instanceId);
  const closeTarget=close==='arrow'?a:close==='native'?b:c;
  const top=m.state.cards.find(x=>x.ownerPlayerId==='p1'&&x.zone==='deck'&&x.definitionId==='card.cardb2') ??
    m.state.cards.find(x=>x.ownerPlayerId==='p1'&&x.zone==='deck'&&m.state.abilityRuntime!.pack.cards[x.definitionId]?.cardType==='basic_attack'&&m.state.abilityRuntime!.pack.cards[x.definitionId]?.cardFace.basePower===3)!;
  expect(top).toBeDefined();
  // Existing physical deck order is a bounded setup condition, not a created or fabricated card.
  m.state.cards=[top,...m.state.cards.filter(x=>x.instanceId!==top.instanceId)];
  const nativeCost=Number(m.state.abilityRuntime!.pack.cards[top.definitionId]!.cardFace.cost);
  expect(probe(top.instanceId)).toEqual({power:11,cost:nativeCost+6});
  const rival=m.state.cards.find(x=>x.ownerPlayerId==='p2'&&x.definitionId==='servant.stheno.skill.sc-stheno-3')!;
  const luck=m.state.cards.find(x=>x.ownerPlayerId==='p2'&&['basic.luck','card.luck'].includes(x.definitionId))!;
  expect(rival).toBeDefined();expect(luck).toBeDefined();
  luck.zone='hand';luck.visibility={scope:'owner_only',ownerPlayerId:'p2'};
  const dark=m.state.cards.find(x=>x.ownerPlayerId==='p2'&&x.zone==='hand'&&x.instanceId!==luck.instanceId)!;
  expect(dark).toBeDefined();
  for(const p of m.state.players)p.locationId=['p1','p2'].includes(p.id)?'shinto':'magic_workshop';
  m.state.players[1]!.mana=12;m.state.round.prioritySeat=2;
  const send=(pid:string,cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>{
    const out=m.dispatchPlayerAction(pid,cmd);expect(out.ok,JSON.stringify([pid,cmd,out.rejection])).toBe(true);return out;
  };
  send('p2',{type:'skip_normal_move'});send('p2',{type:'stage_attack_card',cardInstanceId:rival.instanceId});send('p2',{type:'stage_attack_card',cardInstanceId:dark.instanceId,faceDown:true});send('p2',{type:'confirm_staged_attack'});
  advanceAbilityPhase(m.state,'battle');m.state.round.prioritySeat=2;
  const alreadyPaid=m.state.abilityRuntime!.cardState[closeTarget.instanceId]!.paidManaOnPlay!;
  expect(alreadyPaid).toBe(close==='arrow'?2:close==='native'?5:0);
  // Stheno's existing reward uses printed cost, separate from amount actually paid.
  const refundedCost=Number(m.state.abilityRuntime!.pack.cards[closeTarget.definitionId]!.cardFace.cost);
  expect(probe(closeTarget.instanceId).cost).toBe(close==='arrow'?10:5);
  const price=nativeCost+3*count;
  m.state.players[0]!.mana=Math.max(0,price-refundedCost-(affordable?0:1));
  send('p2',{type:'activate_ability',cardInstanceId:rival.instanceId,abilityId:'sc-stheno-3.goddess-conceit'});
  const select=(pid:string,ids:string[])=>{
    const d=m.getPlayerView(pid).pendingDecision!;expect(d).toBeDefined();
    send(pid,{type:'choose_target',decisionId:d.id,selectedIds:ids});
  };
  const first=m.getPlayerView('p2').pendingDecision!;
  if(first.candidates.includes(luck.instanceId))select('p2',[luck.instanceId]);
  expect(m.getPlayerView('p2').pendingDecision!.candidates).toContain(closeTarget.instanceId);
  select('p2',[closeTarget.instanceId]);
  expect(m.state.cards.find(x=>x.instanceId===closeTarget.instanceId)?.zone).not.toBe('attack_area');
  expect(m.state.cards.some(x=>x.instanceId===c.instanceId)).toBe(close!=='copy');
  expect(probe(top.instanceId).cost).toBe(price);
  const before=m.state.players[0]!.mana;
  const spentBefore=m.state.abilityRuntime!.manaSpentThisRound?.p1??0;
  const d=m.getPlayerView('p1').pendingDecision;
  if(affordable){
    expect(before).toBe(Math.max(price,refundedCost));
    expect(d?.candidates).toContain(top.instanceId);
    select('p1',[top.instanceId]);
    expect(m.state.players[0]!.mana).toBe(before-price);
    expect(m.state.abilityRuntime!.cardState[top.instanceId]!.paidManaOnPlay).toBe(price);
    expect(m.state.abilityRuntime!.manaSpentThisRound?.p1).toBe(spentBefore+price);
    expect(probe(top.instanceId).power).toBe(3+4*count);
  } else {
    expect(before).toBe(price-1);
    if(d){
      const out=m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[top.instanceId]});
      expect(out.ok).toBe(false);
      expect(m.state.players[0]!.mana).toBe(before);
      select('p1',[]);
    }
    expect(m.state.cards.find(x=>x.instanceId===top.instanceId)?.zone).toBe('hand');
    expect(m.state.abilityRuntime!.manaSpentThisRound?.p1??0).toBe(spentBefore);
  }
});

it('keeps Independent Action blocked until the last Boar closes, including the copied source',()=>{
  const {m,find,send,copy}=setup(false,false,true);
  const b=find(boar),a=find(arrow),i=find(independent);
  send({type:'skip_normal_move'});
  for(const card of [b,a,i])send({type:'stage_attack_card',cardInstanceId:card.instanceId});
  send({type:'confirm_staged_attack'});
  const c=copy(b.instanceId);
  const cmd={type:'activate_ability' as const,cardInstanceId:i.instanceId,abilityId:'servant.atalanta.skill.sc-atalanta-3.gain-vp'};
  const blocked=()=>{
    expect(m.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining(cmd));
    expect(m.dispatchPlayerAction('p1',cmd).ok).toBe(false);
  };
  blocked();m.state.abilityRuntime!.cardState[b.instanceId]!.active=false;blocked();
  m.state.abilityRuntime!.cardState[c.instanceId]!.active=false;dissolveTemporaryAttacks(m.state,{expireAtRoundEnd:false});
  expect(m.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(cmd));
  const before=m.state.players[0]!.vp;
  send(cmd);expect(m.state.players[0]!.vp).toBe(before+3);
});
