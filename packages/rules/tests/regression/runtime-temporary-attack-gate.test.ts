import {expect,it} from 'vitest';
import {createPostOpeningSession,humans,referenceSevenServants} from '../acceptance/seven-roster-test-helpers';
import {restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,calculateCardPower} from '../../src/ability/interpreter';
import {validTemporaryAttackState} from '../../src/ability/temporary-attacks';
import {getTotalPowerBreakdowns} from '../../src/core/combat-resolver';

const auth={persistenceSecret:'temporary-gate',persistenceScope:'five'};
function setup(hero:string) {
 const m=createPostOpeningSession({...auth,eventPoolId:'event-set.midsummer',humanPlayerIds:humans,preserveRosterOrder:true,
  startingServantIds:['servant.'+hero,...referenceSevenServants.slice(1)]});
 const s=m.state;
 Object.assign(s.round,{activePhase:'action',prioritySeat:1});s.eventPlacements=[];s.currentSituationModifiers=[];
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{shinto:['p1']}});
 s.players[0]!.locationId='shinto';s.players[0]!.mana=25;
 const find=(suffix:string)=>s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId.endsWith('.'+suffix))!;
 function send(cmd:Parameters<typeof m.dispatchPlayerAction>[1]){
  const out=m.dispatchPlayerAction('p1',cmd);
  expect(out.ok,JSON.stringify([cmd,out.rejection])).toBe(true);
 }
 send({type:'skip_normal_move'});
 return {m,find,send};
}

it.each(['musashi','atalanta'])('%s copies own played NP, never replays it or changes its original',hero=>{
 const {m,find,send}=setup(hero),wind=hero==='musashi';
 const source=find(wind?'sc-musashi-six-wheels':'sc-atalanta-2');
 const np=find(wind?'sc-musashi-original-noble-phantasm':'sc-atalanta-1');
 const partner=wind?m.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.cardb1')!:source;
 if(wind){
  m.state.abilityRuntime!.structuredPlayerFlagsByPlayer={p1:{musashiWheelMask:2}};
  partner.zone='hand';
 }
 for(const c of [np,partner])send({type:'stage_attack_card',cardInstanceId:c.instanceId});
 send({type:'confirm_staged_attack'});
 const face=m.getPlayerView('p1').pendingDecision;
 if(wind)send({type:'choose_target',decisionId:face!.id,selectedIds:['yin']});
 const bonus=()=>getTotalPowerBreakdowns(m.state,{playerId:'p1',totalPower:0}).reduce((n,a)=>n+a.value,0);
 const before=bonus(),facts=structuredClone(m.state.abilityRuntime!.attackPlayFacts),mana=m.state.players[0]!.mana;
 const use={type:'activate_ability' as const,abilityId:wind?'sc-musashi-six-wheels.wind':'sc-atalanta-2.copy',cardInstanceId:source.instanceId};
 send(use);
 const d=m.getPlayerView('p1').pendingDecision!;
 expect(d.candidates).toContain(np.instanceId);
 expect(d.candidates).not.toContain(source.instanceId);
 const choose={type:'choose_target' as const,decisionId:d.id,selectedIds:[np.instanceId]};
 send(choose);
 expect(m.dispatchPlayerAction('p1',choose).ok).toBe(false);
 expect(m.state.abilityRuntime!.attackPlayFacts).toEqual(facts);
 expect(m.state.players[0]!.mana).toBe(mana-(wind?1:0));
 expect(bonus()).toBe(before);
 if(wind)expect(before).toBe(5);
 const copy=m.state.cards.find(c=>c.generatedBy===source.instanceId)!;
 expect(copy.definitionId).toBe(np.definitionId);
 const restored=restoreMatchSession(m.serializeSession(),auth);
 const view=restored.getPlayerView('p2').cards.find(c=>c.instanceId===copy.instanceId)!;
 expect(view.temporaryAttack).toMatchObject({kind:'copy',artDefinitionId:np.definitionId,createdRound:1,expiresAt:'round_end',basePower:wind?1:0});
 expect(view.temporaryAttack!.attributes).toContain('宝具');
 expect(restored.dispatchPlayerAction('p1',use).ok).toBe(false);
 const rt=restored.state.abilityRuntime!;
 const record=rt.attackPlayFacts![rt.cardState[copy.instanceId]!.temporaryAttack!.copiedPlayIndex!]!;
 record.playerId='p2';
 expect(validTemporaryAttackState(restored.state)).toBe(false);
 expect(()=>restoreMatchSession(restored.serializeSession(),auth)).toThrow();
});

it.each([
 ['iskandar','sc-iskandar-np','sc-iskandar-np.create-army',5,2,true],
 ['okita','sc-okita-2','sc-okita-2.create-attacks',2,4,false],
 ['darius','sc-darius-3','sc-darius-3.summon-immortals',5,2,false],
] as const)('%s activates a full batch with correct lifetime and no extra play', (hero,id,abilityId,count,power,basic)=>{
 const {m,find,send}=setup(hero),source=find(id);
 source.zone='attack_area';source.visibility={scope:'public'};
 m.state.abilityRuntime!.cardState[source.instanceId]={active:true,faceDown:false,playedRound:1};
 const facts=structuredClone(m.state.abilityRuntime!.attackPlayFacts);
 send({type:'activate_ability',cardInstanceId:source.instanceId,abilityId});
 if(hero==='iskandar'){
  const d=m.getPlayerView('p1').pendingDecision!;
  expect(d.candidates).toHaveLength(6);
  expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['strength-6']}).ok).toBe(false);
  expect(m.state.cards.some(c=>c.generatedBy===source.instanceId)).toBe(false);
  send({type:'choose_target',decisionId:d.id,selectedIds:['strength-2']});
 }
 const restored=restoreMatchSession(m.serializeSession(),auth);
 const made=restored.state.cards.filter(c=>c.generatedBy===source.instanceId);
 expect(made).toHaveLength(count);
 expect(restored.state.abilityRuntime!.attackPlayFacts).toEqual(facts);
 const faces=restored.getPlayerView('p2').cards.filter(c=>made.some(x=>x.instanceId===c.instanceId)).map(c=>c.temporaryAttack!);
 expect(faces.map(c=>c.attributes[0]).sort()).toEqual((hero==='iskandar'?['力量','力量','迅捷','迅捷','迅捷']:Array(count).fill(hero==='okita'?'迅捷':'特殊')).sort());
 for(const c of made)expect(calculateCardPower(restored.state,c.instanceId).value).toBe(power);
 for(const face of faces){
  expect(face).toMatchObject({kind:'create',basic,basePower:power,sourceCardId:source.instanceId,expiresAt:hero==='darius'?'until_closed':'round_end'});
  expect(face.artDefinitionId).toBe(hero==='darius'?'servant.darius.skill.sc-darius-4':undefined);
 }
 advanceAbilityPhase(restored.state,'round_end');
 expect(restored.state.cards.filter(c=>c.generatedBy===source.instanceId)).toHaveLength(hero==='darius'?5:0);
});
