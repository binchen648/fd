import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadAuthoringJson, BRADAMANTE_RING_CARD, CURSE_GUARD, CURSE_GUARD_MARKER } from '../../src/ability/loader';
import { advanceAbilityPhase, initializeAbilityRuntime, initializeActionTurns } from '../../src/ability/interpreter';
import { getTotalPowerBreakdowns, projectCurrentPlayerPowerBreakdowns, resolveBattlefield } from '../../src/core/combat-resolver';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { isTimedGlobalResourceSuppressionValidForRestore, timedResourceSuppressed } from '../../src/core/rule-overrides';

import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const cfg={seed:20261207,startingMasterIds:referenceSevenMasters,restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'curse-guard-activation',
  persistenceScope:'test:curse-guard-activation',humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']};
const GUARD={id:CURSE_GUARD,kind:'passive',printedClause:'诅咒守卫-被动：每回合限一次，当一名对手使用技能时，你可以询问其是否花费2点魔力。若不花费，你不受该技能及其效果影响。',
  activation:{},effects:[{type:CURSE_GUARD_MARKER}],limit:{type:'per_round',uses:1,scope:'this_card'},execution:{mode:'automatic',allowedOperations:[]}};
const use={id:'fixture-lose-vp',kind:'phase_action',activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'},
  targets:[{id:'recipients',type:'player',selection:'all',selector:'all_opponents',count:{min:1,max:6}}],
  effects:[{type:'adjust_victory_points',amount:-2,targetRef:'recipients'}],execution:{mode:'automatic',allowedOperations:[]}};
const paid={...use,id:'fixture-paid-use',cost:[{type:'pay_mana',amount:3}]};
const power=(id:string,duration:string,amount:number)=>({...use,id,targets:[],effects:[{type:'create_modifier',modifier:{
  type:'power_bonus',aggregate:'total',operation:'add',amount,duration,scope:{subject:'opponents_same_battlefield'}}}]});
const lasting=power('fixture-ongoing','this_round',-4);
const delayed=power('fixture-delayed','next_round',-3);
const laterUse=power('fixture-other-delayed','next_round',-1);
const moveOpponents={...use,id:'fixture-guard-move',targets:[{...use.targets[0],selection:'choose',count:{min:2,max:2}}],effects:[{type:'move_player',targetRef:'recipients',to:'miyama_town'}]};
const closeOpponents={...use,id:'fixture-guard-close',targets:[{
  id:'attacks',type:'card_instance',scope:{zone:'attack_area',owner:'any',controller:'engaged_opponents_same_battlefield'},
  constraints:[{type:'is_attack'},{type:'not_source_card'}],count:{min:0,max:1},
}],effects:[{type:'close_cards',target:'attacks'}]};
const drawOpponents={...use,id:'fixture-guard-draw',effects:[{type:'draw_cards',targetRef:'recipients',count:1}]};
const removeAttacks={...closeOpponents,id:'fixture-guard-remove',targets:[{...closeOpponents.targets[0],count:{min:2,max:2}}],
  effects:[{type:'move_card',target:'attacks',to:{zone:'removed_from_game'}}]};
const discardOpponents={...use,id:'fixture-guard-random-discard',targets:[],
  effects:[{type:'opponents_random_discard',count:1,bind:'discarded'}]};

const takeVp={...use,id:'fixture-guard-steal',targets:[{...use.targets[0],selection:'choose',count:{min:2,max:2}}],
  effects:[{type:'steal_vp',target:'recipients',amount:2}]};


const attacker='test-curse-opponent', defId='fixture.skill-guard-opponent.skill';
const ring='test-curse-ring';
const playDef='fixture.curse-play-skill', siblingDef='fixture.curse-sibling-skill';
const playCard='test-curse-play', siblingCard='test-curse-sibling';
const hiddenBasic='test-dark-basic', basicDef='fixture.curse-hidden-basic', darkPermissionDef='fixture.curse-dark-permission';
const darkPermission={id:'fixture.authorize-dark-skill',kind:'passive',activation:{trigger:'while_active'},
  lifecycle:{duration:'while_card_active'},ruleModifiers:[{rule:'card.allow_face_down_play',operation:'add',value:true,
    scope:{subject:'controller',cardId:playDef}}],execution:{mode:'automatic'}};

const parent={...use,id:'fixture-effect-play-parent',cost:[{type:'pay_mana',amount:1}],
  activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},
  targets:[{id:'additional',type:'card_instance',scope:{zone:'hand',owner:'controller'},
    constraints:[{type:'is_attack'}],count:{min:1,max:1}}],
  effects:[{type:'adjust_victory_points',amount:1},{type:'play_selected_cards',target:'additional',face:'face_up'},
    {type:'adjust_victory_points',amount:4}]};
const onPlay=(id:string,trigger:string,amount:number)=>({...use,id,kind:'forced_trigger',
  activation:{trigger,requiresSourceState:'active'},effects:[{type:'adjust_victory_points',amount,targetRef:'recipients'}]});
type Session=ReturnType<typeof createMatchSession>;

// Exact pre-Heracles seed-20261207 default seats; p2 Edison has no second native Ring.
const defaultMasterSeats=['master.gatou','master.irisviel','master.kayneth','master.olga-marie','master.kiritsugu','master.maiya','master.shinji'] as const;
const defaultServantSeats=['servant.baobhan','servant.edison','servant.helena','servant.okita','servant.hassanser','servant.saitou','servant.passionlip'] as const;
function setup(payerMana=4, ringInDeck=false, startingServantIds?:readonly string[]) {
  // Existing explicit-roster callers retain their original shuffle; only the implicit default freezes.
  const m=createMatchSession({...cfg,startingMasterIds:startingServantIds?referenceSevenMasters:defaultMasterSeats,
    startingServantIds:startingServantIds??defaultServantSeats,preserveRosterOrder:startingServantIds===undefined}), s=m.state, base=s.abilityRuntime!.pack;
  const card=(id:string, name:string, abilities:unknown[])=>({id,name,cardType:'servant_skill',
    cardFace:{cost:0,basePower:5,attributes:['宝具']},playTiming:{phase:'action',window:'controller_play_card_window'},abilities});
  const pack=loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'fixture.curse-window',name:'Fixture',
    cards:[card(BRADAMANTE_RING_CARD,'秀美公主的戒指',[GUARD]),card(defId,'Fixture',[use,{...use,id:'fixture-second-use'},paid,lasting,delayed,laterUse,parent,moveOpponents,closeOpponents,drawOpponents,takeVp,removeAttacks,discardOpponents]),
      {...card(playDef,'Used skill',[onPlay('declare-impact','on_use_declared',-1),onPlay('play-impact','on_card_played',-2)]),
        cardFace:{cost:2,basePower:5,attributes:['力量']}},
      card(siblingDef,'Sibling skill',[onPlay('other-impact','on_card_played',-1)]),
      {...card(basicDef,'Fixture basic',[]),cardType:'basic_attack',cardFace:{cost:0,basePower:3,attributes:['力量']}},
      card(darkPermissionDef,'Fixture dark permission',[darkPermission])]});
  expect(pack.report).toEqual([]);
  s.round={roundNumber:3,activePhase:'battle',prioritySeat:1};
  s.modeState={};
  s.players.forEach(p=>{p.locationId='shinto';p.mana=payerMana;p.vp=8;});
  s.cards.push({instanceId:attacker,definitionId:defId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});
  s.cards.push({instanceId:ring,definitionId:BRADAMANTE_RING_CARD,ownerPlayerId:'p2',controllerPlayerId:'p2',
    zone:ringInDeck?'deck':'hand',visibility:{scope:'owner_only',ownerPlayerId:'p2'}});
  delete s.abilityRuntime;
  initializeAbilityRuntime(s,{...base,cards:{...base.cards,...pack.cards},characters:{...base.characters,...pack.characters}});
  s.abilityRuntime!.cardState[attacker]={active:true,faceDown:false,playedRound:3};
  return m;
}
const begin=(m:Session,abilityId=use.id)=>m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:attacker,abilityId});
const pending=(m:Session)=>m.state.abilityRuntime!.pendingDecision;
const choose=(m:Session,actor:string,choice:string,id?:string)=>m.dispatchPlayerAction(actor,{type:'choose_target',decisionId:id??pending(m)!.id,selectedIds:[choice]});
const score=(m:Session,p:string)=>m.state.players.find(x=>x.id===p)!.vp;
const mana=(m:Session)=>m.state.players.find(x=>x.id==='p1')!.mana;
const accept=(result:ReturnType<typeof begin>)=>expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
describe('Curse Guard uses a real MatchSession phase-skill command',()=>{
  it('pauses before effect, hides an unanswered prompt from peers, and refusal protects only the Ring player',()=>{
    const m=setup(); accept(begin(m));
    expect([score(m,'p2'),score(m,'p3')]).toEqual([8,8]);
    expect(m.getPlayerView('p2').pendingDecision?.candidates).toEqual(['ask','pass']);
    expect(m.getPlayerView('p3').pendingDecision).toBeUndefined();
    expect(m.projectToClientState('p2').interactionWindows.find(w=>w.id===pending(m)!.id)).toMatchObject({title:'诅咒守卫：是否发动',candidates:[{id:'ask',label:'询问是否支付 2 点魔力'},{id:'pass',label:'不发动'}]});
    expect(m.state.abilityRuntime!.cardExposureLedger?.find(c=>c.instanceId===ring)).toBeUndefined();
    expect(choose(m,'p3','ask').ok).toBe(false);
    accept(choose(m,'p2','ask'));
    expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
    expect(m.projectToClientState('p1').interactionWindows.find(w=>w.id===pending(m)!.id)).toMatchObject({title:'诅咒守卫：是否支付 2 点魔力'});
    accept(choose(m,'p1','refuse'));
    expect([score(m,'p2'),score(m,'p3'),mana(m)]).toEqual([8,6,4]);
    expect(pending(m)).toBeUndefined();
    accept(begin(m,'fixture-second-use'));
    expect([score(m,'p2'),score(m,'p3')]).toEqual([6,4]);
    expect(pending(m)).toBeUndefined();
  });
  it('charges only the skill user on payment, and reuses a signed restore without duplicate loss or charge',()=>{
    let m=setup(); accept(begin(m));
    m=restoreMatchSession(m.serializeSession(),cfg);
    accept(choose(m,'p2','ask')); const id=pending(m)!.id;
    m=restoreMatchSession(m.serializeSession(),cfg);
    accept(choose(m,'p1','pay'));
    expect([score(m,'p2'),score(m,'p3'),mana(m)]).toEqual([6,6,2]);
    expect(choose(m,'p1','pay',id).ok).toBe(false);
    expect([score(m,'p2'),score(m,'p3'),mana(m)]).toEqual([6,6,2]);
  });
  it('makes pay unavailable when the opponent cannot pay without consuming an extra response',()=>{
    const m=setup(1); accept(begin(m)); accept(choose(m,'p2','ask'));
    expect(pending(m)!.candidates).toEqual(['refuse']);
    expect(choose(m,'p1','pay').ok).toBe(false);
    accept(choose(m,'p1','refuse'));
    expect([score(m,'p2'),score(m,'p3'),mana(m)]).toEqual([8,6,1]);
  });
  it('does not consume the per-round limit when declined before asking',()=>{
    const m=setup(); accept(begin(m)); accept(choose(m,'p2','pass'));
    expect([score(m,'p2'),score(m,'p3'),mana(m)]).toEqual([6,6,4]);
    accept(begin(m,'fixture-second-use'));
    expect(pending(m)?.controllerId).toBe('p2');
  });
  it('commits the 3-mana skill cost before offering the Guard and never pays it again after signed restore',()=>{
    let m=setup(5); accept(begin(m,paid.id));
    expect(mana(m)).toBe(2);
    expect(m.state.abilityRuntime!.manaSpentThisRound?.p1).toBe(3);
    expect([score(m,'p2'),score(m,'p3')]).toEqual([8,8]);
    accept(choose(m,'p2','ask'));
    const payment=pending(m)!.id;
    m=restoreMatchSession(m.serializeSession(),cfg);
    accept(choose(m,'p1','pay'));
    expect([score(m,'p2'),score(m,'p3'),mana(m)]).toEqual([6,6,0]);
    expect(m.state.abilityRuntime!.manaSpentThisRound?.p1).toBe(5);
    expect(choose(m,'p1','pay',payment).ok).toBe(false);
    expect(begin(m,paid.id).ok).toBe(false);
    expect(m.state.abilityRuntime!.manaSpentThisRound?.p1).toBe(5);
  });
  it('has no pay option with only 1 mana remaining after the base skill, and protects on refusal',()=>{
    const m=setup(4); accept(begin(m,paid.id));
    expect(mana(m)).toBe(1);
    accept(choose(m,'p2','ask'));
    expect(pending(m)!.candidates).toEqual(['refuse']);
    accept(choose(m,'p1','refuse'));
    expect([score(m,'p2'),score(m,'p3'),mana(m)]).toEqual([8,6,1]);
    expect(m.state.abilityRuntime!.manaSpentThisRound?.p1).toBe(3);
  });
  it('does not pause or consume any mana when the base skill cannot be paid',()=>{
    const m=setup(2); expect(begin(m,paid.id).ok).toBe(false);
    expect(pending(m)).toBeUndefined();
    expect(mana(m)).toBe(2);
    expect(m.state.abilityRuntime!.manaSpentThisRound?.p1??0).toBe(0);
  });
  it('lets the native Tesla passive observe each real payment exactly once',()=>{
    let m=setup(5); const s=m.state;
    const tesla=loadAuthoringJson(JSON.parse(readFileSync('packages/rules/tests/fixtures/b15-tesla-historical-timing.json','utf8')));
    expect(tesla.report).toEqual([]);
    const teslaId='servant.tesla.skill.sc-tesla-1';
    const runtime=s.abilityRuntime!;
    runtime.pack.cards[teslaId]=tesla.cards[teslaId]!;
    s.cards.push({instanceId:'test-tesla',definitionId:teslaId,ownerPlayerId:'p3',controllerPlayerId:'p3',
      zone:'attack_area',visibility:{scope:'public'}});
    runtime.cardState['test-tesla']={active:true,faceDown:false,playedRound:3};
    const count=(match:Session)=>match.state.abilityRuntime!.events.filter(e=>
      e.type==='same_location_mana_spend_reward' && e.sourceCardId==='test-tesla');
    accept(begin(m,paid.id));
    expect(count(m)).toHaveLength(1);
    accept(choose(m,'p2','ask'));
    expect(count(m)).toHaveLength(1);
    m=restoreMatchSession(m.serializeSession(),cfg);
    accept(choose(m,'p1','pay'));
    expect(count(m)).toHaveLength(2);
    expect(count(m).map(e=>e.delta)).toEqual([2,2]);
  });
  it('does not offer the guard from the deck or in response to a rejected activation',()=>{
    const m=setup(4,true);
    expect(m.dispatchPlayerAction('p3',{type:'activate_ability',cardInstanceId:attacker,abilityId:use.id}).ok).toBe(false);
    expect(pending(m)).toBeUndefined();
    accept(begin(m)); expect(pending(m)).toBeUndefined();
    expect([score(m,'p2'),score(m,'p3')]).toEqual([6,6]);
  });
});

function regularBatch(m:Session,ids:string[]) {
  const s=m.state;
  s.round.activePhase='action';
  for (const c of s.cards) if(c.controllerPlayerId==='p1' && c.zone==='hand') c.zone='deck';
  for (const [instanceId,definitionId] of [[playCard,playDef],[siblingCard,siblingDef]] as const) {
    if (!ids.includes(instanceId)) continue;
    s.cards.push({instanceId,definitionId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',
      visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
  }
  initializeActionTurns(s);
  accept(m.dispatchPlayerAction('p1',{type:'skip_normal_move'}));
  for (const cardInstanceId of ids) accept(m.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId}));
  accept(m.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}));
}

describe('Curse Guard regular face-up skill play',()=>{
  it('pays card costs once, asks once for both events, and does not protect against the sibling skill',()=>{
    let m=setup(5); regularBatch(m,[playCard,siblingCard]);
    expect([score(m,'p2'),score(m,'p3'),mana(m)]).toEqual([8,8,3]);
    expect(pending(m)?.skillUseGuard?.use.sourceCardId).toBe(playCard);
    expect(m.state.abilityRuntime!.pendingCurseGuardPlayQueue).toHaveLength(1);
    m=restoreMatchSession(m.serializeSession(),cfg);
    accept(choose(m,'p2','ask'));
    accept(choose(m,'p1','refuse'));
    expect([score(m,'p2'),score(m,'p3'),mana(m)]).toEqual([7,4,3]);
    expect(pending(m)).toBeUndefined();
    expect(m.state.abilityRuntime!.pendingCurseGuardPlayQueue).toBeUndefined();
    expect(m.state.abilityRuntime!.manaSpentThisRound?.p1).toBe(2);
  });
  it('keeps normal trigger order and lets a declined first response be used for the sibling',()=>{
    const m=setup(5); regularBatch(m,[playCard,siblingCard]);
    accept(choose(m,'p2','pass'));
    expect([score(m,'p2'),score(m,'p3')]).toEqual([5,5]);
    expect(pending(m)?.skillUseGuard?.use.sourceCardId).toBe(siblingCard);
    accept(choose(m,'p2','ask'));
    accept(choose(m,'p1','refuse'));
    expect([score(m,'p2'),score(m,'p3')]).toEqual([5,4]);
    expect(pending(m)).toBeUndefined();
  });
});

const effectRows=(m:Session,playerId:string)=>getTotalPowerBreakdowns(m.state,{playerId,totalPower:0})
  .filter(row=>row.label===attacker+'.total_power').map(e=>e.value);
describe('Curse Guard lasting protection uses the actual battle power reader',()=>{
  it('leaves a round-long penalty installed for third parties while excluding the Ring player',()=>{
    const m=setup(); accept(begin(m,lasting.id)); accept(choose(m,'p2','ask')); accept(choose(m,'p1','refuse'));
    expect(effectRows(m,'p2')).toEqual([]);
    expect(effectRows(m,'p3')).toEqual([-4]);
    const shown=projectCurrentPlayerPowerBreakdowns(m.state,['p2','p3']);
    expect(shown.p2?.modifiers.some(e=>e.label===attacker+'.total_power')).toBe(false);
    expect(shown.p3?.modifiers.find(e=>e.label===attacker+'.total_power')?.value).toBe(-4);
    const results=resolveBattlefield(m.state,{battlefieldId:'shinto',participants:[
      {playerId:'p1',totalPower:5},{playerId:'p2',totalPower:8},{playerId:'p3',totalPower:8},
    ]}).nextState.battleResults;
    const resolved=results[results.length-1];
    expect(resolved?.participantBreakdowns?.find(p=>p.playerId==='p2')?.modifiers.some(e=>e.label===attacker+'.total_power')).toBe(false);
    expect(resolved?.participantBreakdowns?.find(p=>p.playerId==='p3')?.modifiers.find(e=>e.label===attacker+'.total_power')?.value).toBe(-4);

    advanceAbilityPhase(m.state,'battle',4);
    expect(effectRows(m,'p3')).toEqual([]);
  });
  it('retains refusal across restore and the next round, but does not block another use of the same card',()=>{
    let m=setup(); accept(begin(m,delayed.id)); accept(choose(m,'p2','ask')); accept(choose(m,'p1','refuse'));
    accept(begin(m,laterUse.id));
    expect(pending(m)).toBeUndefined();
    expect(effectRows(m,'p2')).toEqual([]);
    expect(effectRows(m,'p3')).toEqual([]);
    m=restoreMatchSession(m.serializeSession(),cfg);
    advanceAbilityPhase(m.state,'battle',4);
    expect(effectRows(m,'p2')).toEqual([-1]);
    expect(effectRows(m,'p3')).toEqual([-3,-1]);
    advanceAbilityPhase(m.state,'battle',5);
    expect(effectRows(m,'p2')).toEqual([]);
    expect(effectRows(m,'p3')).toEqual([]);
  });
  it('rejects an authenticated restore with protection attached to another ability',()=>{
    const m=setup(); accept(begin(m,lasting.id)); accept(choose(m,'p2','ask')); accept(choose(m,'p1','refuse'));
    const persisted=m.state.abilityRuntime!.ongoingEffects.find(row=>row.skillUseProtection);
    expect(persisted).toBeDefined();
    persisted!.skillUseProtection!.use.abilityId=laterUse.id;
    expect(()=>restoreMatchSession(m.serializeSession(),cfg)).toThrow('Invalid MatchSession state container');
  });
  it('keeps the ongoing skill effect for both opponents after payment',()=>{
    const m=setup(); accept(begin(m,lasting.id)); accept(choose(m,'p2','ask')); accept(choose(m,'p1','pay'));
    expect(effectRows(m,'p2')).toEqual([-4]);
    expect(effectRows(m,'p3')).toEqual([-4]);
  });
});

function startEffectPlay(m:Session) {
  m.state.round.activePhase='action';
  const card={instanceId:playCard,definitionId:playDef,ownerPlayerId:'p1',controllerPlayerId:'p1',
    zone:'hand' as const,visibility:{scope:'owner_only' as const,ownerPlayerId:'p1'}};
  m.state.cards.push(card);
  initializeActionTurns(m.state);
  accept(m.dispatchPlayerAction('p1',{type:'skip_normal_move'}));
  accept(begin(m,parent.id));
  expect(pending(m)?.candidates).toContain(playCard);
  accept(choose(m,'p1',playCard));
}
describe('Curse Guard inside a native selected-card effect play',()=>{
  it('pauses the parent after play costs, then restores the child and parent once after refusal',()=>{
    let m=setup(6);
    startEffectPlay(m);
    expect([score(m,'p1'),score(m,'p2'),score(m,'p3'),mana(m)]).toEqual([9,8,8,3]);
    expect(m.state.abilityRuntime!.pendingCurseGuardParent?.context.abilityId).toBe(parent.id);
    expect(pending(m)?.skillUseGuard?.use.sourceCardId).toBe(playCard);
    m=restoreMatchSession(m.serializeSession(),cfg);
    accept(choose(m,'p2','ask'));
    const id=pending(m)!.id;
    m=restoreMatchSession(m.serializeSession(),cfg);
    accept(choose(m,'p1','refuse'));
    expect([score(m,'p1'),score(m,'p2'),score(m,'p3'),mana(m)]).toEqual([13,8,5,3]);
    expect(m.state.abilityRuntime!.pendingCurseGuardParent).toBeUndefined();
    expect(choose(m,'p1','refuse',id).ok).toBe(false);
    expect(score(m,'p1')).toBe(13);
  });
  it('pays the child Guard only and runs the sibling parent effects in their original order',()=>{
    const m=setup(6);
    startEffectPlay(m); accept(choose(m,'p2','ask')); accept(choose(m,'p1','pay'));
    expect([score(m,'p1'),score(m,'p2'),score(m,'p3'),mana(m)]).toEqual([13,5,5,1]);
    expect(m.state.abilityRuntime!.manaSpentThisRound?.p1).toBe(5);
    expect(m.state.abilityRuntime!.playCounters.attacksDeclaredByPlayer.p1??0).toBe(0);
  });
});

function commitWithDarkChoice(m:Session,darkSource:string,permission=true){
  const s=m.state;
  s.round.activePhase='action';
  for (const c of s.cards) if(c.controllerPlayerId==='p1' && c.zone==='hand') c.zone='deck';
  const cards=[{instanceId:siblingCard,definitionId:siblingDef,zone:'hand' as const},
    {instanceId:darkSource,definitionId:darkSource===playCard?playDef:basicDef,zone:'hand' as const}];
  if (permission) s.cards.push({instanceId:'test-dark-permission',definitionId:darkPermissionDef,ownerPlayerId:'p1',
    controllerPlayerId:'p1',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
  s.cards.push(...cards.map(c=>({...c,ownerPlayerId:'p1',controllerPlayerId:'p1',
    visibility:{scope:'owner_only' as const,ownerPlayerId:'p1'}})));
  initializeActionTurns(s);
  accept(m.dispatchPlayerAction('p1',{type:'skip_normal_move'}));
  accept(m.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:siblingCard}));
  return m.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:darkSource,faceDown:true});
}
describe('Curse Guard on a legal opaque face-down skill use',()=>{
  it('asks in private with no card or slot references and does not run ordinary face-up triggers',()=>{
    let m=setup(5);
    accept(commitWithDarkChoice(m,playCard));
    accept(m.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}));
    // Decline on the other, visible skill. The opaque dark use is then offered.
    accept(choose(m,'p2','pass'));
    expect([score(m,'p2'),score(m,'p3'),mana(m)]).toEqual([7,7,5]);
    expect(pending(m)?.context.curseGuardPlay?.dark).toBe(true);
    for(const viewer of ['p2','p3','observer']){
      const state=m.projectToClientState(viewer);
      expect(JSON.stringify(state.interactionWindows)).not.toContain(playCard);
      expect(JSON.stringify(state.interactionWindows)).not.toContain(playDef);
      expect(m.getPlayerView(viewer).pendingDecision?.sourceCardInstanceId).toBeUndefined();
    }
    expect(m.getPlayerView('p3').pendingDecision).toBeUndefined();
    m=restoreMatchSession(m.serializeSession(),cfg);
    accept(choose(m,'p2','ask'));
    expect(m.state.abilityRuntime!.cardExposureLedger?.find(e=>e.instanceId===ring)).toMatchObject({
      scope:'private_viewers',viewerIds:['p2','p1'],
    });
    expect(m.getPlayerView('p3').cards.some(c=>c.instanceId===ring && c.definitionId===BRADAMANTE_RING_CARD)).toBe(false);
    const playerView=m.getPlayerView('p1');
    expect(playerView.pendingDecision?.sourceCardInstanceId).toBeUndefined();
    expect(playerView.pendingDecision?.abilityId).toBeUndefined();
    expect(m.projectToClientState('p1').interactionWindows.find(w=>w.id===pending(m)!.id)?.sourceCardInstanceId).toBeUndefined();
    accept(choose(m,'p1','pay'));
    expect([score(m,'p2'),score(m,'p3'),mana(m)]).toEqual([7,7,3]);
    expect(m.state.abilityRuntime!.cardState[playCard]).toMatchObject({faceDown:true,active:false,paidManaOnPlay:0});
    expect(m.state.abilityRuntime!.cardExposureLedger?.some(c=>c.instanceId===playCard)).not.toBe(true);
  });
  it('does not offer a dark basic, or let Guard legalize a skill with no permission to be played dark',()=>{
    const m=setup();
    accept(commitWithDarkChoice(m,hiddenBasic));
    accept(m.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}));
    accept(choose(m,'p2','pass'));
    expect(pending(m)).toBeUndefined();
    const notLegal=setup();
    expect(commitWithDarkChoice(notLegal,playCard,false).ok).toBe(false);
    expect(pending(notLegal)).toBeUndefined();
  });
});

const defender='fixture-guard-defender-attack', bystander='fixture-guard-bystander-attack';
function placeCloseTargets(m:Session){
  for(const [instanceId,id] of [[defender,'p2'],[bystander,'p3']]){
    m.state.cards.push({instanceId,definitionId:basicDef,ownerPlayerId:id,controllerPlayerId:id,
      zone:'attack_area',visibility:{scope:'public'}});
    m.state.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:3};
  }
}
const askAndRefuse=(m:Session,abilityId:string)=>{
  accept(begin(m,abilityId)); accept(choose(m,'p2','ask')); accept(choose(m,'p1','refuse'));
};
describe('Curse Guard recipient protection on live board, hand and VP effects',()=>{
  it('leaves the protector in place, moves nonprotected opponents, and does not fall back to the skill user',()=>{
    // Pin the legal movement scene so new roster entries cannot change the selected opponents.
    const m=setup(4,false,referenceSevenServants);
    askAndRefuse(m,moveOpponents.id);
    accept(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending(m)!.id,selectedIds:['p2','p3']}));
    expect(m.state.players.find(p=>p.id==='p2')?.locationId).toBe('shinto');
    expect(m.state.players.find(p=>p.id==='p3')?.locationId).toBe('miyama_town');
    expect(m.state.players.find(p=>p.id==='p1')?.locationId).toBe('shinto');
  });
  it('still honors the real Homeland Bound movement restriction for an unprotected opponent',()=>{
    const roster=referenceSevenServants.map(id=>id==='servant.tomoe'?'servant.barghest':id);
    const m=setup(4,false,roster);
    expect(m.pairings.find(p=>p.playerId==='p3')?.servant.id).toBe('servant.barghest');
    askAndRefuse(m,moveOpponents.id);
    const result=m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending(m)!.id,selectedIds:['p2','p3']});
    expect(result.ok).toBe(false);
    expect(result.rejection?.code).toBe('movement_locked');
    for (const id of ['p1','p2','p3']) expect(m.state.players.find(p=>p.id===id)?.locationId).toBe('shinto');
  });
  it.each([[defender,true],[bystander,false]])('revalidates the chosen attack after restore and only protects the Ring player (%s)',(target,active)=>{
    let m=setup(); placeCloseTargets(m); askAndRefuse(m,closeOpponents.id);
    expect(pending(m)?.candidates).toEqual(expect.arrayContaining([defender,bystander]));
    m=restoreMatchSession(m.serializeSession(),cfg);
    accept(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending(m)!.id,selectedIds:[target]}));
    expect(m.state.abilityRuntime!.cardState[target]?.active).toBe(active);
    expect(m.state.abilityRuntime!.cardState[target===defender?bystander:defender]?.active).toBe(true);
  });
  it('draws for the other opponents without drawing for the protected recipient in the native continuation',()=>{
    const m=setup();
    for(const id of ['p2','p3']) m.state.cards.unshift({instanceId:'draw-proof-'+id,definitionId:basicDef,
      ownerPlayerId:id,controllerPlayerId:id,zone:'deck',visibility:{scope:'owner_only',ownerPlayerId:id}});
    askAndRefuse(m,drawOpponents.id);
    expect(m.state.cards.find(c=>c.instanceId==='draw-proof-p2')?.zone).toBe('deck');
    expect(m.state.cards.find(c=>c.instanceId==='draw-proof-p3')?.zone).toBe('hand');
  });
  it('steals only VP actually lost by the unprotected selected opponent',()=>{
    const m=setup(); askAndRefuse(m,takeVp.id);
    expect(pending(m)?.candidates).toEqual(expect.arrayContaining(['p2','p3']));
    accept(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending(m)!.id,selectedIds:['p2','p3']}));
    expect([score(m,'p1'),score(m,'p2'),score(m,'p3')]).toEqual([10,8,6]);
  });
});

describe('Curse Guard on typed removal, random discard, and effect defeat',()=>{
  it('removes only the other chosen physical attack, including after save while the source is choosing',()=>{
    let m=setup(); placeCloseTargets(m);
    askAndRefuse(m,removeAttacks.id);
    expect(pending(m)?.candidates).toEqual(expect.arrayContaining([defender,bystander]));
    m=restoreMatchSession(m.serializeSession(),cfg);
    accept(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending(m)!.id,selectedIds:[defender,bystander]}));
    expect(m.state.cards.find(c=>c.instanceId===defender)?.zone).toBe('attack_area');
    expect(m.state.abilityRuntime!.cardState[defender]?.active).toBe(true);
    expect(m.state.cards.find(c=>c.instanceId===bystander)?.zone).toBe('removed_from_game');
  });
  it('does not reveal or discard any private hand card of the protected opponent',()=>{
    const m=setup();
    for(const c of m.state.cards) if(['p2','p3'].includes(c.ownerPlayerId) && c.zone==='hand' && c.instanceId!==ring)c.zone='deck';
    for(const id of ['p2','p3']) m.state.cards.push({instanceId:'discard-proof-'+id,definitionId:basicDef,
      ownerPlayerId:id,controllerPlayerId:id,zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:id}});
    askAndRefuse(m,discardOpponents.id);
    expect(m.state.cards.find(c=>c.instanceId==='discard-proof-p2')).toMatchObject({zone:'hand',visibility:{scope:'owner_only'}});
    expect(m.state.cards.find(c=>c.instanceId==='discard-proof-p3')).toMatchObject({zone:'discard',visibility:{scope:'public'}});
    expect(m.getPlayerView('p1').cards.find(c=>c.instanceId==='discard-proof-p2')?.definitionId).toBeUndefined();
  });
  it('records defeat only for the unprotected participants and does not undo the source’s own defeat',()=>{
    const defeated=(m:Session)=>m.state.abilityRuntime!.effectDefeats?.filter(e=>e.battlefieldId==='shinto').flatMap(e=>e.targetPlayerIds);
    let m=setup();
    const jeanne='servant.jeanne.skill.sc-jeanne-3';
    const lotus='sc-jeanne-3.red-lotus';
    expect(m.state.abilityRuntime!.pack.cards[jeanne]?.abilities.some(a=>a.id===lotus)).toBe(true);
    m.state.cards.find(c=>c.instanceId===attacker)!.definitionId=jeanne;
    m.state.players.find(p=>p.id==='p1')!.servantCardId='servant.jeanne';
    askAndRefuse(m,lotus);
    expect(defeated(m)).toEqual(expect.arrayContaining(['p1','p3']));
    expect(defeated(m)).not.toContain('p2');
    m=restoreMatchSession(m.serializeSession(),cfg);
    expect(defeated(m)).toEqual(expect.arrayContaining(['p1','p3']));
    expect(defeated(m)).not.toContain('p2');
  });
});

describe('Curse Guard and the official Sitonai suppression consumer',()=>{
  it.each(['pay','refuse'] as const)('keeps only the current freeze source across signed restore after %s',choice=>{
    let m=setup();
    const s=m.state, defId='servant.sitonai.skill.sc-sitonai-2', source='released-sitonai-s2',
      abilityId='sc-sitonai-2.freeze-draw';
    const printed=loadAuthoringJson(JSON.parse(readFileSync('data/authoring/servants/servant.sitonai.playtest.json','utf8')));
    expect(printed.report).toEqual([]);
    const r=s.abilityRuntime!;
    r.pack={...r.pack,cards:{...r.pack.cards,[defId]:printed.cards[defId]!}};
    s.round.activePhase='action';
    initializeActionTurns(s);
    s.cards.push({instanceId:source,definitionId:defId,ownerPlayerId:'p1',controllerPlayerId:'p1',
      zone:'attack_area',visibility:{scope:'public'}});
    r.cardState[source]={active:true,faceDown:false,playedRound:s.round.roundNumber};
    accept(m.dispatchPlayerAction('p1',{type:'skip_normal_move'}));
    accept(m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source,abilityId}));
    expect(pending(m)?.controllerId).toBe('p2');
    expect(timedResourceSuppressed(m.state,'normal_card_draw','p3')).toBe(false);
    accept(choose(m,'p2','ask'));
    m=restoreMatchSession(m.serializeSession(),cfg);
    accept(choose(m,'p1',choice));
    expect(['p1','p2','p3'].map(id=>timedResourceSuppressed(m.state,'normal_card_draw',id))).toEqual([true,choice==='pay',true]);
    expect(mana(m)).toBe(choice==='pay'?2:4);
    m=restoreMatchSession(m.serializeSession(),cfg);
    const copy=structuredClone(m.state) as typeof m.state & {modeState:{timedGlobalResourceSuppression:{normal_card_draw:{
      skillUseProtection?:{use:{abilityId:string}}
    }}}};
    if(choice==='refuse') {
      copy.modeState.timedGlobalResourceSuppression.normal_card_draw.skillUseProtection!.use.abilityId='wrong-origin';
      expect(isTimedGlobalResourceSuppressionValidForRestore(copy)).toBe(false);
    }
    advanceAbilityPhase(m.state,'round_start',4);
    expect(timedResourceSuppressed(m.state,'normal_card_draw','p2')).toBe(choice==='pay');
    expect(timedResourceSuppressed(m.state,'normal_card_draw','p3')).toBe(true);
    advanceAbilityPhase(m.state,'round_start',5);
    expect(timedResourceSuppressed(m.state,'normal_card_draw','p3')).toBe(false);
  });
});
