import { expect, it } from 'vitest';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { resolveBattlefield } from '../../src/core/combat-resolver';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { active, createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants } from './seven-roster-test-helpers';

const auth={persistenceSecret:'presence-declaration-regression',persistenceScope:'presence:declaration'};
const native = [
  ['hassan','sc-hassan-1'], ['hassanhf','sc-hassanhf-3'], ['hassanser','sc-hassanser-1'],
  ['stheno','sc-stheno-1'], ['kotarou','sc-kotarou-1'], ['corday','sc-corday-1'],
  ['kama','sc-kama-3'], ['danzou','sc-danzou-3'], ['izou','sc-izou-3'],
] as const;
function setup(id: string, suffix: string, silence: 'absent' | 'first' | 'later' = 'absent', carmilla=false) {
  const sid='servant.'+id;
  const m=createPostOpeningSession({...auth,seed:63,preserveRosterOrder:true,humanPlayerIds:humans,
    startingServantIds:[sid,...(carmilla ? ['servant.carmilla',...referenceSevenServants.slice(2)] : silence === 'absent' ? referenceSevenServants.slice(1) : ['servant.sasaki',...referenceSevenServants.slice(2)])]});
  const s=m.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  for (const p of s.players) {
    p.locationId=['p1','p2','p3'].includes(p.id)?'miyama_town':'magic_workshop';
    p.vp=18; p.mana=10;
  }
  if (silence!=='absent') {
    advanceAbilityPhase(s,'action',7);
    s.round.prioritySeat=2;
    if (silence==='later') s.players[1]!.locationId='shinto';
    const katana=s.cards.find(c=>c.definitionId==='servant.sasaki.skill.sc-sasaki-2')!;
    active(m,katana.instanceId);
    const result=m.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:katana.instanceId,abilityId:'sc-sasaki-2.same-battlefield-silence'});
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  advanceAbilityPhase(s,'battle',7);
  s.round.prioritySeat=1;s.round.startingSeat=1;
  const d=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===sid+'.skill.'+suffix)!;
  expect(d).toBeDefined();
  active(m,d.instanceId);
  const cmd={type:'activate_ability' as const,cardInstanceId:d.instanceId,abilityId:suffix+'.presence-concealment'};
  return {m,d,cmd};
}

it.each(native)('registers native %s on the owner battle seat with no immediate defeat', (id,suffix)=>{
  const {m,cmd}=setup(id,suffix);
  expect(m.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(cmd));
  expect(m.getPlayerView('p2').legalActions).not.toContainEqual(expect.objectContaining(cmd));
  expect(m.getPlayerView('spectator:presence').legalActions).not.toContainEqual(expect.objectContaining(cmd));
  const r=m.dispatchPlayerAction('p1',cmd);
  expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  expect(m.state.abilityRuntime!.pendingPresenceConcealmentDefeats ?? []).toEqual([]);
  expect(m.state.abilityRuntime!.effectDefeats ?? []).toEqual([]);
  const restored=restoreMatchSession(m.serializeSession(),auth);
  expect(restored.dispatchPlayerAction('p1',cmd).ok).toBe(false);
});

function result(m: ReturnType<typeof setup>['m'], powers: number[]) {
  // Bounded final-rank truth-table; the declaration always used a real formal MatchSession command.
  const next=resolveBattlefield(m.state,{battlefieldId:'miyama_town',participants:powers.map((totalPower,i)=>({playerId:'p'+(i+1),totalPower}))}).nextState;
  expect(next.abilityRuntime!.responseWindows.flatMap(w=>w.choices).some(c=>c.abilityId==='sc-hassan-1.presence-concealment')).toBe(false);
  return next.battleResults.at(-1)?.presenceConcealmentDefeatedPlayerIds ?? [];
}

it.each([
  [[5,10,10],['p2','p3']], [[5,10,5],['p2']], [[5,10,8],[]], [[5,10],[]], [[10,10,5],[]],
] as const)('uses final ranking %j, including both kinds of tie', (powers,targets)=>{
  const {m,cmd}=setup('hassan','sc-hassan-1');
  expect(m.dispatchPlayerAction('p1',cmd).ok).toBe(true);
  expect(result(restoreMatchSession(m.serializeSession(),auth),[...powers])).toEqual(targets);
});

it.each(['declined','closed','control'] as const)('does not apply an uncommitted %s declaration', reason=>{
  const {m,cmd,d}=setup('hassan','sc-hassan-1');
  if(reason!=='declined') expect(m.dispatchPlayerAction('p1',cmd).ok).toBe(true);
  const source=m.state.cards.find(c=>c.instanceId===d.instanceId)!;
  if(reason==='closed') {source.zone='skill';m.state.abilityRuntime!.cardState[source.instanceId]!.active=false;}
  if(reason==='control') source.controllerPlayerId='p2';
  expect(result(m,[5,10,10])).toEqual([]);
});

it('rejects first silence, but a silence that reaches the actor after declaration does not revoke it',()=>{
  const first=setup('hassan','sc-hassan-1','first');
  expect(first.m.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining(first.cmd));
  expect(first.m.dispatchPlayerAction('p1',first.cmd).ok).toBe(false);
  expect(result(first.m,[5,10,10])).toEqual([]);

  const last=setup('hassan','sc-hassan-1','later');
  expect(last.m.dispatchPlayerAction('p1',last.cmd).ok).toBe(true);
  // Controlled move into the now-shared battlefield; the silence itself was a formal Sasaki command.
  last.m.state.players[1]!.locationId='miyama_town';
  expect(result(last.m,[5,10,10])).toEqual(['p2','p3']);
});


it('declares the native Sion card supplied by Shakespeare and New Chaldea, not the EX',()=>{
  const m=createMatchSession({...auth,seed:63,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.sion',...referenceSevenMasters.slice(1)],
    startingServantIds:['servant.shakespeare','servant.carmilla',...referenceSevenServants.slice(2)]});
  const seat='p1';
  const poet=m.state.cards.find(c=>c.ownerPlayerId===seat&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  let paired=false;
  for(let i=0;i<30;i++){
    const {pendingDecision:d,responseWindows:[w]}=m.state.abilityRuntime!;
    if(!d&&!w)break;
    const pick=!!d&&!paired&&d.context.abilityId==='sion.s1.training'&&d.candidates.includes(poet.instanceId);
    const r=d?m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:pick?[poet.instanceId]:d.candidates.slice(0,d.min)})
      :m.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
    if(pick)paired=true;
  }
  expect(paired).toBe(true);
  const s=m.state;
  for(const p of s.players){p.locationId=['p1','p2','p3'].includes(p.id)?'miyama_town':'magic_workshop';p.mana=12;}
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.round,{activePhase:'preparation',prioritySeat:1,startingSeat:1});
  const core=s.cards.find(c=>c.ownerPlayerId===seat&&c.definitionId==='master.sion.skill.s1')!;
  const fire=(cardInstanceId:string,abilityId:string)=>{
    const r=m.dispatchPlayerAction(seat,{type:'activate_ability',cardInstanceId,abilityId});
    expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  };
  fire(core.instanceId,'sion.s1.train-library');
  advanceAbilityPhase(s,'action',7);s.round.prioritySeat=1;
  fire(poet.instanceId,'sc-shakespeare-2.role-reversal');
  const asc=s.cards.find(c=>c.definitionId==='master.sion.skill.ascension'&&c.ownerPlayerId===seat)!;
  const source=s.cards.find(c=>c.generatedBy===asc.instanceId&&c.definitionId==='master.sion.skill.new-chaldea.concealment')!;
  expect(source?.zone).toBe('skill');
  active(m,source.instanceId);
  advanceAbilityPhase(s,'battle',7);s.round.prioritySeat=1;
  expect(m.getPlayerView(seat).legalActions).toContainEqual(expect.objectContaining({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sion.new-chaldea.concealment.1'}));
  fire(source.instanceId,'sion.new-chaldea.concealment.1');
  const restored=restoreMatchSession(m.serializeSession(),auth);
  restored.state.players[1]!.vp=10;
  const input={battlefieldId:'miyama_town' as const,participants:[5,10,3].map((totalPower,i)=>({playerId:'p'+(i+1),totalPower}))};
  // Tampering with the provenance cannot mint an unrelated player's private rebirth opportunity.
  const wrong=restoreMatchSession(m.serializeSession(),auth);
  wrong.state.cards.find(c=>c.instanceId===source.instanceId)!.generatedBy=poet.instanceId;
  expect(resolveBattlefield(wrong.state,input).nextState.abilityRuntime!.responseWindows.some(w=>w.opens==='native_carmilla_bloodbath')).toBe(false);
  restored.state=resolveBattlefield(restored.state,input).nextState;
  const windows=restored.state.abilityRuntime!.responseWindows.filter(w=>w.opens==='native_carmilla_bloodbath');
  expect(windows.map(w=>w.controllerId)).toEqual(['p2']);
  const resumed=restoreMatchSession(restored.serializeSession(),auth);
  expect(resumed.getPlayerView('p1').responseWindow).toBeUndefined();
  const decline=resumed.getPlayerView('p2').legalActions.find(a=>a.type==='decline_this_window')!;
  expect(resumed.dispatchPlayerAction('p2',decline).ok).toBe(true);
  expect(resumed.dispatchPlayerAction('p2',decline).ok).toBe(false);
  expect(resolveBattlefield(resumed.state,input).nextState.battleResults.at(-1)?.presenceConcealmentDefeatedPlayerIds).toEqual(['p2']);

});

it.each(native)('offers Carmilla exactly one private response to formal %s', (id,suffix)=>{
  const {m,cmd}=setup(id,suffix,'absent',true);
  expect(m.dispatchPlayerAction('p1',cmd).ok).toBe(true);
  m.state=resolveBattlefield(m.state,{battlefieldId:'miyama_town',participants:
    [5,10,3].map((totalPower,i)=>({playerId:'p'+(i+1),totalPower}))}).nextState;
  expect(m.state.abilityRuntime!.responseWindows.filter(w=>w.opens==='native_carmilla_bloodbath').map(w=>w.controllerId)).toEqual(['p2']);
  expect(m.getPlayerView('p1').responseWindow).toBeUndefined();
  expect(m.getPlayerView('p2').responseWindow).toBeDefined();
});
it('does not ask Carmilla while formal Luck is activated',()=>{
  const {m,cmd}=setup('hassan','sc-hassan-1','absent',true);
  expect(m.dispatchPlayerAction('p1',cmd).ok).toBe(true);
  // Bounded transfer of a dealt formal Luck to Carmilla; use the real activation and immunity gate.
  const luck=m.state.cards.find(c=>c.definitionId==='basic.luck')!;
  expect(luck).toBeDefined();
  luck.ownerPlayerId=luck.controllerPlayerId='p2';active(m,luck.instanceId);m.state.round.prioritySeat=2;
  const fired=m.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:luck.instanceId,abilityId:'basic.luck.immune-to-defeat'});
  expect(fired.ok,JSON.stringify(fired.rejection)).toBe(true);
  m.state=resolveBattlefield(m.state,{battlefieldId:'miyama_town',participants:[5,10,3].map((totalPower,i)=>({playerId:'p'+(i+1),totalPower}))}).nextState;
  expect(m.state.battleResults.at(-1)?.winnerPlayerIds).toEqual(['p2']);
  expect(m.state.abilityRuntime!.responseWindows.some(w=>w.opens==='native_carmilla_bloodbath')).toBe(false);
});

it.each(['pay','decline','unmerged','offboard'] as const)('checks merged battlefield participant and signed Carmilla choice: %s',mode=>{
  const {m,cmd}=setup('hassan','sc-hassan-1','absent',true);
  expect(m.dispatchPlayerAction('p1',cmd).ok).toBe(true);
  const s=m.state, target=s.players.find(p=>p.id==='p2')!;
  target.locationId='moon_holy_grail';
  if(mode!=='unmerged') Object.assign(s.modeState!,{moonMerge:{round:s.round.roundNumber,other:'miyama_town',source:'bounded-merge'}});
  if(mode==='offboard')delete target.locationId;
  const input={battlefieldId:'miyama_town' as const,participants:[5,10,3].map((totalPower,i)=>({playerId:'p'+(i+1),totalPower}))};
  m.state=resolveBattlefield(s,input).nextState;
  const offers=m.state.abilityRuntime!.responseWindows.filter(w=>w.opens==='native_carmilla_bloodbath');
  if(mode==='unmerged'||mode==='offboard'){expect(offers).toEqual([]);return;}
  expect(offers.map(w=>w.controllerId)).toEqual(['p2']);
  const resume=restoreMatchSession(m.serializeSession(),auth);
  const action=resume.getPlayerView('p2').legalActions.find(a=>a.type===(mode==='pay'?'resolve_response':'decline_this_window'))!;
  const before=resume.state.players[1]!.vp;
  expect(resume.dispatchPlayerAction('p3',action).ok).toBe(false);
  const decision=resume.dispatchPlayerAction('p2',action);
  expect(decision.ok,JSON.stringify(decision.rejection)).toBe(true);
  expect(resume.state.players[1]!.vp).toBe(before-(mode==='pay'?3:0));
  expect(resume.dispatchPlayerAction('p2',action).ok).toBe(false);
  const after=restoreMatchSession(resume.serializeSession(),auth);
  expect(resolveBattlefield(after.state,input).nextState.battleResults.at(-1)?.presenceConcealmentDefeatedPlayerIds??[]).toEqual(mode==='pay'?[]:['p2']);
});
