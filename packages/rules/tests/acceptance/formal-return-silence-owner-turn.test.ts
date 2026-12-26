import {expect,it} from 'vitest';
import {createPostOpeningSession,humans,referenceSevenServants,active,dispatch} from './seven-roster-test-helpers';
import {advanceAbilityPhase,processAbilityEvent} from '../../src/ability/interpreter';
import {restoreMatchSession} from '../../src/match-session';
import {hasEffectDefeat,validEffectDefeatState} from '../../src/ability/effect-defeat';
import {resolveBattlefield} from '../../src/core/combat-resolver';

it.each(['next','first','alone','merged','luck','olive','carmilla','mixed'] as const)('activates real transformed Return Silence as its owner starts battle: %s',mode=>{
  const auth={persistenceSecret:'olga-return-silence-rule',persistenceScope:'olga-return-silence-rule'};
  const slot=mode==='first'?0:1,actor='p'+(slot+1),other=slot?'p1':'p2';
  const masters=['master.kayneth','master.olga-marie','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.bazett'];
  if(!slot) [masters[0],masters[1]]=[masters[1]!,masters[0]!];
  const servants:string[]=[...referenceSevenServants];if(mode==='olive')servants[slot]='servant.shakespeare';
  if(mode==='carmilla')servants[0]='servant.carmilla';if(mode==='mixed')servants[0]='servant.jeanne';if(mode==='luck')[servants[0],servants[1]]=[servants[1]!,servants[0]!];
  const m=createPostOpeningSession({...auth,seed:17,preserveRosterOrder:true,humanPlayerIds:humans,startingMasterIds:masters,startingServantIds:servants});
  const s=m.state;s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const p of s.players){p.locationId=p.seat<=2?'miyama_town':'magic_workshop';p.mana=10;p.vp=10;}
  if(mode==='olive'){
    advanceAbilityPhase(s,'action',1);s.round.prioritySeat=slot+1;
    const poet=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
    dispatch(m,actor,{type:'activate_ability',cardInstanceId:poet.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  }
  const c=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='master.olga-marie.skill.trismegistus-grief')!;
  c.zone='field';c.visibility={scope:'public'};s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:1};
  processAbilityEvent(s,{id:'official-loss:olga',type:'after_controller_loses_battle',playerId:actor,battlePhaseResolutionId:'battle-phase:1',battleId:'battle:1:miyama_town',
    resultId:'battle-result:1:miyama_town',battlefieldId:'miyama_town',battleParticipantIds:[actor,other],
    battleResult:{winners:[other],loserIds:[actor]}});
  expect(s.abilityRuntime!.transformedReturnSilenceSourceCardIds).toContain(c.instanceId);
  if(mode==='alone')s.players[0]!.locationId='magic_workshop';
  s.round.prioritySeat=1;s.round.startingSeat=1;advanceAbilityPhase(s,'battle',2);
  if(mode==='merged'){s.players[slot]!.locationId='moon_holy_grail';Object.assign(s.modeState!,{moonMerge:{round:2,other:'miyama_town',source:'bounded-merge'}});}
  if(mode==='luck'){
    const lucky=s.cards.find(q=>q.ownerPlayerId===other&&q.definitionId==='basic.luck')!;active(m,lucky.instanceId);
    dispatch(m,other,{type:'activate_ability',cardInstanceId:lucky.instanceId,abilityId:'basic.luck.immune-to-defeat'});
  }
  if(mode==='mixed'){
    const lotus=s.cards.find(q=>q.ownerPlayerId===other&&q.definitionId==='servant.jeanne.skill.sc-jeanne-3')!;
    active(m,lotus.instanceId);
    dispatch(m,other,{type:'activate_ability',cardInstanceId:lotus.instanceId,abilityId:'sc-jeanne-3.red-lotus'});
    const lotusFacts=s.abilityRuntime!.effectDefeats!.filter(f=>f.sourceCardId===lotus.instanceId);
    expect(lotusFacts).toHaveLength(1);
    expect(new Set(lotusFacts[0]!.targetPlayerIds)).toEqual(new Set([actor,other]));
  }
  if(slot){expect(s.abilityRuntime!.effectDefeats?.some(f=>f.sourceCardId===c.instanceId)??false).toBe(false);
    expect((m as unknown as {advanceToNextActiveSeat():boolean}).advanceToNextActiveSeat()).toBe(true);}
  expect(s.cards.find(q=>q.instanceId===c.instanceId)!.zone).toBe('removed_from_game');
  expect(s.ruleOverrides?.mustDeployToBattlefieldPlayerIds??[]).not.toContain(actor);
  const stored=s.abilityRuntime!.effectDefeats!.filter(f=>f.sourceCardId===c.instanceId);
  expect(stored).toHaveLength(1);expect(new Set(stored[0]!.targetPlayerIds)).toEqual(new Set(mode==='alone'?[actor]:mode==='olive'?[other]:[actor,other]));
  const restored=restoreMatchSession(m.serializeSession(),auth);
  if(mode==='next') {
    for (const missing of ['turn','transform','commit'] as const) {
      const invalid=structuredClone(restored.state), rt=invalid.abilityRuntime!;
      if(missing==='transform')rt.events=rt.events.filter(e=>e.type!=='battle_loss_state_transformed');
      else rt.processedEvents=rt.processedEvents.filter(k=>!k.includes(missing==='turn'?':return-silence-owner-turn:':':settled-defeat:'));
      expect(validEffectDefeatState(invalid)).toBe(false);
    }
  }
  if(mode==='luck')expect(hasEffectDefeat(restored.state,other)).toBe(false);
  // The established source-specific status stays compatible and never duplicates the generic one.
  for(const target of stored[0]!.targetPlayerIds)for(const viewer of [target,actor,'spectator:return-silence']){
    const projected=restored.getClientProjection(viewer).view.players.find(p=>p.id===target)!;
    const masked=mode==='luck'&&target===other;
    const mixed=mode==='mixed';
    const status=(projected.tokens??[]).filter(t=>['olga.return_silence_defeat','status.effect_defeat'].includes(t.id));
    expect(status).toEqual([expect.objectContaining({id:mixed?'status.effect_defeat':'olga.return_silence_defeat',tone:masked?'neutral':'debuff',stacks:1,visibility:'public'})]);
    if(mixed){expect(status[0]!.summaryZh).toContain('归寂');expect(status[0]!.summaryZh).toContain('玩家能力');}
    expect(Boolean(projected.effectDefeated)).toBe(!masked);
  }
  if(mode==='mixed'){
    for(const viewer of ['p3',actor,'spectator:return-silence']){
      const uninvolved=restored.getClientProjection(viewer).view.players.find(p=>p.id==='p3')!;
      expect(Boolean(uninvolved.effectDefeated)).toBe(false);
      expect((uninvolved.tokens??[]).filter(t=>['status.effect_defeat','olga.return_silence_defeat'].includes(t.id))).toEqual([]);
    }
  }
  if(mode==='carmilla'){
    const w=restored.state.abilityRuntime!.responseWindows.filter(w=>w.opens==='native_carmilla_bloodbath');expect(w.map(x=>x.controllerId)).toEqual([other]);
    dispatch(restored,other,{type:'decline_this_window',windowId:w[0]!.id});
  }
  if(mode!=='alone'){
    const next=resolveBattlefield(restored.state,{battlefieldId:'miyama_town',participants:[{playerId:actor,totalPower:12},{playerId:other,totalPower:5}]}).nextState;
    expect(next.abilityRuntime!.effectDefeats!.filter(f=>f.sourceCardId===c.instanceId)).toHaveLength(1);
    expect(next.battleResults.at(-1)?.vpReward).toBe(0);
  }
});
