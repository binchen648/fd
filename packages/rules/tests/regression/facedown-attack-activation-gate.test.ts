import { expect, it } from 'vitest';
import { createPostOpeningSession, humans, dispatch, player, fixture, active } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase, calculateCardPower, resolveEffect } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import { executeResolution } from '../../src/ability/resolution-dataflow';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { INTIMIDATION } from '../../src/ability/event-movement-effects';
import { POOL_BAR, SUMMER_ENMATEI } from '../../src/ability/event-reward-routing';

const source = 'servant.billy.skill.sc-billy-2';
const abilityId = source + '.activate-luck-and-double-base';
const auth = { persistenceSecret: 'facedown-activation-regression', persistenceScope: 'facedown-activation' };
const barrier='event.waxing_moon_ritual.vengeful_spirit_barrier';

function setup(event?: string, atPlay=false, servant='servant.billy', sourceId=source, useId=abilityId, targetDef?:string, beforeBattle?:(m:ReturnType<typeof createPostOpeningSession>)=>void) {
  const m=createPostOpeningSession({...auth,seed:505,humanPlayerIds:humans,preserveRosterOrder:true,
    startingMasterIds:['master.waver','master.shirou-emiya','master.sieg','master.celenike','master.amakusa','master.maiya','master.taiga'],
    startingServantIds:[servant,'servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
  const s=m.state; s.eventPlacements=[]; s.currentSituationModifiers=[]; delete s.currentSituationCardId;
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  for(const p of s.players){p.mana=12;p.locationId=p.id==='p1'?'miyama_town':'magic_workshop';}
  const skill=s.cards.find(c=>c.controllerPlayerId==='p1'&&c.definitionId===sourceId)!;
  const luck=s.cards.find(c=>c.controllerPlayerId==='p1'&&c.definitionId===(targetDef??(servant==='servant.kotarou'?'basic.surveil':'basic.luck')))!;
  expect(skill).toBeDefined();expect(luck).toBeDefined();
  luck.zone='hand';luck.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  function place(id:string,locationId:'shinto'|'miyama_town',colorTokenAttribute?:string){
    s.eventPlacements=[{eventCardId:id,ruleInstanceId:'event:activation-test',locationId,visibility:{scope:'public'},...(colorTokenAttribute?{colorTokenAttribute}: {})}];
    refreshDerivedCardPlayForbids(s);
  }
  advanceAbilityPhase(s,'action'); s.round.prioritySeat=1;
  dispatch(m,'p1',{type:'skip_normal_move'});
  if(event&&atPlay)place(event,'miyama_town');
  dispatch(m,'p1',{type:'stage_attack_card',cardInstanceId:skill.instanceId,faceDown:false});
  if(atPlay)expect(m.getPlayerView('p1').legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===luck.instanceId&&!a.faceDown)).toBe(false);
  dispatch(m,'p1',{type:'stage_attack_card',cardInstanceId:luck.instanceId,faceDown:true});
  dispatch(m,'p1',{type:'confirm_staged_attack'});
  beforeBattle?.(m);
  if(event&&!atPlay){place(event,'shinto');player(m,'p1').locationId='shinto';}
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
  const action={type:'activate_ability' as const,cardInstanceId:skill.instanceId,abilityId:useId};
  return {m,s,skill,luck,action,place};
}
it.each([INTIMIDATION,POOL_BAR,SUMMER_ENMATEI,barrier])('allows dark play but never offers its forbidden activation (%s)',event=>{
  const {m,s,luck,action}=setup(event,true);
  expect(s.abilityRuntime!.cardState[luck.instanceId]).toMatchObject({active:false,faceDown:true});
  expect(m.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining(action));
  expect(m.dispatchPlayerAction('p1',action).ok).toBe(false);
});
it('rechecks the newly applicable ban after movement and rejects direct result-binding activation',()=>{
  const {m,s,luck,skill,action}=setup(INTIMIDATION);
  expect(m.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining(action));
  const before=m.getState();
  expect(()=>executeResolution({state:s,controllerId:'p1',sourceCardId:skill.instanceId,abilityId,
    selections:{hidden_luck:[luck.instanceId]},effects:[{id:'activate',type:'move_card',target:'hidden_luck',from:'attack_area',to:'attack_area',activate:true}]})).toThrow();
  expect(m.getState()).toEqual(before);
});
it('keeps legal activation free and rejects a stale pending selection when the event now applies',()=>{
  const {m,s,luck,action,place}=setup();
  dispatch(m,'p1',action);
  const decision=m.getPlayerView('p1').pendingDecision!;
  expect(decision.candidates).toContain(luck.instanceId);
  const restored=restoreMatchSession(m.serializeSession(),auth);
  const mana=player(restored,'p1').mana;
  const command={type:'choose_target' as const,decisionId:decision.id,selectedIds:[luck.instanceId]};
  dispatch(restored,'p1',command);
  expect(restored.state.abilityRuntime!.cardState[luck.instanceId]).toMatchObject({active:true,faceDown:false});
  expect(calculateCardPower(restored.state,luck.instanceId).value).toBe(4);
  expect(player(restored,'p1').mana).toBe(mana);
  place(INTIMIDATION,'miyama_town');
  expect(()=>restoreMatchSession(m.serializeSession(),auth)).toThrow();
  const before=m.getState();
  expect(m.dispatchPlayerAction('p1',command).ok).toBe(false);
  expect(m.getState()).toEqual(before);
});

it.each([
  ['servant.leonidas','servant.leonidas.skill.sc-leonidas-3','servant.leonidas.skill.sc-leonidas-3.activate-3x',0],
  ['servant.kotarou','servant.kotarou.skill.sc-kotarou-2','servant.kotarou.skill.sc-kotarou-2.activate-2mana-2uses',2],
] as const)('shares the paid combat activation gate for %s', (servant,sourceId,useId,cost)=>{
  const blocked=setup(INTIMIDATION,false,servant,sourceId,useId);
  expect(blocked.m.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining(blocked.action));
  const before=blocked.m.getState();
  expect(blocked.m.dispatchPlayerAction('p1',blocked.action).ok).toBe(false);
  expect(blocked.m.getState()).toEqual(before);
  expect(blocked.s.abilityRuntime!.cardState[blocked.luck.instanceId]).toMatchObject({active:false,faceDown:true});
  const {m,luck,action}=setup(undefined,false,servant,sourceId,useId);
  dispatch(m,'p1',action);
  const pending=m.getPlayerView('p1').pendingDecision!;
  expect(pending.candidates).toContain(luck.instanceId);
  const mana=player(m,'p1').mana;
  dispatch(m,'p1',{type:'choose_target',decisionId:pending.id,selectedIds:[luck.instanceId]});
  expect(m.state.abilityRuntime!.cardState[luck.instanceId]).toMatchObject({active:true,faceDown:false});
  expect(player(m,'p1').mana).toBe(mana-cost);
});
it('uses the current dyed event and effective attack attributes, rather than the printed original alone',()=>{
  const {m,luck,action,place}=setup();
  // An unrelated color no longer prohibits Luck, until that actual card is dyed to match.
  place(INTIMIDATION,'miyama_town','\u529b\u91cf');
  expect(m.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(action));
  m.state.abilityRuntime!.cardState[luck.instanceId]!.attributeOverrides=['\u529b\u91cf'];
  expect(m.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining(action));
  // The same event in a different battlefield cannot prohibit the activation.
  place(INTIMIDATION,'shinto','\u529b\u91cf');
  expect(m.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(action));
});

it('filters the nested Billy S1 branch and rejects a naked move-card activation',()=>{
  const {m,s,luck,place}=setup(undefined,false,'servant.billy',source,abilityId,'card.cardq1');
  const native=s.cards.find(c=>c.controllerPlayerId==='p1'&&c.definitionId==='servant.billy.skill.sc-billy-1')!;
  const a=native.definitionId+'.close-skills-and-activate-hidden-agility';
  place(INTIMIDATION,'miyama_town','\u8fc5\u6377');
  const before=m.getState();
  expect(()=>resolveEffect(s,{sourceCardId:native.instanceId,controllerId:'p1',abilityId:a,variables:{},selections:{hidden_agility_up_to_2:[luck.instanceId]}},
    {type:'move_card',target:'hidden_agility_up_to_2',to:{zone:'attack_area',owner:'controller'},activate:true})).toThrow(/forbid/i);
  expect(m.getState()).toEqual(before);
  dispatch(m,'p1',{type:'activate_ability',cardInstanceId:native.instanceId,abilityId:a});
  const mode=m.getPlayerView('p1').pendingDecision!;
  expect(mode.candidates).toContain('up_to_2_free');
  dispatch(m,'p1',{type:'choose_target',decisionId:mode.id,selectedIds:['up_to_2_free']});
  const pending=m.getPlayerView('p1').pendingDecision;
  if(pending)expect(pending.candidates).not.toContain(luck.instanceId);
  expect(m.state.abilityRuntime!.cardState[luck.instanceId]).toMatchObject({active:false,faceDown:true});
});

it('rejects the entire Hundred Faces pair before any payment or flip when one selected card is forbidden',()=>{
  const sourceId='servant.hassanhf.skill.sc-hassanhf-2',useId='sc-hassanhf-2.activate-two';
  const {m,s,luck,action,place}=setup(undefined,false,'servant.hassanhf',sourceId,useId,'basic.surveil');
  // Bound state of a previously appended dark attack, using its actual native deck entry.
  const extra=s.cards.find(c=>c.controllerPlayerId==='p1'&&c.definitionId==='card.cardq1')!;
  extra.zone='attack_area';extra.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  s.abilityRuntime!.cardState[extra.instanceId]={active:false,faceDown:true,playedRound:s.round.roundNumber};
  dispatch(m,'p1',action);
  const pending=m.getPlayerView('p1').pendingDecision!;
  expect(pending.candidates).toEqual(expect.arrayContaining([luck.instanceId,extra.instanceId]));
  place(INTIMIDATION,'miyama_town');
  const before=m.getState();
  expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:[luck.instanceId,extra.instanceId]}).ok).toBe(false);
  expect(m.getState()).toEqual(before);
  expect(m.state.abilityRuntime!.cardState[extra.instanceId]).toMatchObject({active:false,faceDown:true});
});

it('settles a forbidden Kotarou Stratagem as a zero-power unactivated card and still discards the assignment',()=>{
  const skillId='servant.kotarou.skill.sc-kotarou-3';
  const {m,s,skill,action,place}=setup(undefined,false,'servant.kotarou',skillId,skillId+'.settle-stratagems','card.cardq1',m=>{
    const state=m.state;
    const special=state.cards.find(c=>c.controllerPlayerId==='p1'&&c.definitionId==='basic.surveil')!;
    special.zone='hand';special.visibility={scope:'owner_only',ownerPlayerId:'p1'};
    player(m,'p2').locationId='miyama_town';player(m,'p1').vp=0;player(m,'p2').vp=3;
    const source=state.cards.find(c=>c.controllerPlayerId==='p1'&&c.definitionId===skillId)!;
    dispatch(m,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-kotarou-3.offer-stratagem'});
    const pending=m.getPlayerView('p1').pendingDecision!;
    expect(pending.candidates).toContain(special.instanceId);
    dispatch(m,'p1',{type:'choose_target',decisionId:pending.id,selectedIds:[special.instanceId]});
    for(let i=0;i<6 && state.abilityRuntime!.pendingDecision;i++){
      const opponent=state.abilityRuntime!.pendingDecision!;
      dispatch(m,opponent.controllerId,{type:'choose_target',decisionId:opponent.id,selectedIds:[]});
    }
    expect(state.abilityRuntime!.pendingDecision).toBeUndefined();
  });
  const stratagem=s.cards.find(c=>c.controllerPlayerId==='p1'&&c.definitionId==='basic.surveil'&&c.zone==='attack_area')!;
  expect(stratagem).toBeDefined();
  place(INTIMIDATION,'miyama_town');
  dispatch(m,'p1',action);
  expect(m.state.cards.find(c=>c.instanceId===stratagem.instanceId)?.zone).toBe('discard');
  expect(player(m,'p1').vp).toBe(0);expect(player(m,'p2').vp).toBe(3);
  expect(m.state.abilityRuntime!.cardState[stratagem.instanceId]?.active).not.toBe(true);
});

it('rejects Square Accel before closing its payment attack when the dark bullet becomes prohibited',()=>{
  const {session:m,playerId:actor,sourceId}=fixture('master.kiritsugu.skill.square-accel');
  const s=m.state;
  delete s.currentSituationCardId;
  const attack=s.cards.find(c=>c.controllerPlayerId===actor&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  active(m,attack.instanceId);
  const bullet=s.cards.find(c=>c.controllerPlayerId===actor&&c.definitionId==='master.kiritsugu.deck.origin-bullet')!;
  expect(bullet).toBeDefined();
  bullet.zone='attack_area';bullet.visibility={scope:'owner_only',ownerPlayerId:actor};
  s.abilityRuntime!.cardState[bullet.instanceId]={active:false,faceDown:true,playedRound:s.round.roundNumber};
  s.round.activePhase='battle';
  const action={type:'activate_ability' as const,cardInstanceId:sourceId,abilityId:'square-accel.combat'};
  dispatch(m,actor,action);
  const first=m.getPlayerView(actor).pendingDecision!;
  dispatch(m,actor,{type:'choose_target',decisionId:first.id,selectedIds:[attack.instanceId]});
  const pending=m.getPlayerView(actor).pendingDecision!;
  expect(pending.candidates).toContain(bullet.instanceId);
  s.eventPlacements=[{eventCardId:INTIMIDATION,locationId:'miyama_town',ruleInstanceId:'event:square-activation-test',colorTokenAttribute:'\u8fc5\u6377',visibility:{scope:'public'}}];
  refreshDerivedCardPlayForbids(s);
  const before=m.getState();
  expect(m.dispatchPlayerAction(actor,{type:'choose_target',decisionId:pending.id,selectedIds:[bullet.instanceId]}).ok).toBe(false);
  expect(m.getState()).toEqual(before);
  expect(m.state.abilityRuntime!.cardState[attack.instanceId]?.active).toBe(true);
});

it('does not treat a native Oberon join from the skill zone as using an existing hidden attack',()=>{
  const m=createPostOpeningSession({...auth,seed:505,humanPlayerIds:humans,preserveRosterOrder:true,
    startingMasterIds:['master.waver','master.shirou-emiya','master.sieg','master.celenike','master.amakusa','master.maiya','master.taiga'],
    startingServantIds:['servant.oberon','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
  const s=m.state;
  const native=s.cards.find(c=>c.controllerPlayerId==='p1'&&c.definitionId==='servant.oberon.skill.sc-oberon-2')!;
  const id=native.instanceId;
  player(m,'p1').locationId='miyama_town';
  s.eventPlacements=[{eventCardId:INTIMIDATION,locationId:'miyama_town',ruleInstanceId:'event:oberon-activation-test',colorTokenAttribute:'\u529b\u91cf',visibility:{scope:'public'}}];
  refreshDerivedCardPlayForbids(s);
  const ctx={sourceCardId:id,controllerId:'p1',abilityId:native.definitionId+'.on-true-name-revealed',variables:{},selections:{}};
  const effect={type:'activate_source_skill_and_gain_first_activation_round_vp'};
  // Bound a dark attack variant without inventing a source definition or changing the effect.
  native.zone='attack_area';native.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  s.abilityRuntime!.cardState[id]={faceDown:true,active:false,playedRound:s.round.roundNumber};
  const vp=player(m,'p1').vp;
  resolveEffect(s,ctx,effect);
  expect(s.abilityRuntime!.cardState[id]).toMatchObject({active:false,faceDown:true});
  expect(s.abilityRuntime!.firstActivationRoundByCard?.[id]).toBeUndefined();
  expect(player(m,'p1').vp).toBe(vp);
  // Normal native source still joins, initializes its permanent X and earns that amount.
  s.cards.find(c=>c.instanceId===id)!.zone='skill';
  resolveEffect(s,ctx,effect);
  expect(s.abilityRuntime!.cardState[id]).toMatchObject({active:true,faceDown:false});
  expect(s.abilityRuntime!.firstActivationRoundByCard?.[id]).toBe(s.round.roundNumber);
  expect(player(m,'p1').vp-vp).toBe(s.round.roundNumber);
});

it.each([false,true])('Carmilla blind choice preserves the opaque slot, then consumes only the committed use (blocked=%s)',blocked=>{
  const sourceId='servant.carmilla.skill.sc-carmilla-2',useId=sourceId+'.activate-opponent-dark-attack';
  let targetId='';
  const {m,s,action,place}=setup(undefined,false,'servant.carmilla',sourceId,useId,'basic.preparation',m=>{
    const state=m.state;
    const target=state.cards.find(c=>c.controllerPlayerId==='p2'&&c.definitionId==='card.cardq1')!;
    const pair=state.cards.find(c=>c.controllerPlayerId==='p2'&&c.definitionId==='card.carda3')!;
    targetId=target.instanceId;
    for(const c of [target,pair]) {c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p2'};}
    player(m,'p2').locationId='miyama_town';state.round.prioritySeat=2;
    dispatch(m,'p2',{type:'skip_normal_move'});
    dispatch(m,'p2',{type:'stage_attack_card',cardInstanceId:pair.instanceId,faceDown:false});
    dispatch(m,'p2',{type:'stage_attack_card',cardInstanceId:targetId,faceDown:true});
    dispatch(m,'p2',{type:'confirm_staged_attack'});
  });
  if(blocked)place(INTIMIDATION,'miyama_town','\u8fc5\u6377');
  const slot='hidden-field-'+s.cards.findIndex(c=>c.instanceId===targetId);
  dispatch(m,'p1',action);
  const pending=m.getPlayerView('p1').pendingDecision!;
  expect(pending.candidates).toContain(slot);
  expect(pending.candidates).not.toContain(targetId);
  const restored=restoreMatchSession(m.serializeSession(),auth);
  dispatch(restored,'p1',{type:'choose_target',decisionId:pending.id,selectedIds:[slot]});
  const physical=restored.state.cards.find(c=>c.instanceId===targetId)!;
  expect(restored.state.abilityRuntime!.cardState[targetId]).toMatchObject({active:!blocked,faceDown:blocked});
  expect(physical.controllerPlayerId).toBe(blocked?'p2':'p1');
  expect(restored.dispatchPlayerAction('p1',action).ok).toBe(false);
  expect(restored.state.abilityRuntime!.usedAbilities[action.cardInstanceId+':'+useId]).toBe(restored.state.round.roundNumber);
  const projection=(actor:string)=>JSON.stringify(restored.projectToClientState(actor).logs);
  if(blocked){
    expect(physical.visibility.scope).toBe('owner_only');
    const receipts=restored.state.abilityRuntime!.events.filter(e=>e.type==='carmilla_torture_combat_blocked');
    expect(receipts).toHaveLength(1);expect(receipts[0]).not.toHaveProperty('cardInstanceId');
    for(const other of ['p2','p3','spectator:x']){
      expect(projection(other)).not.toContain('facedown_activation_forbidden');
    }
    expect(projection('p1')).toContain('facedown_activation_forbidden');
    expect(projection('p1')).not.toContain(targetId);
    expect(projection('spectator:x')).not.toContain(targetId);
    const cold=restoreMatchSession(restored.serializeSession(),auth);
    expect(cold.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining(action));
    expect(JSON.stringify(cold.projectToClientState('p1').logs)).toContain('facedown_activation_forbidden');
  }else{
    expect(projection('p1')).not.toContain('facedown_activation_forbidden');
  }
});
