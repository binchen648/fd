import { faceDownAttackActivationForbidden } from "../src/ability/interpreter";
import { PROPER_HUMAN_HISTORY, revealProperHumanHistoryOrdinaryEvent } from '../src/ability/event-proper-human-history';
import {createMatchSession as create,restoreMatchSession as restore} from '../src/match-session';
import contentLibrary from '../../../data/generated/fd-playtest-v1.content-library.json';
import { RUNTIME_TIMEOUT_MS } from '../../../scripts/testing/test-policy';
import {expect,it} from 'vitest';
import { GUERRILLA_TACTICS, GUERRILLA_STEAL, MERGED_VORTEX, VORTEX_ENTRY_POWER, INTIMIDATION } from '../src/ability/event-movement-effects';
import { roundTotalPowerAdjustment } from '../src/ability/outer-god-life';
import { movePlayer } from '../src/core/movement';
import { WITCH_EVENT_UPGRADE } from '../src/ability/witch-paid-event-power';
import { advanceAbilityPhase, announceEventPlacementReveal, getLegalActions, classifyCardPlay, cardManaCost, projectAbilityState } from '../src/ability/interpreter';
import { listEventRuleCandidates,moveEventRuleCandidate,moveEventRuleCandidates, TURNING_FORTUNE_EVENT, TURNING_FORTUNE_ACTION, fortuneAttributeMask, neutralEventPowerAdds } from '../src/ability/event-rule';
import { WITCH_RANK_EVENT,WITCH_RANK_POWER } from '../src/ability/event-witch-rank';
import { coreEventRetainedAt } from '../src/ability/event-core-retention';
import { SUPERIOR_FIREPOWER, SUPERIOR_COPY } from '../src/ability/superior-firepower';
import { rulerSealMovementLocked } from '../src/core/rule-overrides';
import { ANGEL_HEART, ANGEL_GRANT, IDLE_REST, CORE_INTRUSION, CORE_POWER, CORE_RETAIN, LAST_LAUGH, LAST_REWARD, LAST_SHUFFLE, LAST_DISCARD, POOL_BAR, SUMMER_ENMATEI, ORIGINAL_SERVANT_FACE_POWER, BLUE_MAGIC, BLUE_MAGIC_POWER, BLUE_MAGIC_REWARD, activeBottomVpRank, OCEAN_POWER_MARKER, SLEEP_EVENT_AWARD, SLEEP_NOT_LAUGH, VAST_OCEAN } from '../src/ability/event-reward-routing';
import { applyBattleScoring } from '../src/core/scoring-resolver';
import { projectCurrentPlayerPowerBreakdowns, resolveBattlefield } from '../src/core/combat-resolver';
import type { MatchSession } from '../src/match-session';

const id='event.midsummer.light_to_sea';
const auth={persistenceSecret:'event-decks-native-score-proof',persistenceScope:'light-to-sea-only'};

function fixture(withEvent:boolean, firstServant='servant.artoriac') {
 const session=create({...auth,persistenceScope:withEvent?auth.persistenceScope:auth.persistenceScope+'-control',seed:73,
   startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
   startingServantIds:[firstServant,'servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=session.state;
 // Bounded battle setup: retain real characters and readers; no player-owned event skill.
 for(let i=0;i<12;i++){
  const rt=s.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];
  if(!d&&!w)break;
  const result=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
   session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 }
 s.eventPlacements=[];
 s.currentSituationModifiers=[];
 Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
 for(const p of s.players){p.locationId=p.id==='p1'?'shinto':'magic_workshop';p.vp=0;}
 if(withEvent){
  const rt=s.abilityRuntime!;
  s.eventDeck.unshift(id);
  const candidate=listEventRuleCandidates(s,rt.pack,['event_deck']).find(row=>row.eventCardId===id)!;
  expect(candidate).toBeDefined();
  moveEventRuleCandidates(s,rt.pack,[candidate.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
  expect(s.eventPlacements).toMatchObject([{eventCardId:id,locationId:'shinto',victoryPoints:5,visibility:{scope:'public'}}]);
  expect(s.eventPlacements[0]?.ruleControllerPlayerId).toBeUndefined();
  expect(s.cards.some(c=>c.definitionId===id)).toBe(false);
 }
 advanceAbilityPhase(s,'battle');
 s.round.prioritySeat=1;
 return session;
}
function finish(session:MatchSession){
 for(let i=0;i<16&&session.state.round.activePhase==='battle';i++){
  const d=session.state.abilityRuntime!.pendingDecision,w=session.state.abilityRuntime!.responseWindows[0];
  const result=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
   w?session.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}):
   session.passPriority(session.projectToClientState('p1').priorityPlayerId);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 }
 expect(session.state.round.activePhase).toBe('round_end');
}
it('does not open a copy interaction and scores five exactly once through the real neutral battle after signed restore',()=>{
 const game=fixture(true), control=fixture(false);
 const frozen=game.serializeSession();
 expect(frozen.deferredRuntimeStateSeal?.mac).toEqual(expect.any(String));
 const loaded=restore(frozen,auth);
 expect(loaded.state.eventPlacements).toEqual(game.state.eventPlacements);
 expect(loaded.state.abilityRuntime?.pendingDecision).toBeUndefined();
 expect(loaded.state.abilityRuntime?.responseWindows).toEqual([]);
 finish(loaded);finish(control);
 const vp=(s:MatchSession)=>s.state.players.find(p=>p.id==='p1')!.vp;
 const result=loaded.projectToClientState('p1').logs.find(row=>row.type==='battle_resolved'&&row.message==='shinto');
 expect(result?.payload).toMatchObject({winnerPlayerIds:['p1'],vpReward:5});
 // Without an event the location's normal fallback is 1 VP, not zero.
 expect(vp(loaded)-vp(control)).toBe(4);
 for(const rival of loaded.state.players.slice(1)){
  expect(rival.vp).toBe(control.state.players.find(p=>p.id===rival.id)?.vp);
 }
 const readback=restore(loaded.serializeSession(),auth);
 expect(vp(readback)).toBe(vp(loaded));
 expect(readback.state.eventDiscardPile?.filter(c=>c.eventCardId===id)).toHaveLength(1);
}, RUNTIME_TIMEOUT_MS);

it('offers Turning Fortune only to the local priority player and settles draw before random discard',()=>{
 const game=fixture(false), s=game.state, rt=s.abilityRuntime!;
 advanceAbilityPhase(s,'action');
 const actor=s.players.find(p=>p.id==='p1')!, away=s.players.find(p=>p.id==='p2')!;
 actor.locationId='shinto'; away.locationId='miyama_town';
 s.round.prioritySeat=actor.seat;
 const p1Cards=s.cards.filter(c=>c.ownerPlayerId===actor.id&&c.controllerPlayerId===actor.id);
 const ordinaryTags=(definitionId:string)=>{
  const face=rt.pack.cards[definitionId]?.cardFace;
  return [...(Array.isArray(face?.tags)?face.tags:[]),...(Array.isArray(face?.attributes)?face.attributes:[])].map(String);
 };
 const sample=p1Cards.find(c=>c.zone==='deck'&&fortuneAttributeMask(ordinaryTags(c.definitionId))!==0)!;
 expect(sample).toBeDefined();
 for(const c of p1Cards) if(c.zone==='hand'||(c.zone==='deck'&&c!==sample)) c.zone='discard';
 s.eventDeck.unshift(TURNING_FORTUNE_EVENT);
 const entry=listEventRuleCandidates(s,rt.pack,['event_deck']).find(c=>c.eventCardId===TURNING_FORTUNE_EVENT)!;
 moveEventRuleCandidates(s,rt.pack,[entry.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 const placement=s.eventPlacements.find(p=>p.eventCardId===TURNING_FORTUNE_EVENT)!;
 const action={type:'activate_ability' as const,cardInstanceId:placement.ruleInstanceId!,abilityId:TURNING_FORTUNE_ACTION};
 const offer=(player:string)=>getLegalActions(s,player).some(a=>a.type==='activate_ability'&&a.abilityId===action.abilityId);
 expect(offer(actor.id)).toBe(true);
 s.round.prioritySeat=away.seat;
 expect(offer(away.id)).toBe(false);
 expect(game.dispatchPlayerAction(away.id,action).ok).toBe(false);
 s.round.prioritySeat=actor.seat;
 placement.visibility={scope:'hidden_until_trigger'};
 expect(offer(actor.id)).toBe(false);
 placement.visibility={scope:'public'};
 expect(game.dispatchPlayerAction(actor.id,{...action,variables:{X:99}}).ok).toBe(false);
 expect(game.dispatchPlayerAction(actor.id,action).rejection).toBeUndefined();
 expect(s.cards.find(c=>c.instanceId===sample.instanceId)?.zone).toBe('discard');
 expect(s.cards.filter(c=>c.controllerPlayerId===actor.id&&c.zone==='hand')).toHaveLength(0);
 expect(offer(actor.id)).toBe(false);
 expect(game.dispatchPlayerAction(actor.id,action).ok).toBe(false);
 const restored=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'}).state;
 const savedPlacement=restored.eventPlacements.find(p=>p.eventCardId===TURNING_FORTUNE_EVENT)!;
 const rows=neutralEventPowerAdds(restored,savedPlacement,actor.id,
  [{instanceId:'matching',tags:[...ordinaryTags(sample.definitionId),...ordinaryTags(sample.definitionId)]},
   {instanceId:'special-only',tags:['特殊']}],true,()=>0);
 expect(rows.map(row=>[row.instanceId,row.amount])).toEqual([['matching',2]]);
 expect(neutralEventPowerAdds(restored,savedPlacement,away.id,
  [{instanceId:'rival-matching',tags:ordinaryTags(sample.definitionId)}],true,()=>0)).toEqual([]);
 const matching=restored.cards.find(c=>c.instanceId===sample.instanceId)!;
 matching.zone='attack_area';matching.visibility={scope:'public'};
 restored.abilityRuntime!.cardState[matching.instanceId]={active:true,faceDown:false,playedRound:restored.round.roundNumber};
 const current=projectCurrentPlayerPowerBreakdowns(restored,[actor.id])[actor.id]!;
 expect(current.modifiers.filter(row=>row.label===TURNING_FORTUNE_ACTION).map(row=>row.value)).toEqual([2]);
 const battle=structuredClone(restored);
 advanceAbilityPhase(battle,'battle');
 const result=resolveBattlefield(battle,{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
 expect(result?.participantBreakdowns.find(p=>p.playerId===actor.id)?.effectivePower).toBe(current.effectivePower);
 savedPlacement.visibility={scope:'hidden_until_trigger'};
 expect(neutralEventPowerAdds(restored,savedPlacement,actor.id,
  [{instanceId:'matching',tags:ordinaryTags(sample.definitionId)}],true,()=>0)).toEqual([]);
}, RUNTIME_TIMEOUT_MS);

it('resumes Turning Fortune after a signed Suzuka recycle and preserves independent per-player limits',()=>{
 const game=fixture(false,'servant.suzuka'), s=game.state;
 advanceAbilityPhase(s,'action');
 const actor=s.players.find(p=>p.id==='p1')!, second=s.players.find(p=>p.id==='p2')!;
 actor.locationId='shinto';second.locationId='shinto';s.round.prioritySeat=actor.seat;
 for(const c of s.cards.filter(c=>c.controllerPlayerId===actor.id && ['hand','deck'].includes(c.zone))) c.zone='discard';
 s.eventDeck.unshift(TURNING_FORTUNE_EVENT);
 const entry=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_deck']).find(c=>c.eventCardId===TURNING_FORTUNE_EVENT)!;
 moveEventRuleCandidates(s,s.abilityRuntime!.pack,[entry.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 const action=getLegalActions(s,actor.id).find(a=>a.type==='activate_ability' && a.abilityId===TURNING_FORTUNE_ACTION)!;
 expect(action).toMatchObject({eventSource:{locationId:'shinto',name:'时来运转'}});
 expect(game.dispatchPlayerAction(actor.id,action).rejection).toBeUndefined();
 expect(game.projectToClientState('spectator:journal').logs.flatMap(log=>
   Array.isArray(log.payload?.tableJournal) ? log.payload.tableJournal : [])).toContainEqual({
   kind:'event_activation',actor:actor.id,eventName:'时来运转',locations:['shinto'],
 });
 expect(s.abilityRuntime!.pendingDecision?.interaction?.kind).toBe('automatic_recycle_keep_v1');
 expect(getLegalActions(s,second.id)).toEqual([]);
 const saved=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
 const d=saved.state.abilityRuntime!.pendingDecision!;
 expect(d.interaction?.kind).toBe('automatic_recycle_keep_v1');
 expect(saved.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:d.id,selectedIds:[]}).rejection).toBeUndefined();
 expect(saved.state.cards.filter(c=>c.controllerPlayerId===actor.id&&c.zone==='hand')).toHaveLength(0);
 expect(getLegalActions(saved.state,actor.id).some(a=>a.type==='activate_ability'&&a.abilityId===TURNING_FORTUNE_ACTION)).toBe(false);
 saved.state.round.prioritySeat=second.seat;
 expect(getLegalActions(saved.state,second.id).some(a=>a.type==='activate_ability'&&a.abilityId===TURNING_FORTUNE_ACTION)).toBe(true);
}, RUNTIME_TIMEOUT_MS);

for(const [slug,abilitySlug,grant] of [
 ['swift_writing','preparation','basic.preparation'],['my_favorite_saint','luck','basic.luck'],
]) it('settles local '+slug+' from a private signed choice and grants a new card',()=>{
 const game=fixture(false),s=game.state,rt=s.abilityRuntime!;
 const cardId='event.midsummer.'+slug,aid=cardId+'.exchange-special-basic-for-'+abilitySlug;
 advanceAbilityPhase(s,'action');
 const p1=s.players.find(p=>p.id==='p1')!,p2=s.players.find(p=>p.id==='p2')!;
 p1.locationId='shinto';p2.locationId='miyama_town';p1.mana=3;
 s.round.prioritySeat=p1.seat;
 // Equip the bounded scenario with one real special basic definition not normally in this starter hand.
 const input={instanceId:'summer-proof-special',definitionId:'basic.surveil',ownerPlayerId:p1.id,
  controllerPlayerId:p1.id,zone:'hand' as const,visibility:{scope:'owner_only' as const,ownerPlayerId:p1.id}};
 expect(rt.pack.cards[input.definitionId]?.cardType).toBe('basic_attack');
 s.cards.push(input);
 const notSpecial=s.cards.find(c=>c.ownerPlayerId===p1.id&&rt.pack.cards[c.definitionId]?.cardType==='basic_attack'&&
  ![...(rt.pack.cards[c.definitionId]!.cardFace.attributes as string[]??[]),...(rt.pack.cards[c.definitionId]!.cardFace.tags as string[]??[])].includes('特殊'))!;
 expect(notSpecial).toBeDefined();
 notSpecial.zone='hand'; notSpecial.visibility={scope:'owner_only',ownerPlayerId:p1.id};
 const before=s.cards.filter(c=>c.definitionId===grant&&c.ownerPlayerId===p1.id).map(c=>c.instanceId);
 s.eventDeck.unshift(cardId);
 const entry=listEventRuleCandidates(s,rt.pack,['event_deck']).find(c=>c.eventCardId===cardId)!;
 const wasOffered=getLegalActions(s,p1.id).some(a=>a.type==='normal_move');
 expect(wasOffered).toBe(true);
 moveEventRuleCandidates(s,rt.pack,[entry.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 expect(getLegalActions(s,p1.id).some(a=>a.type==='normal_move')).toBe(false);
 const action=getLegalActions(s,p1.id).find(a=>a.type==='activate_ability'&&a.abilityId===aid)!;
 expect(action).toBeDefined();
 expect(game.dispatchPlayerAction(p1.id,action).rejection).toBeUndefined();
 expect(game.projectToClientState(p2.id).pendingDecision).toBeUndefined();
 const loaded=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
 const d=loaded.state.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toContain(input.instanceId);
 expect(d.candidates).not.toContain(notSpecial.instanceId);
 expect(loaded.dispatchPlayerAction(p1.id,{type:'choose_target',decisionId:d.id,selectedIds:[notSpecial.instanceId]}).ok).toBe(false);
 expect(loaded.dispatchPlayerAction(p1.id,{type:'choose_target',decisionId:d.id,selectedIds:[]}).ok).toBe(true);
 expect(loaded.dispatchPlayerAction(p1.id,action).ok).toBe(true);
 const real=loaded.state.abilityRuntime!.pendingDecision!;
 expect(loaded.dispatchPlayerAction(p1.id,{type:'choose_target',decisionId:real.id,selectedIds:[input.instanceId]}).rejection).toBeUndefined();
 expect(loaded.state.cards.find(c=>c.instanceId===input.instanceId)?.zone).toBe('removed_from_game');
 const gained=loaded.state.cards.filter(c=>c.definitionId===grant&&c.ownerPlayerId===p1.id&&!before.includes(c.instanceId));
 expect(gained).toMatchObject([{zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:p1.id}}]);
 expect(loaded.state.players.find(p=>p.id===p1.id)!.mana).toBe(3);
 expect(loaded.dispatchPlayerAction(p1.id,action).ok).toBe(false);
 const again=restore(loaded.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
 expect(again.state.cards.find(c=>c.instanceId===gained[0]!.instanceId)?.zone).toBe('hand');
},RUNTIME_TIMEOUT_MS);

for(const [slug,attr] of [['magic_bullet','魔术'],['seam_rip','力量'],['side_kick','迅捷']] as const) {
 it('pays for only one live attack addend: '+slug,()=>{
   const game=fixture(false),s=game.state;
   const p1=s.players.find(p=>p.id==='p1')!, p2=s.players.find(p=>p.id==='p2')!;
   p1.locationId='shinto';p2.locationId='miyama_town';p1.mana=0;
   advanceAbilityPhase(s,'action');s.round.prioritySeat=p1.seat;
   const rt=s.abilityRuntime!;
   const attacks=s.cards.filter(c=>c.controllerPlayerId===p1.id&&c.zone==='deck'&&
      classifyCardPlay(rt.pack.cards[c.definitionId]).playKind==='attack').slice(0,4);
   expect(attacks).toHaveLength(4);
   const [first,second,other,dark]=attacks as [typeof attacks[number],typeof attacks[number],typeof attacks[number],typeof attacks[number]];
   for(const c of attacks){
      c.zone='attack_area';c.visibility=c===dark?{scope:'owner_only',ownerPlayerId:p1.id}:{scope:'public'};
      rt.cardState[c.instanceId]={active:c!==dark,faceDown:c===dark,playedRound:s.round.roundNumber,
        attributeOverrides:c===other?['特殊']:[attr],boardLocationId:'shinto'};
   }
   const id='event.witch_on_the_holy_night.'+slug;
   s.eventDeck.unshift(id);
   const entry=listEventRuleCandidates(s,rt.pack,['event_deck']).find(e=>e.eventCardId===id)!;
   moveEventRuleCandidates(s,rt.pack,[entry.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
   const placement=s.eventPlacements.find(e=>e.eventCardId===id)!;
   const list=(state:typeof s)=>getLegalActions(state,p1.id).filter(a=>a.type==='activate_ability'&&a.abilityId===WITCH_EVENT_UPGRADE);
   const expected=(state:typeof s)=>projectCurrentPlayerPowerBreakdowns(state,[p1.id])[p1.id]!;
   const amounts=(state:typeof s, at=state.eventPlacements.find(e=>e.eventCardId===id)!)=>neutralEventPowerAdds(
      state,at,p1.id,[{instanceId:first.instanceId,tags:[attr]},{instanceId:second.instanceId,tags:[attr]}],true,()=>0).map(x=>x.amount);
   const action={type:'activate_ability' as const,cardInstanceId:placement.ruleInstanceId!,abilityId:WITCH_EVENT_UPGRADE,
      eventSource:{locationId:'shinto',name:'only an identifier is trusted',attackInstanceId:first.instanceId}};
   expect(list(s)).toEqual([]);
   expect(game.dispatchPlayerAction(p1.id,action).ok).toBe(false);
   s.players.find(p=>p.id===p1.id)!.mana=3;
   const rows=list(s);
   expect(rows.map(a=>a.eventSource?.attackInstanceId)).toEqual([first.instanceId,second.instanceId]);
   expect(game.dispatchPlayerAction(p2.id,action).ok).toBe(false);
   expect(game.dispatchPlayerAction(p1.id,{...action,eventSource:{...action.eventSource,attackInstanceId:dark.instanceId}}).ok).toBe(false);
   const before=expected(s).effectivePower;
   expect(amounts(s)).toEqual([1,1]);
   expect(game.dispatchPlayerAction(p1.id,action).rejection).toBeUndefined();
   expect(s.players.find(p=>p.id===p1.id)?.mana).toBe(2);
   expect(amounts(s)).toEqual([3,1]);
   expect(expected(s).effectivePower).toBe(before+2);
   expect(game.dispatchPlayerAction(p1.id,action).ok).toBe(false);
   const restored=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
   expect(amounts(restored.state)).toEqual([3,1]);
   const battle=structuredClone(restored.state); advanceAbilityPhase(battle,'battle');
   const result=resolveBattlefield(battle,{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
   expect(result?.participantBreakdowns.find(p=>p.playerId===p1.id)?.effectivePower).toBe(before+2);
   // If the same attack loses the granted effect, regaining the attribute is not another payment.
   const lost=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
   lost.state.abilityRuntime!.cardState[first.instanceId]!.attributeOverrides=['特殊'];
   expect(lost.dispatchPlayerAction(p1.id,{type:'skip_normal_move'}).ok).toBe(true);
   lost.state.abilityRuntime!.cardState[first.instanceId]!.attributeOverrides=[attr];
   expect(amounts(lost.state)).toEqual([1,1]);
   expect(list(lost.state).map(a=>a.eventSource?.attackInstanceId)).toEqual([second.instanceId]);
   const saved=restored.state,pack=saved.abilityRuntime!.pack;
   const local=listEventRuleCandidates(saved,pack,['event_battlefield']).find(e=>e.eventCardId===id)!;
   const discard=moveEventRuleCandidates(saved,pack,[local.token],'event_discard')[0]!;
   expect(list(saved)).toEqual([]);
   moveEventRuleCandidates(saved,pack,[discard.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
   expect(amounts(saved)).toEqual([1,1]);
   expect(list(saved).map(a=>a.eventSource?.attackInstanceId)).toEqual([second.instanceId]);
 },RUNTIME_TIMEOUT_MS);
}

function awardFixture(eventCardId:string,playersHere:string[]){
 const game=fixture(false),s=game.state, pack=s.abilityRuntime!.pack;
 for(const p of s.players){p.locationId=playersHere.includes(p.id)?'shinto':'magic_workshop';p.vp=10;}
 s.eventDeck.unshift(eventCardId);
 const found=listEventRuleCandidates(s,pack,['event_deck']).find(e=>e.eventCardId===eventCardId)!;
 moveEventRuleCandidates(s,pack,[found.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 return game;
}
it('Sleep rewards only the two earliest actual winners, each at full value, without changing other awards',()=>{
 const game=awardFixture(SLEEP_NOT_LAUGH,['p1','p2','p5','p7']),s=game.state;
 s.round.startingSeat=5;
 s.map=structuredClone(s.map);
 s.map.locations.find(l=>l.id==='shinto')!.vpRewardRules!.competition=8;
 const card=s.eventPlacements[0]!,printed=card.victoryPoints!;
 // Other active event rewards still split normally, including after this one is routed separately.
 const pack=s.abilityRuntime!.pack;
 // Use an unaffected score-only event instead of changing powers.
 s.eventDeck.unshift('event.midsummer.light_to_sea');
 const scoreOnly=listEventRuleCandidates(s,pack,['event_deck']).find(e=>e.eventCardId==='event.midsummer.light_to_sea')!;
 moveEventRuleCandidates(s,pack,[scoreOnly.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 const control=structuredClone(s);
 control.eventPlacements[0]!.eventCardId='event.midsummer.light_to_sea';
 const result=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState;
 const r=result.battleResults.at(-1)!;
 expect(new Set(r.winnerPlayerIds)).toEqual(new Set(['p1','p2','p5','p7']));
 expect(r.vpReward).toBe(2); // only the unrelated 5 VP pool is split among four
 expect(r.vpAdjustments?.filter(x=>x.label===SLEEP_EVENT_AWARD).map(x=>[x.playerId,x.delta])).toEqual([['p5',printed],['p7',printed]]);
 const controlResult=resolveBattlefield(control,{battlefieldId:'shinto'}).nextState.battleResults.at(-1)!;
 expect(r.vpAdjustments?.filter(x=>x.source==='competition_vp')).toHaveLength(4);
 expect(r.vpAdjustments?.filter(x=>x.source==='competition_vp')??[]).toEqual(controlResult.vpAdjustments?.filter(x=>x.source==='competition_vp')??[]);
 Object.assign(s,result);
 const loaded=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
 const scored=applyBattleScoring(loaded.state).nextState;
 for(const recipient of ['p1','p2','p5','p7']){
  const comp=(r.vpAdjustments??[]).find(x=>x.source==='competition_vp'&&x.playerId===recipient)?.delta??0;
  expect(scored.players.find(p=>p.id===recipient)?.vp).toBe(10+2+comp+(['p5','p7'].includes(recipient)?printed:0));
 }
 finish(loaded);
 for (const viewer of ['p1','p5','spectator:journal']) {
   const projected=loaded.projectToClientState(viewer).logs.filter(r=>r.type==='battle_scored');
   const award=projected.find(r=>r.payload?.battlefieldId==='shinto');
   expect(award?.payload?.specialAwards).toEqual(['p5','p7'].map(playerId=>({playerId,
     reasons:[{source:'battle_vp',label:SLEEP_EVENT_AWARD,value:printed}]})));
   expect(projected.filter(r=>r.payload?.battlefieldId!=='shinto').some(r=>r.payload?.specialAwards)).toBe(false);
 }
 const lone=awardFixture(SLEEP_NOT_LAUGH,['p2']).state;
 expect(resolveBattlefield(lone,{battlefieldId:'shinto'}).nextState.battleResults.at(-1)?.vpAdjustments?.filter(row=>row.label===SLEEP_EVENT_AWARD))
   .toMatchObject([{playerId:'p2',delta:printed}]);
},RUNTIME_TIMEOUT_MS);

it('Vast Ocean uses active global competition ranking and also grants the bonus only to a sole winner',()=>{
 const game=awardFixture(VAST_OCEAN,['p1','p3','p4','p5']),s=game.state;
 const points=[0,0,1,2,5,6,9];
 s.players.forEach((p,i)=>p.vp=points[i]!);
 s.players.find(p=>p.id==='p7')!.status='eliminated';
 s.players.find(p=>p.id==='p7')!.vp=-5;
 const ranks=()=>s.players.slice(0,5).map(p=>activeBottomVpRank(s,p.id));
 expect(ranks()).toEqual([1,1,3,4,5]);
 const breakdown=projectCurrentPlayerPowerBreakdowns(s,['p1','p3','p4','p5']);
 const bonus=(id:string)=>breakdown[id]?.modifiers.find(m=>m.label===OCEAN_POWER_MARKER)?.value??0;
 expect(['p1','p3','p4','p5'].map(bonus)).toEqual([4,2,0,0]);
 const ranked=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState;
 const r=ranked.battleResults.at(-1)!;
 const label=VAST_OCEAN+'.sole_winner_bonus';
 expect(r.winnerPlayerIds).toEqual(['p1']);
 expect(r.vpAdjustments?.filter(row=>row.label===label)).toMatchObject([{playerId:'p1',delta:4}]);
 const pointsAfter=applyBattleScoring(ranked).nextState.players.find(p=>p.id==='p1')!.vp;
 expect(pointsAfter).toBe(r.vpReward + (r.vpAdjustments??[]).filter(row=>row.playerId==='p1').reduce((sum,row)=>sum+row.delta,0));
 s.players.find(p=>p.id==='p2')!.locationId='shinto';
 let tied=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState.battleResults.at(-1)!;
 expect(new Set(tied.winnerPlayerIds)).toEqual(new Set(['p1','p2']));
 expect(tied.vpAdjustments?.some(row=>row.label===label)??false).toBe(false);
 s.players.find(p=>p.id==='p2')!.vp=1;
 expect(ranks()).toEqual([1,2,2,4,5]);
 const source=s.eventPlacements[0]!;
 source.visibility={scope:'hidden_until_trigger'};
 tied=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState.battleResults.at(-1)!;
 expect(tied.participantBreakdowns.flatMap(row=>row.modifiers).some(row=>row.label===OCEAN_POWER_MARKER)).toBe(false);
 source.visibility={scope:'public'};
 s.players.find(p=>p.id==='p2')!.locationId='magic_workshop';
 Object.assign(s.players.find(p=>p.id==='p7')!,{status:'active',vp:9});
 finish(game);
 for (const viewer of ['p1','p2','spectator:journal']) {
   const logs=game.projectToClientState(viewer).logs.filter(r=>r.type==='battle_scored');
   expect(logs.find(r=>r.payload?.battlefieldId==='shinto')?.payload?.specialAwards).toEqual([
     {playerId:'p1',reasons:[{source:'battle_vp',label,value:4}]},
   ]);
   expect(logs.filter(r=>r.payload?.battlefieldId!=='shinto').some(r=>r.payload?.specialAwards)).toBe(false);
 }
},RUNTIME_TIMEOUT_MS);

it('Blue Magic measures current costs and offers true winners a private persistent cap reward',()=>{
 const game=awardFixture(BLUE_MAGIC,['p1']),s=game.state,actor='p1';
 const player=s.players.find(p=>p.id===actor)!;player.mana=12;
 const options=s.cards.filter(c=>c.controllerPlayerId===actor&&classifyCardPlay(s.abilityRuntime!.pack.cards[c.definitionId]).playKind==='attack');
 const large=Object.values(s.abilityRuntime!.pack.cards).find(d=>classifyCardPlay(d).playKind==='attack'&&
   d.cardType==='servant_deck_card'&&typeof d.cardFace.cost==='number'&&d.cardFace.cost>=4);
 expect(large).toBeDefined();
 const expensive={instanceId:'blue-proof-cost-at-least-four',definitionId:large!.id,ownerPlayerId:actor,
   controllerPlayerId:actor,zone:'hand',visibility:{scope:'owner_only' as const,ownerPlayerId:actor}};
 s.cards.push(expensive);
 const cheap=options.find(c=>cardManaCost(s,c.instanceId)<4)!;
 expect(expensive).toBeDefined();expect(cheap).toBeDefined();
 const placeAttack=(c:typeof expensive)=>{
   c.zone='attack_area';c.visibility={scope:'public'};
   s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber,boardLocationId:'shinto'};
 };
 placeAttack(expensive);placeAttack(cheap);
 const current=projectCurrentPlayerPowerBreakdowns(s,[actor])[actor]!;
 expect(current.modifiers.filter(row=>row.label===BLUE_MAGIC_POWER).map(row=>row.value)).toEqual([2]);
 // The same physical attack no longer qualifies after an existing instance cost reduction.
 const cost=cardManaCost(s,expensive.instanceId);
 expect(cost).toBeGreaterThanOrEqual(4);
 s.abilityRuntime!.cardState[expensive.instanceId]!.permanentTrainingCostReduction=cost-3;
 expect(cardManaCost(s,expensive.instanceId)).toBe(3);
 expect(projectCurrentPlayerPowerBreakdowns(s,[actor])[actor]?.modifiers.some(row=>row.label===BLUE_MAGIC_POWER)).toBe(false);
 delete s.abilityRuntime!.cardState[expensive.instanceId]!.permanentTrainingCostReduction;

 for(let i=0;i<17;i++){
   const d=s.abilityRuntime!.pendingDecision,w=s.abilityRuntime!.responseWindows[0];
   if(w?.opens===BLUE_MAGIC_REWARD) break;
   const result=d?game.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
    w?game.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}):
    game.passPriority(game.projectToClientState(actor).priorityPlayerId);
   expect(result.rejection).toBeUndefined();
 }
 expect(s.abilityRuntime!.responseWindows[0]?.opens).toBe(BLUE_MAGIC_REWARD);
 expect(getLegalActions(s,'p2').some(a=>a.type==='resolve_response'&&a.abilityId===BLUE_MAGIC_REWARD)).toBe(false);
 const frozen=game.serializeSession(), scope={...auth,persistenceScope:auth.persistenceScope+'-control'};
 const accept=restore(frozen,scope), decline=restore(frozen,scope);
 const action=getLegalActions(accept.state,actor).find(a=>a.type==='resolve_response'&&a.abilityId===BLUE_MAGIC_REWARD)!;
 expect(action).toBeDefined();
 expect(accept.dispatchPlayerAction('p2',action).ok).toBe(false);
 expect(accept.dispatchPlayerAction(actor,action).rejection).toBeUndefined();
 expect(accept.state.abilityRuntime!.manaCaps[actor]).toBe(16);
 expect(accept.state.players.find(p=>p.id===actor)?.mana).toBe(16);
 expect(accept.dispatchPlayerAction(actor,action).ok).toBe(false);
 const post=restore(accept.serializeSession(),scope);
 expect(post.state.abilityRuntime!.manaCaps[actor]).toBe(16);
 if(post.state.round.activePhase==='battle')expect(post.runUntilHumanInputOrRoundEnd()).toBe('round_end');
 post.state.eventPlacements=[];
 advanceAbilityPhase(post.state,'preparation',post.state.round.roundNumber+1);
 expect(post.state.abilityRuntime!.manaCaps[actor]).toBe(16);
 const no=decline.state.abilityRuntime!.responseWindows[0]!;
 expect(decline.dispatchPlayerAction(actor,{type:'decline_this_window',windowId:no.id}).rejection).toBeUndefined();
 expect(decline.state.abilityRuntime!.manaCaps[actor]??12).toBe(12);
 expect(decline.state.players.find(p=>p.id===actor)?.mana).toBe(12);
},RUNTIME_TIMEOUT_MS);

it('preserves a legal Blue Magic reward window across signed save and restore',()=>{
 const game=awardFixture(BLUE_MAGIC,['p1']),s=game.state,actor='p1';
 const player=s.players.find(p=>p.id===actor)!;player.mana=12;
 const options=s.cards.filter(c=>c.controllerPlayerId===actor&&classifyCardPlay(s.abilityRuntime!.pack.cards[c.definitionId]).playKind==='attack');
 const large=Object.values(s.abilityRuntime!.pack.cards).find(d=>classifyCardPlay(d).playKind==='attack'&&
   d.cardType==='servant_deck_card'&&typeof d.cardFace.cost==='number'&&d.cardFace.cost>=4)!;
 expect(large).toBeDefined();
 const expensive={instanceId:'blue-restore-cost-at-least-four',definitionId:large!.id,ownerPlayerId:actor,
   controllerPlayerId:actor,zone:'hand',visibility:{scope:'owner_only' as const,ownerPlayerId:actor}};
 s.cards.push(expensive);
 const cheap=options.find(c=>cardManaCost(s,c.instanceId)<4)!;
 expect(cheap).toBeDefined();
 const placeAttack=(c:typeof expensive)=>{c.zone='attack_area';c.visibility={scope:'public'};
   s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber,boardLocationId:'shinto'};};
 placeAttack(expensive);placeAttack(cheap);
 for(let i=0;i<17&&s.abilityRuntime!.responseWindows[0]?.opens!==BLUE_MAGIC_REWARD;i++){
   const d=s.abilityRuntime!.pendingDecision,w=s.abilityRuntime!.responseWindows[0];
   const result=d?game.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
     w?game.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}):
     game.passPriority(game.projectToClientState(actor).priorityPlayerId);
   expect(result.rejection).toBeUndefined();
 }
 expect(s.abilityRuntime!.responseWindows[0]?.opens).toBe(BLUE_MAGIC_REWARD);
 const scope={...auth,persistenceScope:auth.persistenceScope+'-control'};
 const restored=restore(game.serializeSession(),scope);
 expect(restored.state.abilityRuntime!.responseWindows[0]?.opens).toBe(BLUE_MAGIC_REWARD);
 const action=getLegalActions(restored.state,actor).find(a=>a.type==='resolve_response'&&a.abilityId===BLUE_MAGIC_REWARD);
 expect(action).toBeDefined();
 const result=restored.dispatchPlayerAction(actor,action!);
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(restored.state.abilityRuntime!.manaCaps[actor]).toBe(16);
});

function movementEvent(game:MatchSession,eventId:string,location:'shinto'|'miyama_town',visibility:'public'|'hidden_until_trigger'='public') {
 const s=game.state,pack=s.abilityRuntime!.pack;
 s.eventDeck.unshift(eventId);
 const entry=listEventRuleCandidates(s,pack,['event_deck']).find(e=>e.eventCardId===eventId)!;
 moveEventRuleCandidates(s,pack,[entry.token],'event_battlefield',{locationId:location,visibility});
 return s.eventPlacements.find(e=>e.eventCardId===eventId)!;
}
function cityMoveFixture(){
 const game=fixture(false),s=game.state;advanceAbilityPhase(s,'action');
 const p=s.players.find(p=>p.id==='p1')!;
 p.locationId='miyama_town';p.mana=12;s.round.prioritySeat=p.seat;
 return {game,s,p};
}
it('Guerrilla Tactics applies before a successful real departure and leaves rejected moves and quotes untouched',()=>{
 const {game,s,p}=cityMoveFixture();
 p.vp=4;
 for(const [id,vp] of [['p2',5],['p3',0],['p4',3]] as const){
  const other=s.players.find(x=>x.id===id)!;other.locationId='miyama_town';other.vp=vp;
 }
 const distant=s.players.find(x=>x.id==='p5')!;distant.vp=8;distant.locationId='shinto';
 const eliminated=s.players.find(x=>x.id==='p6')!;eliminated.status='eliminated';eliminated.locationId='miyama_town';eliminated.vp=7;
 const event=movementEvent(game,GUERRILLA_TACTICS,'miyama_town');
 const action={type:'normal_move' as const,locationId:'shinto'};
 const snap=()=>s.players.map(x=>x.vp);
 const before=snap();
 expect(game.dispatchPlayerAction(p.id,action).ok).toBe(false);
 expect(snap()).toEqual(before);
 s.ruleOverrides={...s.ruleOverrides,ignoreEngagementForMovementPlayerIds:[p.id]};
 expect(getLegalActions(s,p.id).some(a=>a.type==='normal_move'&&a.locationId===action.locationId)).toBe(true);
 expect(snap()).toEqual(before);
 expect(game.dispatchPlayerAction(p.id,action).rejection).toBeUndefined();
 expect(s.players.find(x=>x.id===p.id)?.locationId).toBe('shinto');
 expect(snap()).toEqual([6,4,0,2,8,7,0]);
 expect(s.abilityRuntime!.events.filter(x=>x.sourceCardId===event.ruleInstanceId&&x.abilityId===GUERRILLA_STEAL).map(x=>x.delta)).toEqual([-1,1,-1,1]);
 expect(game.dispatchPlayerAction(p.id,action).ok).toBe(false);
 expect(snap()).toEqual([6,4,0,2,8,7,0]);
 const loaded=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
 expect(loaded.state.players.map(x=>x.vp)).toEqual(snap());
},RUNTIME_TIMEOUT_MS);

it('Merged Vortex snapshots only the occupants before actual arrival, forbids departure but not deployment',()=>{
 const {game,s,p}=cityMoveFixture();
 for(const id of ['p2','p3']) s.players.find(x=>x.id===id)!.locationId='shinto';
 const inactive=s.players.find(x=>x.id==='p4')!;inactive.locationId='shinto';inactive.status='eliminated';
 const event=movementEvent(game,MERGED_VORTEX,'shinto');
 const action={type:'normal_move' as const,locationId:'shinto'};
 expect(getLegalActions(s,p.id).some(a=>a.type==='normal_move'&&a.locationId===action.locationId)).toBe(true);
 expect(roundTotalPowerAdjustment(s,p.id)).toBe(0);
 expect(game.dispatchPlayerAction(p.id,action).rejection).toBeUndefined();
 expect(roundTotalPowerAdjustment(s,p.id)).toBe(2);
 expect(s.abilityRuntime!.events.filter(x=>x.sourceCardId===event.ruleInstanceId&&x.abilityId===VORTEX_ENTRY_POWER).map(x=>x.delta)).toEqual([2]);
 const loaded=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
 const saved=loaded.state;
 for(const id of ['p2','p3']) saved.players.find(x=>x.id===id)!.locationId='magic_workshop';
 expect(roundTotalPowerAdjustment(saved,p.id)).toBe(2);
 expect(movePlayer(saved,{playerId:p.id,to:'recon',movementKind:'effect'})).toMatchObject({moved:false,reason:'movement_locked'});
 const live=saved.eventPlacements.find(x=>x.eventCardId===MERGED_VORTEX)!;
 live.visibility={scope:'hidden_until_trigger'};
 const unlocked=movePlayer(saved,{playerId:p.id,to:'recon',movementKind:'effect'});
 expect(unlocked.moved).toBe(true);
 expect(roundTotalPowerAdjustment(unlocked.nextState,p.id)).toBe(2);
 live.visibility={scope:'public'};
 advanceAbilityPhase(saved,'advance',saved.round.roundNumber+1);
 const d=saved.players.find(x=>x.id==='p5')!;delete d.locationId;
 saved.round.prioritySeat=d.seat;
 expect(loaded.dispatchPlayerAction(d.id,{type:'deploy_player',locationId:'shinto'}).rejection).toBeUndefined();
 expect(roundTotalPowerAdjustment(saved,d.id)).toBe(0);
 expect(roundTotalPowerAdjustment(saved,p.id)).toBe(0);
},RUNTIME_TIMEOUT_MS);

it('Intimidation bans special attack use, permits dark placement, and leaves ordinary attacks alone',()=>{
 const {game,s,p}=cityMoveFixture();
 const ordinary=s.cards.find(c=>c.controllerPlayerId===p.id&&c.zone==='hand'&&
   classifyCardPlay(s.abilityRuntime!.pack.cards[c.definitionId]).playKind==='attack')!;
 expect(ordinary).toBeDefined();
 const special={instanceId:'intimidation-special-proof',definitionId:'basic.surveil',ownerPlayerId:p.id,controllerPlayerId:p.id,
    zone:'hand',visibility:{scope:'owner_only' as const,ownerPlayerId:p.id}};
 s.cards.push(special);
 expect(game.dispatchPlayerAction(p.id,{type:'skip_normal_move'}).ok).toBe(true);
 const stage=(id:string)=>getLegalActions(s,p.id).filter(a=>a.type==='stage_attack_card'&&a.cardInstanceId===id);
 expect(stage(special.instanceId).length).toBeGreaterThan(0);
 movementEvent(game,INTIMIDATION,'miyama_town');
 expect(stage(special.instanceId)).toEqual([{type:'stage_attack_card',cardInstanceId:special.instanceId,faceDown:true}]);
 expect(stage(ordinary.instanceId).length).toBeGreaterThan(0);
 expect(game.dispatchPlayerAction(p.id,{type:'stage_attack_card',cardInstanceId:special.instanceId,faceDown:false}).ok).toBe(false);
 expect(game.dispatchPlayerAction(p.id,{type:'stage_attack_card',cardInstanceId:special.instanceId,faceDown:true}).ok).toBe(true);
 const supplement=stage(ordinary.instanceId)[0]!;
 expect(game.dispatchPlayerAction(p.id,supplement).ok).toBe(true);
 expect(game.dispatchPlayerAction(p.id,{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(s.abilityRuntime!.cardState[special.instanceId]).toMatchObject({active:false,faceDown:true});
 expect(faceDownAttackActivationForbidden(s,p.id,special.instanceId)).toBe(true);
},RUNTIME_TIMEOUT_MS);

for(const [id,faceUp] of [[POOL_BAR,false],[SUMMER_ENMATEI,true]] as const){
 it('counts only current original servant skills and caps the summer bonus: '+id,()=>{
   const {game,s,p}=cityMoveFixture();
   const r=s.abilityRuntime!, pack=r.pack;
   const original=s.cards.filter(c=>c.ownerPlayerId===p.id && c.zone==='skill' &&
      pack.characters?.[p.servantCardId!]?.cardIds.includes(c.definitionId)&&pack.cards[c.definitionId]?.cardType==='servant_skill');
   expect(original).toHaveLength(3);
   const borrowedDef=Object.values(pack.cards).find(d=>d.cardType==='servant_skill'&&'ownerId' in d&&
     d.ownerId!==p.servantCardId&&d.ownerId===s.players.find(x=>x.id==='p2')?.servantCardId)!;
   expect(borrowedDef).toBeDefined();
   const setFace=(c:typeof original[number],up:boolean)=>{
     c.visibility=up?{scope:'public'}:{scope:'owner_only',ownerPlayerId:p.id};
     r.cardState[c.instanceId]={active:false,faceDown:!up,playedRound:0};
   };
   for(const c of original)setFace(c,faceUp);
   const copied={...original[0]!,instanceId:'made-skill-copy-100',generatedBy:'borrow-engine'};
   const borrowed={...original[0]!,instanceId:p.id+'-'+borrowedDef.id,definitionId:borrowedDef.id,generatedBy:'master-grant'};
   for(const c of [copied,borrowed]){s.cards.push(c);setFace(c,faceUp);}
   const special={instanceId:'summer-special-proof',definitionId:'basic.surveil',ownerPlayerId:p.id,controllerPlayerId:p.id,
    zone:'hand',visibility:{scope:'owner_only' as const,ownerPlayerId:p.id}};
   s.cards.push(special);
   // A quote should not turn a skill over or invoke the event.
   expect(getLegalActions(s,p.id).some(a=>a.type==='skip_normal_move')).toBe(true);
   const event=movementEvent(game,id,'miyama_town');
   const marker=id+'.'+ORIGINAL_SERVANT_FACE_POWER;
   const bonus=(state:typeof s)=>projectCurrentPlayerPowerBreakdowns(state,[p.id])[p.id]?.modifiers.find(row=>row.label===marker)?.value??0;
   expect(bonus(s)).toBe(6);
   setFace(original[0]!,!faceUp);
   expect(bonus(s)).toBe(4);
   event.visibility={scope:'hidden_until_trigger'};
   expect(bonus(s)).toBe(0);
   event.visibility={scope:'public'};
   const loaded=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
   expect(bonus(loaded.state)).toBe(4);
   const battle=structuredClone(loaded.state);advanceAbilityPhase(battle,'battle');
   expect(resolveBattlefield(battle,{battlefieldId:'miyama_town'}).nextState.battleResults.at(-1)?.participantBreakdowns
    .find(p1=>p1.playerId===p.id)?.modifiers.find(row=>row.label===marker)?.value).toBe(4);
   expect(loaded.dispatchPlayerAction(p.id,{type:'skip_normal_move'}).ok).toBe(true);
   expect(getLegalActions(loaded.state,p.id).filter(a=>a.type==='stage_attack_card'&&a.cardInstanceId===special.instanceId)).toEqual([{type:'stage_attack_card',cardInstanceId:special.instanceId,faceDown:true}]);
   const supplement=getLegalActions(loaded.state,p.id).find(a=>a.type==='stage_attack_card'&&a.cardInstanceId!==special.instanceId)!;
   expect(loaded.dispatchPlayerAction(p.id,{type:'stage_attack_card',cardInstanceId:special.instanceId,faceDown:false}).ok).toBe(false);
   expect(loaded.dispatchPlayerAction(p.id,{type:'stage_attack_card',cardInstanceId:special.instanceId,faceDown:true}).ok).toBe(true);
   expect(loaded.dispatchPlayerAction(p.id,supplement).ok).toBe(true);
   expect(loaded.dispatchPlayerAction(p.id,{type:'confirm_staged_attack'}).ok).toBe(true);
   expect(loaded.state.abilityRuntime!.cardState[special.instanceId]).toMatchObject({active:false,faceDown:true});
   expect(faceDownAttackActivationForbidden(loaded.state,p.id,special.instanceId)).toBe(true);
   // Bounded legitimate replacement provenance: a new servant's native skill counts,
   // but the old servant's still-present records and the separately granted copy do not.
   const current=s.players.find(x=>x.id===p.id)!;
   current.servantCardId=s.players.find(x=>x.id==='p2')!.servantCardId;
   const native={...borrowed,instanceId:'servant-replace-skill-19000',generatedBy:'proof-servant-switch'};
   s.cards.push(native);setFace(native,faceUp);
   r.events.push({type:'servant_replaced',playerId:p.id,sourceCardId:'proof-servant-switch'});
   expect(bonus(s)).toBe(2);
 },RUNTIME_TIMEOUT_MS);
}

it('Intimidation adds the occupied-field fee to movement, rechecking affordability without side effects',()=>{
 const {game,s,p}=cityMoveFixture();
 for(const id of ['p2','p3'])s.players.find(x=>x.id===id)!.locationId='shinto';
 const inactive=s.players.find(x=>x.id==='p4')!;inactive.locationId='shinto';inactive.status='eliminated';
 const event=movementEvent(game,INTIMIDATION,'shinto','hidden_until_trigger');
 const mov={type:'normal_move' as const,locationId:'shinto'};
 const available=()=>getLegalActions(s,p.id).find(a=>a.type==='normal_move'&&a.locationId==='shinto');
 expect(available()).toMatchObject({manaCost:2});
 event.visibility={scope:'public'};
 expect(available()).toMatchObject({manaCost:6});
 const quoted=structuredClone(s);
 quoted.players.find(x=>x.id===p.id)!.mana=4;
 const effect=movePlayer(quoted,{playerId:p.id,to:'shinto',movementKind:'effect'});
 expect(effect).toMatchObject({moved:true,manaSpent:4,eventEntryManaSpent:4});
 expect(effect.nextState.players.find(x=>x.id===p.id)?.mana).toBe(0);
 s.players.find(x=>x.id===p.id)!.mana=5;
 expect(available()).toBeUndefined();
 expect(game.dispatchPlayerAction(p.id,mov).ok).toBe(false);
 expect(s.players.find(x=>x.id===p.id)).toMatchObject({locationId:'miyama_town',mana:5});
 s.players.find(x=>x.id===p.id)!.mana=6;
 expect(game.dispatchPlayerAction(p.id,mov).rejection).toBeUndefined();
 expect(s.players.find(x=>x.id===p.id)).toMatchObject({locationId:'shinto',mana:0});
 const move=s.log.find(row=>row.type==='movement'&&row.payload?.playerId===p.id);
 expect(move?.payload).toMatchObject({manaSpent:6});
 const loaded=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
 expect(loaded.state.players.find(x=>x.id===p.id)).toMatchObject({locationId:'shinto',mana:0});
},RUNTIME_TIMEOUT_MS);

it('Intimidation charges deployment the additional fee, without treating deployment as movement',()=>{
 const {game,s,p}=cityMoveFixture();
 advanceAbilityPhase(s,'advance');
 const actor=s.players.find(x=>x.id===p.id)!;delete actor.locationId;actor.mana=3;s.round.prioritySeat=actor.seat;
 for(const id of ['p2','p3'])s.players.find(x=>x.id===id)!.locationId='shinto';
 movementEvent(game,INTIMIDATION,'shinto');
 movementEvent(game,MERGED_VORTEX,'shinto');
 const deployment=()=>game.legalDeploymentActions(p.id).find(a=>a.type==='deploy_player'&&a.locationId==='shinto');
 expect(deployment()).toBeUndefined();
 expect(game.dispatchPlayerAction(p.id,{type:'deploy_player',locationId:'shinto'}).ok).toBe(false);
 expect(s.players.find(x=>x.id===p.id)?.locationId).toBeUndefined();
 expect(s.players.find(x=>x.id===p.id)?.mana).toBe(3);
 s.players.find(x=>x.id===p.id)!.mana=4;
 expect(deployment()).toMatchObject({entryManaCost:4});
 expect(game.dispatchPlayerAction(p.id,{type:'deploy_player',locationId:'shinto'}).rejection).toBeUndefined();
 expect(s.players.find(x=>x.id===p.id)).toMatchObject({locationId:'shinto',mana:0});
 expect(roundTotalPowerAdjustment(s,p.id)).toBe(0);
},RUNTIME_TIMEOUT_MS);

function awaitBattleOffer(game:MatchSession,actor:string,opens:string){
 const s=game.state;
 for(let i=0;i<22;i++){
   const d=s.abilityRuntime!.pendingDecision,w=s.abilityRuntime!.responseWindows[0];
   if(w?.opens===opens)return w;
   const r=d?game.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
     w?game.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}):
     game.passPriority(game.projectToClientState(actor).priorityPlayerId);
   expect(r.rejection).toBeUndefined();
 }
 throw Error('Missing battle offer: '+opens);
}
it('Core Intrusion retains a chosen real Basic Attack through cleanup, then expires after the next battle',()=>{
 const game=awardFixture(CORE_INTRUSION,['p1']),s=game.state,actor='p1';
 const r=s.abilityRuntime!;
 const card=s.cards.find(c=>c.ownerPlayerId===actor&&r.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 expect(card).toBeDefined();
 card.zone='attack_area';card.visibility={scope:'public'};
 r.cardState[card.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber,playedAtSequence:77,boardLocationId:'shinto'};
 expect(projectCurrentPlayerPowerBreakdowns(s,[actor])[actor]?.modifiers.find(x=>x.label===CORE_POWER)?.value).toBe(2);
 const w=awaitBattleOffer(game,actor,CORE_RETAIN);
 const loaded=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
 expect(loaded.dispatchPlayerAction(actor,{type:'resolve_response',windowId:w.id,cardInstanceId:card.instanceId,abilityId:CORE_RETAIN}).rejection).toBeUndefined();
 expect(loaded.runUntilHumanInputOrRoundEnd()).toBe('round_end');
 const current=()=>loaded.state.cards.find(c=>c.instanceId===card.instanceId)!;
 expect(current().zone).toBe('attack_area');
 expect(coreEventRetainedAt(loaded.state,current())).toBe(1);
 loaded.runUntilHumanInputOrStop();
 const s2=loaded.state;
 expect(s2.round.roundNumber).toBe(2);
 expect(coreEventRetainedAt(s2,current())).toBe(1);
 s2.eventPlacements=[];
 s2.currentSituationModifiers=[];
 const p=s2.players.find(p=>p.id===actor)!;
 p.locationId='shinto';s2.players.find(p=>p.id==='p2')!.locationId='shinto';
 // Rejoin the normal trusted battle workflow at the battle boundary, no synthetic result.
 const rt=s2.abilityRuntime!;
 for(let j=0;j<12&&(s2.abilityRuntime!.pendingDecision||s2.abilityRuntime!.responseWindows.length);j++){
   const now=s2.abilityRuntime!,d=now.pendingDecision,w=now.responseWindows[0];
   const result=d?loaded.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
    loaded.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
   expect(result.ok).toBe(true);
 }
 advanceAbilityPhase(s2,'battle');
 s2.round.prioritySeat=p.seat;
 finish(loaded);
 expect(current().zone).toBe('discard');
 expect(coreEventRetainedAt(s2,current())).toBeUndefined();
},RUNTIME_TIMEOUT_MS);

it('Last Laugh adds only the climax bonus and allows a true winner to shuffle the same placement back',()=>{
 const game=awardFixture(LAST_LAUGH,['p1']),s=game.state,actor='p1';
 Object.assign(s.modeState!,{currentSituationIsClimax:false});
 expect(resolveBattlefield(s,{battlefieldId:'shinto'}).nextState.battleResults.at(-1)?.vpReward).toBe(4);
 Object.assign(s.modeState!,{currentSituationIsClimax:true});
 expect(resolveBattlefield(s,{battlefieldId:'shinto'}).nextState.battleResults.at(-1)?.vpReward).toBe(6);
 const w=awaitBattleOffer(game,actor,LAST_REWARD);
 const scoredVp=s.players.find(p=>p.id===actor)!.vp;
 expect(scoredVp).toBe(16);
 const source=s.eventPlacements.find(x=>x.eventCardId===LAST_LAUGH)!;
 const id=source.ruleInstanceId!;
 const frozen=game.serializeSession(),scope={...auth,persistenceScope:auth.persistenceScope+'-control'};
 const saved=restore(frozen,scope);
 expect(saved.dispatchPlayerAction('p2',{type:'resolve_response',windowId:w.id,cardInstanceId:id,abilityId:LAST_SHUFFLE}).ok).toBe(false);
 const beforeCount=saved.state.eventDeck.filter(e=>e===LAST_LAUGH).length;
 expect(saved.dispatchPlayerAction(actor,{type:'resolve_response',windowId:w.id,cardInstanceId:id,abilityId:LAST_SHUFFLE}).rejection).toBeUndefined();
 expect(saved.state.eventPlacements.some(x=>x.ruleInstanceId===id)).toBe(false);
 expect(saved.state.eventDeck.filter(e=>e===LAST_LAUGH)).toHaveLength(beforeCount+1);
 expect(saved.state.players.find(x=>x.id===actor)?.vp).toBe(scoredVp);
 const discard=restore(frozen,scope);
 expect(discard.dispatchPlayerAction(actor,{type:'resolve_response',windowId:w.id,cardInstanceId:id,abilityId:LAST_DISCARD}).rejection).toBeUndefined();
 expect(discard.state.eventDiscardPile).toContainEqual(expect.objectContaining({ruleInstanceId:id,eventCardId:LAST_LAUGH}));
},RUNTIME_TIMEOUT_MS);

it('Idle Rest legally plays two dark attacks and grants only still-dark actual plays plus one after a real fight',()=>{
 const {game,s,p}=cityMoveFixture(),actor=p.id;
 const other=s.players.find(x=>x.id==='p2')!;other.locationId='miyama_town';other.mana=5;p.mana=5;
 const event=movementEvent(game,IDLE_REST,'miyama_town');
 expect(game.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
 const first=getLegalActions(s,actor).find(a=>a.type==='stage_attack_card'&&a.faceDown===true);
 expect(first).toBeDefined();expect(game.dispatchPlayerAction(actor,first!).ok).toBe(true);
 const second=getLegalActions(s,actor).find(a=>a.type==='stage_attack_card'&&a.faceDown===true);
 expect(second).toBeDefined();expect(game.dispatchPlayerAction(actor,second!).ok).toBe(true);
 expect(game.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).rejection).toBeUndefined();
 expect(s.abilityRuntime!.attackPlayFacts!.filter(x=>x.playerId===actor&&x.faceDown)).toHaveLength(2);
 const sample=s.cards.find(c=>c.controllerPlayerId===actor&&c.zone==='deck'&&classifyCardPlay(s.abilityRuntime!.pack.cards[c.definitionId]).playKind==='attack')!;
 sample.zone='attack_area';sample.visibility={scope:'owner_only',ownerPlayerId:actor};
 s.abilityRuntime!.cardState[sample.instanceId]={active:true,faceDown:true,playedRound:s.round.roundNumber};
 const pre=s.players.find(x=>x.id===actor)!.mana;
 const preOther=s.players.find(x=>x.id==='p2')!.mana;
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=s.players.find(x=>x.id===actor)!.seat;
 finish(game);
 expect(s.players.find(x=>x.id===actor)!.mana).toBe(pre+3);
 expect(s.players.find(x=>x.id==='p2')!.mana).toBe(preOther+1);
 expect(s.abilityRuntime!.events.filter(e=>e.sourceCardId===event.ruleInstanceId&&e.type==='mana_adjusted').every(e=>!e.cardInstanceId)).toBe(true);
},RUNTIME_TIMEOUT_MS);

it('Witch on the Holy Night reveals a hidden event at battle opening (including solo battle) and keeps empty battlefields hidden',()=>{
 const {game,s,p}=cityMoveFixture(),actor=p.id;
 p.locationId='shinto';p.vp=0;p.mana=4;
 const second=s.players.find(x=>x.id==='p2')!;second.locationId='shinto';second.vp=0;second.mana=4;
 const third=s.players.find(x=>x.id==='p3')!;third.locationId='miyama_town';third.vp=2;third.mana=4;
 for(const x of s.players.filter(x=>x.seat>=4))x.vp=9;
 const hidden=movementEvent(game,WITCH_RANK_EVENT,'shinto','hidden_until_trigger');
 movementEvent(game,WITCH_RANK_EVENT,'miyama_town','hidden_until_trigger');
 const id=hidden.ruleInstanceId;
 expect(projectCurrentPlayerPowerBreakdowns(s,[actor])[actor]?.modifiers.some(m=>m.label===WITCH_RANK_POWER)).toBe(false);
 advanceAbilityPhase(s,'battle');
 expect(s.eventPlacements.find(x=>x.ruleInstanceId===id)?.visibility.scope).toBe('public');
 expect(s.eventPlacements.find(x=>x.locationId==='miyama_town')?.visibility.scope).toBe('public');
 expect(s.players.find(p=>p.id===actor)?.mana).toBe(7);
 expect(s.players.find(p=>p.id==='p2')?.mana).toBe(7);
 expect(s.players.find(p=>p.id==='p3')?.mana).toBe(5);
 const mods=projectCurrentPlayerPowerBreakdowns(s,[actor])[actor]!.modifiers;
 expect(mods.find(m=>m.label===WITCH_RANK_POWER)?.value).toBe(3);
 expect(mods.filter(m=>m.label.endsWith('.base_terrain_bonus')).reduce((sum,m)=>sum+m.value,0)).toBe(3);
 const saved=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
 advanceAbilityPhase(saved.state,'battle');
 expect(saved.state.players.find(p=>p.id===actor)?.mana).toBe(7);
},RUNTIME_TIMEOUT_MS);

it('Angel Heart gives only the actual winner authority over one selected actual loser',()=>{
 const game=awardFixture(ANGEL_HEART,['p1','p2']),s=game.state,actor='p1',loser='p2';
 const own=s.cards.find(c=>c.ownerPlayerId===actor&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 own.zone='attack_area';own.visibility={scope:'public'};
 s.abilityRuntime!.cardState[own.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber,playedAtSequence:89,boardLocationId:'shinto'};
 const w=awaitBattleOffer(game,actor,ANGEL_GRANT);
 expect(getLegalActions(s,actor).filter(a=>a.type==='resolve_response').map(a=>a.cardInstanceId)).toEqual([loser]);
 expect(game.dispatchPlayerAction(actor,{type:'decline_this_window',windowId:w.id}).ok).toBe(false);
 expect(game.dispatchPlayerAction(actor,{type:'resolve_response',windowId:w.id,cardInstanceId:'p3',abilityId:ANGEL_GRANT}).ok).toBe(false);
 expect(game.dispatchPlayerAction(actor,{type:'resolve_response',windowId:w.id,cardInstanceId:loser,abilityId:ANGEL_GRANT}).rejection).toBeUndefined();
 if(s.round.activePhase==='battle')expect(game.runUntilHumanInputOrRoundEnd()).toBe('round_end');
 const saved=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
 const b=saved.state.abilityRuntime!.rulerSealBindings.find(x=>x.abilityId===ANGEL_GRANT)!;
 expect(b).toMatchObject({issuerPlayerId:actor,boundPlayerId:loser,spent:false});
 advanceAbilityPhase(saved.state,'action',saved.state.round.roundNumber+1);
 for(const id of [actor,loser])saved.state.players.find(p=>p.id===id)!.locationId='shinto';
 const win=saved.state.players.find(p=>p.id===actor)!, lose=saved.state.players.find(p=>p.id===loser)!;
 saved.state.round.prioritySeat=lose.seat;
 expect(getLegalActions(saved.state,loser).some(a=>a.type==='use_ruler_seal_binding'&&a.bindingId===b.id)).toBe(false);
 saved.state.round.prioritySeat=win.seat;
 expect(saved.dispatchPlayerAction(actor,{type:'use_ruler_seal_binding',bindingId:b.id}).rejection).toBeUndefined();
 const d=saved.state.abilityRuntime!.pendingDecision!;
 expect(saved.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:['lock_movement']}).rejection).toBeUndefined();
 expect(rulerSealMovementLocked(saved.state,loser)).toBe(true);
 expect(rulerSealMovementLocked(saved.state,actor)).toBe(false);
},RUNTIME_TIMEOUT_MS);

it('Superior Firepower creates an activated printed-only copy and dissolves it when the player leaves the effect',()=>{
 const {game,s,p}=cityMoveFixture();
 const rt=s.abilityRuntime!,actor=p.id;
 const real=s.cards.find(c=>c.ownerPlayerId===actor&&rt.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 expect(real).toBeDefined();
 if (!rt.pack.cards[real.definitionId]?.cardFace.attributes?.includes('特殊')) real.definitionId='basic.luck';
 real.zone='attack_area';real.visibility={scope:'public'};
 rt.cardState[real.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber,playedAtSequence:44,
   permanentPowerBonus:7,boardLocationId:'miyama_town'};
 const source=movementEvent(game,SUPERIOR_FIREPOWER,'miyama_town');
 const a=getLegalActions(s,actor).find(a=>a.type==='activate_ability'&&a.abilityId===SUPERIOR_COPY&&a.eventSource?.attackInstanceId===real.instanceId)!;
 expect(a).toBeDefined();
 const expected=structuredClone(rt.pack.cards[real.definitionId]!.cardFace);
 const mana=p.mana;
 expect(game.dispatchPlayerAction(actor,a).rejection).toBeUndefined();
 const copy=s.cards.find(c=>c.generatedBy===source.ruleInstanceId&&c.instanceId!==real.instanceId)!;
 expect(copy).toBeDefined();
 const copied=s.abilityRuntime!.cardState[copy.instanceId]!;
 expect(copied).toMatchObject({active:true,paidManaOnPlay:0,temporaryAttack:{copiedFrom:real.instanceId,
  basePower:expected.basePower,attributes:expected.attributes}});
 expect(copied.permanentPowerBonus).toBeUndefined();
 expect(copied.attributeOverrides).toBeUndefined();
 expect(s.players.find(p=>p.id===actor)?.mana).toBe(mana);
 expect(game.dispatchPlayerAction(actor,a).ok).toBe(false);
 const restored=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
 expect(restored.state.cards.some(c=>c.instanceId===copy.instanceId&&c.zone==='attack_area')).toBe(true);
 expect(restored.dispatchPlayerAction(actor,{type:'normal_move',locationId:'shinto'}).rejection).toBeUndefined();
 expect(restored.state.cards.some(c=>c.instanceId===copy.instanceId&&c.zone==='attack_area')).toBe(false);
},RUNTIME_TIMEOUT_MS);

it('admits all 49 reviewed event identities to the official content pack',()=>{
 const expected=contentLibrary.eventSets.filter(s=>['event-set.moon_holy_grail','event-set.witch_on_the_holy_night','event-set.midsummer'].includes(s.id)).flatMap(s=>[...new Set(s.cardIds)]);
 const counts=(prefix:string)=>expected.filter(id=>id.startsWith(prefix)).length;
 expect(new Set(expected).size).toBe(49);
 expect([counts('event.moon_holy_grail.'),counts('event.witch_on_the_holy_night.'),counts('event.midsummer.')]).toEqual([15,16,18]);
 const pack=fixture(false).state.abilityRuntime!.pack;
 expect(expected.filter(id=>!pack.eventCatalog?.[id])).toEqual([]);
},RUNTIME_TIMEOUT_MS);

it('Round Table Beach waives only the actual non-residual common class-skill play fee',()=>{
 const game=fixture(false,'servant.saber'),s=game.state,actor='p1';
 advanceAbilityPhase(s,'action');
 const p=s.players.find(x=>x.id===actor)!;
 p.locationId='miyama_town';p.mana=8;s.round.prioritySeat=p.seat;
 s.players.find(x=>x.id==='p2')!.locationId='miyama_town';
 const skill=s.cards.find(c=>c.controllerPlayerId===actor&&c.definitionId==='servant.saber.skill.sc-saber-1')!;
 const ordinary=s.cards.find(c=>c.controllerPlayerId===actor&&c.definitionId==='servant.saber.skill.sc-saber-2')!;
 const quote=(id:string)=>projectAbilityState(s,actor).cards.find(c=>c.instanceId===id)?.currentManaCost;
 expect(cardManaCost(s,skill.instanceId)).toBe(3);
 expect(quote(skill.instanceId)).toBe(3);
 const ordinaryPrice=quote(ordinary.instanceId)!;
 expect(ordinaryPrice).toBeGreaterThan(0);
 const eventId='event.midsummer.round_table_beach';
 movementEvent(game,eventId,'miyama_town');
 expect(game.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
 const event=s.eventPlacements.find(e=>e.eventCardId===eventId)!;
 const currentPlayer=()=>s.players.find(x=>x.id===actor)!;
 const legal=(id:string)=>getLegalActions(s,actor).find(a=>a.type==='stage_attack_card'&&a.cardInstanceId===id&&!a.faceDown);
 expect(quote(skill.instanceId)).toBe(0);
 expect(quote(ordinary.instanceId)).toBe(ordinaryPrice);
 expect(legal(skill.instanceId)).toBeDefined();
 expect(legal(ordinary.instanceId)).toBeDefined();
 currentPlayer().mana=7;
 expect(legal(skill.instanceId)).toBeUndefined();
 currentPlayer().mana=8;
 const previousRuntime=s.abilityRuntime!.cardState[skill.instanceId];
 s.abilityRuntime!.cardState[skill.instanceId]={active:false,faceDown:false,playedRound:0,...previousRuntime,residual:true};
 expect(quote(skill.instanceId)).toBe(3);
 if(previousRuntime) s.abilityRuntime!.cardState[skill.instanceId]=previousRuntime;
 else delete s.abilityRuntime!.cardState[skill.instanceId];
 event.visibility={scope:'hidden_until_trigger'};
 expect(quote(skill.instanceId)).toBe(3);
 event.visibility={scope:'public'};
 event.locationId='shinto';
 expect(quote(skill.instanceId)).toBe(3);
 event.locationId='miyama_town';
 const saved=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
 const staged=(id:string)=>getLegalActions(saved.state,actor).find(a=>a.type==='stage_attack_card'&&a.cardInstanceId===id&&!a.faceDown)!;
 expect(saved.dispatchPlayerAction(actor,staged(skill.instanceId)).rejection).toBeUndefined();
 expect(saved.dispatchPlayerAction(actor,staged(ordinary.instanceId)).rejection).toBeUndefined();
 expect(saved.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).rejection).toBeUndefined();
 expect(saved.state.players.find(x=>x.id===actor)?.mana).toBe(8-ordinaryPrice);
 expect(saved.state.abilityRuntime!.cardState[skill.instanceId]?.paidManaOnPlay).toBe(0);
 expect(saved.state.abilityRuntime!.cardState[ordinary.instanceId]?.paidManaOnPlay).toBe(ordinaryPrice);
},RUNTIME_TIMEOUT_MS);

it.each([
 [ANGEL_HEART,ANGEL_GRANT,'天使之心','向 2 号玩家发放裁决者令咒'],
 [CORE_INTRUSION,CORE_RETAIN,'核心骇入','获得残留'],
 [LAST_LAUGH,LAST_REWARD,'笑到最后','洗回事件牌库'],
 [BLUE_MAGIC,BLUE_MAGIC_REWARD,'青色的魔法','魔力上限 +4'],
])('projects actionable public event response for %s only to its controller', (id,opens,name,text)=>{
 const game=awardFixture(id,['p1','p2']),s=game.state;
 const card=s.cards.find(c=>c.ownerPlayerId==='p1'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 card.zone='attack_area';card.visibility={scope:'public'};
 s.abilityRuntime!.cardState[card.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber,playedAtSequence:89,boardLocationId:'shinto'};
 const w=awaitBattleOffer(game,'p1',opens);
 const window=(viewer:string)=>game.projectToClientState(viewer).interactionWindows.find(x=>x.id===w.id);
 expect(window('p1')?.title).toContain('《'+name+'》');
 expect(window('p1')?.candidates).toContainEqual(expect.objectContaining({publicEventResponse:true,label:expect.stringContaining(text)}));
 for(const viewer of ['p2','spectator:audit'])expect(window(viewer)).toBeUndefined();
 const loaded=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
 expect(loaded.projectToClientState('p1').interactionWindows.find(x=>x.id===w.id)).toEqual(window('p1'));
 if(id===LAST_LAUGH)expect(window('p1')?.candidates?.map(x=>x.label)).toEqual(['洗回事件牌库','弃置此事件牌']);
 const source=s.eventPlacements.find(p=>p.eventCardId===id)!;
 source.visibility={scope:'hidden_until_trigger'};
 s.eventPlacements.push({...source,locationId:'miyama_town',visibility:{scope:'public'},ruleInstanceId:'other-instance'});
 expect(window('p1')?.title).not.toContain(name);
 expect(window('p1')?.candidates?.some(c=>'publicEventResponse' in c)).not.toBe(true);
},RUNTIME_TIMEOUT_MS);

it.each(['none','shared','native'] as const)('Last Laugh preserves and retires only its borrowed physical copy (redraw: %s)',redraw=>{
 let game=awardFixture(LAST_LAUGH,['p1']),state=game.state; const actor='p1';
 state.eventPlacements=[];
 state.eventDeck=[LAST_LAUGH,LAST_LAUGH,'event.moon_holy_grail.close_quarters'];
 const carrier={eventCardId:PROPER_HUMAN_HISTORY.id,locationId:'shinto' as const,visibility:{scope:'public' as const},
   ruleInstanceId:'lostbelt-history-borrowed-last-laugh-test'};
 state.eventPlacements.push(carrier);
 const placement=revealProperHumanHistoryOrdinaryEvent(state,carrier,'event-set.moon_holy_grail')!;
 expect(placement.eventCardId).toBe(LAST_LAUGH);
 // The candidate mother event is unreleased; the actual borrowed physical
 // card, recorded provenance, real winner and response all remain intact.
 state.eventPlacements.shift();
 const w=awaitBattleOffer(game,actor,LAST_REWARD);
 const sameNames=()=>state.eventDeck.filter(e=>e===LAST_LAUGH).length;
 expect(sameNames()).toBe(1);
 expect(game.dispatchPlayerAction('p2',{type:'resolve_response',windowId:w.id,cardInstanceId:placement.ruleInstanceId!,abilityId:LAST_SHUFFLE}).ok).toBe(false);
 expect(game.dispatchPlayerAction(actor,{type:'resolve_response',windowId:w.id,cardInstanceId:placement.ruleInstanceId!,abilityId:LAST_SHUFFLE}).ok).toBe(true);
 expect(sameNames()).toBe(2);
 game=restore(game.serializeSession(),{...auth,persistenceScope:auth.persistenceScope+'-control'});
 state=game.state;
 for(const viewer of ['p1','p2','spectator:borrowed-event']){
   expect(JSON.stringify(game.getClientProjection(viewer))).not.toContain('lostbelt.proper-human-history.deck-slot:');
 }
 expect(sameNames()).toBe(2);
 if(redraw!=='none'){
   const rules=state.abilityRuntime!.pack;
   const borrowed=listEventRuleCandidates(state,rules,['event_deck']).find(candidate=>candidate.ruleInstanceId===placement.ruleInstanceId);
   expect(borrowed?.eventCardId).toBe(LAST_LAUGH);
   if(redraw==='native'){
     const slot=Number(borrowed!.token.split(':')[2]);
     const native=game as unknown as {placeEvent(target:typeof state,location:'miyama_town',visibility:'public'):void};
     for(let i=0;i<=slot;i++)native.placeEvent(state,'miyama_town','public');
   }else moveEventRuleCandidate(state,rules,borrowed!.token,'event_battlefield',{locationId:'miyama_town',visibility:'public'});
   expect(state.eventPlacements.some(card=>card.ruleInstanceId===placement.ruleInstanceId && card.locationId==='miyama_town')).toBe(true);
 }
 (game as unknown as {discardRoundSituationAndEvents():void}).discardRoundSituationAndEvents();
 expect(sameNames()+(state.eventDiscardPile??[]).filter(card=>card.eventCardId===LAST_LAUGH).length).toBe(1);
 expect(state.eventOutsideGame).toEqual([LAST_LAUGH]);
},RUNTIME_TIMEOUT_MS);

it('grants Kuonji Mansion first-entry mana when revealed face-up over deployed players and on subsequent movement',()=>{
 const game=fixture(false), s=game.state, rt=s.abilityRuntime!;
 const kuonji='event.witch_on_the_holy_night.kuonji_mansion';
 const p1=s.players.find(p=>p.id==='p1')!, p2=s.players.find(p=>p.id==='p2')!;
 p1.locationId='shinto'; p1.mana=0;
 p2.locationId='miyama_town'; p2.mana=2;
 s.eventPlacements=[];
 s.eventDeck.unshift(kuonji);
 const entry=listEventRuleCandidates(s,rt.pack,['event_deck']).find(c=>c.eventCardId===kuonji)!;
 moveEventRuleCandidates(s,rt.pack,[entry.token],'event_battlefield',{locationId:'shinto',visibility:'hidden_until_trigger'});
 const placement=s.eventPlacements.find(e=>e.eventCardId===kuonji)!;
 expect(p1.mana).toBe(0);
 placement.visibility={scope:'public'};
 announceEventPlacementReveal(s,s.eventPlacements.indexOf(placement));
 expect(p1.mana).toBe(1);
 // Revealing again does not re-grant mana to the same player.
 announceEventPlacementReveal(s,s.eventPlacements.indexOf(placement));
 expect(p1.mana).toBe(1);
 // Moving into Shinto grants mana once to p2 (cost 2, gain 1 -> remaining 1).
 advanceAbilityPhase(s,'action');
 rt.responseWindows=[];
 s.round.prioritySeat=p2.seat;
 rt.actionTurn={round:s.round.roundNumber,playerId:p2.id,movement:'pending',regularPlay:'pending'};
 expect(game.dispatchPlayerAction(p2.id,{type:'normal_move',locationId:'shinto'}).ok).toBe(true);
 expect(p2.mana).toBe(2);
},RUNTIME_TIMEOUT_MS);

it('logs public random_hand_discard observation for Turning Fortune',()=>{
 const game=fixture(false), s=game.state, rt=s.abilityRuntime!;
 advanceAbilityPhase(s,'action');
 const actor=s.players.find(p=>p.id==='p1')!;
 actor.locationId='shinto'; s.round.prioritySeat=actor.seat;
 s.eventPlacements=[];
 s.eventDeck.unshift(TURNING_FORTUNE_EVENT);
 const entry=listEventRuleCandidates(s,rt.pack,['event_deck']).find(c=>c.eventCardId===TURNING_FORTUNE_EVENT)!;
 moveEventRuleCandidates(s,rt.pack,[entry.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 const tfAction=getLegalActions(s,actor.id).find(a=>a.type==='activate_ability'&&a.abilityId===TURNING_FORTUNE_ACTION)!;
 expect(game.dispatchPlayerAction(actor.id,tfAction).ok).toBe(true);
 const obs=game.projectToClientState('spectator:journal').logs.flatMap(log=>
   Array.isArray(log.payload?.tableJournal) ? log.payload.tableJournal : []);
 expect(obs.some((row:Record<string,unknown>)=>row.kind==='random_hand_discard'&&row.sourceName==='时来运转'&&typeof row.cardName==='string')).toBe(true);
},RUNTIME_TIMEOUT_MS);

it('grants Twin Flowers with tengen_yin full Remote Operation battle win-bonus (+2 VP)',()=>{
 const game=fixture(false,'servant.musashi'), s=game.state, rt=s.abilityRuntime!;
 const actor=s.players.find(p=>p.id==='p1')!;
 actor.locationId='shinto';
 const twinId='test-twin-flowers-yin';
 s.cards.push({instanceId:twinId,definitionId:'card.x-musashi-twin-flowers',ownerPlayerId:actor.id,controllerPlayerId:actor.id,
   zone:'attack_area',visibility:{scope:'public'}});
 rt.cardState[twinId]={active:true,faceDown:false,playedRound:s.round.roundNumber,values:{tengen_yin:1}};
 advanceAbilityPhase(s,'battle');
 s.round.prioritySeat=actor.seat;
 const winBonusAction=getLegalActions(s,actor.id).find(a=>a.type==='activate_ability'&&a.cardInstanceId===twinId&&a.abilityId==='basic.preparation.win-bonus');
 expect(winBonusAction).toBeDefined();
 expect(game.dispatchPlayerAction(actor.id,winBonusAction!).ok).toBe(true);
 const battleResult=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
 expect(battleResult?.vpAdjustments).toContainEqual(expect.objectContaining({playerId:actor.id,delta:2,label:'basic.preparation.win_bonus'}));
},RUNTIME_TIMEOUT_MS);