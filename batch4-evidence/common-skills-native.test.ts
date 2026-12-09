import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { loadAuthoringJson } from '../packages/rules/src/ability/loader';
import { advanceAbilityPhase, calculateCardPower, initializeAbilityRuntime, initializeActionTurns, processAbilityEvent } from '../packages/rules/src/ability/interpreter';
import { createMatchSession } from '../packages/rules/src/match-session';
import { restoreTrustedAuthoringFixtureSession } from '../packages/rules/tests/trusted-authoring-fixture';

const moves=['benkei','bradamante','brynhildr','diarmuid','donquixote','jaguarman','kagetora'];
const early=['baobhan','emiya-alt','ishtar'];
const seats=['p1','p2','p3','p4','p5','p6','p7'];
function setup(slug:string, late=false){
 const raw=JSON.parse(readFileSync(new URL('./verified-common-skills/servant.'+slug+'.json',import.meta.url),'utf8'));
 const loaded=loadAuthoringJson(raw);
 expect(loaded.report).toEqual([]);
 const session=createMatchSession({seed:42967,humanPlayerIds:seats,restorePackKind:'trusted_authoring_fixture',
  startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.kintoki','servant.tomoe']});
 const s=session.state,pack=s.abilityRuntime!.pack;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete mode.roundOpening;delete mode.matchReveal;
 s.round.activePhase='action';s.round.prioritySeat=1;s.round.startingSeat=late?2:1;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const p of s.players){p.vp=12;p.mana=10;p.locationId=p.id==='p1'||p.id==='p2'?'shinto':'miyama_town';}
 s.players[0]!.servantCardId=raw.id;
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 const inst=(instanceId:string,definitionId:string,ownerPlayerId:string,zone:'skill'|'hand'|'attack_area')=>({
  instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,
  visibility:zone==='attack_area'?{scope:'public' as const}:{scope:'owner_only' as const,ownerPlayerId}});
 s.cards.push(inst('source',raw.cards[0].id,'p1','skill'),inst('companion','basic.luck','p1','hand'));
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});
 initializeActionTurns(s);
 const send=(c:Parameters<typeof session.dispatchPlayerAction>[1],p='p1')=>session.dispatchPlayerAction(p,c);
 const must=(c:Parameters<typeof session.dispatchPlayerAction>[1])=>{
  const r=send(c);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 };
 const play=()=>{must({type:'skip_normal_move'});must({type:'stage_attack_card',cardInstanceId:'source'});
  must({type:'stage_attack_card',cardInstanceId:'companion'});must({type:'confirm_staged_attack'});};
 return {session,s,raw,send,must,play,inst};
}
it.each(moves)('%s Battle Continuation uses the ordinary play cost and restores the legal non-workshop choice',slug=>{
 const {session,s,raw,send,must,play}=setup(slug);
 const cmd={type:'activate_ability',cardInstanceId:'source',abilityId:raw.cards[0].abilities[0].id} as const;
 expect(send(cmd).ok).toBe(false);
 play();
 expect(s.players[0]!.mana).toBe(7);
 expect(calculateCardPower(s,'source').value).toBe(5);
 must(cmd);
 const r=restoreTrustedAuthoringFixtureSession(session.serializeSession());
 const d=r.getPlayerView('p1').pendingDecision!;
 expect(d.candidates).not.toContain('magic_workshop');
 const place=d.candidates.find(id=>id!==s.players[0]!.locationId)!;
 expect(place).toBeDefined();
 const choose=(id:string,who='p1')=>r.dispatchPlayerAction(who,{type:'choose_target',decisionId:d.id,selectedIds:[id]});
 expect(choose('magic_workshop').ok).toBe(false);
 expect(choose(place,'p2').ok).toBe(false);
 expect(choose(place).ok).toBe(true);
 expect(r.state.players[0]!.locationId).toBe(place);
 expect(r.state.players[0]!.mana).toBe(7);
 expect(choose(place).ok).toBe(false);
});
it.each(early)('%s Independent Action rejects late order and charges the actual unavoidable loss once',slug=>{
 const unavailable=setup(slug,true);
 unavailable.must({type:'skip_normal_move'});
 expect(unavailable.send({type:'stage_attack_card',cardInstanceId:'source'}).ok).toBe(false);
 expect(unavailable.s.players[0]!.vp).toBe(12);
 const {session,s,raw,send,must,play,inst}=setup(slug);
 const gain={type:'activate_ability',cardInstanceId:'source',abilityId:raw.cards[0].abilities[0].id} as const;
 expect(send(gain).ok).toBe(false);
 play();must(gain);expect(s.players[0]!.vp).toBe(15);
 expect(send(gain).ok).toBe(false);
 for(let i=0;i<3;i++){
  const id='competing-'+i;
  s.cards.push(inst(id,'basic.strength.5','p2','attack_area'));
  s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 s.abilityRuntime!.preventEffects=true;
 const usageBefore=structuredClone(s.abilityRuntime!.abilityUsage);
 processAbilityEvent(s,{id:'no-official-loss-result',type:'after_controller_loses_battle',playerId:'p1'});
 expect(s.players[0]!.vp).toBe(15);
 expect(s.abilityRuntime!.abilityUsage).toEqual(usageBefore);
 (session as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
 expect(session.battleHistory.some(b=>b.battlefieldId==='shinto'&&b.winnerPlayerIds.includes('p2')&&!b.winnerPlayerIds.includes('p1'))).toBe(true);
 const id=raw.cards[0].abilities[1].id;
 const losses=s.abilityRuntime!.events.filter(e=>e.abilityId===id&&e.type==='victory_points_adjusted');
 expect(losses.map(e=>e.delta)).toEqual([-5]);
 const r=restoreTrustedAuthoringFixtureSession(session.serializeSession());
 expect(r.state.players[0]!.vp).toBe(s.players[0]!.vp);
 expect(r.state.abilityRuntime!.events.filter(e=>e.abilityId===id&&e.type==='victory_points_adjusted')).toHaveLength(1);
});
