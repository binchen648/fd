import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,initializeActionTurns,advanceAbilityPhase} from '../packages/rules/src/ability/interpreter';

it('Gilgamesh defeats only engaged opponents controlling a single active attack with both printed attributes',()=>{
 const archive=JSON.parse(readFileSync('batch3-evidence/gil-source-bound.json','utf8'));
 const skill=archive.cards.find((c:{id:string})=>c.id.endsWith('sc-gil-np'));
 const loaded=loadAuthoringJson({...archive,cards:[skill]});
 expect(loaded.report).toEqual([]);
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,pack=s.abilityRuntime!.pack;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=25;p.locationId=p.id==='p6'?'miyama_town':'shinto';}
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 const add=(instanceId:string,definitionId:string,zone:'skill'|'hand'|'attack_area',ownerPlayerId='p1')=>s.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId}});
 add('source',skill.id,'skill');add('pair','basic.strength.3','hand');
 const fixtureTypes=[['fixture.both',['特殊','宝具']],['fixture.special',['特殊']],['fixture.np',['宝具']],['fixture.none',['力量']]] as const;
 const fixtureCards=Object.fromEntries(fixtureTypes.map(([id,attributes])=>[id,{...pack.cards['basic.strength.3']!,id,cardFace:{...pack.cards['basic.strength.3']!.cardFace,attributes:[...attributes]}}]));
 add('eligible','fixture.both','attack_area','p2');
 add('normal','fixture.none','attack_area','p3');
 add('split-a','fixture.special','attack_area','p4');add('split-b','fixture.np','attack_area','p4');
 add('closed','fixture.both','attack_area','p5');add('other-field','fixture.both','attack_area','p6');add('hidden','fixture.both','attack_area','p7');
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards,...fixtureCards}});
 initializeActionTurns(s);
 const send=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>{const result=m.dispatchPlayerAction('p1',c);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);};
 send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:'source'});send({type:'stage_attack_card',cardInstanceId:'pair'});send({type:'confirm_staged_attack'});
 for(const id of ['eligible','normal','split-a','split-b','other-field'])s.abilityRuntime!.cardState[id]={active:true,faceDown:false};
 s.abilityRuntime!.cardState.closed={active:false,faceDown:false};
 s.abilityRuntime!.cardState.hidden={active:true,faceDown:true};
 advanceAbilityPhase(s,'battle');
 s.round.prioritySeat=1;
 send({type:'activate_ability',cardInstanceId:'source',abilityId:'sc-gil-np.enuma-elish'});
 expect(s.abilityRuntime!.effectDefeats?.at(-1)?.targetPlayerIds).toEqual(['p2']);
 expect(m.getPlayerView('p1').pendingDecision).toBeUndefined();
});


it('rejects unsupported nested filters instead of ignoring them',()=>{
 const archive=JSON.parse(readFileSync('batch3-evidence/gil-source-bound.json','utf8'));
 const skill=archive.cards.find((c:{id:string})=>c.id.endsWith('sc-gil-np'));
 const filter=skill.abilities.find((a:{id:string})=>a.id.endsWith('enuma-elish')).targets[0].constraints[0];
 filter.constraints=[{type:'card_active'}];
 const result=loadAuthoringJson({...archive,cards:[skill]});
 expect(JSON.stringify(result.report)).toContain('nonempty same-card attribute filters');
});
