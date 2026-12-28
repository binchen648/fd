import { expect,it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { literalPrintedPower } from '../../src/ability/ryougi-cutting-capability';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { finishOpening, humans, referenceSevenServants, type Session, player, card, dispatch, playPair, activate, choose } from '../acceptance/seven-roster-test-helpers';
const master='master.shiki-ryougi', S2=master+'.skill.s2',S3=master+'.skill.s3',ABILITY='cutting-printed-power-pair-discard';
const auth={persistenceSecret:'ryougi-cutting-contract',persistenceScope:'ryougi-cutting-contract'};
function start(withProtection=false,zero=false){
  const room=createMatchSession({...auth,seed:73,eventPoolId:'event-set.witch_on_the_holy_night',humanPlayerIds:humans,preserveRosterOrder:true,
    startingMasterIds:[master,'master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:withProtection?[referenceSevenServants[0],'servant.bedivere',...referenceSevenServants.slice(2)]:zero?[referenceSevenServants[0],'servant.hokusai',...referenceSevenServants.slice(2)]:referenceSevenServants});
  finishOpening(room);
  const s=room.state;
  expect(s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId===S2&&c.zone==='skill')).toHaveLength(1);
  expect(s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId===S3&&c.zone==='skill')).toHaveLength(1);
  const placements=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_battlefield']);
  if(placements.length)moveEventRuleCandidates(s,s.abilityRuntime!.pack,placements.map(c=>c.token),'event_discard');
  s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  advanceAbilityPhase(s,'advance',2);
  for(const p of s.players){p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':p.id==='p3'?'shinto':'magic_workshop';p.mana=12;}
  if(withProtection){
    s.round.prioritySeat=2;
    const oath=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.bedivere.skill.sc-bedivere-2')!;
    expect(oath).toBeDefined();
    activate(room,'p2',oath.instanceId,'sc-bedivere-2.guardian-oath');
    choose(room,'p2',[room.getPlayerView('p2').pendingDecision!.candidates[0]!]);
  }
  advanceAbilityPhase(room.state,'action');
  room.state.round.prioritySeat=1;room.state.round.startingSeat=1;
  return room;
}
const physical=(room:Session,id:string)=>room.state.cards.find(c=>c.definitionId===id&&c.ownerPlayerId==='p1')!.instanceId;
function stageAdditional(room:Session,both:boolean){
  const id=physical(room,S2);
  dispatch(room,'p1',{type:'skip_normal_move'});
  expect(room.getPlayerView('p1').legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===id)).toBe(false);
  for(let i=0;i<2;i++){
    const a=room.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&!!a.faceDown===(i===0)&&card(room,a.cardInstanceId).zone==='hand'&&room.state.abilityRuntime!.pack.cards[card(room,a.cardInstanceId).definitionId]?.cardFace.cost===0);
    expect(a).toBeDefined();
    dispatch(room,'p1',a!);
  }
  player(room,'p1').mana=7;
  expect(room.getPlayerView('p1').legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===id)).toBe(false);
  player(room,'p1').mana=8;
  dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:id});
  if(both)dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:physical(room,S3)});
  dispatch(room,'p1',{type:'confirm_staged_attack'});
  return id;
}
it.each([false,true])('Cutting: real game-start provision and shared additional batch charge (Grasp=%s)',both=>{
  const room=start(),id=stageAdditional(room,both);
  expect(card(room,id).zone).toBe('attack_area');
  expect(player(room,'p1').mana).toBe(both?3:6);
  expect(room.state.abilityRuntime!.cardState[id]?.paidManaOnPlay).toBe(both?4:2);
  expect(room.state.abilityRuntime!.cardState[id]?.jointPlayPower).toBeUndefined();
});

function prepareCombat(kind:'match'|'mismatch'|'empty',withProtection=false){
  const room=start(withProtection),sourceId=stageAdditional(room,false);
  const r=room.state.abilityRuntime!, definition=(id:string)=>r.pack.cards[card(room,id).definitionId];
  room.state.round.prioritySeat=player(room,'p2').seat;
  dispatch(room,'p2',{type:'skip_normal_move'});
  const target=room.state.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='hand'&&r.pack.cards[c.definitionId]?.cardType==='basic_attack'&&r.pack.cards[c.definitionId]?.cardFace.cost===0&&
    room.state.cards.some(b=>b.ownerPlayerId==='p2'&&b.zone==='deck'&&r.pack.cards[b.definitionId]?.cardFace.basePower===r.pack.cards[c.definitionId]?.cardFace.basePower))!;
  expect(target).toBeDefined();
  const targetId=target.instanceId;
  playPair(room,'p2',targetId);
  const s=room.state;
  const playerDeck=s.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone==='deck');
  const printed=definition(targetId).cardFace.basePower;
  const bottom=playerDeck.find(c=>typeof definition(c.instanceId).cardFace.basePower==='number' &&
    (kind==='match'?definition(c.instanceId).cardFace.basePower===printed:definition(c.instanceId).cardFace.basePower!==printed))!;
  expect(bottom).toBeDefined();
  const bottomId=bottom.instanceId;
  // Set the deterministic bottom position among genuine original deck entities.
  s.cards.splice(s.cards.indexOf(bottom),1);s.cards.push(bottom);
  if(kind==='empty')for(const c of playerDeck)c.zone='discard';
  // Power modifier changes current power, but not the immutable printed face.
  s.abilityRuntime!.cardState[targetId]!.permanentPowerBonus=10;
  advanceAbilityPhase(s,'battle');
  s.round.prioritySeat=player(room,'p1').seat;s.round.startingSeat=player(room,'p1').seat;
  return {room,sourceId,targetId,bottomId};
}
it.each(['match','mismatch','empty'] as const)('Cutting: exact printed-power comparison for physical attack and owner deck bottom (%s)',kind=>{
  let {room,sourceId,targetId,bottomId}=prepareCombat(kind);
  activate(room,'p1',sourceId,ABILITY);
  const pending=room.getPlayerView('p1').pendingDecision!;
  expect(pending.candidates).toContain(targetId);
  expect(pending.candidates).not.toContain(sourceId);
  expect(pending.candidates).not.toContain(bottomId);
  for (const audience of ['p3','spectator:cutting']) {
    const view=room.projectToClientState(audience).view;
    expect(view.pendingDecision?.candidates??[]).not.toContain(bottomId);
    expect(view.pendingDecision?.candidates??[]).not.toContain(targetId);
  }
  if(kind==='match'){
    room=restoreMatchSession(room.serializeSession(),auth);
    expect(room.getPlayerView('p1').pendingDecision).toEqual(pending);
  }
  choose(room,'p1',[targetId]);
  expect(card(room,targetId).zone).toBe(kind==='match'?'discard':'attack_area');
  expect(card(room,bottomId).zone).toBe(kind==='mismatch'?'deck':'discard');
  const used=room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:sourceId,abilityId:ABILITY});
  expect(used.ok).toBe(false);
});

it('Cutting: a real Bedivere Guardian Oath protects the other attack and bottom',()=>{
  const {room,sourceId,targetId,bottomId}=prepareCombat('match',true);
  activate(room,'p1',sourceId,ABILITY);
  expect(room.getPlayerView('p1').pendingDecision?.candidates).not.toContain(targetId);
  const pending=room.getPlayerView('p1').pendingDecision!;
  expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:[targetId]}).ok).toBe(false);
  expect(card(room,targetId).zone).toBe('attack_area');expect(card(room,bottomId).zone).toBe('deck');
});
it.each(['remote','closed'] as const)('Cutting: current target %s after offer is rejected without either discard',kind=>{
  const {room,sourceId,targetId,bottomId}=prepareCombat('match');
  activate(room,'p1',sourceId,ABILITY);
  const pending=room.getPlayerView('p1').pendingDecision!;
  expect(pending.candidates).toContain(targetId);
  if(kind==='remote')player(room,'p2').locationId='shinto';
  else room.state.abilityRuntime!.cardState[targetId]!.active=false;
  expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:[targetId]}).ok).toBe(false);
  expect(card(room,targetId).zone).toBe('attack_area');expect(card(room,bottomId).zone).toBe('deck');
});

it('Cutting: two real Outer God Life copies with printed zero match despite the separate +6 total-power effect',()=>{
  const room=start(false,true),sourceId=stageAdditional(room,false);
  const owner='p2', def='servant.hokusai.skill.sc-hokusai-4';
  const pair=room.state.cards.filter(c=>c.ownerPlayerId===owner&&c.definitionId===def&&['hand','deck'].includes(c.zone));
  expect(pair).toHaveLength(2);
  const [attack,remaining]=pair;
  attack!.zone='hand';attack!.visibility={scope:'owner_only',ownerPlayerId:owner};
  remaining!.zone='deck';remaining!.visibility={scope:'owner_only',ownerPlayerId:owner};
  const attackId=attack!.instanceId,bottomId=remaining!.instanceId;
  room.state.round.prioritySeat=player(room,owner).seat;
  dispatch(room,owner,{type:'skip_normal_move'});
  playPair(room,owner,attackId);
  const s=room.state, bottom=card(room,bottomId);
  expect(bottom.zone).toBe('deck');
  s.cards.splice(s.cards.indexOf(bottom),1);s.cards.push(bottom);
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;s.round.startingSeat=1;
  expect(literalPrintedPower(s.abilityRuntime!.pack.cards[def])).toBe(0);
  const unknown=s.abilityRuntime!.pack.cards['servant.oberon.skill.sc-oberon-4']!;
  expect(unknown).toBeDefined();expect(literalPrintedPower(unknown)).toBeUndefined();
  expect(literalPrintedPower(undefined)).toBeUndefined();
  activate(room,'p1',sourceId,ABILITY);choose(room,'p1',[attackId]);
  expect(card(room,attackId).zone).toBe('discard');expect(card(room,bottomId).zone).toBe('discard');
});
