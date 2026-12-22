import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import { oliveBranchSource } from '../../src/ability/olga-olive-branch';
import { resolveBattlefield } from '../../src/core/combat-resolver';

const olga='master.olga-marie';
const olive=olga+'.skill.ascension';

it('carries the printed Olive Branch in Olga’s formal seven-seat runtime package',()=>{
  const masters=[olga,'master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
  const servants=Object.entries(pack.rules.decks).filter(([,skills])=>skills.length===12).slice(0,7).map(([id])=>id);
  const session=new MatchSession({seed:17,preserveRosterOrder:true,startingMasterIds:masters,startingServantIds:servants,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  expect(session.state.players[0]!.masterCardId).toBe(olga);
  expect(session.state.abilityRuntime?.pack.cards[olive]).toMatchObject({name:'橄榄枝',ascensionSkill:true,initialPlacement:'outside_game',ownerId:olga});
  expect(session.state.cards.some(c=>c.definitionId===olive)).toBe(false);
  expect(pack.cards.find(c=>c.id===olive)?.source.imagePath).toMatch(/182310_586\.png$/);
});

import { advanceAbilityPhase, processAbilityEvent } from '../../src/ability/interpreter';
import { resolveExtendedEffect } from '../../src/ability/extended-effects';
import { finishOpening } from '../acceptance/seven-roster-test-helpers';

it('unlocks Olive Branch by the real Shakespeare source and revises the installed Soul Drag without stacking',()=>{
  const shakespeare='servant.shakespeare';
  const masters=[olga,'master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
  const servants=[shakespeare,...Object.entries(pack.rules.decks).filter(([id,skills])=>id!==shakespeare&&skills.length===12).slice(0,6).map(([id])=>id)];
  const session=new MatchSession({seed:17,preserveRosterOrder:true,startingMasterIds:masters,startingServantIds:servants,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  finishOpening(session);
  const s=session.state;
  const p=s.players[0]!;
  expect(p.masterCardId).toBe(olga);
  expect(p.servantCardId).toBe(shakespeare);
  advanceAbilityPhase(s,'action',3);
  s.round.prioritySeat=p.seat;
  p.locationId='miyama_town';
  const spirit=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===olga+'.skill.trismegistus-grief')!;
  spirit.zone='field';spirit.visibility={scope:'public'};
  s.abilityRuntime!.cardState[spirit.instanceId]={active:true,faceDown:false,playedRound:3};
  const src=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===shakespeare+'.skill.sc-shakespeare-2')!;
  expect(src).toBeDefined();
  const soul=s.abilityRuntime!.pack.cards[spirit.definitionId]!.abilities.find(a=>a.id==='trismegistus.soul-drag')!;
  resolveExtendedEffect(s,p.id,soul.effects[0]!,{sourceCardId:spirit.instanceId,abilityId:soul.id});
  const modifier=()=>s.abilityRuntime!.ongoingEffects.filter(o=>o.sourceCardId===spirit.instanceId&&o.abilityId==='trismegistus.soul-drag');
  expect(modifier().map(o=>o.ruleModifiers[0]?.definition.value)).toEqual([2]);
  const result=session.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:src.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(s.cards.find(c=>c.instanceId===`master-ascension:${p.id}:${olive}`)?.generatedBy).toBe(src.instanceId);
  expect(modifier().map(o=>o.ruleModifiers[0]?.definition.value)).toEqual([3]);
  const restored = restoreMatchSession(session.serializeSession()).state;
  const battlefieldId='miyama_town';
  const opponent=restored.players[1]!;
  expect(oliveBranchSource(restored,p.id)?.definitionId).toBe(olive);
  restored.players[0]!.locationId=battlefieldId;
  opponent.locationId=battlefieldId;
  const sourceCard=restored.cards.find(c=>c.instanceId===spirit.instanceId)!;
  sourceCard.zone='field';
  restored.abilityRuntime!.cardState[spirit.instanceId]!.active=true;
  restored.abilityRuntime!.cardState[spirit.instanceId]!.faceDown=false;
  restored.round.activePhase='action';
  processAbilityEvent(restored,{id:'olive-official-loss',type:'after_controller_loses_battle',playerId:p.id,battlePhaseResolutionId:'battle-phase:olive',
    battleId:'battle:olive',resultId:'battle-result:olive',battlefieldId,battleParticipantIds:[p.id,opponent.id],
    battleResult:{winners:[opponent.id],loserIds:[p.id]}});
  const input={battlefieldId,participants:[{playerId:p.id,totalPower:5},{playerId:opponent.id,totalPower:10}]} as const;
  const settle=(state:typeof restored)=>{
    state.round.prioritySeat=p.seat;
    advanceAbilityPhase(state,'battle',state.round.roundNumber);
    return resolveBattlefield(state,{...input,participants:[...input.participants]}).nextState.battleResults.at(-1)!;
  };
  expect(settle(structuredClone(restored)).winnerPlayerIds).toEqual([p.id]);
  const absent=structuredClone(restored);
  absent.cards.find(c=>c.definitionId===olive)!.zone='removed_from_game';
  expect(settle(absent).excludedPlayerIds).toEqual(expect.arrayContaining([p.id,opponent.id]));
  const defeated=structuredClone(restored);
  defeated.abilityRuntime!.pendingPreBattleDefeats=[{round:restored.round.roundNumber,battlefieldId,
    controllerId:opponent.id,sourceCardId:'different-source',abilityId:'different-ability',targetPlayerIds:[p.id]}];
  expect(settle(defeated).excludedPlayerIds).toEqual(expect.arrayContaining([p.id,opponent.id]));
});
