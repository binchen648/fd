import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { expect, it } from 'vitest';
import { advanceAbilityPhase, projectAbilityState } from '../../src/ability/interpreter';
import { resolveBattlefield } from '../../src/core/combat-resolver';
import { hasEffectDefeat } from '../../src/ability/effect-defeat';
import { restoreMatchSession } from '../../src/match-session';
import { active, createPostOpeningSession, dispatch, humans, referenceSevenMasters, referenceSevenServants } from './seven-roster-test-helpers';

it('records the Gate of Skye defeat through already-active Luck and restores it after closure',()=>{
  const auth={persistenceSecret:'defeat-mask-real-cards',persistenceScope:'defeat-mask-real-cards'};
  const room=createPostOpeningSession({...auth,seed:63,preserveRosterOrder:true,humanPlayerIds:humans,
    startingServantIds:['servant.scathach','servant.drake',...referenceSevenServants.slice(2)]});
  const s=room.state, source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.scathach.skill.sc-scathach-3')!;
  const luck=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='basic.luck')!;
  expect(source).toBeDefined();expect(luck).toBeDefined();
  s.eventPlacements=[];s.currentSituationModifiers=[];s.modeState={...s.modeState,cardPlayForbids:[]};
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken; refreshDerivedCardPlayForbids(s);
  for(const p of s.players){p.locationId=p.seat<=2?'shinto':'magic_workshop';p.mana=4;}
  active(room,source.instanceId);active(room,luck.instanceId);
  advanceAbilityPhase(s,'battle',4);
  s.round.prioritySeat=2;
  dispatch(room,'p2',{type:'activate_ability',cardInstanceId:luck.instanceId,abilityId:'basic.luck.immune-to-defeat'});
  s.round.prioritySeat=1;
  dispatch(room,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'servant.scathach.skill.sc-scathach-3.land-of-shadows'});
  expect(s.players[1]!.mana).toBe(0);
  expect(hasEffectDefeat(s,'p2')).toBe(false);
  expect(s.abilityRuntime!.effectDefeats?.filter(f=>f.sourceCardId===source.instanceId).flatMap(f=>f.targetPlayerIds)??[]).toEqual(['p2']);
  const restored=restoreMatchSession(room.serializeSession(),auth);
  expect(hasEffectDefeat(restored.state,'p2')).toBe(false);
  const viewers=['p2','p1','spectator:defeat-status'];
  const tokens=(viewer:string)=>restored.getClientProjection(viewer).view.players.find(p=>p.id==='p2')!.tokens??[];
  for(const viewer of viewers) {
    expect(tokens(viewer).filter(t=>t.id==='status.effect_defeat')).toEqual([]);
    expect(tokens(viewer)).toContainEqual(expect.objectContaining({id:'guard.immune_defeat',tone:'buff'}));
  }
  restored.state.abilityRuntime!.cardState[luck.instanceId]!.active=false;
  expect(hasEffectDefeat(restored.state,'p2')).toBe(true);
  expect(restored.state.players[1]!.mana).toBe(0);
  for(const viewer of viewers) {
    const player=restored.getClientProjection(viewer).view.players.find(p=>p.id==='p2')!;
    expect(player.effectDefeated).toBe(true);
    const status=tokens(viewer).filter(t=>t.id==='status.effect_defeat');
    expect(status).toEqual([expect.objectContaining({labelZh:'败北',stacks:1,tone:'debuff',visibility:'public',cleanup:'expire_at_round_end',expiresAtRound:4,iconKey:'curse'})]);
    // The public status is real; its token must never expose raw physical/ability IDs.
    expect(JSON.stringify(status)).not.toContain(source.instanceId);
    expect(JSON.stringify(status)).not.toContain(source.definitionId);
  }
  // An already established assignment survives the source being hidden; the
  // public token never repurposes its now-private definition as a source label.
  const hidden=restored.state.cards.find(c=>c.instanceId===source.instanceId)!;
  const hiddenName=restored.state.abilityRuntime!.pack.cards[hidden.definitionId]!.name;
  hidden.zone='hand';hidden.visibility={scope:'owner_only',ownerPlayerId:hidden.ownerPlayerId};
  restored.state.abilityRuntime!.cardState[hidden.instanceId]!.faceDown=true;
  for(const viewer of viewers) {
    const status=tokens(viewer).filter(t=>t.id==='status.effect_defeat');
    expect(status).toHaveLength(1);
    expect(JSON.stringify(status)).not.toContain(hiddenName);
    expect(JSON.stringify(status)).not.toContain(hidden.instanceId);
  }
  advanceAbilityPhase(restored.state,'round_start',5);
  for(const viewer of viewers)expect(tokens(viewer).filter(t=>t.id==='status.effect_defeat')).toEqual([]);
});

it.each(['same','merged'] as const)('opens Carmilla once before settlement when Kiss closes Luck masking Red Lotus: %s',(where)=>{
  const auth={persistenceSecret:'formal-mask-close',persistenceScope:'native-ability'};
  const m=createPostOpeningSession({...auth,seed:63,preserveRosterOrder:true,humanPlayerIds:humans,
    startingServantIds:['servant.jeanne','servant.carmilla','servant.hassanser',...referenceSevenServants.slice(3)]});
  const s=m.state;s.eventPlacements=[];s.currentSituationModifiers=[];s.modeState={...s.modeState,cardPlayForbids:[]};
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken; refreshDerivedCardPlayForbids(s);
  for(const p of s.players){p.locationId=p.seat<=3?'miyama_town':'magic_workshop';p.mana=12;p.vp=10;}
  advanceAbilityPhase(s,'battle',7);
  const play=(id:string,source:string,abilityId:string)=>{
    const card=s.cards.find(c=>c.definitionId===source)!;
    if(source==='basic.luck')card.ownerPlayerId=card.controllerPlayerId=id;
    active(m,card.instanceId);s.round.prioritySeat=s.players.find(p=>p.id===id)!.seat;
    dispatch(m,id,{type:'activate_ability',cardInstanceId:card.instanceId,abilityId});
    return card.instanceId;
  };
  if(where==='merged'){
    Object.assign(s.modeState!,{moonMerge:{round:s.round.roundNumber,other:'miyama_town',source:'bounded-merge'}});
    s.players[1]!.locationId='moon_holy_grail';
  }
  expect(s.battleResults).toHaveLength(0);
  const luck=play('p2','basic.luck','basic.luck.immune-to-defeat');
  const lotus=play('p1','servant.jeanne.skill.sc-jeanne-3','sc-jeanne-3.red-lotus');
  expect(s.abilityRuntime!.effectDefeats?.filter(f=>f.sourceCardId===lotus).flatMap(f=>f.targetPlayerIds)).toContain('p2');
  expect(s.abilityRuntime!.responseWindows.filter(w=>w.opens==='native_carmilla_bloodbath')).toEqual([]);
  play('p3','servant.hassanser.skill.sc-hassanser-2','servant.hassanser.skill.sc-hassanser-2.kiss-of-death');
  const r=restoreMatchSession(m.serializeSession(),auth);
  const d=r.state.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(luck);
  dispatch(r,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:[luck]});
  expect(hasEffectDefeat(r.state,'p2')).toBe(true);
  expect(r.state.abilityRuntime!.responseWindows.filter(w=>w.opens==='native_carmilla_bloodbath').map(w=>w.controllerId)).toEqual(['p2']);
  const restored=restoreMatchSession(r.serializeSession(),auth);
  const vpBeforeDecline=restored.state.players[1]!.vp;
  const decline=restored.getPlayerView('p2').legalActions.find(a=>a.type==='decline_this_window')!;
  expect(restored.dispatchPlayerAction('p1',decline).ok).toBe(false);
  dispatch(restored,'p2',decline);
  expect(restored.dispatchPlayerAction('p2',decline).ok).toBe(false);
  expect(hasEffectDefeat(restored.state,'p2')).toBe(true);
  expect(restored.state.players[1]!.vp).toBe(vpBeforeDecline);
});
it('keeps two masked assignments distinct when Carmilla loses Luck',()=>{
  const auth={persistenceSecret:'two-masked-defeats',persistenceScope:'legitimate-assignments'};
  const m=createPostOpeningSession({...auth,seed:63,preserveRosterOrder:true,humanPlayerIds:humans,
    startingServantIds:['servant.jeanne','servant.carmilla','servant.hassanser','servant.scathach',...referenceSevenServants.slice(4)]});
  const s=m.state;s.eventPlacements=[];s.currentSituationModifiers=[];s.modeState={...s.modeState,cardPlayForbids:[]};
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken; refreshDerivedCardPlayForbids(s);
  for(const p of s.players){p.locationId=p.seat<=4?'miyama_town':'magic_workshop';p.mana=4;p.vp=10;}
  advanceAbilityPhase(s,'battle',7);
  const declare=(id:string,source:string,abilityId:string)=>{
    const c=s.cards.find(c=>c.definitionId===source && (source==='basic.luck'||c.ownerPlayerId===id))!;
    if(source==='basic.luck')c.ownerPlayerId=c.controllerPlayerId=id;
    active(m,c.instanceId);s.round.prioritySeat=s.players.find(p=>p.id===id)!.seat;
    dispatch(m,id,{type:'activate_ability',cardInstanceId:c.instanceId,abilityId});return c.instanceId;
  };
  const luck=declare('p2','basic.luck','basic.luck.immune-to-defeat');
  declare('p1','servant.jeanne.skill.sc-jeanne-3','sc-jeanne-3.red-lotus');
  declare('p4','servant.scathach.skill.sc-scathach-3','servant.scathach.skill.sc-scathach-3.land-of-shadows');
  expect(s.abilityRuntime!.effectDefeats!.filter(f=>f.targetPlayerIds.includes('p2'))).toHaveLength(2);
  declare('p3','servant.hassanser.skill.sc-hassanser-2','servant.hassanser.skill.sc-hassanser-2.kiss-of-death');
  const d=s.abilityRuntime!.pendingDecision!;dispatch(m,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:[luck]});
  const first=m.getPlayerView('p2').legalActions.find(a=>a.type==='decline_this_window')!; dispatch(m,'p2',first);
  const r=restoreMatchSession(m.serializeSession(),auth);
  const second=r.getPlayerView('p2').legalActions.find(a=>a.type==='decline_this_window');
  expect(second).toBeDefined();expect(second).not.toEqual(first);dispatch(r,'p2',second!);
  expect(r.getPlayerView('p2').legalActions.find(a=>a.type==='decline_this_window')).toBeUndefined();
});

it('preserves both effective receipts for two distinct formal sources, without new activation on unmask',()=>{
  const m=createPostOpeningSession({seed:63,preserveRosterOrder:true,humanPlayerIds:humans,
    startingServantIds:['servant.jeanne','servant.drake','servant.scathach',...referenceSevenServants.slice(3)]});
  const s=m.state;s.eventPlacements=[];s.currentSituationModifiers=[];s.modeState={...s.modeState,cardPlayForbids:[]};
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken; refreshDerivedCardPlayForbids(s);
  for(const q of s.players){q.locationId=q.seat<=3?'miyama_town':'magic_workshop';q.mana=4;}
  advanceAbilityPhase(s,'battle',4);
  const sources=[['p1','servant.jeanne.skill.sc-jeanne-3','sc-jeanne-3.red-lotus'],
    ['p3','servant.scathach.skill.sc-scathach-3','servant.scathach.skill.sc-scathach-3.land-of-shadows']].map(([id,def,abilityId])=>{
    const c=s.cards.find(c=>c.definitionId===def)!;active(m,c.instanceId);s.round.prioritySeat=s.players.find(q=>q.id===id)!.seat;
    dispatch(m,id!,{type:'activate_ability',cardInstanceId:c.instanceId,abilityId:abilityId!});return c.instanceId;
  });
  expect(s.abilityRuntime!.events.filter(e=>e.type==='effect_defeat_applied'&&e.playerId==='p2').map(e=>e.sourceCardId)).toEqual(sources);
  for(const viewer of ['p2','p1','spectator:multiple-defeats']) {
    const player=m.getClientProjection(viewer).view.players.find(p=>p.id==='p2')!;
    expect(player.effectDefeated).toBe(true);
    expect(player.tokens?.find(t=>t.id==='status.effect_defeat')).toMatchObject({
      defeatLayers:2,summaryZh:expect.stringContaining('2 层'),
    });
    expect((player.tokens??[]).filter(t=>t.id==='status.effect_defeat')).toEqual([expect.objectContaining({tone:'debuff',stacks:1})]);
  }
});

it('retains one Tesla overflow fact when the same source and target change battlefields',async()=>{
  const {applyStorageManaOverflowReactions}=await import('../../src/ability/mana-transaction-capability');
  const m=createPostOpeningSession({seed:63,preserveRosterOrder:true,humanPlayerIds:humans,
    startingServantIds:['servant.tesla','servant.drake',...referenceSevenServants.slice(2)]});
  const s=m.state;s.eventPlacements=[];s.currentSituationModifiers=[];s.modeState={...s.modeState,cardPlayForbids:[]};
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken; refreshDerivedCardPlayForbids(s);advanceAbilityPhase(s,'battle',4);
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.tesla.skill.sc-tesla-2')!;active(m,source.instanceId);
  for(const field of ['miyama_town','shinto'] as const){
    s.players[0]!.locationId=field;s.players[1]!.locationId=field;
    applyStorageManaOverflowReactions(s,'p2',2);
  }
  expect(s.abilityRuntime!.effectDefeats?.filter(f=>f.sourceCardId===source.instanceId).map(f=>f.battlefieldId)).toEqual(['miyama_town']);
  expect(s.abilityRuntime!.events.filter(e=>e.sourceCardId===source.instanceId&&e.type==='player_defeated_by_mana_overflow')).toHaveLength(1);
});


it('does not infer an assigned-defeat token from ordinary loss or a solo zero reward',()=>{
  const m=createPostOpeningSession({seed:63,preserveRosterOrder:true,humanPlayerIds:humans});
  const s=m.state;s.eventPlacements=[];s.currentSituationModifiers=[];s.modeState={...s.modeState,cardPlayForbids:[]};
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
  for(const p of s.players)p.locationId=p.seat<=2?'miyama_town':'magic_workshop';
  advanceAbilityPhase(s,'battle',4);
  const normal=resolveBattlefield(s,{battlefieldId:'miyama_town',participants:[{playerId:'p1',totalPower:9},{playerId:'p2',totalPower:1}]}).nextState;
  expect(normal.battleResults.at(-1)?.winnerPlayerIds).toEqual(['p1']);
  const read=(state:typeof s, pid:string)=>projectAbilityState(state,pid).players.find(p=>p.id===pid)!;
  expect(read(normal,'p2').effectDefeated).not.toBe(true);
  expect((read(normal,'p2').tokens??[]).some(t=>t.id==='status.effect_defeat')).toBe(false);
  s.players[1]!.locationId='magic_workshop';
  const solo=resolveBattlefield(s,{battlefieldId:'miyama_town',participants:[{playerId:'p1',totalPower:1}]}).nextState;
  expect(solo.battleResults.at(-1)?.winnerPlayerIds).toEqual(['p1']);
  expect(solo.battleResults.at(-1)?.competitionVpPool).toBe(0);
  expect(read(solo,'p1').effectDefeated).not.toBe(true);
  expect((read(solo,'p1').tokens??[]).some(t=>t.id==='status.effect_defeat')).toBe(false);

  // Actual Taiga domestic-workshop rule has neither event nor competition VP
  // when alone. Use its real granted physical skill, not a synthetic result.
  const workshop=createPostOpeningSession({seed:63,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.taiga',...referenceSevenMasters.slice(1)],
    startingServantIds:['servant.shakespeare',...referenceSevenServants.slice(1)]});
  const w=workshop.state;
  advanceAbilityPhase(w,'action',4);w.round.prioritySeat=1;
  const teacher=w.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  dispatch(workshop,'p1',{type:'activate_ability',cardInstanceId:teacher.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  const granted=w.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.taiga.skill.ascension')!;
  expect(granted).toBeDefined();active(workshop,granted.instanceId);
  w.eventPlacements=[];w.currentSituationModifiers=[];w.currentSituationCardId='situation.turning_point';
  for(const p of w.players)p.locationId=p.id==='p1'?'magic_workshop':'recon';
  advanceAbilityPhase(w,'battle');
  const zero=resolveBattlefield(w,{battlefieldId:'magic_workshop',participants:[{playerId:'p1',totalPower:1}]}).nextState;
  expect(zero.battleResults.at(-1)).toMatchObject({winnerPlayerIds:['p1'],vpReward:0,competitionVpPool:0,baseVpPerWinner:0});
  expect(read(zero,'p1').effectDefeated).not.toBe(true);
  expect((read(zero,'p1').tokens??[]).some(t=>t.id==='status.effect_defeat')).toBe(false);
});
