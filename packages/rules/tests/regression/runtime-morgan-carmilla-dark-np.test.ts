import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import { MORGAN_AVALON_ABILITY } from '../../src/ability/morgan-avalon-advance';
import { MORGAN_IDEAL, MORGAN_IDEAL_RECEIPT } from '../../src/ability/morgan-ideal-removals';

const carmillaSkill = 'servant.carmilla.skill.sc-carmilla-2';
const torture = carmillaSkill + '.activate-opponent-dark-attack';
const auth = { persistenceSecret: 'morgan-torture-roster-regression', persistenceScope: 'morgan-torture-roster' };
const roster = ['servant.morgan', 'servant.carmilla', 'servant.sasaki', 'servant.darius', 'servant.stheno', 'servant.hassan', 'servant.melusine'];
const humans = Array.from({length:7}, (_,i) => 'p'+(i+1));

it.each(['activated', 'declined', 'merely-exposed', 'seal-protected'] as const)('does not count a borrowed or merely exposed attack after Morgan wins (%s)', mode => {
  let room = afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceSevenMasters, ...auth, startingServantIds: roster, humanPlayerIds: humans, seed: mode === 'seal-protected' ? 8839 : 8832 }));
  let s = room.state;
  expect(s.players).toHaveLength(7);
  const morgan = s.players.find(p => p.servantCardId === 'servant.morgan')!;
  const carmilla = s.players.find(p => p.servantCardId === 'servant.carmilla')!;
  const byDef = (id:string, owner:string) => s.cards.find(c => c.definitionId === id && c.ownerPlayerId === owner)!;
  const idealId = byDef(MORGAN_IDEAL, morgan.id).instanceId;
  const targetId = s.cards.find(c => c.ownerPlayerId === morgan.id && ['hand','deck'].includes(c.zone) &&
    s.abilityRuntime!.pack.cards[c.definitionId]!.cardType === 'basic_attack' &&
    (s.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.attributes as string[]).includes('魔术'))!.instanceId;
  const carmillaId = byDef(carmillaSkill, carmilla.id).instanceId;
  const dispatch = (p:string, command: Parameters<typeof room.dispatchPlayerAction>[1]) => {
    const result = room.dispatchPlayerAction(p, command);
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  };
  for (let i = 0; i < 35 && s.round.activePhase === 'round_start'; i++) {
    const w = s.abilityRuntime!.responseWindows[0]!;
    expect(w).toBeDefined(); dispatch(w.controllerId,{type:'decline_this_window',windowId:w.id});
  }
  const round = s.round.roundNumber;
  advanceAbilityPhase(s,'advance',round);
  s.round.prioritySeat = morgan.seat;
  const seal = room.getPlayerView(morgan.id).legalActions.find(a => a.type === 'activate_ability' && a.abilityId === MORGAN_AVALON_ABILITY);
  expect(seal).toBeDefined();
  dispatch(morgan.id, seal!);
  advanceAbilityPhase(s,'action',round);
  s.eventPlacements=[]; s.currentSituationModifiers=[];
  for (const p of s.players) {
    p.locationId = [morgan.id,carmilla.id].includes(p.id) ? 'miyama_town' : 'magic_workshop';
    p.mana = 24;
  }
  initializeActionTurns(s);
  function play(actor:{id:string;seat:number}, skillId:string, dark:boolean, best:boolean) {
    const basics = s.cards.filter(c => c.ownerPlayerId === actor.id && ['hand','deck'].includes(c.zone)
      && s.abilityRuntime!.pack.cards[c.definitionId]!.cardType === 'basic_attack' &&
      (best ? (s.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.attributes as string[]).includes('魔术')
        : (s.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.attributes as string[]).includes('力量')))
      .sort((a,b) => (best ? -1:1) * (Number(s.abilityRuntime!.pack.cards[a.definitionId]!.cardFace.basePower)
        - Number(s.abilityRuntime!.pack.cards[b.definitionId]!.cardFace.basePower)));
    expect(basics[0]).toBeDefined();
    const basic = best ? s.cards.find(c=>c.instanceId===targetId)! : basics[0]!;
    basic.zone='hand'; basic.visibility = {scope:'owner_only',ownerPlayerId:actor.id};
    s.round.prioritySeat=actor.seat;
    dispatch(actor.id,{type:'skip_normal_move'});
    if(best) expect(room.getPlayerView(actor.id).legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===idealId&&a.faceDown)).toBe(false);
    dispatch(actor.id,{type:'stage_attack_card',cardInstanceId:skillId,faceDown:false});
    dispatch(actor.id,{type:'stage_attack_card',cardInstanceId:basic.instanceId,faceDown:dark});
    dispatch(actor.id,{type:'confirm_staged_attack'});
  }
  play(morgan,idealId,true,true);
  play(carmilla,carmillaId,false,false);
  expect(s.abilityRuntime!.attackPlayFacts!.find(c => c.instanceId === targetId)).toMatchObject({faceDown:true, playerId:morgan.id});
  expect(room.getPlayerView(carmilla.id).cards.some(c => c.instanceId === targetId)).toBe(false);
  if(mode==='seal-protected'){
    expect(morgan.masterCardId).toBe('master.gatou');
    s.round.prioritySeat=morgan.seat;
    const reinforcement=room.getPlayerView(morgan.id).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId==='command-spell.power-victory');
    expect(reinforcement).toBeDefined(); dispatch(morgan.id,reinforcement!);
  }
  advanceAbilityPhase(s,'battle',round);
  s.round.prioritySeat=carmilla.seat;
  if (mode === 'activated') {
    dispatch(carmilla.id,{type:'activate_ability',cardInstanceId:carmillaId,abilityId:torture});
    const decision = room.getPlayerView(carmilla.id).pendingDecision!;
    expect(decision.candidates).toEqual(['hidden-field-'+s.cards.findIndex(c => c.instanceId === targetId)]);
    expect(room.getPlayerView(morgan.id).pendingDecision).toBeUndefined();
    room=restoreMatchSession(room.serializeSession(),auth); s=room.state;
    dispatch(carmilla.id,{type:'choose_target',decisionId:decision.id,selectedIds:decision.candidates});
    expect(s.abilityRuntime!.cardState[targetId]).toMatchObject({active:true,faceDown:false});
    expect(s.cards.find(c=>c.instanceId===targetId)).toMatchObject({controllerPlayerId:carmilla.id,ownerPlayerId:morgan.id});
    expect(getEffectiveCardAttributes(s,targetId)).not.toContain('宝具');
    room=restoreMatchSession(room.serializeSession(),auth); s=room.state;
  } else if (mode === 'declined') {
    dispatch(carmilla.id,{type:'activate_ability',cardInstanceId:carmillaId,abilityId:torture});
    const choice = room.getPlayerView(carmilla.id).pendingDecision!;
    dispatch(carmilla.id,{type:'choose_target',decisionId:choice.id,selectedIds:[]});
    expect(room.getPlayerView(carmilla.id).cards.some(c=>c.instanceId===targetId)).toBe(false);
  } else if (mode === 'merely-exposed') {
    // At this deterministic checkpoint the card identity has been observed, without an activation.
    const c=s.cards.find(c=>c.instanceId===targetId)!;
    c.visibility={scope:'public'};
    (s.abilityRuntime!.cardExposureLedger ??= []).push({instanceId:targetId,definitionId:c.definitionId,
      ownerPlayerId:morgan.id,scope:'public',viewerIds:[],ownerNotified:true,firstExposedRound:round});
    expect(s.abilityRuntime!.cardState[targetId]).toMatchObject({active:false,faceDown:true});
    expect(room.getPlayerView(carmilla.id).legalActions.some(a=>a.type==='activate_ability'&&a.abilityId===torture)).toBe(false);
  } else {
    expect(room.getPlayerView(carmilla.id).legalActions.some(a=>a.type==='activate_ability'&&a.abilityId===torture)).toBe(false);
    const denied=room.dispatchPlayerAction(carmilla.id,{type:'activate_ability',cardInstanceId:carmillaId,abilityId:torture});
    expect(denied.ok).toBe(false);
    expect(s.abilityRuntime!.cardState[targetId]).toMatchObject({active:false,faceDown:true});
  }
  for(let i=0;i<7 && s.round.activePhase==='battle';i++){
    const participant=s.players.find(p=>p.seat===s.round.prioritySeat)!;
    const result=room.passPriority(participant.id);
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  if(s.round.activePhase==='battle') expect(room.runUntilHumanInputOrRoundEnd()).toBe('round_end');
  expect(room.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toEqual([morgan.id]);
  if(mode==='seal-protected'){
    expect(room.state.abilityRuntime!.events.filter(e=>e.type==='command_spell_victory_reward'&&e.playerId===morgan.id)).toMatchObject([{delta:2}]);
  }
  const evidence=room.state.abilityRuntime!.events.filter(e=>e.type===MORGAN_IDEAL_RECEIPT);
  expect(evidence).toMatchObject([{playerId:morgan.id,cardInstanceId:idealId,details:{basis:'avalon',definitionId:MORGAN_IDEAL}}]);
  expect(room.state.cards.find(c=>c.instanceId===idealId)?.zone).toBe('removed_from_game');
  expect(room.state.cards.find(c=>c.instanceId===targetId)?.zone).not.toBe('removed_from_game');
  const restored=restoreMatchSession(room.serializeSession(),auth);
  expect(restored.state.abilityRuntime!.events.filter(e=>e.type===MORGAN_IDEAL_RECEIPT)).toEqual(evidence);
});
