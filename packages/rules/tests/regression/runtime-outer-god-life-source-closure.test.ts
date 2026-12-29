import { expect,it } from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,projectAbilityState,isDeferredAbilityRuntimeProvenanceValidForRestore} from '../../src/ability/interpreter';
import {roundTotalPowerAdjustment} from '../../src/ability/outer-god-life';
import {finishOpening,humans} from '../acceptance/seven-roster-test-helpers';

const root='servant.molay', Ordination=root+'.skill.sc-molay-3', Life=root+'.skill.sc-molay-4', Pilgrimage=root+'.skill.sc-molay-1';
const auth={persistenceSecret:'outer-life-source-closure',persistenceScope:'outer-life-source-closure'};
function clean(session:ReturnType<typeof createMatchSession>){
  for(let i=0;i<30;i++){
    const r=session.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
    if(!d&&!w)return;
    const ans=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(ans.ok,JSON.stringify(ans.rejection)).toBe(true);
  }
  throw Error('unresolved genuine opening');
}
function play(session:ReturnType<typeof createMatchSession>,id:string,actor='p1',second?:string){
  const s=session.state,partner=second?s.cards.find(c=>c.instanceId===second)!:s.cards.find(c=>c.ownerPlayerId===actor&&c.instanceId!==id&&['hand','deck'].includes(c.zone)&&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost===0)!;
  expect(partner).toBeDefined();
  partner.zone='hand';partner.visibility={scope:'owner_only',ownerPlayerId:actor};
  s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
  for(const action of [{type:'skip_normal_move' as const},{type:'stage_attack_card' as const,cardInstanceId:id},
    {type:'stage_attack_card' as const,cardInstanceId:partner.instanceId,faceDown:!second},{type:'confirm_staged_attack' as const}]){
    const ans=session.dispatchPlayerAction(actor,action);expect(ans.ok,JSON.stringify(ans.rejection)).toBe(true);
  }
}
it('a genuinely created and closed Outer God Life stops providing its +6 while the other live source remains',()=>{
  const session=createMatchSession({...auth,seed:72,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.molay','servant.orion','servant.hassanser','servant.leonidas','servant.scathach','servant.nobunaga','servant.edison']});
  finishOpening(session);
  const s=session.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  for(const p of s.players){p.locationId=p.id==='p1'||p.id==='p2'?'recon':'shinto';p.mana=12;}
  const ordination=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===Ordination)!;
  advanceAbilityPhase(s,'action');initializeActionTurns(s);
  play(session,ordination.instanceId);clean(session);
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
  const used=session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:ordination.instanceId,abilityId:'sc-molay-3.temptation'});
  expect(used.ok,JSON.stringify(used.rejection)).toBe(true);
  clean(session);advanceAbilityPhase(s,'round_end');advanceAbilityPhase(s,'round_start',2);clean(session);
  const own=s.cards.find(c=>c.definitionId===Life&&c.generatedBy===ordination.instanceId&&c.controllerPlayerId==='p1')!;
  const peer=s.cards.find(c=>c.definitionId===Life&&c.generatedBy===ordination.instanceId&&c.controllerPlayerId==='p2')!;
  expect(own).toBeDefined();expect(peer).toBeDefined();
  s.players[0]!.mana=12;s.players[0]!.locationId='miyama_town';s.players[1]!.locationId='miyama_town';
  advanceAbilityPhase(s,'action');initializeActionTurns(s);
  const pilgrimage=s.cards.find(c=>c.definitionId===Pilgrimage&&c.ownerPlayerId==='p1')!;
  play(session,pilgrimage.instanceId);clean(session);
  advanceAbilityPhase(s,'battle');
  const pending=s.abilityRuntime!.pendingDecision!;
  expect(pending.target.id).toBe('molay_pilgrimage_close');expect(pending.candidates).toContain(own.instanceId);
  expect(roundTotalPowerAdjustment(s,'p1')).toBe(12);
  expect(roundTotalPowerAdjustment(s,'p2')).toBe(6);
  const before=projectAbilityState(s,'p1').players.find(p=>p.id==='p1')!;
  expect(before.tokens?.find(t=>t.id==='round.total_power_bonus')?.stacks).toBe(12);
  const beforeCombat=session.projectToClientState('p1').view.players.find(p=>p.id==='p1')!.totalPower!;
  const ans=session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:[own.instanceId]});
  expect(ans.ok,JSON.stringify(ans.rejection)).toBe(true);
  expect(s.cards.some(c=>c.instanceId===own.instanceId)).toBe(false);
  expect(s.cards.some(c=>c.instanceId===peer.instanceId)).toBe(true);
  const after=projectAbilityState(s,'p1').players.find(p=>p.id==='p1')!;
  const afterCombat=session.projectToClientState('p1').view.players.find(p=>p.id==='p1')!.totalPower!;
  // Record the three real authoritative surfaces before asserting, so the red proves all paths.
  console.log('outer-life closed',JSON.stringify({total:roundTotalPowerAdjustment(s,'p1'),peer:roundTotalPowerAdjustment(s,'p2'),
    token:after.tokens?.find(t=>t.id==='round.total_power_bonus')?.stacks,beforeCombat,afterCombat}));
  expect(roundTotalPowerAdjustment(s,'p1')).toBe(6);
  expect(roundTotalPowerAdjustment(s,'p2')).toBe(6);
  expect(after.tokens?.find(t=>t.id==='round.total_power_bonus')?.stacks).toBe(6);
  expect(afterCombat).toBe(beforeCombat-6);
  const restored=restoreMatchSession(session.serializeSession(),auth);
  expect(roundTotalPowerAdjustment(restored.state,'p1')).toBe(6);
  // Re-sealed isolated semantic-validator probes from actual native snapshots;
  // no generated entity, grant, or activation is substituted for real play.
  const valid=structuredClone(restored.state), rt=valid.abilityRuntime!;
  const grants=rt.events.filter(e=>e.type==='outer_god_life_power_granted');
  expect(grants).toHaveLength(2);
  for(const corrupt of [
    (x:typeof rt)=>x.events.push(structuredClone(grants[0]!)),
    (x:typeof rt)=>{x.events=x.events.filter(e=>e!==x.events.find(e=>e.type==='outer_god_life_power_granted'&&e.sourceCardId===own.instanceId));},
    (x:typeof rt)=>{x.events.find(e=>e.type==='outer_god_life_power_granted')!.playerId='p3';},
    (x:typeof rt)=>{x.events=x.events.filter(e=>!(e.type==='molay_temporary_outer_life_activated'&&e.cardInstanceId===peer.instanceId));},
    (x:typeof rt)=>{x.events.find(e=>e.type==='molay_temporary_outer_life_activated'&&e.cardInstanceId===peer.instanceId)!.roundNumber=1;},
  ]){
    const invalid=structuredClone(valid);corrupt(invalid.abilityRuntime!);
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(invalid)).toBe(false);
  }
  // The signed new state cannot be downgraded by stripping the version boundary
  // and source receipts, even if the old aggregate is supplied.
  const downgraded=session.serializeSession();
  delete downgraded.state.abilityRuntime!.outerGodLifeTrackingStartRound;
  downgraded.state.abilityRuntime!.events=downgraded.state.abilityRuntime!.events.filter(e=>e.type!=='outer_god_life_power_granted');
  downgraded.state.abilityRuntime!.roundTotalPowerAdjustments.byPlayer={p1:12,p2:6};
  expect(()=>restoreMatchSession(downgraded,auth)).toThrow();

  // Compatibility-only fixture: the actual earlier implementation gave this
  // exact native sequence 12/6 even after closure. Represent its old signed
  // fields (no tracking marker or receipt) without inventing an activation.
  const legacyState=restored.state.abilityRuntime!;
  delete legacyState.outerGodLifeTrackingStartRound;
  legacyState.events=legacyState.events.filter(e=>e.type!=='outer_god_life_power_granted');
  for(const key of Object.keys(legacyState.abilityUsage))if(key.startsWith('outer-life-invocation:'))delete legacyState.abilityUsage[key];
  for(const e of legacyState.events)if(e.type==='molay_temporary_outer_life_activated'||e.type==='molay_temporary_outer_life_dissolved')delete e.roundNumber;
  legacyState.roundTotalPowerAdjustments.byPlayer={p1:12,p2:6,p3:4};
  const legacy=restoreMatchSession(restored.serializeSession(),auth);
  expect(['p1','p2','p3'].map(id=>roundTotalPowerAdjustment(legacy.state,id))).toEqual([12,6,4]);
  advanceAbilityPhase(legacy.state,'round_end');advanceAbilityPhase(legacy.state,'round_start',3);clean(legacy);
  expect(['p1','p2','p3'].map(id=>roundTotalPowerAdjustment(legacy.state,id))).toEqual([0,0,0]);
  expect(legacy.state.abilityRuntime!.outerGodLifeTrackingStartRound).toBe(3);
});
it('two native Hokusai attacks closed by Tristan lose power but their established physical returns survive signed recovery and terminal settlement',()=>{
  const session=createMatchSession({...auth,seed:72,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.hokusai','servant.tristan','servant.hassanser','servant.leonidas','servant.scathach','servant.nobunaga','servant.edison']});
  finishOpening(session);const s=session.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  for(const p of s.players){p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':'shinto';p.mana=12;}
  const lives=s.cards.filter(c=>c.definitionId==='servant.hokusai.skill.sc-hokusai-4'&&c.ownerPlayerId==='p1');
  expect(lives).toHaveLength(2);
  for(const c of lives){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
  const lament=s.cards.find(c=>c.definitionId==='servant.tristan.skill.sc-tristan-1'&&c.ownerPlayerId==='p2')!;
  advanceAbilityPhase(s,'action');initializeActionTurns(s);
  play(session,lives[0]!.instanceId,'p1',lives[1]!.instanceId);clean(session);
  play(session,lament.instanceId,'p2');clean(session);
  expect(roundTotalPowerAdjustment(s,'p1')).toBe(12);
  expect(s.abilityRuntime!.pendingSourceCardReturns).toHaveLength(2);
  advanceAbilityPhase(s,'battle');clean(session);s.round.prioritySeat=2;
  const use=session.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:lament.instanceId,abilityId:'sc-tristan-1.lament'});
  expect(use.ok,JSON.stringify(use.rejection)).toBe(true);clean(session);
  for(const c of lives)expect(s.abilityRuntime!.cardState[c.instanceId]).toMatchObject({active:false,faceDown:true});
  expect(roundTotalPowerAdjustment(s,'p1')).toBe(0);
  expect(s.abilityRuntime!.pendingSourceCardReturns).toHaveLength(2);
  const restored=restoreMatchSession(session.serializeSession(),auth);
  expect(roundTotalPowerAdjustment(restored.state,'p1')).toBe(0);
  const native=structuredClone(restored.state);
  for(const corrupt of [
    (r:NonNullable<typeof native.abilityRuntime>)=>{r.pendingSourceCardReturns.pop();},
    (r:NonNullable<typeof native.abilityRuntime>)=>{const row=r.pendingSourceCardReturns.pop()!;r.events=r.events.filter(e=>e.type!=='outer_god_life_power_granted'||e.sourceCardId!==row.sourceCardId);},
    (r:NonNullable<typeof native.abilityRuntime>)=>{const e=r.events.find(e=>e.type==='outer_god_life_power_granted')!;e.details!.playSequence='1';},
  ]){
    const corruptState=structuredClone(native);corrupt(corruptState.abilityRuntime!);
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(corruptState)).toBe(false);
  }
  (restored as unknown as {resolveBattlePhase():void}).resolveBattlePhase();clean(restored);
  for(const c of lives)expect(restored.state.cards.find(x=>x.instanceId===c.instanceId)).toMatchObject({ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'discard'});
  expect(restored.state.abilityRuntime!.pendingSourceCardReturns).toHaveLength(0);
  const completed=restoreMatchSession(restored.serializeSession(),auth);
  expect(completed.state.abilityRuntime!.pendingSourceCardReturns).toHaveLength(0);
  expect(completed.state.abilityRuntime!.events.filter(e=>e.type==='outer_god_life_return_settled')).toHaveLength(2);
  const missing=structuredClone(completed.state);
  missing.abilityRuntime!.events=missing.abilityRuntime!.events.filter(e=>e.type!=='outer_god_life_return_settled');
  expect(isDeferredAbilityRuntimeProvenanceValidForRestore(missing)).toBe(false);
  // Re-seal the authentic preterminal state after transplanting only its own
  // later terminal receipt+processed id. It still lacks the Session's real
  // terminal authority and must be rejected despite a well-formed HMAC.
  const forged=structuredClone(native);
  forged.abilityRuntime!.pendingSourceCardReturns=[];
  const settled=completed.state.abilityRuntime!.events.filter(e=>e.type==='outer_god_life_return_settled');
  forged.abilityRuntime!.events.push(...structuredClone(settled));
  forged.abilityRuntime!.processedEvents.push(settled[0]!.triggerEventId!);
  session.state=forged;
  expect(()=>restoreMatchSession(session.serializeSession(),auth)).toThrow(/snapshot container|state container/);
});
