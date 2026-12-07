import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { advanceAbilityPhase, initializeAbilityRuntime, initializeActionTurns } from '../packages/rules/src/ability/interpreter';

const library = JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json', () => ({ default: library }));
const api = await import('../packages/rules/src/match-session');
const seats=['p1','p2','p3','p4','p5','p6','p7'];
function prepare(hero:'tristan'|'iskandar'|'vlad', skill:string){
 const m=api.createMatchSession({seed:23122,humanPlayerIds:seats,startingServantIds:[
  'servant.tristan','servant.iskandar','servant.mordred','servant.atalanta','servant.boudica','servant.vlad','servant.gil']});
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
it.each([false,true])('Tristan Lament uses printed base-power matches and takes the fallback only without a match (%s)', match=>{
 const {m,s,p,other,source,companion,play,send,must}=prepare('tristan','sc-tristan-1');
 const command={type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-tristan-1.lament'} as const;
 const peer=s.cards.find(c=>c.ownerPlayerId===other.id&&['hand','deck'].includes(c.zone))!;
 if(match){
  peer.definitionId=companion.definitionId;
  peer.zone='attack_area';peer.visibility={scope:'public'};
  s.abilityRuntime!.cardState[peer.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 play();
 expect(send(command).ok).toBe(false);
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=p.seat;
 const deck=s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='deck').length;
 must(command);
 const restored=api.restoreMatchSession(m.serializeSession());
 expect(restored.state.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='deck')).toHaveLength(deck-(match?0:3));
 if(match)expect(restored.state.abilityRuntime!.cardState[peer.instanceId]).toMatchObject({active:false,faceDown:true});
 else expect(restored.state.cards.find(c=>c.instanceId===companion.instanceId)?.zone).toBe('attack_area');
});

it('Tristan stores the number actually selected and cannot consume the restored choice twice',()=>{
 const {m,s,p,other,source,basics,play,send}=prepare('tristan','sc-tristan-2');
 basics[1]!.zone='discard';basics[2]!.zone='discard';
 const enemy=s.cards.find(c=>c.ownerPlayerId===other.id&&c.zone==='deck')!;enemy.zone='discard';
 play();
 const resumed=api.restoreMatchSession(m.serializeSession());
 const decision=resumed.state.abilityRuntime!.pendingDecision!;
 expect(decision.candidates).toEqual(expect.arrayContaining([basics[1]!.instanceId,basics[2]!.instanceId]));
 expect(decision.candidates).not.toContain(enemy.instanceId);
 const choose=(id:string)=>resumed.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:decision.id,selectedIds:[id]});
 expect(choose(enemy.instanceId).ok).toBe(false);
 expect(choose(basics[1]!.instanceId).ok).toBe(true);
 expect(choose(basics[2]!.instanceId).ok).toBe(false);
 expect(resumed.state.abilityRuntime!.cardState[source.instanceId]?.values?.memory).toBe(3);
 expect(send({type:'choose_target',decisionId:'unrelated',selectedIds:[]}).ok).toBe(false);
});

it('Iskandar army takes a legal mix, resumes the pending choice once and clears the five temporary attacks',()=>{
 const {m,s,p,source,play,must}=prepare('iskandar','sc-iskandar-np');
 play();
 const temps=()=>s.cards.filter(c=>c.controllerPlayerId===p.id&&s.abilityRuntime!.cardState[c.instanceId]?.temporaryAttack);
 expect(temps()).toHaveLength(0);
 must({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-iskandar-np.create-army'});
 const resumed=api.restoreMatchSession(m.serializeSession());
 const decision=resumed.state.abilityRuntime!.pendingDecision!;
 const choose=(id:string)=>resumed.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:decision.id,selectedIds:[id]});
 expect(choose('strength-6').ok).toBe(false);
 expect(choose('strength-2').ok).toBe(true);
 expect(choose('strength-2').ok).toBe(false);
 const built=resumed.state.cards.filter(c=>c.controllerPlayerId===p.id&&resumed.state.abilityRuntime!.cardState[c.instanceId]?.temporaryAttack);
 expect(built).toHaveLength(5);
 const stats=built.map(c=>resumed.state.abilityRuntime!.cardState[c.instanceId]!.temporaryAttack!);
 expect(stats.every(x=>x.basePower===2&&x.basic)).toBe(true);
 expect(stats.filter(x=>x.attributes.includes('\u529b\u91cf'))).toHaveLength(2);
 advanceAbilityPhase(resumed.state,'round_end');
 expect(resumed.state.cards.some(c=>built.some(b=>b.instanceId===c.instanceId)&&c.zone==='attack_area')).toBe(false);
});

it('Iskandar draws with a regular basic companion and only offers legal low-power cards for the mount',()=>{
 const {m,s,p,source,basics,play,must}=prepare('iskandar','sc-iskandar-1');
 const current=s.abilityRuntime!.pack;
 const low=basics.slice(1).find(c=>(current.cards[c.definitionId]!.cardFace.basePower as number)<=3)!;
 const high=basics.slice(1).find(c=>(current.cards[c.definitionId]!.cardFace.basePower as number)>3)!;
 for(const c of [low,high]){expect(c).toBeDefined();c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:p.id};}
 play();
 expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='hand')).toHaveLength(3);
 must({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-iskandar-1.summon-mount'});
 const decision=s.abilityRuntime!.pendingDecision!;
 expect(decision.candidates).toContain(low.instanceId);
 expect(decision.candidates).not.toContain(high.instanceId);
 expect(m.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:decision.id,selectedIds:[high.instanceId]}).ok).toBe(false);
 must({type:'choose_target',decisionId:decision.id,selectedIds:[low.instanceId]});
 expect(s.cards.find(c=>c.instanceId===low.instanceId)?.zone).toBe('attack_area');
 expect(s.cards.find(c=>c.instanceId===high.instanceId)?.zone).toBe('hand');
});

it('Vlad movement denies the workshop, keeps the restored choice usable and moves only once',()=>{
 const {m,p,source,play,must}=prepare('vlad','sc-vlad-3');
 play();
 must({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-vlad-3.battle-continuation'});
 const resumed=api.restoreMatchSession(m.serializeSession()), d=resumed.state.abilityRuntime!.pendingDecision!;
 expect(d.candidates).not.toContain('magic_workshop');
 const target=d.candidates.find(id=>id!=='shinto')!;
 expect(target).toBeDefined();
 const choose=(id:string)=>resumed.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:d.id,selectedIds:[id]});
 expect(choose('magic_workshop').ok).toBe(false);
 expect(choose(target).ok).toBe(true);
 expect(choose(target).ok).toBe(false);
 expect(resumed.state.players.find(q=>q.id===p.id)?.locationId).toBe(target);
});
it('Vlad can pay and play one extra physical hand card without terrain, but gets no second choice',()=>{
 const {m,s,p,source,basics,play,must}=prepare('vlad','sc-vlad-2');
 const extra=basics[1]!, held=basics[2]!;
 for(const c of [extra,held]){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:p.id};}
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 mode.terrainAssignments={};
 play();
 must({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-vlad-2.kazikli-bey'});
 const d=s.abilityRuntime!.pendingDecision!;
 const before=s.players.find(q=>q.id===p.id)!.mana;
 must({type:'choose_target',decisionId:d.id,selectedIds:[extra.instanceId]});
 expect(s.cards.find(c=>c.instanceId===extra.instanceId)?.zone).toBe('attack_area');
 expect(s.cards.find(c=>c.instanceId===held.instanceId)?.zone).toBe('hand');
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(s.players.find(q=>q.id===p.id)!.mana).toBe(before-(s.abilityRuntime!.cardState[extra.instanceId]?.paidManaOnPlay??0));
});
