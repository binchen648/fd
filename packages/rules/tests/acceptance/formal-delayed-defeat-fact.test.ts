import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import {restoreMatchSession} from '../../src/match-session';
import {expect,it} from 'vitest';
import {advanceAbilityPhase} from '../../src/ability/interpreter';
import {hasEffectDefeat,validEffectDefeatState} from '../../src/ability/effect-defeat';
import {resolveBattlefield} from '../../src/core/combat-resolver';
import {active,createPostOpeningSession,dispatch,humans,referenceSevenServants} from './seven-roster-test-helpers';

it.each([['hassan','sc-hassan-1','presence-concealment'],['medusa','sc-medusa-2','petrifying-mystic-eyes']])('retains assigned %s after actual resolution, without early execution in preview', (who,suffix,rule)=>{
  const auth={persistenceSecret:'delayed-fact',persistenceScope:'delayed-fact-rule'};
  const m=createPostOpeningSession({...auth,seed:63,preserveRosterOrder:true,humanPlayerIds:humans,
    startingServantIds:['servant.'+who,'servant.drake',...referenceSevenServants.slice(2)]});
  const s=m.state;s.eventPlacements=[];s.currentSituationModifiers=[];s.modeState={...s.modeState,cardPlayForbids:[]};
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken; refreshDerivedCardPlayForbids(s);
  for(const p of s.players){p.locationId=p.seat<=3?'miyama_town':'magic_workshop';p.mana=10;}
  const def='servant.'+who+'.skill.'+suffix, c=s.cards.find(c=>c.definitionId===def)!;
  const lucky=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='basic.luck')!;
  advanceAbilityPhase(s,who==='medusa'?'action':'battle',7);active(m,c.instanceId);s.round.prioritySeat=1;
  dispatch(m,'p1',{type:'activate_ability',cardInstanceId:c.instanceId,abilityId:suffix+'.'+rule});
  if(who==='medusa')advanceAbilityPhase(s,'battle',7);
  active(m,lucky.instanceId);s.round.prioritySeat=2;
  dispatch(m,'p2',{type:'activate_ability',cardInstanceId:lucky.instanceId,abilityId:'basic.luck.immune-to-defeat'});
  const args={battlefieldId:'miyama_town' as const,participants:[5,10,3].map((totalPower,i)=>({playerId:'p'+(i+1),totalPower}))};
  const preview=resolveBattlefield(s,{...args,preparePowerFor:()=>{}}).nextState;
  expect(preview.abilityRuntime!.effectDefeats?.filter(f=>f.sourceCardId===c.instanceId)??[]).toHaveLength(0);
  const after=resolveBattlefield(s,args).nextState;
  expect(after.battleResults).toHaveLength(1);
  expect(after.abilityRuntime!.effectDefeats?.filter(f=>f.sourceCardId===c.instanceId).flatMap(f=>f.targetPlayerIds)??[]).toContain('p2');
  expect(hasEffectDefeat(after,'p2')).toBe(false);
  Object.assign(s,after);
  const restored=restoreMatchSession(m.serializeSession(),auth);
  expect(hasEffectDefeat(restored.state,'p2')).toBe(false);
  restored.state.abilityRuntime!.cardState[lucky.instanceId]!.active=false;
  expect(hasEffectDefeat(restored.state,'p2')).toBe(true);
  const raw=restored.state.abilityRuntime!;
  expect(validEffectDefeatState(restored.state)).toBe(true);
  raw.processedEvents=raw.processedEvents.filter(id=>!id.includes(':settled-defeat:'));
  expect(validEffectDefeatState(restored.state)).toBe(false);
  after.abilityRuntime!.cardState[lucky.instanceId]!.active=false;
  expect(hasEffectDefeat(after,'p2')).toBe(true);
});

it.each([['robin','sc-robin-3','poison'],['shuten','sc-shuten-3','bone-collector']])('records masked conditional defeat from %s and restores its real source',(who,suffix,clause)=>{
  const auth={persistenceSecret:'formal-conditional-defeat',persistenceScope:who};
  const m=createPostOpeningSession({...auth,seed:63,preserveRosterOrder:true,humanPlayerIds:humans,
    startingServantIds:['servant.'+who,'servant.drake',...referenceSevenServants.slice(2)]});
  const s=m.state;s.eventPlacements=[];s.currentSituationModifiers=[];s.modeState={...s.modeState,cardPlayForbids:[]};
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken; refreshDerivedCardPlayForbids(s);
  for(const p of s.players){p.locationId=p.seat<=2?'miyama_town':'magic_workshop';p.mana=10;}
  const card=s.cards.find(c=>c.definitionId==='servant.'+who+'.skill.'+suffix)!;
  const luck=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='basic.luck')!;
  const declare=()=>{active(m,card.instanceId);s.round.prioritySeat=1;dispatch(m,'p1',{type:'activate_ability',cardInstanceId:card.instanceId,abilityId:suffix+'.'+clause});};
  if(who==='robin'){advanceAbilityPhase(s,'battle',3);declare();}
  else{const deck=s.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone==='deck');for(const c of deck.slice(1))c.zone='discard';}
  advanceAbilityPhase(s,'battle',4);active(m,luck.instanceId);s.round.prioritySeat=2;
  dispatch(m,'p2',{type:'activate_ability',cardInstanceId:luck.instanceId,abilityId:'basic.luck.immune-to-defeat'});
  declare();
  if(who==='shuten'){const d=s.abilityRuntime!.pendingDecision!;dispatch(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']});}
  expect(s.abilityRuntime!.effectDefeats?.filter(f=>f.sourceCardId===card.instanceId).flatMap(f=>f.targetPlayerIds)??[]).toContain('p2');
  const r=restoreMatchSession(m.serializeSession(),auth);expect(hasEffectDefeat(r.state,'p2')).toBe(false);
  r.state.abilityRuntime!.cardState[luck.instanceId]!.active=false;expect(hasEffectDefeat(r.state,'p2')).toBe(true);
});

it('pauses actual Mystic Eyes settlement for native Carmilla and does not replay her declined offer',()=>{
  const auth={persistenceSecret:'formal-eyes-response',persistenceScope:'formal-eyes-response'};
  const m=createPostOpeningSession({...auth,seed:63,preserveRosterOrder:true,humanPlayerIds:humans,
    startingServantIds:['servant.medusa','servant.carmilla',...referenceSevenServants.slice(2)]});
  const s=m.state;s.eventPlacements=[];s.currentSituationModifiers=[];s.modeState={...s.modeState,cardPlayForbids:[]};
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken; refreshDerivedCardPlayForbids(s);
  for(const p of s.players){p.locationId=p.seat<=3?'miyama_town':'magic_workshop';p.mana=12;p.vp=10;}
  advanceAbilityPhase(s,'action',7);
  const c=s.cards.find(c=>c.definitionId==='servant.medusa.skill.sc-medusa-2')!;
  active(m,c.instanceId);s.round.prioritySeat=1;
  dispatch(m,'p1',{type:'activate_ability',cardInstanceId:c.instanceId,abilityId:'sc-medusa-2.petrifying-mystic-eyes'});
  advanceAbilityPhase(s,'battle',7);
  const args={battlefieldId:'miyama_town' as const,participants:[5,10,3].map((totalPower,i)=>({playerId:'p'+(i+1),totalPower}))};
  Object.assign(s,resolveBattlefield(s,args).nextState);
  const offers=s.abilityRuntime!.responseWindows.filter(w=>w.opens==='native_carmilla_bloodbath');
  expect(offers.map(w=>w.controllerId)).toEqual(['p2']);expect(s.battleResults).toHaveLength(0);
  const restored=restoreMatchSession(m.serializeSession(),auth);
  dispatch(restored,'p2',{type:'decline_this_window',windowId:offers[0]!.id});
  const n=resolveBattlefield(restored.state,args).nextState;
  expect(n.battleResults).toHaveLength(1);expect(n.abilityRuntime!.responseWindows.filter(w=>w.opens==='native_carmilla_bloodbath')).toHaveLength(0);
  expect(n.abilityRuntime!.effectDefeats!.filter(f=>f.sourceCardId===c.instanceId)).toHaveLength(1);
});

it('assigns Alice sacrifice in the real action phase after native Carmilla paid for round immunity',()=>{
  const auth={persistenceSecret:'alice-action-mask',persistenceScope:'alice-action-mask'};
  const m=createPostOpeningSession({...auth,seed:63,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.alice','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.shakespeare','servant.carmilla','servant.medea',...referenceSevenServants.slice(3)]});
  const s=m.state;s.eventPlacements=[];s.currentSituationModifiers=[];s.modeState={...s.modeState,cardPlayForbids:[]};
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken; refreshDerivedCardPlayForbids(s);
  for(const p of s.players){p.locationId=p.seat===1?'miyama_town':p.seat<=3?'shinto':'magic_workshop';p.vp=10;p.mana=12;}
  advanceAbilityPhase(s,'advance',5);s.round.prioritySeat=1;
  const source=(def:string)=>s.cards.find(c=>c.definitionId===def)!;
  const fire=(id:string,cardId:string,abilityId:string)=>{s.round.prioritySeat=s.players.find(p=>p.id===id)!.seat;
    dispatch(m,id,{type:'activate_ability',cardInstanceId:cardId,abilityId});};
  fire('p1',source('master.alice.skill.s1').instanceId,'alice.s1.deploy');
  dispatch(m,'p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['shinto']});
  advanceAbilityPhase(s,'action',5);fire('p1',source('servant.shakespeare.skill.sc-shakespeare-2').instanceId,'sc-shakespeare-2.role-reversal');
  const medea=source('servant.medea.skill.sc-medea-np');active(m,medea.instanceId);
  s.players[1]!.commandSpells=1;
  fire('p3',medea.instanceId,'sc-medea-np.rule-breaker');
  dispatch(m,'p3',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['p2']});
  const response=m.getPlayerView('p2').legalActions.find(a=>a.type==='resolve_response'&&a.abilityId.endsWith('bloodbath-rebirth'))!;
  expect(response).toBeDefined();dispatch(m,'p2',response);
  expect(hasEffectDefeat(s,'p2')).toBe(false);
  const asc=source('master.alice.skill.ascension');active(m,asc.instanceId);fire('p1',asc.instanceId,'alice.ascension.sacrifice');
  expect(s.abilityRuntime!.effectDefeats?.filter(f=>f.sourceCardId===asc.instanceId).flatMap(f=>f.targetPlayerIds)).toContain('p2');
  expect(hasEffectDefeat(restoreMatchSession(m.serializeSession(),auth).state,'p2')).toBe(false);
});
