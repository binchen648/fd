import { expect,it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { advanceAbilityPhase,getLegalActions } from '../../src/ability/interpreter';
import { collectSameLocationManaSpendRewards } from '../../src/ability/mana-transaction-capability';
import { hasEffectDefeat } from '../../src/ability/effect-defeat';
import { MatchSession, restoreMatchSession } from '../../src/match-session';

const auth={persistenceSecret:'tesla-alice-presence-proof',persistenceScope:'tesla-alice-presence'};
const tesla='servant.tesla.skill.sc-tesla-';
function setup(options:{aliceServant?:string; rivalServant?:string;rivalMaster?:string}={}) {
 const mains=[options.aliceServant??'servant.ozymandias',options.rivalServant??'servant.tesla','servant.leonidas'];
 const mates=Object.entries(pack.rules.decks).filter(([id,deck])=>deck.length===12&&!mains.includes(id)).slice(0,4).map(([id])=>id);
 const session=new MatchSession({...auth,seed:17,preserveRosterOrder:true,
   startingMasterIds:['master.alice',options.rivalMaster??'master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
   startingServantIds:[...mains,...mates],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=session.state;
 const run=(pid:string,command:Parameters<typeof session.dispatchPlayerAction>[1])=>{
   const result=session.dispatchPlayerAction(pid,command);
   expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 };
 for(let i=0;i<24;i++){
   const r=s.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
   if(!d&&!w)break;
   if(d)run(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
   else run(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
 }
 s.round={...s.round,roundNumber:2,activePhase:'advance',prioritySeat:1};
 for(const p of s.players)p.locationId=p.id==='p1'?'miyama_town':'magic_workshop';
 const deploy=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.alice.skill.s1')!;
 run('p1',{type:'activate_ability',cardInstanceId:deploy.instanceId,abilityId:'alice.s1.deploy'});
 const d=s.abilityRuntime!.pendingDecision!;
 run('p1',{type:'choose_target',decisionId:d.id,selectedIds:['shinto']});
 const play=(pid:string,a:string,b?:string)=>{
   s.round.prioritySeat=s.players.find(p=>p.id===pid)!.seat;
   run(pid,{type:'skip_normal_move'});
   run(pid,{type:'stage_attack_card',cardInstanceId:a});
   const second=b??getLegalActions(s,pid).find(entry=>entry.type==='stage_attack_card'&&entry.cardInstanceId!==a)?.cardInstanceId;
   expect(second).toBeDefined();
   run(pid,{type:'stage_attack_card',cardInstanceId:second!});
   run(pid,{type:'confirm_staged_attack'});
 };
 return {session,s,run,play};
}
function facts(session:MatchSession,viewer='spectator:tesla-alice') {
 return session.projectToClientState(viewer).logs.flatMap(l=>Array.isArray(l.payload?.tableJournal)?l.payload.tableJournal:[]);
}
it('S1 rewards an actual 7-mana payment by Alice if she shares only the phantom location, once',()=>{
 for(const location of ['shinto','miyama_town','magic_workshop'] as const) {
   const {session,s,play}=setup();
   s.players[1]!.locationId=location;
   advanceAbilityPhase(s,'action',2);
   s.players[0]!.mana=12;s.players[1]!.mana=8;
   const source='p2-'+tesla+'1';
   play('p2',source,'p2-card.cardq2-1');
   const prior=s.players[1]!.mana;
   if (location==='shinto') {
     expect(collectSameLocationManaSpendRewards(s,'p1',2,'miyama_town')).toEqual([]);
     expect(collectSameLocationManaSpendRewards(s,'p1',2,'shinto')).toContainEqual(expect.objectContaining({locationId:'shinto'}));
   }
   play('p1','p1-servant.ozymandias.skill.sc-ozymandias-2','p1-basic.luck-1');
   expect(s.abilityRuntime!.manaSpentThisRound?.p1).toBe(7);
   expect(s.players[1]!.mana).toBe(prior+(location==='magic_workshop'?0:2));
   const rows=facts(session).filter(r=>r.source===source && r.deltas?.some((d:{amount:number})=>d.amount===2));
   expect(rows).toHaveLength(location==='magic_workshop'?0:1);
   if(rows.length)expect(rows[0].locations).toContain(location);
 }
});
it('S3 counts one Alice at her confirmed phantom for both the forced and manual +2, but never an unshared location',()=>{
 for(const location of ['shinto','miyama_town','magic_workshop'] as const) {
   const {session,s,play,run}=setup();
   const source='p2-'+tesla+'3';
   s.players[1]!.locationId=location;
   advanceAbilityPhase(s,'action',2);
   s.players[0]!.mana=8;s.players[1]!.mana=8;
   play('p2',source,'p2-card.cardq2-1');
   expect(s.players[0]!.mana).toBe(location==='magic_workshop'?8:10);
   advanceAbilityPhase(s,'battle',2);
   s.round.prioritySeat=2;
   // In workshop other players may still be legal recipients; Alice must never appear there.
   const action=getLegalActions(s,'p2').find(a=>a.type==='activate_ability'&&a.abilityId==='sc-tesla-3.combat-grant');
   if(action)run('p2',action);
   else expect(location).toBe('magic_workshop');
   expect(s.players[0]!.mana).toBe(location==='magic_workshop'?8:12);
   const rows=facts(session).filter(r=>r.source===source && r.deltas?.some((d:{player:string;amount:number})=>d.player==='p1'&&d.amount===2));
   expect(rows).toHaveLength(location==='magic_workshop'?0:2);
   for(const row of rows)expect(row.locations).toContain(location);
 }
});
it('S2 commits an effect defeat once at Alice’s phantom, keeping mana, defeat and spend-to-power separate',()=>{
 const {session,s,play,run}=setup();
 s.players[1]!.locationId='shinto';
 advanceAbilityPhase(s,'action',2);
 s.players[0]!.mana=12;s.players[1]!.mana=12;
 const source='p2-'+tesla+'2';
 play('p2',source,'p2-card.cardq2-1');
 expect(s.players[1]!.mana).toBe(0);
 expect(facts(session)).toContainEqual(expect.objectContaining({source,deltas:[
   {player:'p2',resource:'mana',amount:-12},{player:'p2',resource:'power',amount:12},
 ]}));
 s.round.prioritySeat=1;
 const overflow=()=>{
   const gain=getLegalActions(s,'p1').find(a=>a.type==='activate_ability'&&a.abilityId==='command-spell.gain-mana')!;
   expect(gain).toBeDefined();
   run('p1',gain);
 };
 overflow();
 expect(hasEffectDefeat(s,'p1')).toBe(true);
 const journal=()=>facts(session).filter(r=>r.source===source&&r.defeatedPlayers?.includes('p1'));
 expect(s.abilityRuntime!.effectDefeats?.filter(r=>r.sourceCardId===source)).toMatchObject([
   {battlefieldId:'shinto',targetPlayerIds:['p1']},
 ]);
 expect(journal()).toHaveLength(1);
 expect(journal()[0]).toMatchObject({locations:['shinto'],defeatedPlayers:['p1']});
 overflow();
 expect(journal()).toHaveLength(1);
 for(const viewer of ['p1','p2','spectator:tesla-alice'])expect(facts(session,viewer).filter(r=>
   r.source===source&&r.defeatedPlayers?.includes('p1'))).toHaveLength(1);
});

it('S1 overflow by a committed seal yields public +5 power, never +5 mana',()=>{
 const {session,s,play,run}=setup();
 s.players[1]!.locationId='shinto';
 advanceAbilityPhase(s,'action',2);
 s.players[1]!.mana=8;
 const source='p2-'+tesla+'1';
 play('p2',source,'p2-card.cardq2-1');
 s.players[1]!.mana=12;
 const gain=getLegalActions(s,'p2').find(a=>a.type==='activate_ability'&&a.abilityId==='command-spell.gain-mana')!;
 expect(gain).toBeDefined();
 run('p2',gain);
 expect(s.players[1]!.mana).toBe(12);
 expect(s.abilityRuntime!.roundTotalPowerAdjustments.byPlayer.p2).toBe(5);
 for(const view of ['p1','p2','spectator:tesla-alice']){
   const rows=facts(session,view).filter(r=>r.source===source && r.deltas?.some((d:{amount:number})=>d.amount===5));
   expect(rows).toHaveLength(1);
   expect(rows[0].deltas).toEqual([{player:'p2',resource:'power',amount:5}]);
 }
});
it('Caren binds Alice at her phantom with one option set and revalidates the actual committed choice',()=>{
 const {session,s,play,run}=setup({rivalMaster:'master.caren',rivalServant:'servant.medusa'});
 s.players[1]!.locationId='shinto';s.players[1]!.mana=12;
 advanceAbilityPhase(s,'action',2);
 play('p2','p2-servant.medusa.skill.sc-medusa-2','p2-card.cardq2-1');
 s.abilityRuntime!.roundTotalPowerAdjustments={round:2,byPlayer:{}};
 const bindings=()=>getLegalActions(s,'p2').filter(a=>a.type==='activate_ability' && a.abilityId==='caren.s3.bind-opponent');
 expect(bindings()).toHaveLength(1);
 run('p2',bindings()[0]!);
 const d=s.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toEqual([1,2,3,4,5].map(n=>'p1::penalty:'+n));
 expect(session.getPlayerView('p1').pendingDecision).toBeUndefined();
 expect(session.projectToClientState('spectator:caren').interactionWindows.some(w=>w.id===d.id)).toBe(false);
 run('p2',{type:'choose_target',decisionId:d.id,selectedIds:['p1::penalty:3']});
 expect(s.abilityRuntime!.roundTotalPowerAdjustments.byPlayer.p1).toBe(-3);
});
it('Cu counts Alice once at the phantom and requires exactly one distinct opponent',()=>{
 const {session,s,play,run}=setup({rivalServant:'servant.cu'});
 s.players[1]!.locationId='shinto';s.players[1]!.mana=12;
 advanceAbilityPhase(s,'action',2);
 play('p2','p2-servant.cu.skill.sc-cu-1','p2-card.cardq3-1');
 advanceAbilityPhase(s,'battle',2);
 s.round.prioritySeat=2;
 const pierce=()=>getLegalActions(s,'p2').find(a=>a.type==='activate_ability'&&a.abilityId==='sc-cu-1.pierce-heart');
 expect(pierce()).toBeDefined();
 s.players[2]!.locationId='shinto';
 expect(pierce()).toBeUndefined();
 s.players[2]!.locationId='magic_workshop';
 run('p2',pierce()!);
 const d=s.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toEqual(['p1']);
 run('p2',{type:'choose_target',decisionId:d.id,selectedIds:['p1']});
 expect(hasEffectDefeat(s,'p1')).toBe(true);
 expect(facts(session)).toContainEqual(expect.objectContaining({source:'p2-servant.cu.skill.sc-cu-1',
   locations:['shinto'],defeatedPlayers:['p1']}));
});

it('Siegfried cloak protects both Alice presences against Tesla in the actual shared location',()=>{
 for(const field of ['miyama_town','shinto'] as const) {
   const {s,play,run}=setup({aliceServant:'servant.siegfried'});
   s.players[1]!.locationId=field;
   s.players[0]!.mana=12;s.players[1]!.mana=12;
   advanceAbilityPhase(s,'action',2);
   play('p1','p1-servant.siegfried.skill.sc-siegfried-1');
   s.players[0]!.mana=12;
   const cloak=getLegalActions(s,'p1').find(a=>a.type==='activate_ability'&&a.abilityId==='sc-siegfried-1.invisibility-cloak')!;
   expect(cloak).toBeDefined();
   run('p1',cloak);
   // The real forced grant must not produce any receipt even if its target
   // would overflow; it is prevented before grant and defeat calculation.
   const s3='p2-'+tesla+'3';
   play('p2',s3,'p2-card.cardq2-1');
   expect(s.abilityRuntime!.events.find(e=>e.sourceCardId===s3&&e.playerId==='p1'&&
     e.type==='same_location_opponent_mana_granted')).toBeUndefined();
   advanceAbilityPhase(s,'battle',2);
   s.round.prioritySeat=2;
   expect(getLegalActions(s,'p2').some(a=>a.type==='activate_ability'&&a.abilityId==='sc-tesla-3.combat-grant')).toBe(false);
 }
});

it('Cu cannot log an actual defeat against a phantom protected by Siegfried’s legal cloak',()=>{
 const {session,s,play,run}=setup({aliceServant:'servant.siegfried',rivalServant:'servant.cu'});
 s.players[1]!.locationId='shinto';
 s.players[0]!.mana=12;s.players[1]!.mana=12;
 advanceAbilityPhase(s,'action',2);
 play('p1','p1-servant.siegfried.skill.sc-siegfried-1');
 const cloak=getLegalActions(s,'p1').find(a=>a.type==='activate_ability'&&a.abilityId==='sc-siegfried-1.invisibility-cloak')!;
 run('p1',cloak);
 play('p2','p2-servant.cu.skill.sc-cu-1','p2-card.cardq3-1');
 advanceAbilityPhase(s,'battle',2);
 s.round.prioritySeat=2;
 const pierce=getLegalActions(s,'p2').find(a=>a.type==='activate_ability'&&a.abilityId==='sc-cu-1.pierce-heart')!;
 run('p2',pierce);
 const d=s.abilityRuntime!.pendingDecision!;
 run('p2',{type:'choose_target',decisionId:d.id,selectedIds:['p1']});
 expect(hasEffectDefeat(s,'p1')).toBe(false);
 expect(facts(session).filter(r=>r.source==='p2-servant.cu.skill.sc-cu-1'&&r.defeatedPlayers)).toEqual([]);
 expect(s.abilityRuntime!.events.some(e=>e.type==='effect_defeat_applied'&&e.sourceCardId==='p2-servant.cu.skill.sc-cu-1')).toBe(false);
});

it('Alice’s Tesla keeps two owner-only source-location choices, resumes either before granting, and never pays both sites',()=>{
 const {session,s,play}=setup({aliceServant:'servant.tesla',rivalServant:'servant.achilles'});
 const source='p1-'+tesla+'3';
 advanceAbilityPhase(s,'action',2);
 s.players[1]!.locationId='shinto';s.players[2]!.locationId='miyama_town';
 s.players[0]!.mana=12;s.players[1]!.mana=4;s.players[2]!.mana=4;
 play('p1',source);
 const balances=(live:MatchSession)=>live.state.players.slice(1,3).map(p=>p.mana);
 const choice=(live:MatchSession,abilityId:string)=>{
   const decision=live.state.abilityRuntime!.pendingDecision!;
   expect(decision).toMatchObject({controllerId:'p1',target:{id:'alice_ability_battlefield',visibility:'owner_only'},
     context:{sourceCardId:source,abilityId},candidates:['miyama_town','shinto']});
   expect(live.getPlayerView('p1').pendingDecision?.candidates).toEqual(decision.candidates);
   for(const viewer of ['p2','spectator:alice-tesla']){
     const view=live.projectToClientState(viewer);
     expect(view.view.pendingDecision).toBeUndefined();
     expect(view.interactionWindows.some(w=>w.id===decision.id)).toBe(false);
   }
   return decision;
 };
 const choose=(live:MatchSession,id:string,decisionId:string,selectedIds:string[])=>
   live.dispatchPlayerAction(id,{type:'choose_target',decisionId,selectedIds});
 const before=choice(session,'sc-tesla-3.on-play-grant');
 expect(balances(session)).toEqual([4,4]);
 expect(choose(session,'p2',before.id,['shinto']).ok).toBe(false);
 expect(choose(session,'p1',before.id,[]).ok).toBe(false);
 expect(choose(session,'p1',before.id,['magic_workshop']).ok).toBe(false);
 expect(balances(session)).toEqual([4,4]);
 const restored=restoreMatchSession(session.serializeSession(),auth);
 const d=choice(restored,'sc-tesla-3.on-play-grant');
 expect(choose(restored,'p1',d.id,['shinto']).ok).toBe(true);
 expect(balances(restored)).toEqual([6,4]);
 expect(choose(restored,'p1',d.id,['shinto']).ok).toBe(false);
 const battlefield=restored.state;
 advanceAbilityPhase(battlefield,'battle',2);
 battlefield.round.prioritySeat=1;
 const active=getLegalActions(battlefield,'p1').find(a=>a.type==='activate_ability'&&a.abilityId==='sc-tesla-3.combat-grant')!;
 expect(active).toBeDefined();
 expect(restored.dispatchPlayerAction('p1',active).ok).toBe(true);
 const d2=choice(restored,'sc-tesla-3.combat-grant');
 expect(balances(restored)).toEqual([6,4]);
 const expired=restoreMatchSession(restored.serializeSession(),auth);
 ++expired.state.round.roundNumber;
 expect(choose(expired,'p1',d2.id,['miyama_town']).ok).toBe(false);
 expect(balances(expired)).toEqual([6,4]);
 const resumed=restoreMatchSession(restored.serializeSession(),auth);
 const live2=choice(resumed,'sc-tesla-3.combat-grant');
 expect(choose(resumed,'p1',d.id,['miyama_town']).ok).toBe(false);
 expect(choose(resumed,'p1',live2.id,['miyama_town']).ok).toBe(true);
 expect(balances(resumed)).toEqual([6,6]);
 expect(choose(resumed,'p1',d2.id,['shinto']).ok).toBe(false);
 expect(resumed.state.abilityRuntime!.events.filter(e=>e.sourceCardId===source&&e.type==='same_location_opponent_mana_granted').map(e=>
   [e.abilityId,e.playerId,e.delta])).toEqual([['sc-tesla-3.on-play-grant','p2',2],['sc-tesla-3.combat-grant','p3',2]]);
});
it('Astolfo can close a public skill through Alice’s phantom exactly once but cannot inspect private or absent cards',()=>{
 const {session,s,play,run}=setup({rivalServant:'servant.astolfo'});
 s.players[1]!.locationId='shinto';
 advanceAbilityPhase(s,'action',2);
 s.players[0]!.mana=12;s.players[1]!.mana=12;
 const visible='p1-servant.ozymandias.skill.sc-ozymandias-2';
 play('p1',visible,'p1-basic.luck-1');
 const source='p2-servant.astolfo.skill.sc-astolfo-3';
 play('p2',source);
 const card=s.cards.find(c=>c.instanceId===visible)!;
 const defId='servant.ozymandias.skill.sc-ozymandias-3';
 const hidden='close-private-control';
 s.cards.push({instanceId:hidden,definitionId:defId,zone:'attack_area',visibility:{scope:'owner_only',ownerPlayerId:'p1'},
   ownerPlayerId:'p1',controllerPlayerId:'p1'});
 s.abilityRuntime!.cardState[hidden]={active:true,faceDown:false,playedRound:2};
 advanceAbilityPhase(s,'battle',2);
 s.round.prioritySeat=2;
 s.players[1]!.mana=12;
 const prepare=()=>restoreMatchSession(session.serializeSession(),auth);
 for(const together of [false,true]){
   const check=prepare();
   if(together)check.state.players[0]!.locationId='shinto';
   else check.state.players[1]!.locationId='magic_workshop';
   const attempt=getLegalActions(check.state,'p2').find(a=>a.type==='activate_ability'&&a.abilityId.endsWith('casseur-de-logistille'))!;
   expect(check.dispatchPlayerAction('p2',attempt).ok).toBe(true);
   const rows=check.state.abilityRuntime!.pendingDecision!.candidates;
   expect(rows.filter(id=>id===visible)).toHaveLength(together?1:0);
   expect(rows).not.toContain(hidden);
 }
 const action=getLegalActions(s,'p2').find(a=>a.type==='activate_ability'&&a.abilityId.endsWith('casseur-de-logistille'))!;
 expect(action).toBeDefined();
 run('p2',action);
 const d=s.abilityRuntime!.pendingDecision!;
 expect(d.candidates.filter(id=>id===visible)).toEqual([visible]);
 expect(d.candidates).not.toContain(hidden);
 expect(session.getPlayerView('p1').pendingDecision).toBeUndefined();
 expect(session.projectToClientState('spectator:astolfo').view.pendingDecision).toBeUndefined();
 expect(session.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:[hidden]}).ok).toBe(false);
 const restored=restoreMatchSession(session.serializeSession(),auth);
 const live=restored.state.abilityRuntime!.pendingDecision!;
 expect(live.candidates.filter(id=>id===visible)).toEqual([visible]);
 expect(restored.dispatchPlayerAction('p2',{type:'choose_target',decisionId:live.id,selectedIds:[visible]}).ok).toBe(true);
 for(let i=0;i<10&&restored.state.abilityRuntime!.pendingDecision;i++) {
   const target=restored.state.abilityRuntime!.pendingDecision!;
   expect(restored.dispatchPlayerAction(target.controllerId,{type:'choose_target',decisionId:target.id,selectedIds:[target.candidates.find(x=>x==='pay_alone')??target.candidates.find(x=>x==='decline')??target.candidates[0]!]}).ok).toBe(true);
 }
 expect(restored.state.cards.find(c=>c.instanceId===card.instanceId)?.zone).toBe('skill');
});
