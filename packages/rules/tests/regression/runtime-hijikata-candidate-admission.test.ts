import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import {expect,it} from 'vitest';
import * as rules from '../../src/index';
import {getTotalPowerBreakdowns} from '../../src/core/combat-resolver';
const id='servant.hijikata', ids=[id,'servant.artoriac','servant.artoria-alt','servant.achilles','servant.drake','servant.euryale','servant.tomoe'];
const humans=Array.from({length:7},(_,i)=>'p'+(i+1));
function setup(roster: string[] = ids) {
  const room=afterKiritsuguSetup(rules.createMatchSession({seed:20261205,startingMasterIds:referenceSevenMasters,startingServantIds:roster,humanPlayerIds:humans,...TEST_LAWS}));
  for(let i=0;i<12 && room.state.round.activePhase==='round_start';i++){const w=room.state.abilityRuntime.responseWindows[0];expect(w).toBeDefined();expect(room.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);}
  const p=room.state.players.find(p=>p.servantCardId===id)!;
  room.state.round.activePhase='advance';room.state.round.prioritySeat=p.seat;p.mana=3;
  const src=room.state.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===id+'.skill.sc-hijikata-1')!;
  return {room,p,src};
}
it('binds exact 12-card native deck/3 skills and standalone 3/7 physical template excluded from opening deck',()=>{
  const {room,p}=setup(),s=room.state;
  expect(s.players).toHaveLength(7);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='skill'&&c.definitionId.startsWith(id+'.skill.'))).toHaveLength(3);
  const deck=s.cards.filter(c=>c.ownerPlayerId===p.id&&['deck','hand'].includes(c.zone));
  expect(deck).toHaveLength(12);
  expect(deck.some(c=>c.definitionId==='card.x-berserker')).toBe(false);
  const defs=s.abilityRuntime!.pack.cards;
  expect(defs['card.x-berserker']!.cardFace).toMatchObject({cost:3,basePower:7,attributes:['力量']});
  const powers=(attr:string)=>deck.filter(c=>(defs[c.definitionId]!.cardFace.attributes as string[]).includes(attr)).map(c=>defs[c.definitionId]!.cardFace.basePower).sort();
  expect(powers('力量')).toEqual([2,3,5,5,5]);expect(powers('迅捷')).toEqual([2,2,3,5]);
  expect(deck.filter(c=>c.definitionId==='basic.luck')).toHaveLength(2);
  expect(deck.filter(c=>c.definitionId==='basic.surveil')).toHaveLength(1);
});
it('pays printed S1 outpost 1 mana, declares true name, grants only own +4 total power, restores and expires',()=>{
 const {room,p,src}=setup(), s=room.state;
 const wanted=room.getPlayerView(p.id).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId==='sc-hijikata-1.outpost-power');
 expect(wanted, JSON.stringify({actions:rules.getLegalActions(s,p.id),windows:s.abilityRuntime.responseWindows,source:s.abilityRuntime.pack.cards[src.definitionId]})).toBeDefined();
 const result=room.dispatchPlayerAction(p.id,wanted!);
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(s.players.find(x=>x.id===p.id)!.mana).toBe(2);
 expect(s.abilityRuntime!.revealedServants).toContain(p.id);
 expect(s.cards.find(c=>c.instanceId===src.instanceId)?.zone).toBe('skill');
 expect(room.dispatchPlayerAction(p.id,wanted!).ok).toBe(false);
 const resumed=rules.restoreMatchSession(room.serializeSession());
 expect(getTotalPowerBreakdowns(resumed.state,{playerId:p.id,totalPower:2}).map(x=>x.value)).toContain(4);
 expect(getTotalPowerBreakdowns(resumed.state,{playerId:s.players.find(x=>x.id!==p.id)!.id,totalPower:2}).map(x=>x.value)).not.toContain(4);
 rules.advanceAbilityPhase(resumed.state,'round_start',2);
 expect(getTotalPowerBreakdowns(resumed.state,{playerId:p.id,totalPower:2}).map(x=>x.value)).not.toContain(4);
});
it('refuses S1 other phase and zero mana in authentic projection',()=>{
 const {room,p}=setup();
 const legal=()=>room.getPlayerView(p.id).legalActions.some(a=>a.type==='activate_ability'&&a.abilityId==='sc-hijikata-1.outpost-power');
 room.state.round.activePhase='action';expect(legal()).toBe(false);
 room.state.round.activePhase='advance';p.mana=0;expect(legal()).toBe(false);
});

const TEST_LAWS={persistenceScope:'hijikata-native-development',persistenceSecret:'hijikata-native-development'};
const S2=id+'.skill.sc-hijikata-2', S3=id+'.skill.sc-hijikata-3', BERSERKER='card.x-berserker';
function setupLaws(){
  const room=afterKiritsuguSetup(rules.createMatchSession({seed:20261205,startingMasterIds:referenceSevenMasters,startingServantIds:ids,humanPlayerIds:humans,...TEST_LAWS}));
  for(let i=0;i<12&&room.state.round.activePhase==='round_start';i++){
    const w=room.state.abilityRuntime!.responseWindows[0]!;
    expect(room.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
  }
  const p=room.state.players.find(x=>x.servantCardId===id)!;
  room.state.round.activePhase='action';room.state.round.prioritySeat=p.seat;p.mana=25;p.locationId='miyama_town';
  room.state.eventPlacements=[];room.state.currentSituationModifiers=[];
  rules.initializeActionTurns(room.state);
  const basics=room.state.cards.filter(c=>c.ownerPlayerId===p.id&&['hand','deck'].includes(c.zone)&&
    room.state.abilityRuntime!.pack.cards[c.definitionId]!.cardType==='basic_attack');
  const attr=(def:string)=>room.state.abilityRuntime!.pack.cards[def]!.cardFace.attributes as string[];
  const pair=(q:boolean)=>{
    const c=basics.find(x=>attr(x.definitionId).includes('\u529b\u91cf'))!;
    const d=basics.find(x=>x!==c&&attr(x.definitionId).includes(q?'\u8fc5\u6377':'\u529b\u91cf'))!;
    for(const card of [c,d]){expect(card).toBeDefined();card.zone='hand';card.visibility={scope:'owner_only',ownerPlayerId:p.id};}
    return [c,d];
  };
  const ally=room.state.players.find(x=>x.id!==p.id)!;
  const find=(def:string)=>room.state.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===def)!;
  const dispatch=(cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{
    const res=room.dispatchPlayerAction(p.id,cmd);
    expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
    return res;
  };
  dispatch({type:'skip_normal_move'});
  return {room,p,ally,find,pair,dispatch};
}

it.each(['sincerity','harmony','matching'] as const)('commits real starter-pack two-card batches and verifies %s law with signed restore',scenario=>{
  const {room,p,ally,find,pair,dispatch}=setupLaws();
  const [a,b]=pair(scenario==='harmony');
  const stage=(cardInstanceId:string,faceDown=false)=>dispatch({type:'stage_attack_card',cardInstanceId,faceDown});
  stage(a!.instanceId,scenario==='sincerity');
  expect(find(S2).zone).toBe('skill');expect(find(S3).zone).toBe('skill');
  dispatch({type:'cancel_staged_attack'});
  expect(find(S2).zone).toBe('skill');expect(find(S3).zone).toBe('skill');
  stage(a!.instanceId,scenario==='sincerity');stage(b!.instanceId);
  dispatch({type:'confirm_staged_attack'});
  if(scenario==='harmony'&&find(S3).zone==='skill')expect(room.passPriority(p.id).ok).toBe(true);
  const restored=rules.restoreMatchSession(room.serializeSession(),TEST_LAWS);
  const byDef=(def:string)=>restored.state.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===def)!;
  expect(byDef(S2).zone).toBe(scenario==='sincerity'?'removed_from_game':'skill');
  expect(byDef(S3).zone).toBe(scenario==='harmony'?'removed_from_game':'skill');
  const tokens=restored.state.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='hand'&&c.definitionId===BERSERKER);
  expect(tokens).toHaveLength(scenario==='matching'?0:2);
  expect(new Set(tokens.map(c=>c.instanceId)).size).toBe(tokens.length);
  for(const token of tokens){
    expect(token.visibility.scope).toBe('owner_only');
    expect(restored.getPlayerView(ally.id).cards.some(c=>c.instanceId===token.instanceId)).toBe(false);
  }
});

it('uses real 3/7 Berserkers produced by Harmony in a later Fierce March with private 2+2 quotes and signed continuation',()=>{
  const {room,p,ally,find,pair,dispatch}=setupLaws();
  for(const c of pair(true))dispatch({type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
  dispatch({type:'confirm_staged_attack'});
  if(find(S3).zone==='skill')expect(room.passPriority(p.id).ok).toBe(true);
  let replay=rules.restoreMatchSession(room.serializeSession(),TEST_LAWS);
  const old=replay.state.round.roundNumber;
  rules.advanceAbilityPhase(replay.state,'round_end',old);
  rules.advanceAbilityPhase(replay.state,'action',old+1);
  const owner=replay.state.players.find(q=>q.id===p.id)!;
  owner.mana=28;owner.locationId='miyama_town';replay.state.round.prioritySeat=owner.seat;
  rules.initializeActionTurns(replay.state);
  const own=replay.state.cards.filter(c=>c.ownerPlayerId===p.id);
  const flag=own.find(c=>c.definitionId===S2)!;
  const companion=own.find(c=>c.zone==='deck'&&replay.state.abilityRuntime!.pack.cards[c.definitionId]!.cardType==='basic_attack')!;
  expect(companion).toBeDefined();companion.zone='hand';
  const tokens=own.filter(c=>c.zone==='hand'&&c.definitionId===BERSERKER);
  expect(tokens).toHaveLength(2);const tokenIds=tokens.map(x=>x.instanceId);
  const send=(cmd:Parameters<typeof replay.dispatchPlayerAction>[1])=>{
    const res=replay.dispatchPlayerAction(p.id,cmd);expect(res.ok,JSON.stringify(res.rejection)).toBe(true);return res;
  };
  send({type:'skip_normal_move'});
  for(const card of [flag,companion])send({type:'stage_attack_card',cardInstanceId:card.instanceId,faceDown:false});
  send({type:'confirm_staged_attack'});
  expect(replay.state.abilityRuntime!.cardState[flag.instanceId]?.active).toBe(true);
  const top=replay.state.cards.find(c=>c.ownerPlayerId===p.id&&c.zone==='deck')!;
  replay.state.players.find(q=>q.id===p.id)!.mana=4;
  send({type:'activate_ability',cardInstanceId:flag.instanceId,abilityId:'sc-hijikata-2.fierce-march'});
  replay=rules.restoreMatchSession(replay.serializeSession(),TEST_LAWS);
  expect(replay.state.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('hand');
  const pending=replay.getPlayerView(p.id).pendingDecision!;
  expect(pending.candidates).toEqual(expect.arrayContaining(tokenIds));
  expect(pending.playBudget?.costs[tokenIds[0]!]).toBe(2);
  expect(pending.playBudget?.costs[tokenIds[1]!]).toBe(2);
  expect(replay.getPlayerView(ally.id).pendingDecision).toBeUndefined();
  expect(pending.min).toBe(2);
  const before=replay.getState();
  for(const selectedIds of [[],[tokenIds[0]!]])expect(replay.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:pending.id,selectedIds}).ok).toBe(false);
  expect(replay.getState()).toEqual(before);
  send({type:'choose_target',decisionId:pending.id,selectedIds:tokenIds});
  const end=rules.restoreMatchSession(replay.serializeSession(),TEST_LAWS);
  expect(end.state.players.find(q=>q.id===p.id)!.mana).toBe(0);
  for(const i of tokenIds)expect(end.state.abilityRuntime!.cardState[i]).toMatchObject({paidManaOnPlay:2,active:true});
  expect(replay.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:pending.id,selectedIds:tokenIds}).ok).toBe(false);
});

it.each(['unique', 'tied', 'absent', 'stayed', 'eliminated', 'self-lowest', 'self-tied-lowest'] as const)('settles Discipline from an authoritative action-turn move (%s)', scenario => {
  const {room, p, src} = setup();
  const s = room.state;
  s.round.activePhase = 'action'; s.round.prioritySeat = p.seat;
  p.mana = 20; p.locationId = 'magic_workshop'; p.vp = 10;
  s.eventPlacements = []; s.currentSituationModifiers = [];
  const opponents = s.players.filter(q => q.id !== p.id);
  for (const q of opponents) { q.vp = 9; q.locationId = p.locationId; }
  opponents[0]!.vp = 2;
  if (scenario === 'tied') opponents[1]!.vp = 2;
  if (scenario === 'eliminated') opponents[0]!.status = 'eliminated';
  if (scenario === 'self-lowest') p.vp = 1;
  if (scenario === 'self-tied-lowest') p.vp = 2;
  rules.initializeActionTurns(s);
  const action = room.getPlayerView(p.id).legalActions.find(a => a.type === 'normal_move');
  expect(action).toBeDefined();
  if (!action || action.type !== 'normal_move') throw new Error('No legal native move');
  if (scenario !== 'absent') opponents[0]!.locationId = action.locationId;
  const handBefore = s.cards.filter(c => c.ownerPlayerId === p.id && c.zone === 'hand').map(c => c.instanceId);
  const result = room.dispatchPlayerAction(p.id, scenario === 'stayed' ? {type: 'skip_normal_move'} : action);
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  const fired = scenario === 'unique';
  expect(s.cards.find(c => c.instanceId === src.instanceId)?.zone).toBe(fired ? 'removed_from_game' : 'skill');
  const hand = s.cards.filter(c => c.ownerPlayerId === p.id && c.zone === 'hand');
  if (fired) {
    expect(hand.map(c => c.definitionId)).toEqual([BERSERKER, BERSERKER]);
    expect(hand.every(c => c.visibility.scope === 'owner_only')).toBe(true);
    expect(room.getPlayerView(opponents[0]!.id).cards.some(c => hand.some(h => h.instanceId === c.instanceId))).toBe(false);
    expect(s.abilityRuntime.revealedServants).not.toContain(p.id);
    const resumed = rules.restoreMatchSession(room.serializeSession(), TEST_LAWS);
    expect(resumed.state.cards.find(c => c.instanceId === src.instanceId)?.zone).toBe('removed_from_game');
    const tokens = hand.map(h=>h.instanceId);
    const own = resumed.state.cards.filter(c => c.ownerPlayerId === p.id && c.zone === 'hand');
    expect(own.map(c=>c.instanceId)).toEqual(tokens);
    expect(new Set(tokens).size).toBe(2);
    for(const previous of handBefore) {
      expect(resumed.state.cards.find(c=>c.instanceId===previous)?.zone).toBe('removed_from_game');
      expect(resumed.getPlayerView(opponents[0]!.id).cards.some(c=>c.instanceId===previous)).toBe(false);
    }
    for (const viewer of [opponents[0]!.id,'spectator:dev']) {
      expect(resumed.getPlayerView(viewer).cards.some(c=>tokens.includes(c.instanceId))).toBe(false);
    }
    const prior = resumed.getState();
    expect(resumed.dispatchPlayerAction(p.id, action).ok).toBe(false);
    expect(resumed.getState()).toEqual(prior);
  } else expect(hand.map(c => c.instanceId)).toEqual(handBefore);
});

it('checks Discipline when a real command spell moves Hijikata, including a signed target selection', () => {
  const {room, p, src} = setup();
  const s=room.state;
  s.round.activePhase='action'; s.round.prioritySeat=p.seat;
  p.locationId='miyama_town'; p.mana=20; p.vp=10;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  const others=s.players.filter(q=>q.id!==p.id);
  for(const q of others){q.vp=9; q.locationId='magic_workshop';}
  const last=others[0]!; last.vp=2; last.locationId='shinto';
  rules.initializeActionTurns(s);
  const move=room.getPlayerView(p.id).legalActions.find(a=>a.type==='activate_ability' && a.abilityId==='command-spell.free-move');
  expect(move,JSON.stringify({master:p.masterCardId,legal:room.getPlayerView(p.id).legalActions})).toBeDefined();
  const activated=room.dispatchPlayerAction(p.id,move!);
  expect(activated.ok,JSON.stringify(activated.rejection)).toBe(true);
  const view=room.getPlayerView(p.id).pendingDecision!;
  expect(view?.candidates).toContain('shinto');
  expect(room.getPlayerView(last.id).pendingDecision).toBeUndefined();
  const restored=rules.restoreMatchSession(room.serializeSession(),TEST_LAWS);
  const before=restored.getState();
  const select=(playerId:string,where:string)=>restored.dispatchPlayerAction(playerId,{type:'choose_target',decisionId:view.id,selectedIds:[where]});
  expect(select(last.id,'shinto').ok).toBe(false);
  expect(select(p.id,'nonexistent').ok).toBe(false);
  expect(restored.getState()).toEqual(before);
  const chosen=select(p.id,'shinto');
  expect(chosen.ok,JSON.stringify(chosen.rejection)).toBe(true);
  expect(restored.state.players.find(q=>q.id===p.id)?.locationId).toBe('shinto');
  expect(restored.state.cards.find(c=>c.instanceId===src.instanceId)?.zone).toBe('removed_from_game');
  expect(restored.state.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='hand').map(c=>c.definitionId)).toEqual([BERSERKER,BERSERKER]);
  expect(select(p.id,'shinto').ok).toBe(false);
});

it('applies Harmony immediately to two different basics actually played through Fierce March',()=>{
  const {room,p,find,pair,dispatch}=setupLaws();
  const [strength,agility]=pair(true);
  const companion=room.state.cards.find(c=>c!==strength&&c!==agility&&c.ownerPlayerId===p.id&&['hand','deck'].includes(c.zone)&&
    (room.state.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.attributes as string[]).includes('\u529b\u91cf'))!;
  expect(companion).toBeDefined();
  companion.zone='hand';companion.visibility={scope:'owner_only',ownerPlayerId:p.id};
  const flag=find(S2);
  for(const c of [flag,companion])dispatch({type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
  dispatch({type:'confirm_staged_attack'});
  expect(find(S3).zone).toBe('skill');
  dispatch({type:'activate_ability',cardInstanceId:flag.instanceId,abilityId:'sc-hijikata-2.fierce-march'});
  const choice=room.getPlayerView(p.id).pendingDecision!;
  const paidStrength=room.state.cards.find(c=>choice.candidates.includes(c.instanceId)&&
    (room.state.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.attributes as string[]).includes('\u529b\u91cf'))!;
  expect(paidStrength).toBeDefined();
  expect(choice.candidates).toContain(agility!.instanceId);
  dispatch({type:'choose_target',decisionId:choice.id,selectedIds:[paidStrength.instanceId,agility!.instanceId]});
  expect(find(S3).zone).toBe('removed_from_game');
});

it.each(['sincerity','harmony'] as const)('requires a private owner order for simultaneous laws after real Ruler free play (%s first)',which=>{
  const {room,p}=setup([...ids.slice(0,6),'servant.oberon']);
  const s=room.state;
  const oberon=s.players.find(q=>q.servantCardId==='servant.oberon')!;
  const other=s.players.find(q=>q.id!==p.id&&q.id!==oberon.id)!;
  s.round.activePhase='action';s.round.prioritySeat=oberon.seat;
  for(const actor of [p,oberon]){actor.locationId='miyama_town';actor.mana=20;}
  s.eventPlacements=[];s.currentSituationModifiers=[];
  rules.initializeActionTurns(s);
  const eligible=s.cards.filter(c=>c.ownerPlayerId===p.id&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]!.cardType==='basic_attack');
  const attrs=(id:string)=>s.abilityRuntime!.pack.cards[id]!.cardFace.attributes as string[];
  const prior=eligible.find(c=>attrs(c.definitionId).includes('\u529b\u91cf'))!;
  const face=eligible.find(c=>attrs(c.definitionId).includes('\u8fc5\u6377'))!;
  const dark=eligible.find(c=>c!==prior&&c!==face)!;
  for(const card of [prior,face,dark]){expect(card).toBeDefined();card.zone='hand';card.visibility={scope:'owner_only',ownerPlayerId:p.id};}
  function send(playerId:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1]){
    const result=room.dispatchPlayerAction(playerId,cmd);
    expect(result.ok,JSON.stringify({cmd,rejection:result.rejection})).toBe(true);
  }
  function activate(playerId:string,abilityId:string){
    const action=room.getPlayerView(playerId).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===abilityId);
    expect(action,JSON.stringify(room.getPlayerView(playerId).legalActions)).toBeDefined();
    send(playerId,action!);
  }
  function choose(playerId:string,selectedIds:string[]){
    const d=room.getPlayerView(playerId).pendingDecision!;
    expect(d?.candidates).toEqual(expect.arrayContaining(selectedIds));
    send(playerId,{type:'choose_target',decisionId:d.id,selectedIds});
  }
  const bindingCard=s.cards.find(c=>c.ownerPlayerId===oberon.id&&c.definitionId==='servant.oberon.skill.sc-oberon-3')!;
  const companion=s.cards.find(c=>c.ownerPlayerId===oberon.id&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]!.cardType==='basic_attack')!;
  companion.zone='hand';companion.visibility={scope:'owner_only',ownerPlayerId:oberon.id};
  send(oberon.id,{type:'skip_normal_move'});
  for(const card of [bindingCard,companion]) send(oberon.id,{type:'stage_attack_card',cardInstanceId:card.instanceId,faceDown:false});
  send(oberon.id,{type:'confirm_staged_attack'});
  activate(oberon.id,'sc-oberon-3.ruler-binding');
  choose(oberon.id,[p.id,other.id]);
  activate(oberon.id,'sc-oberon-4.ruler-seal-use');
  choose(oberon.id,['free_play_reward']);
  choose(oberon.id,[p.id]);
  choose(p.id,[prior.instanceId]);
  expect(s.abilityRuntime!.cardState[prior.instanceId]).toMatchObject({active:true,faceDown:false});
  s.round.prioritySeat=p.seat;
  send(p.id,{type:'skip_normal_move'});
  send(p.id,{type:'stage_attack_card',cardInstanceId:face.instanceId,faceDown:false});
  send(p.id,{type:'stage_attack_card',cardInstanceId:dark.instanceId,faceDown:true});
  send(p.id,{type:'confirm_staged_attack'});
  const getLaw=(def:string)=>s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===def)!;
  const choice=room.getPlayerView(p.id).pendingDecision;
  expect(choice,JSON.stringify({s2:getLaw(S2).zone,s3:getLaw(S3).zone,lastEvent:s.abilityRuntime!.events.at(-1)})).toBeDefined();
  expect(choice?.candidates).toEqual(expect.arrayContaining([getLaw(S2).instanceId,getLaw(S3).instanceId]));
  expect(room.getPlayerView(oberon.id).pendingDecision).toBeUndefined();
  expect(getLaw(S2).zone).toBe('skill');
  expect(getLaw(S3).zone).toBe('skill');
  const restored=rules.restoreMatchSession(room.serializeSession(),TEST_LAWS);
  expect(restored.getPlayerView(p.id).pendingDecision).toEqual(choice);
  const ownWindow=restored.projectToClientState(p.id).interactionWindows.find(w=>w.id===choice!.id)!;
  expect(ownWindow).toMatchObject({title:'同时违反法度：选择先结算哪一条',kind:'target',min:1,max:1});
  expect(ownWindow.candidates?.map(c=>[c.label,c.kind])).toEqual([['法度：诚','option'],['法度：和','option']]);
  expect(restored.projectToClientState(oberon.id).interactionWindows.some(w=>w.id===choice!.id)).toBe(false);
  const before=restored.getState();
  const submit=(actor:string,selectedIds:string[])=>restored.dispatchPlayerAction(actor,{type:'choose_target',decisionId:choice!.id,selectedIds});
  const sincere=getLaw(S2).instanceId, harmony=getLaw(S3).instanceId;
  const first=which==='sincerity'?sincere:harmony, second=first===sincere?harmony:sincere;
  expect(submit(oberon.id,[first]).ok).toBe(false);
  for(const invalid of [[],[first,second],[dark.instanceId]])expect(submit(p.id,invalid).ok).toBe(false);
  expect(restored.getState()).toEqual(before);
  const result=submit(p.id,[first]);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='law_violated_hand_replaced'&&e.playerId===p.id).map(e=>e.sourceCardId)).toEqual([first,second]);
  for(const law of [sincere,harmony])expect(restored.state.cards.find(c=>c.instanceId===law)?.zone).toBe('removed_from_game');
  const hand=restored.state.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='hand');
  expect(hand.map(c=>c.definitionId)).toEqual([BERSERKER,BERSERKER]);
  expect(hand.every(c=>c.generatedBy===second&&c.visibility.scope==='owner_only')).toBe(true);
  expect(restored.getPlayerView(oberon.id).cards.some(c=>hand.some(h=>h.instanceId===c.instanceId))).toBe(false);
  const final=rules.restoreMatchSession(restored.serializeSession(),TEST_LAWS);
  expect(final.getPlayerView(p.id).pendingDecision).toBeUndefined();
  expect(submit(p.id,[first]).ok).toBe(false);
});

it('grants two new Berserkers on a second violation while the first pair remains in the attack area',()=>{
  const {room,p,src}=setup();
  let s=room.state;
  s.round.activePhase='action';s.round.prioritySeat=p.seat;
  p.locationId='magic_workshop';p.mana=20;p.vp=10;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  const opponents=s.players.filter(q=>q.id!==p.id);
  for(const q of opponents){q.vp=9;q.locationId='magic_workshop';}
  opponents[0]!.vp=2;
  rules.initializeActionTurns(s);
  const go=room.getPlayerView(p.id).legalActions.find(a=>a.type==='normal_move');
  expect(go).toBeDefined();
  if(!go||go.type!=='normal_move')throw new Error('Expected a legal move from workshop to a battlefield');
  opponents[0]!.locationId=go.locationId;
  const send=(cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{
    const result=room.dispatchPlayerAction(p.id,cmd);expect(result.ok,JSON.stringify({cmd,rejection:result.rejection})).toBe(true);
  };
  send(go);
  expect(s.cards.find(c=>c.instanceId===src.instanceId)?.zone).toBe('removed_from_game');
  const hand=()=>s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='hand');
  const first=hand().map(c=>c.instanceId);
  expect(hand().map(c=>c.definitionId)).toEqual([BERSERKER,BERSERKER]);
  send({type:'stage_attack_card',cardInstanceId:first[0]!,faceDown:false});
  send({type:'stage_attack_card',cardInstanceId:first[1]!,faceDown:true});
  const before=rules.restoreMatchSession(room.serializeSession(),TEST_LAWS);
  expect(before.getPlayerView(p.id).legalActions.some(a=>a.type==='confirm_staged_attack')).toBe(true);
  const result=before.dispatchPlayerAction(p.id,{type:'confirm_staged_attack'});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  const restored=rules.restoreMatchSession(before.serializeSession(),TEST_LAWS);
  s=restored.state;
  const second=hand().map(c=>c.instanceId);
  expect(hand().map(c=>c.definitionId)).toEqual([BERSERKER,BERSERKER]);
  expect(new Set([...first,...second]).size).toBe(4);
  expect(s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===S2)?.zone).toBe('removed_from_game');
  expect(s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===S3)?.zone).toBe('skill');
  for(const instanceId of first)expect(s.cards.find(c=>c.instanceId===instanceId)?.zone).toBe('attack_area');
  expect(s.abilityRuntime!.cardState[first[0]!]).toMatchObject({active:true,faceDown:false,paidManaOnPlay:3});
  expect(s.abilityRuntime!.cardState[first[1]!]).toMatchObject({active:false,faceDown:true,paidManaOnPlay:0});
  expect(s.abilityRuntime!.attackPlayFacts!.filter(f=>f.playerId===p.id).map(f=>f.instanceId)).toEqual(first);
  expect(s.abilityRuntime!.events.filter(e=>e.type==='law_violated_hand_replaced'&&e.playerId===p.id).map(e=>e.abilityId)).toEqual([
    'sc-hijikata-1.law-of-discipline','sc-hijikata-2.law-of-sincerity',
  ]);
  for(const viewer of [opponents[0]!.id,'spectator:dev'])
    expect(restored.getPlayerView(viewer).cards.some(c=>second.includes(c.instanceId)||c.instanceId===first[1])).toBe(false);
  expect(restored.dispatchPlayerAction(p.id,{type:'confirm_staged_attack'}).ok).toBe(false);
});
