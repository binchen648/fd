import { expect, it } from 'vitest';
import { advanceAbilityPhase, announceEventPlacementReveal, cardManaCost, classifyCardPlay, getLegalActions, dispatchAbilityCommand } from '../../src/ability/interpreter';
import { ALIEN_CLIMAX_IDS, ALIEN_GOD_MASTER } from '../../src/ability/olga-olive-branch';
import { MERGED_VORTEX, INTIMIDATION } from '../../src/ability/event-movement-effects';
import { roundTotalPowerAdjustment } from '../../src/ability/outer-god-life';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';

function match(alien = 'p1'){
  const m=createPostOpeningSession({seed:20260907,humanPlayerIds:humans});
  const s=m.state;
  s.players.find(p=>p.id===alien)!.masterCardId=ALIEN_GOD_MASTER;
  s.round.roundNumber=9;s.currentSituationCardId=ALIEN_CLIMAX_IDS[0];advanceAbilityPhase(s,'action');
  s.abilityRuntime!.roundTotalPowerAdjustments={round:9,byPlayer:{}};s.round.prioritySeat=1;s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const p of s.players){p.locationId=p.id==='p1'?'miyama_town':p.id==='p2'?'shinto':'magic_workshop';p.mana=12;}
  const place=(id:string,loc:'miyama_town'|'shinto')=>{
    expect(s.abilityRuntime!.pack.eventRules?.[id]?.mode).toBe('automatic');
    s.eventPlacements.push({ruleInstanceId:'event-rule-'+(4000+s.eventPlacements.length),locationId:loc,eventCardId:id,
      visibility:{scope:'public'},battleModifiers:[],victoryPoints:2});return s.eventPlacements.length-1;
  };
  const avoid=(index:number)=>{
    announceEventPlacementReveal(s,index);
    const action=getLegalActions(s,alien).find(a=>a.type==='resolve_response'&&a.abilityId==='whiteout.avoid_event');
    if(action?.type!=='resolve_response')throw new Error('Expected private reveal choice');
    expect(dispatchAbilityCommand(s,alien,action).ok).toBe(true);
  };
  return {m,s,place,avoid};
}

it('prices Inspiration only for the eligible player, using the actual revealed event copy',()=>{
  const {s,place,avoid}=match(); const {pack}=s.abilityRuntime!;
  s.players[1]!.locationId='miyama_town';
  const ids=['p1','p2'].map(id=>s.cards.find(c=>c.controllerPlayerId===id&&c.zone==='skill'&&
    classifyCardPlay(pack.cards[c.definitionId]).playKind==='attack'&&Number(pack.cards[c.definitionId]?.cardFace.cost)>=2)!.instanceId);
  const costs=()=>ids.map(id=>cardManaCost(s,id));
  const before=costs();
  const index=place('event.moon_holy_grail.inspiration','miyama_town');
  expect(costs()).toEqual([before[0]!-2,before[1]]);
  avoid(index);
  expect(costs()).toEqual(before);
  place('event.moon_holy_grail.inspiration','miyama_town');
  expect(costs()).toEqual([before[0]!-2,before[1]]);
});

it.each([['p1',true,0],['p1',false,1],['p2',false,0]] as const)('settles an actual move, applying vortex power only when affected (%s, skip=%s)',(alien,skip,expected)=>{
  const {m,s,place,avoid}=match(alien);
  const idx=place(MERGED_VORTEX,'shinto'); if(skip)avoid(idx);
  expect(m.dispatchPlayerAction('p1',{type:'normal_move',locationId:'shinto'}).ok).toBe(true);
  expect(roundTotalPowerAdjustment(s,'p1')).toBe(expected);
});
it.each([['p1',false],['p2',true]] as const)('enforces vortex exit bans only on the affected mover (%s)',(alien,canMove)=>{
  const {m,place}=match(alien);place(MERGED_VORTEX,'miyama_town');
  expect(m.getPlayerView('p1').legalActions.some(a=>a.type==='normal_move'&&a.locationId==='shinto')).toBe(canMove);
  expect(m.dispatchPlayerAction('p1',{type:'normal_move',locationId:'shinto'}).ok).toBe(canMove);
});
it.each([['p1',2],['p2',0]] as const)('charges intimidation only to eligible entrants (%s)',(alien,fee)=>{
  const {m,s,place}=match(alien);place(INTIMIDATION,'shinto');
  expect(m.dispatchPlayerAction('p1',{type:'normal_move',locationId:'shinto'}).ok).toBe(true);
  expect(s.players[0]!.mana).toBe(10-fee);
});

it.each(['p1','p2'])('an event-immune Gawain still spends his own card to challenge a revealed event (alien %s)',alien=>{
  const {s,place,avoid}=match(alien);
  s.players[0]!.servantCardId='servant.gawain';
  const pack=s.abilityRuntime!.pack;
  const number=Object.values(pack.cards).find(d=>d.abilities.some(a=>a.id==='sc-gawain-1.challenge'))!;
  expect(number).toBeDefined();
  for(const [id,def,zone] of [[`p1-${number.id}`,number.id,'skill'],['strength-pay','card.cardb3','hand']] as const){
    s.cards.push({instanceId:id,definitionId:def,ownerPlayerId:'p1',controllerPlayerId:'p1',zone,visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
    s.abilityRuntime!.cardState[id]={active:false,faceDown:false};
  }
  const idx=place('event.witch_on_the_holy_night.phantasmal_species','shinto');
  avoid(idx);
  const option=getLegalActions(s,'p1').find(a=>a.type==='resolve_response'&&a.abilityId==='sc-gawain-1.challenge');
  expect(option?.type).toBe('resolve_response');
  if(option?.type!=='resolve_response')return;
  expect(dispatchAbilityCommand(s,'p1',option).ok).toBe(true);
  const decision=s.abilityRuntime!.pendingDecision!;
  expect(decision.candidates).toContain('strength-pay');
  expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:decision.id,selectedIds:['strength-pay']}).ok).toBe(true);
  expect(s.eventPlacements[idx]?.challengedByPlayerIds).toEqual(['p1']);
  expect(s.cards.find(c=>c.instanceId==='strength-pay')?.zone).toBe('discard');
});

it.each([['p1',false,true],['p1',true,false],['p2',false,false]] as const)('Turning Fortune is offered and executable only for an eligible player (%s, skip %s)',(alien,skip,eligible)=>{
  const {m,s,place,avoid}=match(alien);const idx=place('event.moon_holy_grail.turning_fortune','miyama_town');
  const {ruleInstanceId:id}=s.eventPlacements[idx]!;
  if(skip)avoid(idx);
  const abilityId=s.abilityRuntime!.pack.eventRules!['event.moon_holy_grail.turning_fortune']!.abilities.find(a=>a.kind==='phase_action')!.id;
  const cmd={type:'activate_ability' as const,abilityId,cardInstanceId:id!};
  expect(m.getPlayerView('p1').legalActions.some(a=>a.type===cmd.type&&a.abilityId===abilityId)).toBe(eligible);
  expect(m.dispatchPlayerAction('p1',cmd).ok).toBe(eligible);
});

it('Sea Flier changes only an eligible occupant terrain, not the neighbouring immune slot',async()=>{
  const {s,place,avoid}=match();const {terrainBonusAt}=await import('../../src/core/terrain-advantage');
  s.players[0]!.locationId='shinto';
  Object.assign(s.modeState!,{terrainAssignments:{shinto:['p1','p2']}});
  const values=()=>['p1','p2'].map((id,i)=>terrainBonusAt(s,'shinto',id,i)!);
  const before=values(); const idx=place('event.midsummer.sea_flier','shinto');
  expect(values()).toEqual([before[0]!+3,before[1]]);
  avoid(idx);expect(values()).toEqual(before);
});
it.each([['p1',true],['p2',false]] as const)('offers Last Laugh disposal only to an eligible real battle winner (%s)',async(alien,eligible)=>{
  const {m,s}=match(alien);
  const {listEventRuleCandidates,moveEventRuleCandidates}=await import('../../src/ability/event-rule');
  const {LAST_LAUGH,LAST_REWARD:reward}=await import('../../src/ability/event-reward-routing');
  for(const p of s.players){p.locationId=p.id==='p1'?'shinto':'magic_workshop';p.vp=10;}
  s.eventDeck.unshift(LAST_LAUGH);
  const pack=s.abilityRuntime!.pack;
  const card=listEventRuleCandidates(s,pack,['event_deck']).find(c=>c.eventCardId===LAST_LAUGH)!;
  moveEventRuleCandidates(s,pack,[card.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
  const source=s.eventPlacements.find(c=>c.eventCardId===LAST_LAUGH)!;
  advanceAbilityPhase(s,'battle');
  const {resolveBattlefield}=await import('../../src/core/combat-resolver');
  const win=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState.battleResults.at(-1)!;
  expect(win.winnerPlayerIds).toContain('p1');
  expect(win.eventVpPool).toBe(source.victoryPoints);
  for(let i=0;i<40;i++){
    const rt=m.state.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];
    if(w?.opens===reward||m.state.round.activePhase==='round_end'||(!d&&!w&&rt.pendingBattleTerminalEvent))break;
    const outcome=d?m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      w?m.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}):m.passPriority(m.projectToClientState('p1').priorityPlayerId);
    expect(outcome.rejection).toBeUndefined();
  }
  expect(m.state.abilityRuntime!.responseWindows.some(w=>w.opens===reward&&w.controllerId==='p1'&&w.event.sourceCardId===source.ruleInstanceId)).toBe(eligible);
});

it('does not grant Moonback dual-seal choices to immune players while leaving ordinary seals available',async()=>{
  const m=createPostOpeningSession({seed:73,humanPlayerIds:humans}),s=m.state;
  const id=s.cards.find(c=>c.definitionId==='servant.artoriac.skill.sc-artoriac-3')!.controllerPlayerId;
  const actor=s.players.find(p=>p.id===id)!;s.players.find(p=>p.id!==id)!.masterCardId=ALIEN_GOD_MASTER;
  s.eventPlacements=[];s.round.activePhase='action';Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[]});
  actor.locationId='shinto';actor.mana=2;s.round.prioritySeat=actor.seat;
  expect(m.dispatchPlayerAction(id,{type:'skip_normal_move'}).ok).toBe(true);
  const {listEventRuleCandidates,moveEventRuleCandidates}=await import('../../src/ability/event-rule');
  const cardId='event.moon_holy_grail.moonback_return',pack=s.abilityRuntime!.pack;
  if(!s.eventDeck.includes(cardId))s.eventDeck.unshift(cardId);
  const row=listEventRuleCandidates(s,pack,['event_deck']).find(c=>c.eventCardId===cardId)!;
  moveEventRuleCandidates(s,pack,[row.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
  const offers=()=>getLegalActions(s,id).flatMap(a=>a.type==='activate_ability'?[a.abilityId]:[]);
  const hasPair=()=>offers().some(a=>a.startsWith('command-spell.moonback-pair:'));
  s.currentSituationCardId=ALIEN_CLIMAX_IDS[1];expect(hasPair()).toBe(true);
  s.round.roundNumber=9;s.currentSituationCardId=ALIEN_CLIMAX_IDS[0];expect(hasPair()).toBe(false);
  expect(offers()).toContain('command-spell.gain-mana');
});
it.each([true,false])('defers a hidden Witch mana grant until U chooses at battle reveal (avoid=%s)',(optOut)=>{
  const {m,s,place}=match('p1');
  for(const p of s.players){p.vp=9;p.mana=4;}
  for(const id of ['p1','p2']){const p=s.players.find(p=>p.id===id)!;p.locationId='shinto';p.vp=0;}
  const idx=place('event.witch_on_the_holy_night.witch_on_the_holy_night','shinto');
  s.eventPlacements[idx]!.visibility={scope:'hidden_until_trigger'};
  advanceAbilityPhase(s,'battle');
  const mana=()=>s.players.slice(0,2).map(p=>p.mana);
  const w=s.abilityRuntime!.responseWindows.find(w=>w.opens==='whiteout.avoid_event')!;
  expect(w?.controllerId).toBe('p1');
  expect(mana()).toEqual([4,4]);
  const reply=optOut?{type:'resolve_response' as const,windowId:w.id,cardInstanceId:w.choices[0]!.cardInstanceId,abilityId:w.opens}:
    {type:'decline_this_window' as const,windowId:w.id};
  expect(m.dispatchPlayerAction('p1',reply).ok).toBe(true);
  expect(mana()).toEqual([optOut?4:7,4]);
  expect(m.dispatchPlayerAction('p1',reply).ok).toBe(false);
  expect(mana()).toEqual([optOut?4:7,4]);
});

it('Winter Morning grants action opening mana once to U alone, independently of who shares the location',()=>{
  const {s,place}=match();s.players[1]!.locationId='miyama_town';
  for(const p of s.players)p.mana=3;
  place('event.witch_on_the_holy_night.winter_morning','miyama_town');
  s.round.activePhase='advance';advanceAbilityPhase(s,'action');
  expect(s.players.slice(0,2).map(p=>p.mana)).toEqual([5,3]);
});
