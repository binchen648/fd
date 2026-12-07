import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession} from '../packages/rules/src/match-session';
import {advanceAbilityPhase,cardManaCost,initializeAbilityRuntime,initializeActionTurns,loadAuthoringJson} from '../packages/rules/src/index';
import {projectCurrentPlayerPowers} from '../packages/rules/src/core/combat-resolver';

const id='servant.saber.skill.sc-saber-np',ability='sc-saber-np.excalibur';
const source=JSON.parse(readFileSync('batch3-evidence/saber-source-bound.json','utf8'));
it.each([[8,0],[9,4],[11,4]] as const)('Excalibur changes only its controller total in round %i by %i',(round,boost)=>{
 const card=source.cards.find((c:{id:string})=>c.id===id);
 // The separate game-victory effect is blocked. This fixture only loads the printed combat action.
 const loaded=loadAuthoringJson({...source,cards:[{...card,abilities:card.abilities.filter((a:{id:string})=>a.id!=='sc-saber-np.game-victory')}]});
 expect(loaded.report).toEqual([]);
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,pack=s.abilityRuntime!.pack;
 const flags=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete flags.roundOpening;delete flags.matchReveal;
 s.players[0]!.servantCardId='servant.saber';
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.roundNumber=round;s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){ p.mana=15; if(['p1','p2'].includes(p.id))p.locationId='shinto';else delete p.locationId; }
 s.cards=s.cards.filter(c=>!['attack_area','field'].includes(c.zone));
 for(const [instanceId,definitionId,ownerPlayerId,zone] of [
   ['sword',id,'p1','skill'],['pair','basic.strength.3','p1','hand'],['opponent','basic.strength.5','p2','attack_area']
 ] as const)s.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,
   visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});initializeActionTurns(s);
 s.abilityRuntime!.cardState.opponent={active:true,faceDown:false,playedRound:round};
 const send=(command:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const result=m.dispatchPlayerAction('p1',command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 };
 send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:'sword'});send({type:'stage_attack_card',cardInstanceId:'pair'});
 const mana=s.players[0]!.mana, quote=cardManaCost(s,'sword')+cardManaCost(s,'pair');
 send({type:'confirm_staged_attack'});
 expect(s.players[0]!.mana).toBe(mana-quote);
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 const power=()=>projectCurrentPlayerPowers(s,['p1','p2']);
 const before=power(),action={type:'activate_ability',cardInstanceId:'sword',abilityId:ability} as const;
 expect(m.getPlayerView('p1').legalActions).toContainEqual(action);
 expect(m.dispatchPlayerAction('p2',action).ok).toBe(false);
 send(action);
 expect(power()).toEqual({p1:before.p1!+boost,p2:before.p2});
 expect(m.dispatchPlayerAction('p1',action).ok).toBe(false);
 if(round<11){
   advanceAbilityPhase(s,'battle',round+1);
   expect(s.abilityRuntime!.ongoingEffects.some(f=>f.abilityId===ability&&f.startRound===round)).toBe(false);
 }
});
