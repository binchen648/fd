import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { advanceAbilityPhase, calculateCardPower, initializeAbilityRuntime, initializeActionTurns } from '../packages/rules/src/ability/interpreter';

const library = JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json', () => ({ default: library }));
const api = await import('../packages/rules/src/match-session');
const seats=['p1','p2','p3','p4','p5','p6','p7'];
function prepare(hero:'ryouma', skill:string){
 const m=api.createMatchSession({seed:23122,humanPlayerIds:seats,startingServantIds:[
  'servant.ryouma','servant.iskandar','servant.mordred','servant.atalanta','servant.boudica','servant.vlad','servant.gil']});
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

it.each([false,true])('Dragon Wrath draws first, resumes a private discard and only buffs actual Strength discards (%s)', mixed=>{
 const {m,s,p,other,source,companion,basics,play,must}=prepare('ryouma','sc-ryouma-3');
 const remaining=basics.filter(c=>c.instanceId!==companion.instanceId);
 const strength=remaining.find(c=>(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.attributes ?? []).includes('\u529b\u91cf'))!;
 const normal=remaining.find(c=>!(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.attributes ?? []).includes('\u529b\u91cf'))!;
 expect(strength).toBeDefined();expect(normal).toBeDefined();
 for(const c of [strength,normal]){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:p.id};}
 play();
 const hand=()=>s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='hand').length;
 const beforeDraw=hand();
 const beforeMana=s.players.find(q=>q.id===p.id)!.mana;
 const beforePower=calculateCardPower(s,source.instanceId).value;
 must({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-ryouma-3.dragon-wrath'});
 expect(hand()).toBe(beforeDraw+2);
 expect(s.players.find(q=>q.id===p.id)?.mana).toBe(beforeMana-3);
 const restored=api.restoreMatchSession(m.serializeSession());
 const d=restored.getPlayerView(p.id).pendingDecision!;
 expect(d.candidates).toEqual(expect.arrayContaining([strength.instanceId,normal.instanceId]));
 expect(restored.getPlayerView(other.id).pendingDecision).toBeUndefined();
 expect(restored.dispatchPlayerAction(other.id,{type:'choose_target',decisionId:d.id,selectedIds:[strength.instanceId]}).ok).toBe(false);
 const choose=(ids:string[])=>restored.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:d.id,selectedIds:ids});
 expect(choose(mixed?[strength.instanceId,normal.instanceId]:[]).ok).toBe(true);
 expect(choose([strength.instanceId]).ok).toBe(false);
 const after=api.restoreMatchSession(restored.serializeSession());
 expect(calculateCardPower(after.state,source.instanceId).value).toBe(beforePower+(mixed?2:0));
 expect(after.state.cards.find(c=>c.instanceId===strength.instanceId)?.zone).toBe(mixed?'discard':'hand');
 expect(after.state.cards.find(c=>c.instanceId===normal.instanceId)?.zone).toBe(mixed?'discard':'hand');
 advanceAbilityPhase(after.state,'round_start',after.state.round.roundNumber+1);
 expect(calculateCardPower(after.state,source.instanceId).value).toBe(beforePower);
});
