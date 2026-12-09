import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {calculateCardPower,initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';

const raw=JSON.parse(readFileSync(new URL('./angra-fangs.candidate.json',import.meta.url),'utf8'));
const card=raw.cards[0];
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-angra-fangs-test-only',persistenceScope:'batch4:angra-fangs'};
const activate={type:'activate_ability',cardInstanceId:'fangs',abilityId:'sc-angra-3.fangs'} as const;
function setup(mana:number,opponents:number,exception=true){
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete mode.roundOpening;delete mode.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='action';s.round.prioritySeat=1;
 s.players.forEach((p,i)=>{p.mana=mana;p.locationId=i<=opponents?'shinto':'miyama_town'});
 s.players[0]!.servantCardId=raw.id;
 const loaded=loadAuthoringJson(exception?raw:{...raw,cards:[{...card,abilities:card.abilities.slice(0,1)}]});
 expect(loaded.report).toEqual([]);
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 for(const [instanceId,definitionId,zone] of [['fangs',card.id,'skill'],['companion','basic.luck','hand']] as const){
  s.cards.push({instanceId,definitionId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone,visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 }
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 initializeActionTurns(s);
 const command=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>m.dispatchPlayerAction('p1',c);
 const must=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>{const r=command(c);expect(r.ok,JSON.stringify(r.rejection)).toBe(true)};
 must({type:'skip_normal_move'});
 return {m,s,command,must};
}
function standardPair(must:ReturnType<typeof setup>['must']){
 must({type:'stage_attack_card',cardInstanceId:'fangs'});
 must({type:'stage_attack_card',cardInstanceId:'companion'});
 must({type:'confirm_staged_attack'});
}
describe('Angra Fangs, printed face and real action resolution',()=>{
 it.each([0,1,2])('at 3 mana the card plays; %s opposing players correctly selects the branch',opponents=>{
  const {m,s,must}=setup(3,opponents);
  standardPair(must);
  expect(s.players[0]!.mana).toBe(0);
  expect(calculateCardPower(s,'fangs').value).toBe(6);
  const restored=restoreMatchSession(m.serializeSession(),cfg);
  const hand=()=>restored.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').length;
  const old=hand();
  const r=restored.dispatchPlayerAction('p1',activate);
  expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  expect(hand()-old).toBe(opponents>0?2:0);
  expect(restored.state.players[0]!.mana).toBe(opponents>0?0:4);
 });
 it.each([[2,true],[7,false]])('mana %s does not bypass printed cost or a missing skill-zone exception', (mana,exception)=>{
  const {s,command}=setup(mana as number,1,exception as boolean);
  const a=command({type:'stage_attack_card',cardInstanceId:'fangs'});
  const b=command({type:'stage_attack_card',cardInstanceId:'companion'});
  const c=command({type:'confirm_staged_attack'});
  expect([a,b,c].some(r=>!r.ok)).toBe(true);
  expect(s.players[0]!.mana).toBe(mana);
  expect(s.cards.find(c=>c.instanceId==='fangs')?.zone).toBe('skill');
 });
});
