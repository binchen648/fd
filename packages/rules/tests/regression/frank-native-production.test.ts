import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { dispatchAbilityCommand,getLegalActions,initializeActionTurns,committedPrintedAttackManaForPlayers } from '../../src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { finishOpening,humans } from '../acceptance/seven-roster-test-helpers';
import { timingById } from '../../src/ai/roster';

const auth={persistenceSecret:'frank-prod-admission',persistenceScope:'frank-prod-admission'};
function fixture(skill:number) {
  const session=createMatchSession({...auth,seed:394,preserveRosterOrder:true,humanPlayerIds:humans,startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.frank','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],randomizeInitialSeats:false});
  finishOpening(session);
  const s=session.state,actor=s.players[0]!;
  expect(actor.servantCardId).toBe('servant.frank');
  actor.mana=skill===1?4:20;actor.locationId='miyama_town';
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
  const source=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId==='servant.frank.skill.sc-frank-'+skill)!;
  expect(source?.zone).toBe('skill');
  const send=(id:string,command:Parameters<typeof dispatchAbilityCommand>[2])=>{
    const result=dispatchAbilityCommand(s,id,command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  const play=(id:string,sourceId:string)=>{
    const p=s.players.find(p=>p.id===id)!;
    Object.assign(s.round,{activePhase:'action',prioritySeat:p.seat,startingSeat:p.seat});
    initializeActionTurns(s);send(id,{type:'skip_normal_move'});
    send(id,{type:'stage_attack_card',cardInstanceId:sourceId,faceDown:false});
    if(!getLegalActions(s,id).some(a=>a.type==='confirm_staged_attack')){
      const companion=getLegalActions(s,id).find(a=>a.type==='stage_attack_card'&&a.faceDown&&a.cardInstanceId!==sourceId)!;
      expect(companion).toBeDefined();send(id,companion);
    }
    send(id,{type:'confirm_staged_attack'});
  };
  const target=s.cards.find(c=>c.ownerPlayerId!==actor.id&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.attributes.includes('\u9b54\u672f'))!;
  expect(target).toBeDefined();
  const opponent=s.players.find(p=>p.id===target.ownerPlayerId)!;opponent.locationId='miyama_town';opponent.mana=20;
  target.zone='hand';target.visibility={scope:'owner_only',ownerPlayerId:opponent.id};
  play(actor.id,source.instanceId);play(opponent.id,target.instanceId);
  s.round.activePhase='battle';s.round.prioritySeat=actor.seat;
  return {session,s,actorId:actor.id,opponentId:opponent.id,sourceId:source.instanceId,targetId:target.instanceId,send};
}
it('admits Frank natively, pays zero below eight mana, chooses and closes a real magic attack with actual refund and signs the result',()=>{
  const {session,s,actorId,sourceId,targetId,send}=fixture(1);
  const id='sc-frank-1.magecraft-close-refund';
  expect(timingById['servant.frank.skill.sc-frank-1']).toBe('counter');
  const legal={type:'activate_ability' as const,cardInstanceId:sourceId,abilityId:id};
  expect(getLegalActions(s,actorId)).toContainEqual(legal);
  const before=s.players.find(p=>p.id===actorId)!.mana;expect(before).toBe(4);
  expect(s.abilityRuntime!.cardState[sourceId]?.paidManaOnPlay).toBe(0);
  const definition=s.abilityRuntime!.pack.cards['servant.frank.skill.sc-frank-1']!;
  expect(definition.cardFace).toMatchObject({cost:0,basePower:3});
  expect(definition.playRequirements).toEqual([]);
  for(const other of ['servant.frank.skill.sc-frank-2','servant.frank.skill.sc-frank-3'])
    expect(s.abilityRuntime!.pack.cards[other]?.playRequirements).toContainEqual({type:'skill_zone_mana_at_least',value:8});
  send(actorId,legal);
  const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(targetId);
  const target=s.cards.find(c=>c.instanceId===targetId)!;
  const printed=Number(s.abilityRuntime!.pack.cards[target.definitionId]!.cardFace.basePower);
  send(actorId,{type:'choose_target',decisionId:d.id,selectedIds:[targetId]});
  expect(s.abilityRuntime!.cardState[targetId]!.active).toBe(false);
  expect(s.players.find(p=>p.id===actorId)!.mana-before).toBe(printed);
  const restored=restoreMatchSession(session.serializeSession(),auth).state;
  expect(restored.abilityRuntime!.cardState[targetId]!.active).toBe(false);
},15_000);
it('uses a native Frank combat phase S2 with both players actual formal play history, preserving accepted power after sign restore',()=>{
  const {session,s,actorId,opponentId,sourceId,send}=fixture(2);
  const id='sc-frank-2.battle-printed-mana-power';
  expect(timingById['servant.frank.skill.sc-frank-2']).toBe('crowd');
  expect(timingById['servant.frank.skill.sc-frank-3']).toBe('allIn');
  const legal={type:'activate_ability' as const,cardInstanceId:sourceId,abilityId:id};
  expect(getLegalActions(s,actorId)).toContainEqual(legal);
  const value=committedPrintedAttackManaForPlayers(s,new Set([actorId,opponentId]));
  expect(value).toBeGreaterThan(0);
  send(actorId,legal);
  const matched=s.abilityRuntime!.ongoingEffects.find(e=>e.sourceCardId===sourceId&&e.abilityId===id);
  expect(matched?.ruleModifiers[0]?.definition).toMatchObject({rule:'battle.totalPower',operation:'add',value});
  const restored=restoreMatchSession(session.serializeSession(),auth).state;
  expect(restored.abilityRuntime!.ongoingEffects.find(e=>e.sourceCardId===sourceId&&e.abilityId===id)?.ruleModifiers[0]?.definition).toMatchObject({value});
},15_000);
