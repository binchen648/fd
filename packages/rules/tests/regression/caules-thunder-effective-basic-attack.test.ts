import { expect, it } from 'vitest';
import { advanceAbilityPhase, calculateCardPower, dispatchAbilityCommand, getLegalActions, initializeActionTurns } from '../../src/ability/interpreter';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import { effectiveCardDefinition } from '../../src/ability/temporary-attacks';
import { createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import type { AbilityCommand } from '../../src/ability/types';

const THUNDER='master.caules-yggdmillennia.skill.s3';
const OKITA='servant.okita.skill.sc-okita-2';
const QUICK='\u8fc5\u6377';
it('formal Thunder zeros genuine matching basic attacks, never Okita temporary non-basic attacks',()=>{
  const room=createPostOpeningSession({seed:394,humanPlayerIds:humans,preserveRosterOrder:true,
    startingMasterIds:['master.caules-yggdmillennia',...referenceSevenMasters.slice(1)],
    startingServantIds:['servant.artoriac','servant.okita',...referenceSevenServants.slice(2)]});
  const s=room.state,r=()=>s.abilityRuntime!, owner=s.players.find(p=>p.masterCardId==='master.caules-yggdmillennia')!, rival=s.players.find(p=>p.servantCardId==='servant.okita')!;
  expect(owner.id).not.toBe(rival.id);
  const thunder=s.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId===THUNDER)!;
  const okita=s.cards.find(c=>c.ownerPlayerId===rival.id&&c.definitionId===OKITA)!;
  expect(thunder).toMatchObject({zone:'skill'});expect(okita).toBeDefined();
  for(const p of s.players){p.locationId=p.id===owner.id||p.id===rival.id?'miyama_town':'shinto';p.mana=20;}
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  Object.assign(s.round,{activePhase:'advance',prioritySeat:owner.seat});
  delete owner.locationId;
  const dep=room.dispatchPlayerAction(owner.id,{type:'deploy_player',locationId:'miyama_town'});expect(dep.ok,JSON.stringify(dep.rejection)).toBe(true);
  const activation=room.getPlayerView(owner.id).legalActions.find(a=>a.type==='resolve_response'&&a.abilityId==='caules-yggdmillennia.s2.activate-thunder');
  expect(activation).toBeDefined();
  const used=room.dispatchPlayerAction(owner.id,activation!);expect(used.ok,JSON.stringify(used.rejection)).toBe(true);
  expect(r().cardState[thunder.instanceId]?.active).toBe(true);
  Object.assign(s.round,{activePhase:'action',prioritySeat:owner.seat});initializeActionTurns(s);
  const send=(actor:string,cmd:AbilityCommand)=>{const out=dispatchAbilityCommand(s,actor,cmd);expect(out.ok,JSON.stringify([cmd,out.rejection])).toBe(true);};
  const hand=(actor:string,filter:(id:string)=>boolean,count:number)=>{
    const cards=s.cards.filter(c=>c.ownerPlayerId===actor&&['hand','deck'].includes(c.zone)&&r().pack.cards[c.definitionId]?.cardType==='basic_attack'&&filter(c.instanceId)).slice(0,count);
    expect(cards).toHaveLength(count);
    for(const c of cards){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:actor};}
    return cards;
  };
  send(owner.id,{type:'skip_normal_move'});
  for(const c of hand(owner.id,()=>true,2))send(owner.id,{type:'stage_attack_card',cardInstanceId:c.instanceId});
  send(owner.id,{type:'stage_attack_card',cardInstanceId:thunder.instanceId,declaredAttribute:QUICK});
  send(owner.id,{type:'confirm_staged_attack'});
  expect(r().attackPlayFacts).toContainEqual(expect.objectContaining({instanceId:thunder.instanceId,faceDown:false}));
  expect(r().cardState[thunder.instanceId]).toMatchObject({declaredAttribute:QUICK,declaredAttributeRevealed:true,active:true});
  s.round.prioritySeat=rival.seat;
  send(rival.id,{type:'skip_normal_move'});
  const basic=hand(rival.id,id=>getEffectiveCardAttributes(s,id).includes(QUICK)&&Number(effectiveCardDefinition(s,id)?.cardFace.basePower)>0,1)[0]!;
  send(rival.id,{type:'stage_attack_card',cardInstanceId:okita.instanceId});
  send(rival.id,{type:'stage_attack_card',cardInstanceId:basic.instanceId});
  send(rival.id,{type:'confirm_staged_attack'});
  send(rival.id,{type:'activate_ability',cardInstanceId:okita.instanceId,abilityId:'sc-okita-2.create-attacks'});
  const temporary=s.cards.filter(c=>c.generatedBy===okita.instanceId);
  expect(temporary).toHaveLength(2);
  for(const c of temporary){
    expect(r().pack.cards[c.definitionId]?.cardType).toBe('basic_attack');
    expect(effectiveCardDefinition(s,c.instanceId)?.cardType).toBe('servant_attack');
    expect(r().cardState[c.instanceId]?.temporaryAttack).toMatchObject({basic:false,basePower:4,attributes:[QUICK]});
    expect(calculateCardPower(s,c.instanceId).value).toBe(4);
  }
  expect(calculateCardPower(s,basic.instanceId).value).toBeGreaterThan(0);
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=owner.seat;
  expect(getLegalActions(s,owner.id)).toContainEqual(expect.objectContaining({type:'activate_ability',cardInstanceId:thunder.instanceId,abilityId:'caules-yggdmillennia.s3.electromancy'}));
  send(owner.id,{type:'activate_ability',cardInstanceId:thunder.instanceId,abilityId:'caules-yggdmillennia.s3.electromancy'});
  expect(calculateCardPower(s,basic.instanceId).value).toBe(0);
  for(const c of temporary)expect(calculateCardPower(s,c.instanceId).value).toBe(4);
},40_000);
