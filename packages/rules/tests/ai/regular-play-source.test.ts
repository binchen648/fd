import { expect, it } from 'vitest';
import { createPostOpeningSession, type Session } from '../acceptance/seven-roster-test-helpers';

// Bounded post-opening decisions; only the acting seat is advanced.
// The policy receives the real viewer projection and the full legal-action menu.
function position(bar: number, handSize: 1 | 2 | 3, extraSlot = false) {
  const session = createPostOpeningSession({seed:394, humanPlayerIds:[], eventPoolId:'event-set.midsummer'});
  const {state} = session;
  const me = state.players.find(p=>p.servantCardId==='servant.tomoe')!;
  // Earlier seats 7 and 1 are already in Shinto. Seat 2 acts third, so
  // Independent Action really is allowed by the first-half condition.
  const others = state.players.filter(p=>p.id!==me.id);
  const rival = others.find(p=>p.seat===7)!;
  expect(me.seat).toBe(2);
  Object.assign(state.round,{roundNumber:8, activePhase:'action', startingSeat:7, prioritySeat:me.seat});
  state.currentSituationModifiers=[];
  delete state.currentSituationCardId;
  const match=state as typeof state & {modeState?: Record<string,unknown>};
  match.modeState={...match.modeState,cardPlayForbids:[],closedLocations:[],
    ...(extraSlot ? {extraAttackPlaysThisRound:{[me.id]:1}} : {}),
    actionTurns:{version:1,round:8,byPlayer:Object.fromEntries(state.players.map(p=>[
      p.id,p.seat!==7 && p.seat!==1?{movement:'pending',regularPlay:'pending'}:{movement:'skipped',regularPlay:'complete'},
    ]))}};
  for (const [i,p] of others.entries()) {
    p.vp=[33,27,23,bar,6,2][i]!;
    p.locationId=p===rival || p.seat===1?'shinto':'magic_workshop';
    Object.assign(p,{commandSpells:0});
  }
  Object.assign(me,{vp:12,locationId:'miyama_town',mana:12,commandSpells:0});
  // Sea Flier has a printed 3 VP; no occupied terrain slots on this board.
  const eventCardId='event.midsummer.sea_flier';
  expect(state.eventDeck).toContain(eventCardId);
  state.eventDeck!.splice(state.eventDeck!.indexOf(eventCardId),1);
  state.eventPlacements=[{eventCardId,locationId:'shinto',victoryPoints:3,visibility:{scope:'public'}}];
  // Supply the fixed high-cost hand to this post-opening scenario. These
  // are not assertions about (or cards drawn from) Tomoe's printed deck.
  const hand=['card.cardb5','card.cardb5','card.cardq2'].slice(0,handSize);
  for (const c of state.cards) {
    if (c.controllerPlayerId===me.id && c.zone==='hand') c.zone='deck';
  }
  for (const [index,definitionId] of hand.entries()) {
    state.cards.push({instanceId:'route-held-'+index,definitionId,ownerPlayerId:me.id,
      controllerPlayerId:me.id,zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:me.id}});
  }
  for (const [id,power] of [['rival-5',5],['rival-3',3]] as const) {
    state.cards.push({instanceId:id,definitionId:'basic.strength.'+power,ownerPlayerId:rival.id,
      controllerPlayerId:rival.id,zone:'attack_area',visibility:{scope:'public'}});
    state.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:8};
  }
  const before=session.getClientProjection(me.id);
  expect(before.publicRouteFacts?.locations).toMatchObject({
    recon:{reconVp:2},shinto:{competitionVp:3,eventVp:3},
  });
  expect(before.view.players.find(p=>p.id===me.id)).toMatchObject({mana:12,vp:12,commandSpells:0});
  expect(before.view.players.find(p=>p.id===rival.id)?.totalPower).toBe(8);
  expect(before.view.legalActions).toEqual(expect.arrayContaining([
    {type:'normal_move',locationId:'shinto',manaCost:2},
    {type:'normal_move',locationId:'recon',manaCost:4},
  ]));
  expect(before.view.cards.filter(c=>c.ownerPlayerId===me.id && c.zone==='hand')
    .map(c=>c.definitionId).sort()).toEqual(hand);
  expect(before.view.playSummary).toMatchObject({attackAllowance:extraSlot?3:2,attacksDeclaredThisRound:0});
  return {session,me};
}

function step(s:Session) {
  const result=s.stepAiOnce();
  expect(result,JSON.stringify(result)).toMatchObject({acted:true});
  return result;
}

function play(bar:number, handSize:2|3 = 3) {
  const {session:s,me}=position(bar,handSize);
  const own=()=>s.state.players.find(p=>p.id===me.id)!;
  expect(step(s)).toMatchObject({actionType:'normal_move',summary:'route.survival'});
  const route=own().locationId;
  const skill=s.state.cards.find(c=>c.definitionId==='servant.tomoe.skill.sc-tomoe-1')!;
  expect(s.getPlayerView(me.id).legalActions.some(a=>a.type==='stage_attack_card'
    && a.cardInstanceId===skill.instanceId && !a.faceDown)).toBe(true);
  for(let i=0;i<3 && s.getPlayerView(me.id).actionTurn?.regularPlay!=='complete';i++)step(s);
  expect(s.getPlayerView(me.id).actionTurn?.regularPlay).toBe('complete');
  const activation=s.getPlayerView(me.id).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId==='sc-tomoe-1.independent-action');
  if(activation) expect(step(s)).toMatchObject({actionType:'activate_ability',summary:'class.independent-action'});
  if (route === 'recon') {
    expect(s.state.cards.filter(c=>c.controllerPlayerId===me.id && c.zone==='hand')).toHaveLength(handSize-1);
  }
  const beforeBattle=own().vp;
  const power=s.getPlayerView(me.id).players.find(p=>p.id===me.id)!.totalPower;
  // Stop the fixture here: resolve this fixed board only; no further decisions by other seats.
  s.state.round.activePhase='battle';
  (s as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect(s.state.round.activePhase).toBe('round_end');
  return {route,beforeBattle,power,vp:own().vp,status:own().status};
}

it.each([2,3] as const)('with %d held attacks, 5 VP meets the inclusive cutoff at 17, but not 18',handSize=>{
  expect(play(17,handSize)).toMatchObject({route:'recon',beforeBattle:15,vp:17,status:'active'});
  const fight=play(18,handSize);
  expect(fight).toMatchObject({route:'shinto',status:'active'});
  expect(fight.power).toBeGreaterThan(8);
  expect(fight.vp).toBeGreaterThanOrEqual(18);
});

it.each([[1,false],[2,true]] as const)('still credits an available skill (hand size %d, extra slot %s)',(size,extra)=>{
  const {session:s,me}=position(17,size,extra);
  expect(step(s)).toMatchObject({actionType:'normal_move',summary:'route.survival'});
  expect(s.state.players.find(p=>p.id===me.id)?.locationId).toBe('recon');
  const source=s.state.cards.find(c=>c.definitionId==='servant.tomoe.skill.sc-tomoe-1')!;
  expect(s.getPlayerView(me.id).legalActions).toContainEqual({type:'stage_attack_card',cardInstanceId:source.instanceId});
});

function battleForTwoSkills(mana: 4 | 8) {
  const s=createPostOpeningSession({seed:394,humanPlayerIds:[],eventPoolId:'event-set.midsummer'});
  const {state}=s;
  const me=state.players.find(p=>p.servantCardId==='servant.artoria-alt')!;
  expect(me.masterCardId).toBe('master.maiya');
  const rival=state.players.find(p=>p.id!==me.id)!;
  const round=4;
  Object.assign(state.round,{roundNumber:round,activePhase:'action',prioritySeat:me.seat,startingSeat:rival.seat});
  delete state.currentSituationCardId;
  state.currentSituationModifiers=[];
  state.eventPlacements=[];
  const match=state as typeof state & {modeState?: Record<string,unknown>};
  match.modeState={...match.modeState,cardPlayForbids:[],closedLocations:[],
    actionTurns:{version:1,round,byPlayer:Object.fromEntries(state.players.map(p=>[
      p.id,{movement:'skipped',regularPlay:p.id===me.id?'pending':'complete'},
    ]))}};
  for (const p of state.players) p.locationId=p.id===me.id||p.id===rival.id?'shinto':'magic_workshop';
  // One seal remains for a needed gate refill, not a chain of combat boosts.
  Object.assign(me,{mana,commandSpells:1});
  Object.assign(rival,{commandSpells:0});
  for(const c of state.cards.filter(c=>c.controllerPlayerId===me.id && c.zone==='hand')) c.zone='deck';
  for(const id of ['held-1','held-2']) state.cards.push({
    instanceId:id,definitionId:'basic.agility.1',ownerPlayerId:me.id,controllerPlayerId:me.id,
    zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:me.id},
  });
  for(const [id,definitionId] of [['rival-5','basic.strength.5'],['rival-3','basic.strength.3']] as const) {
    state.cards.push({instanceId:id,definitionId,ownerPlayerId:rival.id,controllerPlayerId:rival.id,
      zone:'attack_area',visibility:{scope:'public'}});
    state.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:round};
  }
  const rivalPower=s.getPlayerView(me.id).players.find(p=>p.id===rival.id)?.totalPower;
  expect(rivalPower).toBe(8);
  return {s,id:me.id};
}

it.each([4,8] as const)('buys the 8-mana gate only when needed (%d mana), then wins with two skills and keeps both hand cards',mana=>{
  const {s,id}=battleForTwoSkills(mana);
  if (mana===4) {
    expect(step(s)).toMatchObject({actionType:'activate_ability',summary:'resource.unlock-play'});
    expect(s.getPlayerView(id).players.find(p=>p.id===id)).toMatchObject({mana:8,commandSpells:0});
  }
  expect(step(s)).toMatchObject({actionType:'stage_attack_card',summary:'battle.plan-play'});
  // The Maiya pairing also offers an append-only support shot after the
  // first staging. Its presence must not discard the ordinary two-slot plan.
  const afterFirst=s.getPlayerView(id);
  expect(afterFirst.legalActions.some(a=>a.type==='stage_attack_card'
    && afterFirst.cards.some(c=>c.instanceId===a.cardInstanceId && c.requiredAdditionalPlay))).toBe(true);
  expect(step(s)).toMatchObject({actionType:'stage_attack_card',summary:'battle.plan-play'});
  expect(step(s)).toMatchObject({actionType:'confirm_staged_attack'});
  const view=s.getPlayerView(id);
  expect(view.actionTurn?.regularPlay).toBe('complete');
  expect(view.cards.filter(c=>c.controllerPlayerId===id&&c.zone==='hand').map(c=>c.instanceId).sort())
    .toEqual(['held-1','held-2']);
  const own=view.players.find(p=>p.id===id);
  expect(own).toMatchObject({commandSpells:mana===4?0:1});
  expect(own?.totalPower).toBe(9);
  expect(view.cards.filter(c=>c.controllerPlayerId===id && c.zone==='attack_area')
    .map(c=>c.definitionId).sort()).toEqual(['servant.artoria-alt.skill.sc-artoria-alt-1','servant.artoria-alt.skill.sc-artoria-alt-3']);
  s.state.round.activePhase='battle';
  (s as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect(s.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toEqual([id]);
});
