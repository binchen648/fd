import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,initializeAbilityRuntime,initializeActionTurns,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
const archive=JSON.parse(readFileSync('batch3-evidence/riding-servant.boudica.json','utf8'));
const card=archive.cards.find((c:{id:string})=>c.id.endsWith('sc-boudica-2'));
const lossId='servant.boudica.skill.sc-boudica-2.loss-penalty';
it.each(['loss','win','closed'] as const)('uses the authoritative battle result for the printed Boudica loss penalty (%s)',mode=>{
 // This is the exact single printed clause on a fixture; the unimplemented oath is not being admitted.
 const loaded=loadAuthoringJson({...archive,cards:[{...card,abilities:card.abilities.filter((a:{id:string})=>a.id===lossId)}]});
 expect(loaded.report).toEqual([]);
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,pack=s.abilityRuntime!.pack;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'shinto':'magic_workshop';p.vp=6;p.mana=25;}
 s.round.activePhase='action';s.round.prioritySeat=1;
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 const add=(instanceId:string,definitionId:string,who:string,zone:'skill'|'hand'|'attack_area')=>s.cards.push({instanceId,definitionId,ownerPlayerId:who,controllerPlayerId:who,zone,visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId:who}});
 add('boudica-oath-sword',card.id,'p1','skill');add('pair','basic.strength.3','p1','hand');
 for(let i=0;i<(mode==='win'?1:3);i++) add('p2-attack-'+i,mode==='win'?'basic.strength.3':'basic.strength.5','p2','attack_area');
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});
 initializeActionTurns(s);
 const send=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>{const r=m.dispatchPlayerAction('p1',c);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
 send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:'boudica-oath-sword'});
 send({type:'stage_attack_card',cardInstanceId:'pair'});send({type:'confirm_staged_attack'});
 for(const attack of s.cards.filter(c=>c.instanceId.startsWith('p2-attack-')))s.abilityRuntime!.cardState[attack.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 if(mode==='closed')s.abilityRuntime!.cardState['boudica-oath-sword']!.active=false;
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 const before=m.state.players.find(p=>p.id==='p1')!.vp;
 processAbilityEvent(s,{id:'fake-loss',type:'after_controller_loses_battle',playerId:'p1',battlePhaseResolutionId:'battle-phase:'+s.round.roundNumber,battlefieldId:'shinto'});
 expect(m.state.players.find(p=>p.id==='p1')!.vp).toBe(before);
 (m as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
 const battle=m.battleHistory.find(b=>b.battlefieldId==='shinto')!;
 expect(battle).toBeDefined();expect(battle.winnerPlayerIds).toEqual([mode==='win'?'p1':'p2']);
 const entries=m.state.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&e.abilityId===lossId);
 if(mode==='loss'){
  expect(m.state.players.find(p=>p.id==='p1')!.vp).toBe(before-1);
  expect(entries).toMatchObject([{playerId:'p1',delta:-1}]);
 }else expect(entries).toEqual([]);
});
