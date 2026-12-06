import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {deriveBattleParticipantsFromState} from '../packages/rules/src/core/combat-resolver';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,calculateCardPower,initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';
const raw=JSON.parse(readFileSync('batch3-evidence/enkidu-enuma-ruling-probe.json','utf8'));
const config={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'fixture-enuma-revised',persistenceScope:'fixture:enuma-revised'};
const enuma={type:'activate_ability',cardInstanceId:'enuma',abilityId:'sc-enkidu-2.enuma-choice'} as const;
const responders=['p1','p2','p3','p4','p5','p6','p7'];
function setup(kind:'basic'|'skill'|'zero'='basic',withAppend=false){
 const blocked={id:'fixture.ordinary-np',name:'Control Noble Phantasm',cardType:'basic_attack',
  cardFace:{attributes:['宝具'],cost:2,basePower:4},playTiming:{phase:'action',window:'controller_play_card_window'},
  abilities:[{id:'fixture.other-np-action',kind:'phase_action',activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},effects:[{type:'draw_cards',count:1}],execution:{mode:'automatic'}}]};
 const armament=JSON.parse(readFileSync('batch3-evidence/enkidu-armament-stack-probe.json','utf8')).cards[0];
 const zero={...blocked,id:'fixture.zero-attack',name:'Zero power attack',cardFace:{...blocked.cardFace,basePower:0},abilities:[]};
 const loaded=loadAuthoringJson({...raw,cards:[...raw.cards,blocked,armament,zero]});
 if(withAppend){const base=loaded.cards['fixture.ordinary-np']!;loaded.cards['fixture.appended']={...base,id:'fixture.appended',additionalPlay:true};}
 expect(loaded.report).toEqual([]);
 const m=createMatchSession({...config,seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:responders});
 const s=m.state,pack=s.abilityRuntime!.pack;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;delete mode.roundOpening;delete mode.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=25;p.locationId=['p1','p2','p3'].includes(p.id)?'shinto':'miyama_town';}
 s.players[0]!.servantCardId='servant.enkidu';
 s.cards=s.cards.filter(c=>!['p1','p2','p3','p4'].includes(c.ownerPlayerId)||!['field','attack_area','hand','skill'].includes(c.zone));
 for(const [instanceId,definitionId,zone,ownerPlayerId] of [
   ['enuma','servant.enkidu.skill.sc-enkidu-2','skill','p1'],['pair',kind==='skill'?armament.id:kind==='zero'?'fixture.zero-attack':'card.cardb2','hand','p1'],['earlier','card.cardb3','attack_area','p1'],['own-np',blocked.id,'attack_area','p1'],
   ['p2-np',blocked.id,'attack_area','p2'],['p3-np',blocked.id,'attack_area','p3'],['p4-np',blocked.id,'attack_area','p4'],
   ['p3-hand-np',blocked.id,'hand','p3'],['p3-plain','card.cardb1','hand','p3']] as const)
  s.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId}});
 if(withAppend)s.cards.push({instanceId:'added',definitionId:'fixture.appended',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards},characters:{...pack.characters,...loaded.characters}});initializeActionTurns(s);
 for(const id of ['earlier','own-np','p2-np','p3-np','p4-np'])s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:1};
 const send=(pid:string,cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const r=m.dispatchPlayerAction(pid,cmd);expect(r.ok,JSON.stringify({cmd,rejection:r.rejection})).toBe(true);return r;
 };
 send('p1',{type:'skip_normal_move'});
 for(const id of ['pair','enuma',...(withAppend?['added']:[])])send('p1',{type:'stage_attack_card',cardInstanceId:id});
 send('p1',{type:'confirm_staged_attack'});
 const choose=(selectedIds:string[])=>({type:'choose_target' as const,decisionId:m.getPlayerView('p1').pendingDecision!.id,selectedIds});
 return {s,m,send,choose};
}
it('doubles only the other genuine physical attack in the same confirmed batch, exclusively and privately',()=>{
 const {s,m,send,choose}=setup();
 const p=(id:string)=>calculateCardPower(s,id).value;
 const pair=p('pair'), earlier=p('earlier'), card=p('enuma');
 send('p1',enuma);
 expect(s.abilityRuntime!.pendingDecision?.candidates).toEqual(['double','lock']);
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 send('p1',choose(['double']));
 expect(s.abilityRuntime!.pendingDecision?.candidates).toEqual(['pair']);
 expect(m.dispatchPlayerAction('p1',choose(['earlier'])).ok).toBe(false);
 expect(m.dispatchPlayerAction('p1',choose(['enuma'])).ok).toBe(false);
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),config);
 expect(restored.dispatchPlayerAction('p1',choose(['pair'])).ok).toBe(true);
 expect(calculateCardPower(restored.state,'pair').value).toBe(pair*2);
 expect(calculateCardPower(restored.state,'earlier').value).toBe(earlier);
 expect(calculateCardPower(restored.state,'enuma').value).toBe(card);
 expect(restored.state.abilityRuntime!.ongoingEffects.filter(e=>e.abilityId===enuma.abilityId&&e.ruleModifiers.some(m=>m.definition.rule==='enkidu_enuma_lock_battlefield'))).toHaveLength(0);
 expect(restored.dispatchPlayerAction('p1',enuma).ok).toBe(false);
 restored.state.abilityRuntime!.cardState.pair!.playedAtSequence=999;
 expect(calculateCardPower(restored.state,'pair').value).toBe(pair);
});
it('locks the whole current battlefield other than self during this round, without doubling or closing attacks',()=>{
 const {s,m,send,choose}=setup();
 s.ruleOverrides={...s.ruleOverrides,engagedPlayerIds:['p1','p2']};
 const before=calculateCardPower(s,'pair').value;
 send('p1',enuma);send('p1',choose(['lock']));
 expect(calculateCardPower(s,'pair').value).toBe(before);
 const op=(cardInstanceId:string)=>({type:'activate_ability',cardInstanceId,abilityId:'fixture.other-np-action'} as const);
 const has=(pid:string,id:string)=>{
  s.round.prioritySeat=s.players.find(p=>p.id===pid)!.seat;s.abilityRuntime!.revision++;
  return m.getPlayerView(pid).legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===id&&a.abilityId===op(id).abilityId);
 };
 expect(has('p1','own-np')).toBe(true);
 expect(has('p2','p2-np')).toBe(false);
 expect(has('p3','p3-np')).toBe(false);
 expect(has('p4','p4-np')).toBe(true);
 expect(s.cards.find(c=>c.instanceId==='p3-np')?.zone).toBe('attack_area');
 expect(s.abilityRuntime!.cardState['p3-np']?.active).toBe(true);
 s.round.prioritySeat=3;send('p3',{type:'skip_normal_move'});
 const legal=m.getPlayerView('p3').legalActions;
 expect(legal.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId==='p3-plain')).toBe(true);
 expect(legal.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId==='p3-hand-np')).toBe(false);
 s.players.find(x=>x.id==='p2')!.locationId='miyama_town';
 expect(has('p2','p2-np')).toBe(true);
 s.players.find(x=>x.id==='p4')!.locationId='shinto';
 expect(has('p4','p4-np')).toBe(false);
 const loaded=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),config);
 expect(loaded.getPlayerView('p4').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId==='p4-np')).toBe(false);
 advanceAbilityPhase(s,'action',2);
 expect(has('p4','p4-np')).toBe(true);
});


it('allows the regular powered skill while rejecting the powered additional attack in the very same batch',()=>{
 const {s,m,send,choose}=setup('skill',true);
 const before=calculateCardPower(s,'pair').value, extra=calculateCardPower(s,'added').value;
 expect(s.cards.find(c=>c.instanceId==='added')?.zone).toBe('attack_area');
 expect(before).toBeGreaterThan(0);
 expect(extra).toBeGreaterThan(0);
 send('p1',enuma);send('p1',choose(['double']));
 expect(s.abilityRuntime!.pendingDecision?.candidates).toEqual(['pair']);
 expect(m.dispatchPlayerAction('p1',choose(['added'])).ok).toBe(false);
 send('p1',choose(['pair']));
 expect(calculateCardPower(s,'pair').value).toBe(before*2);
 expect(calculateCardPower(s,'added').value).toBe(extra);
});
it('offers only the lock if the other regular attack has no power',()=>{
 const {s,m,send,choose}=setup('zero',true);
 expect(calculateCardPower(s,'pair').value).toBe(0);
 expect(calculateCardPower(s,'added').value).toBeGreaterThan(0);
 send('p1',enuma);
 expect(s.abilityRuntime!.pendingDecision?.candidates).toEqual(['lock']);
 expect(m.dispatchPlayerAction('p1',choose(['double'])).ok).toBe(false);
 send('p1',choose(['lock']));
});

it('applies a native same-attribute power addition before Enuma doubling, even if the buff is installed afterwards',()=>{
 const {s,send,choose}=setup();
 const prior=calculateCardPower(s,'earlier').value;
 const r=s.abilityRuntime!;
 const chosen=r.cardState.pair!;
 chosen.attributeOverrides=['特殊'];
 send('p1',enuma);send('p1',choose(['double']));send('p1',choose(['pair']));
 expect(calculateCardPower(s,'pair').value).toBe(6);
 // Use the unmodified existing same-attribute +2 combat modifier, installed after the multiply.
 const printed='servant.artoriac.skill.sc-artoriac-1', source='native-special-aura';
 const ability=s.abilityRuntime!.pack.cards[printed]!.abilities.find(a=>a.id==='sc-artoriac-1.residual-special-power-bonus')!;
 expect(ability.ruleModifiers).toHaveLength(1);
 s.cards.push({instanceId:source,definitionId:printed,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'field',visibility:{scope:'public'}});
 s.abilityRuntime!.cardState[source]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 s.abilityRuntime!.ongoingEffects.push({id:'native-special-aura-effect',sourceCardId:source,abilityId:ability.id,controllerId:'p1',starts:'immediate',
  duration:'round_count',startRound:s.round.roundNumber,expiresAtRound:s.round.roundNumber+2,cleanup:'expire_after_duration',
  sourceMustRemainActive:true,publicZones:[],ruleModifiers:ability.ruleModifiers.map(definition=>({definition,sourceCardId:source,controllerId:'p1'}))});
 const final=calculateCardPower(s,'pair');
 expect(final.value).toBe(10);
 expect(final.lines.map(l=>l.value).slice(-2)).toEqual([5,10]);
 expect(calculateCardPower(s,'earlier').value).toBe(prior);
});
it('applies a matching situation card bonus before doubling in the actual battlefield resolver',()=>{
 const {s,send,choose}=setup();
 s.currentSituationModifiers=[{sourceId:'situation.angra_mainyu_curse',targetTag:'力量',value:1}];
 const at=()=>deriveBattleParticipantsFromState(s,'shinto').find(p=>p.playerId==='p1')!;
 const power=(id:string)=>at().attackCards?.find(c=>c.instanceId===id)?.power;
 expect(power('pair')).toBe(4);
 const other=power('earlier'), total=at().totalPower;
 send('p1',enuma);send('p1',choose(['double']));send('p1',choose(['pair']));
 expect(power('pair')).toBe(8);
 expect(power('earlier')).toBe(other);
 expect(at().totalPower-total).toBe(4);
});
