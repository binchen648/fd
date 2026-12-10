
import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,dispatchAbilityCommand,getLegalActions,getReachableLocationsAlongArrows,advanceAbilityPhase,initializeActionTurns,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {getTotalPowerBreakdowns,resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
const def='servant.hassanhf.skill.sc-hassanhf-3', aid='sc-hassanhf-3.presence-concealment';
const source='b5-hassanhf';
function setup(){
 const raw=JSON.parse(readFileSync(new URL('./servant.hassanhf.partial.json',import.meta.url),'utf8'));
 const pack=loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2,3]});
 s.cards=[];s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='battle';s.round.prioritySeat=1;
 for(const p of s.players.slice(0,3)) p.locationId='shinto';
 initializeAbilityRuntime(s,pack);
 s.cards.push({instanceId:source,definitionId:def,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});
 s.abilityRuntime!.cardState[source]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 return s;
}
const fight=(s:ReturnType<typeof setup>,powers:number[])=>resolveBattlefield(s,{battlefieldId:'shinto',
 participants:powers.map((totalPower,i)=>({playerId:'p'+(i+1),totalPower}))}).nextState;
it.each([true,false])('the actual Hundred Faces class card handles tied leaders before scoring; activate=%s',(activate)=>{
 const first=fight(setup(),[5,10,10]);
 expect(first.battleResults).toHaveLength(0);
 const action=getLegalActions(first,'p1').find(a=>activate?a.type==='resolve_response'&&a.abilityId===aid&&a.cardInstanceId===source:a.type==='decline_this_window');
 expect(action).toBeDefined();
 expect(dispatchAbilityCommand(first,'p1',action!).ok).toBe(true);
 const after=fight(first,[5,10,10]);
 expect(after.battleResults[0]?.winnerPlayerIds).toEqual(activate?['p1']:['p2','p3']);
});
it.each([[6,11], [5,8,11], [10,5,10]])('does not offer assassination without three players or strict-second standing: %j', (...powers)=>{
 const out=fight(setup(),powers);
 expect(getLegalActions(out,'p1').some(a=>a.type==='resolve_response'&&a.abilityId===aid)).toBe(false);
});

it('keeps the printed Noble Phantasm and reveals only on a committed play',()=>{
 const s=setup();
 s.cards=[];s.round.activePhase='action';s.players[0]!.mana=12;
 const pack=s.abilityRuntime!.pack;
 const library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 pack.cards['card.cardb1']=library.rules.cards['card.cardb1'];
 const raw=JSON.parse(readFileSync(new URL('./servant.hassanhf.partial.json',import.meta.url),'utf8'));
 const npId=raw.cards.find((c:{id:string})=>c.id.endsWith('sc-hassanhf-2')).id;
 expect(pack.cards[npId]!.cardFace).toMatchObject({cost:5,basePower:6,attributes:['迅捷','宝具']});
 s.cards.push({instanceId:'np',definitionId:npId,zone:'skill',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
  {instanceId:'hand',definitionId:'card.cardb1',zone:'hand',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 initializeActionTurns(s);
 const command=(a:Parameters<typeof dispatchAbilityCommand>[2])=>expect(dispatchAbilityCommand(s,'p1',a).rejection).toBeUndefined();
 command({type:'skip_normal_move'});
 command({type:'stage_attack_card',cardInstanceId:'np'});
 command({type:'stage_attack_card',cardInstanceId:'hand'});
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 command({type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
});


it('records no played instance for staging or a rejected confirmation; committed skills are distinguishable from basic attacks',()=>{
 const s=setup(),r=()=>s.abilityRuntime!;
 s.cards=[];s.round.activePhase='action';s.players[0]!.mana=12;
 const basic='card.cardb1',np='servant.hassanhf.skill.sc-hassanhf-2';
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 r().pack.cards[basic]=lib.rules.cards[basic];
 for(const [instanceId,definitionId,zone] of [['np',np,'skill'],['hand',basic,'hand']] as const)
   s.cards.push({instanceId,definitionId,zone,ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 initializeActionTurns(s);
 const send=(a:Parameters<typeof dispatchAbilityCommand>[2])=>dispatchAbilityCommand(s,'p1',a);
 expect(send({type:'skip_normal_move'}).ok).toBe(true);
 expect(send({type:'stage_attack_card',cardInstanceId:'np'}).ok).toBe(true);
 expect(send({type:'stage_attack_card',cardInstanceId:'np'}).ok).toBe(false);
 expect(r().cardState.np?.playedRound).not.toBe(s.round.roundNumber);
 expect(send({type:'stage_attack_card',cardInstanceId:'hand'}).ok).toBe(true);
 expect(send({type:'confirm_staged_attack'}).ok).toBe(true);
 const played=s.cards.filter(c=>r().cardState[c.instanceId]?.playedRound===s.round.roundNumber);
 expect(played.map(c=>c.instanceId).sort()).toEqual(['hand','np']);
 expect(played.filter(c=>r().pack.cards[c.definitionId]?.cardType==='servant_skill').map(c=>c.instanceId)).toEqual(['np']);
 expect(send({type:'confirm_staged_attack'}).ok).toBe(false);
});

it('tracking marks only co-located opponents and charges once per round including pre-mark use',()=>{
 const s=setup(),r=s.abilityRuntime!,track='servant.hassanhf.skill.sc-hassanhf-1';
 s.round.activePhase='action';s.round.prioritySeat=1;s.players[2]!.locationId='miyama_town';
 s.cards[0]!.definitionId=track; const pen=r.abilityUsage;
 // This row stands for the separately verified committed pre-mark use producer.
 pen['round-skill-use:'+JSON.stringify('p2')+':'+JSON.stringify('actual-p2-skill')]=s.round.roundNumber;
 const mark=dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:source,abilityId:'sc-hassanhf-1.track'});
 expect(mark.ok,JSON.stringify(mark.rejection)).toBe(true);
 s.players[1]!.vp=7;const pts=()=>s.players.slice(0,3).map(p=>p.vp);
 const before=pts();expect(Object.keys(s.abilityRuntime!.abilityUsage)).toContain(JSON.stringify(['hassan:tracking',source,'p1','p2']));advanceAbilityPhase(s,'round_end');
 expect(pts()).toEqual([before[0],before[1]!-2,before[2]]);
 processAbilityEvent(s,{id:'different-test-round-end',type:'round_end'});
 expect(pts()).toEqual([before[0],before[1]!-2,before[2]]);
});

it('places only the actual drawn cards face down, never preexisting hand cards, and does not play or charge for either join',()=>{
 const s=setup();s.round.activePhase='action';s.round.prioritySeat=1;s.cards[0]!.definitionId='servant.hassanhf.skill.sc-hassanhf-2';
 for(const [id,zone] of [['old','hand'],['top','deck'],['second','deck'],['third','deck']] as const)
  s.cards.push({instanceId:id,definitionId:def,ownerPlayerId:'p1',controllerPlayerId:'p1',zone,visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 const mana=s.players[0]!.mana;
 const result=dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:source,abilityId:'sc-hassanhf-2.draw-dark'});
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 for(const id of ['top','second']){
  expect(s.cards.find(c=>c.instanceId===id)).toMatchObject({zone:'attack_area',visibility:{scope:'owner_only'}});
  expect(s.abilityRuntime!.cardState[id]).toMatchObject({active:false,faceDown:true});
 }
 expect(s.cards.find(c=>c.instanceId==='old')!.zone).toBe('hand');
 expect(s.cards.find(c=>c.instanceId==='third')!.zone).toBe('deck');
 expect(s.players[0]!.mana).toBe(mana);
 expect(Object.keys(s.abilityRuntime!.abilityUsage).filter(k=>k.startsWith('round-skill-use:'))).toHaveLength(1);
});

it.each(['recon','activate-two'])('combat alternative %s commits once; actual move alone grants mana, pair pays both exact instances',branch=>{
 const s=setup();s.cards[0]!.definitionId='servant.hassanhf.skill.sc-hassanhf-2';
 for(const id of ['dark-a','dark-b','dark-c']){
  s.cards.push({instanceId:id,definitionId:def,controllerPlayerId:'p1',ownerPlayerId:'p1',zone:'attack_area',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
  s.abilityRuntime!.cardState[id]={active:false,faceDown:true,playedRound:0};
 }
 s.players[0]!.mana=8;
 const cast=(b:string)=>dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:source,abilityId:'sc-hassanhf-2.'+b});
 const res=cast(branch);expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
 if(branch==='recon'){
  expect(s.players[0]!.locationId).toBe('recon');expect(s.players[0]!.mana).toBe(10);
 }else{
  const viewer=s.abilityRuntime!.pendingDecision!;expect([viewer.min,viewer.max,viewer.candidates]).toEqual([2,2,['dark-a','dark-b','dark-c']]);const id=viewer.id;
  const pick=(...selectedIds:string[])=>dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:id,selectedIds});
  expect(pick('dark-a','dark-a').ok).toBe(false);expect(s.players[0]!.mana).toBe(8);
  const ok=pick('dark-b','dark-a');expect(ok.ok,JSON.stringify(ok.rejection)).toBe(true);
  expect(s.players[0]!.mana).toBe(2);
  for(const id of ['dark-a','dark-b'])expect(s.abilityRuntime!.cardState[id]).toMatchObject({faceDown:false,active:true,facedownActionUsesInCombat:1});
  expect(s.abilityRuntime!.cardState['dark-c']!.faceDown).toBe(true);
 }
 expect(cast(branch==='recon'?'activate-two':'recon').ok).toBe(false);
});

it('forced pair uses real Mordred variable payment and then only the legal face of Sitonai; cannot skip',()=>{
 const s=setup(),r=s.abilityRuntime!;s.cards[0]!.definitionId='servant.hassanhf.skill.sc-hassanhf-2';
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8')).rules.cards;
 for(const [id,defId] of [['burst','servant.mordred.skill.sc-mordred-2'],['freeze','servant.sitonai.skill.sc-sitonai-2']] as const){
   r.pack.cards[defId]=lib[defId];s.cards.push({instanceId:id,definitionId:defId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
   r.cardState[id]={active:false,faceDown:true,playedRound:0};
 }
 s.players[0]!.mana=11;
 const send=(a:Parameters<typeof dispatchAbilityCommand>[2])=>dispatchAbilityCommand(s,'p1',a);
 const pick=(...selectedIds:string[])=>send({type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds});
 expect(send({type:'activate_ability',cardInstanceId:source,abilityId:'sc-hassanhf-2.activate-two'}).ok).toBe(true);
 expect(pick('burst','freeze').ok).toBe(true);
 expect(s.players[0]!.mana).toBe(5);
 expect(s.abilityRuntime!.pendingDecision?.target.id).toBe('hassan-forced-action-value');
 const cfg={persistenceSecret:'hassan-dual',persistenceScope:'hassan-dual',restorePackKind:'trusted_authoring_fixture' as const};
 const room=new MatchSession(cfg,false);room.state=s;
 const afterRestore=restoreMatchSession(room.serializeSession(),cfg);Object.assign(s,afterRestore.state);
 expect(pick().ok).toBe(false);
 const go=pick('2');expect(go.ok,JSON.stringify(go.rejection)).toBe(true);
 expect(s.players[0]!.mana).toBe(3);
 expect(s.abilityRuntime!.usedAbilities['freeze:sc-sitonai-2.freeze-draw']).toBe(s.round.roundNumber);
 expect(s.abilityRuntime!.usedAbilities['freeze:sc-sitonai-2.freeze-mana-gain']).toBeUndefined();
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
});
