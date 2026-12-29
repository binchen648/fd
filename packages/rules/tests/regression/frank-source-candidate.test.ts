import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { hasCommittedFaceUpAttackPlayFact } from '../../src/ability/attack-entry-facts';
import { createMatchSession } from '../../src/match-session';
import { initializeActionTurns, dispatchAbilityCommand, getLegalActions, initializeAbilityRuntime, resolveEffect } from '../../src/ability/interpreter';
import { finishOpening, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { loadAuthoringJson } from '../../src/ability/loader';
import { isActiveDefeatIgnoreAbility } from '../../src/ability/play-alone-defeat-residual';

it('loads the exact native Frank S1 printed close/refund envelope, with production admission', () => {
  const raw = JSON.parse(readFileSync('data/authoring/servants/servant.frank.playtest.json','utf8'));
  expect(raw.cards[0].cardFace).toMatchObject({attributes:['宝具'],cost:0,basePower:3});
  expect(raw.deck).toHaveLength(12);
  const result = loadAuthoringJson(raw);
  expect(result.report).toEqual([]);
  expect(result.cards[raw.cards[0].id]?.abilities[0]?.effects[0]?.type).toBe('close_same_location_magic_basic_gain_printed_power');
  const manifest = JSON.parse(readFileSync('data/packs/fd-playtest-v1/pack.json','utf8'));
  expect(manifest.authoringServantFiles.some((x:string)=>x.includes('servant.frank'))).toBe(true);
});

it('sums immutable printed costs of paid and free dark formal plays, ignoring actual payment and retirement', () => {
  const session=createMatchSession({seed:394,preserveRosterOrder:true,humanPlayerIds:humans,startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.kintoki','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.artoriac'],randomizeInitialSeats:false});
  finishOpening(session);
  const s=session.state,actor=s.players[0]!;
  actor.mana=20; actor.locationId='miyama_town'; s.players[1]!.locationId='miyama_town';
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.round,{activePhase:'action',prioritySeat:actor.seat,startingSeat:actor.seat}); initializeActionTurns(s);
  const send=(command:Parameters<typeof dispatchAbilityCommand>[2])=>{
    const result=dispatchAbilityCommand(s,actor.id,command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  send({type:'skip_normal_move'});
  const card=s.cards.find(c=>c.ownerPlayerId===actor.id&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost)>0)!;
  expect(card).toBeDefined();
  // Bounded native draw precondition (the actual play is through stage/confirm).
  card.zone='hand';card.visibility={scope:'owner_only',ownerPlayerId:actor.id};
  const before=actor.mana;
  send({type:'stage_attack_card',cardInstanceId:card.instanceId,faceDown:false});
  // A second actual dark play has no paid cost, but is a formally committed attack.
  const dark=s.cards.find(c=>c.instanceId!==card.instanceId&&c.ownerPlayerId===actor.id&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost)>0)!;
  expect(dark).toBeDefined();
  dark.zone='hand';dark.visibility={scope:'owner_only',ownerPlayerId:actor.id};
  expect(s.abilityRuntime!.attackPlayFacts??[]).toHaveLength(0);
  send({type:'stage_attack_card',cardInstanceId:dark.instanceId,faceDown:true});
  send({type:'confirm_staged_attack'});
  const r=s.abilityRuntime!,fact=r.attackPlayFacts!.find(f=>f.instanceId===card.instanceId)!;
  const printed=Number(r.pack.cards[card.definitionId]!.cardFace.cost)+Number(r.pack.cards[dark.definitionId]!.cardFace.cost);
  expect(r.attackPlayFacts).toHaveLength(2);
  expect(r.attackPlayFacts!.find(f=>f.instanceId===dark.instanceId)?.faceDown).toBe(true);
  expect(before-s.players[0]!.mana).toBeLessThan(printed);
  expect(fact).not.toHaveProperty('actualPaidMana');
  const played=s.cards.find(c=>c.instanceId===card.instanceId)!;
  expect(hasCommittedFaceUpAttackPlayFact(s,played)).toBe(true);
  // Bounded postcondition: live actual payments, even if adjusted, must not influence printed historical values.
  const cs=r.cardState[played.instanceId]!;cs.active=false;delete cs.paidManaOnPlay;
  r.cardState[dark.instanceId]!.paidManaOnPlay=999;
  // Bound the unregistered S2 consumer to the actual earlier native formal play facts.
  const raw=JSON.parse(readFileSync('data/authoring/servants/servant.frank.playtest.json','utf8'));
  const loaded=loadAuthoringJson(raw);expect(loaded.report).toEqual([]);
  const def=raw.cards[1].id as string, sid=`${actor.id}-${def}`, a=loaded.cards[def]!.abilities[0]!;
  Object.assign(r.pack.cards,loaded.cards);
  s.cards.push({instanceId:sid,definitionId:def,ownerPlayerId:actor.id,controllerPlayerId:actor.id,zone:'attack_area',visibility:{scope:'public'}});
  r.cardState[sid]={active:true,faceDown:false,playedRound:s.round.roundNumber};s.round.activePhase='battle';
  const ctx={sourceCardId:sid,controllerId:actor.id,abilityId:a.id,selections:{}};
  resolveEffect(s,ctx,a.effects[0]!);
  expect(r.ongoingEffects.at(-1)?.ruleModifiers[0]?.definition).toMatchObject({rule:'battle.totalPower',operation:'add',value:printed});
  // Remove just the historical definition from this bounded invalid state; it must fail closed.
  const validDef=r.pack.cards[fact.definitionId]!;delete r.pack.cards[fact.definitionId];
  expect(()=>resolveEffect(s,ctx,a.effects[0]!)).toThrow();
  r.pack.cards[fact.definitionId]=validDef;
  expect(hasCommittedFaceUpAttackPlayFact(s,played)).toBe(true);
});

// Bounded consumer test only. The archive is not registered in the production roster.
it('uses one real close writer, printed basic power and same-location validation', () => {
  const session=createMatchSession({seed:394,preserveRosterOrder:true,humanPlayerIds:humans,startingMasterIds:referenceSevenMasters,startingServantIds:referenceSevenServants});
  finishOpening(session);
  const state=session.state, actor=state.players[0]!, peer=state.players[1]!;
  actor.mana=4; actor.locationId=peer.locationId='miyama_town';
  state.eventPlacements=[]; state.currentSituationModifiers=[];
  state.round.activePhase='battle'; state.round.prioritySeat=actor.seat;
  const raw=JSON.parse(readFileSync('data/authoring/servants/servant.frank.playtest.json','utf8'));
  const loaded=loadAuthoringJson(raw); expect(loaded.report).toEqual([]);
  const pack=state.abilityRuntime!.pack;
  delete state.abilityRuntime;
  initializeAbilityRuntime(state,{...pack,cards:{...pack.cards,...loaded.cards}});
  const source=raw.cards[0].id as string,sourceId=`${actor.id}-${source}`;
  state.cards.push({instanceId:sourceId,definitionId:source,ownerPlayerId:actor.id,controllerPlayerId:actor.id,zone:'attack_area',visibility:{scope:'public'}});
  const target=state.cards.find(c=>c.ownerPlayerId!==actor.id&&pack.cards[c.definitionId]?.cardType==='basic_attack'&&pack.cards[c.definitionId]?.cardFace.attributes.includes('魔术'))!;
  expect(target).toBeDefined();target.zone='attack_area';target.visibility={scope:'public'};
  const r=state.abilityRuntime!;
  for (const id of [sourceId,target.instanceId]) r.cardState[id]={active:true,faceDown:false,playedRound:state.round.roundNumber};
  const ability=loaded.cards[source]!.abilities[0]!, ctx={sourceCardId:sourceId,controllerId:actor.id,abilityId:ability.id,selections:{basic:[target.instanceId]}};
  const other=state.players.find(p=>p.id===target.controllerPlayerId)!;other.locationId='shinto';expect(()=>resolveEffect(state,ctx,ability.effects[0]!)).toThrow();
  expect(r.cardState[target.instanceId]!.active).toBe(true);expect(actor.mana).toBe(4);
  other.locationId='miyama_town';const before=actor.mana;
  const printed=Number(r.pack.cards[target.definitionId]!.cardFace.basePower);
  resolveEffect(state,ctx,ability.effects[0]!);
  expect(r.cardState[target.instanceId]!.active).toBe(false);
  expect(actor.mana-before).toBe(printed);
  const receipts=()=>r.events.filter(e=>e.type==='mana_adjusted'&&e.sourceCardId===sourceId&&e.abilityId===ability.id);
  expect(Number.isSafeInteger(printed)).toBe(true);
  expect(receipts()).toHaveLength(1);
  expect(receipts()[0]).toMatchObject({playerId:actor.id,controllerId:actor.id,before,after:before+printed,delta:printed,requestedDelta:printed});
  expect(()=>resolveEffect(state,ctx,ability.effects[0]!)).toThrow();
  expect(actor.mana-before).toBe(printed);
  expect(receipts()).toHaveLength(1);
  // Bounded independent target and gain suppression: close remains valid, but no fake resource receipt.
  const blocked=state.cards.find(c=>c.instanceId!==target.instanceId&&c.ownerPlayerId===other.id&&pack.cards[c.definitionId]?.cardType==='basic_attack'&&pack.cards[c.definitionId]?.cardFace.attributes.includes('\u9b54\u672f'))!;
  expect(blocked).toBeDefined();
  blocked.zone='attack_area';blocked.visibility={scope:'public'};
  r.cardState[blocked.instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber};
  r.manaGainBlocked.push(actor.id);
  resolveEffect(state,{...ctx,selections:{basic:[blocked.instanceId]}},ability.effects[0]!);
  expect(r.cardState[blocked.instanceId]!.active).toBe(false);
  expect(actor.mana-before).toBe(printed);
  expect(receipts()).toHaveLength(1);
});
it('admits only the exact Frank printed no-residue defeat immunity and rejects the old permanent lifecycle',()=>{
  const raw=JSON.parse(readFileSync('data/authoring/servants/servant.frank.playtest.json','utf8'));
  const source=raw.cards.find((c:{id:string})=>c.id==='servant.frank.skill.sc-frank-3');
  const ability=source.abilities.find((a:{id:string})=>a.id==='sc-frank-3.ignore-defeat');
  expect(isActiveDefeatIgnoreAbility(ability,false,source.id)).toBe(true);
  expect(isActiveDefeatIgnoreAbility(ability,false,'servant.other.skill.fake')).toBe(false);
  const permanent=structuredClone(ability);
  permanent.lifecycle.cleanup='remain_active';permanent.ruleModifiers[0].lifecycle.cleanup='remain_active';
  expect(isActiveDefeatIgnoreAbility(permanent,false,source.id)).toBe(false);
  const mismatched=structuredClone(ability);mismatched.ruleModifiers[0].lifecycle.cleanup='remain_active';
  expect(isActiveDefeatIgnoreAbility(mismatched,false,source.id)).toBe(false);
  const loaded=loadAuthoringJson(raw);expect(loaded.report).toEqual([]);
});