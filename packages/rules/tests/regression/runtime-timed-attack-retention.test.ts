import { expect, it } from 'vitest';
import { createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { loadAuthoringJson } from '../../src/ability/loader';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import irisviel from '../../../../data/authoring-candidates/master-legacy-ascensions/master.irisviel.ascension.card.json';
import kaynethPartial from '../../../../data/authoring-candidates/master-legacy-ascensions/master.kayneth.ascension.card.json';

import {
  hasTimedAttackRetention, installTimedAttackRetention, IRISVIEL_RETAIN_ATTACK, IRISVIEL_MAGIC_ATTACK, KAYNETH_RETAIN_ATTACK,
  shouldKeepTimedAttackAtCleanup, timedAttackRetentionCandidates,
} from '../../src/ability/timed-attack-retention';
import { advanceAbilityPhase, calculateCardPower, initializeAbilityRuntime, initializeActionTurns, projectAbilityState } from '../../src/ability/interpreter';

function setup(abilityId: string) {
  const masterId = abilityId === IRISVIEL_RETAIN_ATTACK ? 'master.irisviel' : 'master.kayneth';
  const action = abilityId === IRISVIEL_RETAIN_ATTACK;
  const room = createMatchSession({ seed: 72, startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, humanPlayerIds: ['p1','p2','p3','p4','p5','p6','p7'], restorePackKind: 'trusted_authoring_fixture' });
  const state=room.state, p=state.players[0]!, foreign=state.players[1]!;
  p.masterCardId=masterId;
  state.round.activePhase=action?'action':'cleanup';
  state.round.prioritySeat=p.seat;
  p.locationId='miyama_town';
  const providerDef=masterId+'.skill.ascension', src='test-provider';
  const { verification: _unfinished, ...kayneth } = kaynethPartial;
  // Exercise only the executable retention clause; this partial archive is not admitted.
  const candidate = loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:masterId,cards:[action?irisviel:kayneth]});
  expect(candidate.report).toEqual([]);
  const existing=state.abilityRuntime!.pack;
  delete state.abilityRuntime;
  initializeAbilityRuntime(state,{...existing,cards:{...existing.cards,[providerDef]:{...candidate.cards[providerDef]!,ownerId:masterId}}});
  state.eventPlacements=[];
  state.currentSituationModifiers=[];
  state.modeState={...state.modeState,closedLocations:[],cardPlayForbids:[],actionTurns:{version:1,round:1,byPlayer:{[p.id]:{movement:'skipped',regularPlay:'pending'}}}};
  state.cards.push({instanceId:src,definitionId:providerDef,ownerPlayerId:p.id,controllerPlayerId:p.id,zone:action?'attack_area':'skill',visibility:{scope:'public'}});
  state.abilityRuntime!.cardState[src]={active:action,faceDown:false,playedRound:1,playedAtSequence:90};
  const attacks = state.cards.filter(c=>c.ownerPlayerId===p.id&&existing.cards[c.definitionId]?.cardType==='basic_attack').slice(0,4);
  expect(attacks).toHaveLength(4);
  const [target, hidden, prior, native]=attacks as [typeof attacks[number],typeof attacks[number],typeof attacks[number],typeof attacks[number]];
  for (const [i,c] of attacks.entries()) {
    c.zone='attack_area';
    c.visibility=i===1?{scope:'owner_only',ownerPlayerId:p.id}:{scope:'public'};
    state.abilityRuntime!.cardState[c.instanceId]={active:i!==1,faceDown:i===1,playedRound:i===2?0:1,playedAtSequence:100+i,...(i===3?{residualUntilBattleLoss:true}:{})};
  }
  const other=state.cards.find(c=>c.ownerPlayerId===foreign.id&&existing.cards[c.definitionId]?.cardType==='basic_attack')!;
  other.zone='attack_area';
  other.visibility={scope:'public'};
  state.abilityRuntime!.cardState[other.instanceId]={active:true,faceDown:false,playedRound:1,playedAtSequence:105};
  return { room,state,p,foreign,src,target,hidden,prior,native,other };
}

it.each([IRISVIEL_RETAIN_ATTACK,KAYNETH_RETAIN_ATTACK])('physical one-round retention through real cleanup and signed restore, %s', abilityId=>{
  const {room,state,p,foreign,src,target,hidden,prior,native,other}=setup(abilityId);
  const candidates=timedAttackRetentionCandidates(state,src,p.id,abilityId);
  expect(candidates).toEqual([target.instanceId]);
  for (const id of [hidden.instanceId,prior.instanceId,native.instanceId,other.instanceId]) {
    expect(installTimedAttackRetention(state,src,p.id,abilityId,[id])).toBe(false);
  }
  expect(installTimedAttackRetention(state,src,foreign.id,abilityId,[target.instanceId])).toBe(false);
  expect(installTimedAttackRetention(state,src,p.id,abilityId,[target.instanceId,target.instanceId])).toBe(false);
  const send = (actor: string, action: Parameters<typeof room.dispatchPlayerAction>[1]) => {
    const result=room.dispatchPlayerAction(actor,action);
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  if (abilityId===IRISVIEL_RETAIN_ATTACK) send(p.id,{type:'activate_ability',cardInstanceId:src,abilityId});
  else {
    advanceAbilityPhase(state,'cleanup');
    const w=state.abilityRuntime!.responseWindows.find(entry=>entry.controllerId===p.id)!;
    expect(w).toBeDefined();
    send(p.id,{type:'resolve_response',windowId:w.id,cardInstanceId:src,abilityId});
  }
  const d=state.abilityRuntime!.pendingDecision!;
  expect(d).toMatchObject({controllerId:p.id,candidates:[target.instanceId]});
  expect(room.dispatchPlayerAction(foreign.id,{type:'choose_target',decisionId:d.id,selectedIds:[target.instanceId]}).ok).toBe(false);
  send(p.id,{type:'choose_target',decisionId:d.id,selectedIds:[target.instanceId]});
  expect(installTimedAttackRetention(state,src,p.id,abilityId,[target.instanceId])).toBe(false);
  if (abilityId===IRISVIEL_RETAIN_ATTACK) {
    state.round.activePhase='battle';
    expect(room.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:src,abilityId:'irisviel.ascension.magic-power'}).ok).toBe(false);
  }
  expect(projectAbilityState(state,foreign.id).cards.find(c=>c.instanceId===target.instanceId)?.residual).toMatchObject({cleanupPolicy:'expire_after_duration'});
  expect(shouldKeepTimedAttackAtCleanup(state,target)).toBe(true);
  expect(hasTimedAttackRetention(state,target)).toBe(true);
  const resumed=restoreMatchSession(room.serializeSession(),{restorePackKind:'trusted_authoring_fixture'});
  const st=resumed.state;
  const retained=()=>st.cards.find(c=>c.instanceId===target.instanceId)!;
  expect(shouldKeepTimedAttackAtCleanup(st,retained())).toBe(true);
  st.round.activePhase='cleanup';
  expect(resumed.runUntilHumanInputOrRoundEnd()).toBe('round_end');
  expect(retained().zone).toBe('attack_area');
  st.round.roundNumber++;
  st.round.activePhase='cleanup';
  expect(hasTimedAttackRetention(st,retained())).toBe(true);
  expect(shouldKeepTimedAttackAtCleanup(st,retained())).toBe(false);
  expect(timedAttackRetentionCandidates(st,src,p.id,abilityId)).not.toContain(target.instanceId);
  expect(resumed.runUntilHumanInputOrRoundEnd()).toBe('round_end');
  expect(retained().zone).toBe('discard');
  expect(hasTimedAttackRetention(st,retained())).toBe(false);
});

it('does not reattach an earlier effect if a same physical card is closed then replayed with a new play sequence',()=>{
  const {state,p,src,target}=setup(IRISVIEL_RETAIN_ATTACK);
  expect(installTimedAttackRetention(state,src,p.id,IRISVIEL_RETAIN_ATTACK,[target.instanceId])).toBe(true);
  const cs=state.abilityRuntime!.cardState[target.instanceId]!;
  cs.active=false;
  expect(hasTimedAttackRetention(state,target)).toBe(false);
  cs.active=true;
  cs.playedAtSequence=900;
  expect(hasTimedAttackRetention(state,target)).toBe(false);
});

it('Irisviel adds Magic without replacing attributes and gains +1 power for her active attacks only; modes share a round limit',()=>{
  const {room,state,p,foreign,src,target,hidden,other}=setup(IRISVIEL_RETAIN_ATTACK);
  state.round.activePhase='battle';
  state.round.prioritySeat=p.seat;
  const old= getEffectiveCardAttributes(state,target.instanceId);
  const rival= getEffectiveCardAttributes(state,other.instanceId);
  const facedown= getEffectiveCardAttributes(state,hidden.instanceId);
  const power=(viewer:string,id:string)=>projectAbilityState(state,viewer).cards.find(c=>c.instanceId===id)?.currentPower;
  const before=power(p.id,target.instanceId)!;
  const rivalPower=power(foreign.id,other.instanceId)!;
  const ok=room.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:src,abilityId:'irisviel.ascension.magic-power'});
  expect(ok.ok,JSON.stringify(ok.rejection)).toBe(true);
  expect(getEffectiveCardAttributes(state,target.instanceId).sort()).toEqual([...new Set([...old,'魔术'])].sort());
  expect(power(p.id,target.instanceId)).toBe(before+1);
  expect(getEffectiveCardAttributes(state,other.instanceId)).toEqual(rival);
  expect(power(foreign.id,other.instanceId)).toBe(rivalPower);
  expect(getEffectiveCardAttributes(state,hidden.instanceId)).toEqual(facedown);
  state.round.activePhase='action';
  expect(room.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:src,abilityId:IRISVIEL_RETAIN_ATTACK}).ok).toBe(false);
});

it.each(['decline','select-none','select-one'] as const)('Kayneth owner can %s without retaining any unselected eligible cards',mode=>{
  const {room,state,p,src,target,prior}=setup(KAYNETH_RETAIN_ATTACK);
  state.abilityRuntime!.cardState[prior.instanceId]!.playedRound=state.round.roundNumber;
  advanceAbilityPhase(state,'cleanup');
  const w=state.abilityRuntime!.responseWindows.find(entry=>entry.controllerId===p.id)!;
  expect(w).toBeDefined();
  const send = (action: Parameters<typeof room.dispatchPlayerAction>[1]) => {
    const result=room.dispatchPlayerAction(p.id,action);
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  if (mode==='decline') send({type:'decline_this_window',windowId:w.id});
  else {
    send({type:'resolve_response',windowId:w.id,cardInstanceId:src,abilityId:KAYNETH_RETAIN_ATTACK});
    const d=state.abilityRuntime!.pendingDecision!;
    expect(d).toMatchObject({controllerId:p.id,min:0,max:2});
    expect([...d.candidates].sort()).toEqual([prior.instanceId,target.instanceId].sort());
    send({type:'choose_target',decisionId:d.id,selectedIds:mode==='select-one'?[target.instanceId]:[]});
  }
  expect(hasTimedAttackRetention(state,target)).toBe(mode==='select-one');
  expect(hasTimedAttackRetention(state,prior)).toBe(false);
});

it.each(['hidden', 'foreign-controller', 'discarded', 'altered-clause-shape'] as const)('does not offer Kayneth retention from a %s innate source', mode => {
  const { state, p, foreign, src } = setup(KAYNETH_RETAIN_ATTACK);
  const source = state.cards.find(card => card.instanceId === src)!;
  if (mode === 'hidden') state.abilityRuntime!.cardState[src]!.faceDown = true;
  if (mode === 'foreign-controller') source.controllerPlayerId = foreign.id;
  if (mode === 'discarded') source.zone = 'discard';
  if (mode === 'altered-clause-shape') {
    const ability = state.abilityRuntime!.pack.cards[source.definitionId]!.abilities[0]!;
    ability.conditions = ability.conditions.slice(0, 1);
  } else {
    expect(timedAttackRetentionCandidates(state, src, p.id, KAYNETH_RETAIN_ATTACK)).toEqual([]);
  }
  advanceAbilityPhase(state, 'cleanup');
  expect(state.abilityRuntime!.responseWindows.flatMap(w => w.choices).some(r => r.cardInstanceId === src)).toBe(false);
});

// Unmodified production pack, real Shakespeare unlock, then real attack play.
const formalAuth = {persistenceSecret:'irisviel-active-source',persistenceScope:'formal-irisviel'};
function formalLifeGrant() {
  const room=createPostOpeningSession({...formalAuth,seed:63,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.irisviel','master.shinji','master.kiritsugu','master.maiya','master.kayneth','master.gatou','master.olga-marie'],
    startingServantIds:['servant.shakespeare',...referenceSevenServants.slice(1)]});
  const s=room.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  for(const p of s.players){p.locationId=p.seat<=2?'miyama_town':'shinto';p.mana=12;}
  advanceAbilityPhase(s,'action',2);s.round.prioritySeat=1;initializeActionTurns(s);
  const unlock=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  const use=room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:unlock.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  expect(use.ok,JSON.stringify(use.rejection)).toBe(true);
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.irisviel.skill.ascension')!;
  expect(source).toMatchObject({zone:'skill',generatedBy:unlock.instanceId,visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
  expect(s.abilityRuntime!.cardState[source.instanceId]).toMatchObject({active:false,faceDown:false});
  return {room,id:source.instanceId};
}
type LifeRoom=ReturnType<typeof formalLifeGrant>['room'];
const lifeCommand=(id:string)=>({type:'activate_ability' as const,cardInstanceId:id,abilityId:IRISVIEL_MAGIC_ATTACK});
function lifeBattle(room:LifeRoom) {advanceAbilityPhase(room.state,'battle',2);room.state.round.prioritySeat=1;}
function checkUnavailableLifeGrant(room:LifeRoom,id:string){
  const cmd=lifeCommand(id);
  const offered=room.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===id&&a.abilityId===cmd.abilityId);
  const before=JSON.stringify(room.state);
  const result=room.dispatchPlayerAction('p1',cmd);
  expect({offered,accepted:result.ok}).toEqual({offered:false,accepted:false});
  expect(JSON.stringify(room.state)).toBe(before);
}
function playFormalLifeGrant(room:LifeRoom,id:string){
  const s=room.state;
  const basic=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  expect(basic).toBeDefined();
  const send=(cmd:Parameters<LifeRoom['dispatchPlayerAction']>[1])=>{
    const r=room.dispatchPlayerAction('p1',cmd);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  };
  send({type:'skip_normal_move'});
  for(const cardInstanceId of [id,basic.instanceId])send({type:'stage_attack_card',cardInstanceId});
  send({type:'confirm_staged_attack'});
  expect(s.cards.find(c=>c.instanceId===id)).toMatchObject({zone:'attack_area',visibility:{scope:'public'}});
  expect(s.abilityRuntime!.cardState[id]).toMatchObject({active:true,faceDown:false});
  expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===id&&!f.faceDown)).toBe(true);
  return basic.instanceId;
}
it.each(['skill','hand'] as const)('formal Life Grant is unavailable before actual play from %s, including forced submission',zone=>{
  const {room,id}=formalLifeGrant();
  // Hand is a bounded zone variant of the real generated instance, not a fabricated card.
  room.state.cards.find(c=>c.instanceId===id)!.zone=zone;
  lifeBattle(room);checkUnavailableLifeGrant(room,id);
},30000);
it('formal Life Grant is available only after real confirmed play; a restored active source gains magic and power',()=>{
  const {room,id}=formalLifeGrant();
  const face=room.state.abilityRuntime!.pack.cards['master.irisviel.skill.ascension']!.cardFace;
  expect(face).toMatchObject({typeLabel:'魔术',attributes:['魔术'],cost:2,basePower:4});
  const target=playFormalLifeGrant(room,id);lifeBattle(room);
  const restored=restoreMatchSession(room.serializeSession(),formalAuth);
  const s=restored.state,cmd=lifeCommand(id);
  expect(restored.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(cmd));
  const before=calculateCardPower(s,target).value;
  const sourceBefore=calculateCardPower(s,id).value;
  expect(getEffectiveCardAttributes(s,id)).toEqual(['魔术']);
  const result=restored.dispatchPlayerAction('p1',cmd);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(getEffectiveCardAttributes(s,target)).toContain('魔术');
  expect(calculateCardPower(s,target).value).toBe(before+1);
  expect(getEffectiveCardAttributes(s,id)).toEqual(['魔术']);
  expect(calculateCardPower(s,id).value).toBe(sourceBefore+1);
},30000);
it.each(['inactive','facedown','discard'] as const)('rejects the previously played formal Life Grant on %s source state',condition=>{
  const {room,id}=formalLifeGrant();playFormalLifeGrant(room,id);lifeBattle(room);
  // Bounded stale-command case after a genuine play; test source-state gate directly.
  const cs=room.state.abilityRuntime!.cardState[id]!;
  if(condition==='inactive')cs.active=false;
  if(condition==='facedown')cs.faceDown=true;
  if(condition==='discard'){cs.active=false;room.state.cards.find(c=>c.instanceId===id)!.zone='discard';}
  checkUnavailableLifeGrant(room,id);
},30000);