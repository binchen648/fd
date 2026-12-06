import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { advanceAbilityPhase, cardManaCost, processAbilityEvent, initializeAbilityRuntime, initializeActionTurns } from '../packages/rules/src/ability/interpreter';

import { projectCurrentPlayerPowers } from '../packages/rules/src/core/combat-resolver';

const library = JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json', () => ({ default: library }));
const api = await import('../packages/rules/src/match-session');
const seats=['p1','p2','p3','p4','p5','p6','p7'];
function prepare(hero:'edison', skill:string){
 const m=api.createMatchSession({seed:23122,humanPlayerIds:seats,startingServantIds:[
  'servant.edison','servant.robin','servant.mordred','servant.atalanta','servant.boudica','servant.vlad','servant.gil']});
 const s=m.state,p=s.players.find(p=>p.servantCardId==='servant.'+hero)!;
 const other=s.players.find(q=>q.id!==p.id)!;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete mode.roundOpening;delete mode.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='action';s.round.prioritySeat=p.seat;s.round.startingSeat=p.seat;
 for(const q of s.players){q.mana=15;q.locationId=[p.id,other.id].includes(q.id)?'shinto':'miyama_town';}
 const pack=s.abilityRuntime!.pack;
 const own=s.cards.filter(c=>c.ownerPlayerId===p.id&&['deck','hand'].includes(c.zone));
 for(const c of own)c.zone='deck';
 const basics=own.filter(c=>pack.cards[c.definitionId]?.cardType==='basic_attack');
 const companion=basics[0]!;
 companion.zone='hand';companion.visibility={scope:'owner_only',ownerPlayerId:p.id};
 const source=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.'+hero+'.skill.'+skill)!;
 expect(source).toBeDefined();
 delete s.abilityRuntime;initializeAbilityRuntime(s,pack);initializeActionTurns(s);
 const send=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>m.dispatchPlayerAction(p.id,c);
 const must=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>{const r=send(c);expect(r.ok,JSON.stringify(r.rejection)).toBe(true)};
 const play=()=>{must({type:'skip_normal_move'});must({type:'stage_attack_card',cardInstanceId:source.instanceId});
  must({type:'stage_attack_card',cardInstanceId:companion.instanceId});must({type:'confirm_staged_attack'});};
 return { m,s,p,other,source,companion,basics,send,must,play };
}


it.each([false,true])('Galvanic Battery counts current-cost opposing attacks; mana suppression does not suppress power (%s)',blocked=>{
 const {m,s,p,source,play,must}=prepare('edison','sc-edison-1');
 const robin=s.players.find(q=>q.servantCardId==='servant.robin')!;
 const distant=s.players.find(q=>q.id!==robin.id&&q.id!==p.id)!;
 robin.locationId=p.locationId;
 distant.locationId=p.locationId==='shinto'?'miyama_town':'shinto';
 const rt=s.abilityRuntime!;
 const put=(c:typeof s.cards[number],faceDown=false,active=true,zone:'field'|'attack_area'='attack_area')=>{
  c.zone=zone;c.visibility=faceDown?{scope:'owner_only',ownerPlayerId:c.ownerPlayerId}:{scope:'public'};
  rt.cardState[c.instanceId]={active,faceDown,playedRound:s.round.roundNumber,paidManaOnPlay:0};
 };
 const fixture=(id:string,owner:string)=>{
  const c={instanceId:id,definitionId:'card.cardb4',ownerPlayerId:owner,controllerPlayerId:owner,
   zone:'hand' as const,visibility:{scope:'owner_only' as const,ownerPlayerId:owner}};
  s.cards.push(c);return c;
 };
 const open=fixture('open-priced',robin.id);
 put(open);put(fixture('covered-priced',robin.id),true);put(fixture('inactive-priced',robin.id),false,false);
 put(fixture('field-priced',robin.id),false,true,'field');put(fixture('distant-priced',distant.id));
 const bow=s.cards.find(c=>c.ownerPlayerId===robin.id&&c.definitionId==='servant.robin.skill.sc-robin-3')!;put(bow);
 expect(cardManaCost(s,bow.instanceId)).toBe(0);
 expect(cardManaCost(s,open.instanceId)).toBeGreaterThan(0);
 play();
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=p.seat;
 s.players.find(q=>q.id===p.id)!.mana=5;
 if(blocked)s.abilityRuntime!.manaGainBlocked.push(p.id);
 const power=projectCurrentPlayerPowers(s,[p.id])[p.id]!;
 const c={type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-edison-1.galvanic-battery'} as const;
 must(c);
 expect(s.abilityRuntime!.cardState[source.instanceId]?.values?.['qualifying-attacks']).toBe(1);
 expect(s.players.find(q=>q.id===p.id)?.mana).toBe(blocked?5:6);
 expect(projectCurrentPlayerPowers(s,[p.id])[p.id]).toBe(power+2);
 const restored=api.restoreMatchSession(m.serializeSession());
 expect(restored.dispatchPlayerAction(p.id,c).ok).toBe(false);
 expect(projectCurrentPlayerPowers(restored.state,[p.id])[p.id]).toBe(power+2);
});

it.each(['magic_workshop','miyama_town'] as const)('Mass Production resolves only a native opponent workshop deployment (%s)', destination=>{
 const {m,s,p,other,source,play}=prepare('edison','sc-edison-2');
 play();
 const find=(id:string)=>s.players.find(q=>q.id===id)!;
 find(p.id).mana=4;find(p.id).vp=3;
 find(other.id).locationId='magic_workshop';
 processAbilityEvent(s,{id:'fake-deployment',type:'after_player_deployed_to_location',playerId:other.id,locationId:'magic_workshop'});
 expect(find(p.id).mana).toBe(4);
 expect(find(p.id).vp).toBe(3);
 processAbilityEvent(s,{id:'deploy-location:'+s.round.roundNumber+':'+p.id,type:'after_player_deployed_to_location',playerId:p.id,locationId:find(p.id).locationId});
 expect(find(p.id).vp).toBe(3);
 s.round.activePhase='advance';s.round.prioritySeat=other.seat;
 delete find(other.id).locationId;
 find(other.id).mana=2;
 const result=m.dispatchPlayerCommand(other.id,{type:'deploy_player',locationId:destination});
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 const workshop=destination==='magic_workshop';
 expect(find(p.id).vp).toBe(workshop?5:3);
 expect(find(p.id).mana).toBe(workshop?1:4);
 expect(s.cards.find(c=>c.instanceId===source.instanceId)?.zone).toBe(workshop?'skill':'attack_area');
 if(workshop)expect(find(other.id).mana).toBeGreaterThan(2);
 processAbilityEvent(s,{id:'deploy-location:'+s.round.roundNumber+':'+other.id,type:'after_player_deployed_to_location',playerId:other.id,locationId:destination});
 const restored=api.restoreMatchSession(m.serializeSession());
 expect(restored.state.players.find(q=>q.id===p.id)?.vp).toBe(workshop?5:3);
});
