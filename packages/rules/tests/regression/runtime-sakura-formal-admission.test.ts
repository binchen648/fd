import { expect, it } from 'vitest';
import contentLibrary from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession } from '../../src/match-session';

const SAKURA = 'master.sakura';
const BLACK_MUD = SAKURA + '.skill.s3';
const CORRUPTED_GRAIL = SAKURA + '.skill.s4';
const CORROSION = SAKURA + '.skill.ascension';
const masterRoster = [SAKURA,'master.kayneth','master.bazett','master.kiritsugu','master.shinji','master.gatou','master.irisviel'];
const servantRoster = ['servant.shakespeare','servant.sasaki','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe'];
const seats=['p1','p2','p3','p4','p5','p6','p7'];
const authentication={persistenceSecret:'official-sakura-regression',persistenceScope:'official-sakura-regression'};

function nativeSakura() {
  return createMatchSession({ ...authentication, seed:72,preserveRosterOrder:true,humanPlayerIds:seats,
    startingMasterIds:masterRoster,startingServantIds:servantRoster });
}

it('admits the ordinary Sakura in the actual signed seven-seat production roster',()=>{
 const owner=contentLibrary.masters.find(m=>m.id===SAKURA);
 expect(owner).toMatchObject({id:SAKURA,name:'\u95f4\u6850\u6a31'});
 expect(contentLibrary.rules.characters[SAKURA]).toMatchObject({publicInformation:{initialRoster:'starting'}});
 expect(new Set(contentLibrary.masters.map(master=>master.id)).size).toBe(contentLibrary.masters.length);
 const room=nativeSakura(),s=room.state;
 expect(s.players).toHaveLength(7);
 expect(s.players[0]).toMatchObject({id:'p1',masterCardId:SAKURA,servantCardId:'servant.shakespeare',mana:4});
 const {cards}=s.abilityRuntime!.pack;
 for(const id of [BLACK_MUD,CORRUPTED_GRAIL,CORROSION]){
  expect(cards[id]).toMatchObject({id,ownerId:SAKURA});
  expect(cards[id]?.cardFace).not.toHaveProperty('cost');
  expect(s.abilityRuntime!.cardState['p1-'+id]?.active).not.toBe(true);
 }
 expect(s.cards.some(c=>c.definitionId===CORROSION)).toBe(false);
});

async function formalRoom(others=servantRoster, masters=masterRoster) {
  const room=createMatchSession({...authentication,seed:72,preserveRosterOrder:true,humanPlayerIds:seats,startingMasterIds:masters,startingServantIds:others});
  for(let i=0;i<40;i++){
    const {pendingDecision:d,responseWindows:[w]}=room.state.abilityRuntime!;
    if(!d&&!w)break;
    const result=d?room.dispatchPlayerCommand(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      room.dispatchPlayerCommand(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  return room;
}

async function activatedDraftChalice(others=servantRoster, masters=masterRoster){
 const room=await formalRoom(others,masters),s=room.state;
 const {advanceAbilityPhase}=await import('../../src/ability/interpreter');
 const {hasSakuraCorruptedChalice}=await import('../../src/ability/sakura-master');
 const {pendingDecision,responseWindows,hostRequests}=s.abilityRuntime!;
 expect(pendingDecision).toBeUndefined();
 expect(responseWindows).toHaveLength(0);
 expect(hostRequests).toHaveLength(0);
 s.round.activePhase='cleanup';s.round.roundNumber=8;
 for(const p of s.players)p.vp=p.id==='p1'?1:5;
 advanceAbilityPhase(s,'round_end',8);
 expect(hasSakuraCorruptedChalice(s,'p1')).toBe(true);
 return room;
}

it('probe: R8 shared first rank is protected even on a tie',async()=>{
 const room=await formalRoom(),s=room.state;
 const {advanceAbilityPhase}=await import('../../src/ability/interpreter');
 const {hasSakuraCorruptedChalice}=await import('../../src/ability/sakura-master');
 s.round.activePhase='cleanup';s.round.roundNumber=8;
 for(const p of s.players)p.vp=['p1','p2'].includes(p.id)?20:5;
 advanceAbilityPhase(s,'round_end',8);
 expect(hasSakuraCorruptedChalice(s,'p1')).toBe(false);
 expect(s.abilityRuntime?.cardState['p1-'+BLACK_MUD]?.active).not.toBe(true);
});

it('probe: accepts a logical own cost at zero but does not emit a spending adjustment',async()=>{
 const room=await activatedDraftChalice(),s=room.state;
 const {spendMana}=await import('../../src/core/rule-overrides');
 const p=s.players.find(p=>p.id==='p1')!;
 p.mana=0;
 const before=s.abilityRuntime!.events.length;
 expect(()=>spendMana(s,p.id,3)).not.toThrow();
 expect(p.mana).toBe(0);
 expect(s.abilityRuntime!.events.slice(before).some(e=>e.resource==='mana'&&e.delta!==0)).toBe(false);
 expect(s.abilityRuntime?.manaSpentThisRound?.p1).toBeUndefined();
});

it('probe: rejects external mana gains while preserving the finite stored balance',async()=>{
 const room=await activatedDraftChalice(),s=room.state;
 const {grantMana}=await import('../../src/core/rule-overrides');
 const p=s.players.find(p=>p.id==='p1')!;
 p.mana=1;
 expect(grantMana(s,p.id,4,{source:'event'})).toMatchObject({before:1,after:1,actualAmount:0});
 expect(p.mana).toBe(1);
});


async function stageShakespeareForSakura(round:number){
  const room=await formalRoom(),s=room.state;
  s.round.activePhase='action';s.round.roundNumber=round;s.round.prioritySeat=1;
  for(const p of s.players)if(p.status==='active')p.locationId=p.id==='p1'?'miyama_town':'magic_workshop';
  s.modeState={...s.modeState,actionTurns:{version:1,round,byPlayer:{p1:{movement:'skipped',regularPlay:'pending'}}}};
  const src=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  const command={type:'activate_ability' as const,cardInstanceId:src.instanceId,abilityId:'sc-shakespeare-2.role-reversal'};
  return {room,command};
}

it('probe: refuses late Corrosion through the ordinary phase authority, not just in card display',async()=>{
 const {room,command}=await stageShakespeareForSakura(5);
 expect(room.getClientProjection('p1').view.legalActions.some(a=>a.type==='activate_ability'&&a.abilityId===command.abilityId)).toBe(false);
 expect(room.dispatchPlayerCommand('p1',command).ok).toBe(false);
 expect(room.state.cards.some(c=>c.definitionId===CORROSION)).toBe(false);
});

it('probe: Black Mud requires strict last rank and an explicit preparation activation',async()=>{
 const room=await formalRoom(),s=room.state;
 const {advanceAbilityPhase}=await import('../../src/ability/interpreter');
 const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===BLACK_MUD)!;
 for(const p of s.players)p.vp=['p1','p2'].includes(p.id)?1:3;
 s.round.activePhase='cleanup';s.round.roundNumber=2;
 advanceAbilityPhase(s,'round_end',2);
 expect(s.abilityRuntime!.cardState[source.instanceId]?.active).not.toBe(true);
 s.players.find(p=>p.id==='p2')!.vp=3;s.round.activePhase='cleanup';s.round.roundNumber=3;
 advanceAbilityPhase(s,'round_end',3);
 expect(s.abilityRuntime!.cardState[source.instanceId]?.active).toBe(true);
 const command={type:'activate_ability' as const,cardInstanceId:source.instanceId,abilityId:BLACK_MUD+'.prepare'};
 expect(room.dispatchPlayerCommand('p1',command).ok).toBe(false);
 advanceAbilityPhase(s,'preparation',4);
 s.round.prioritySeat=1;
 const owner=s.players.find(p=>p.id==='p1')!;owner.mana=4;
 expect(owner.vp).toBe(1);
 expect(room.dispatchPlayerCommand('p2',command).ok).toBe(false);
 const result=room.dispatchPlayerCommand('p1',command);
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(s.players.find(p=>p.id==='p1')).toMatchObject({mana:2,vp:3});
});

it('probe: a genuine R8 elimination offers only anonymous hidden skill slots and accepts one once after restore',async()=>{
 const {room,command}=await stageShakespeareForSakura(4),s=room.state;
 const unlocked=room.dispatchPlayerCommand('p1',command);
 expect(unlocked.ok,JSON.stringify(unlocked.rejection)).toBe(true);
 expect(s.cards.some(c=>c.ownerPlayerId==='p1'&&c.definitionId===CORROSION)).toBe(true);
 const {advanceAbilityPhase}=await import('../../src/ability/interpreter');
 const {restoreMatchSession}=await import('../../src/match-session');
 const vp:Record<string,number>={p1:20,p2:0,p3:30,p4:25,p5:22,p6:10,p7:5};
 for(const p of s.players){p.vp=vp[p.id]!;delete p.locationId;}
 s.round.activePhase='cleanup';s.round.roundNumber=8;
 delete s.modeState?.actionTurns;
 advanceAbilityPhase(s,'round_end',8);
 (room as unknown as {finalizeStandardRoundEnd():void}).finalizeStandardRoundEnd();
 expect(s.players.find(p=>p.id==='p2')?.status).toBe('eliminated');
 const w=s.abilityRuntime!.responseWindows.find(w=>w.event.playerId==='p2'&&w.choices.some(c=>c.abilityId===CORROSION+'.inherit'))!;
 expect(w).toBeDefined();
 const choice=w.choices.find(c=>c.abilityId===CORROSION+'.inherit')!;
 expect(room.dispatchPlayerCommand('p1',{type:'resolve_response',windowId:w.id,cardInstanceId:choice.cardInstanceId,abilityId:choice.abilityId}).ok).toBe(true);
 const d=s.abilityRuntime!.pendingDecision!;
 expect(d.candidates.length).toBeGreaterThan(0);
 const hidden=s.cards.filter(c=>c.ownerPlayerId==='p2'&&c.visibility.scope!=='public'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='servant_skill');
 expect(hidden).not.toHaveLength(0);
 for(const viewer of ['p1','p3','spectator:official-sakura']){
  const p=room.getClientProjection(viewer).view;
  if(viewer!=='p1')expect(p.pendingDecision).toBeUndefined();
  for(const card of hidden)expect(JSON.stringify(p)).not.toContain(card.instanceId);
 }
 const restored=restoreMatchSession(room.serializeSession(),authentication);
 expect(restored.state.abilityRuntime!.pendingDecision!.id).toBe(d.id);
 const select={type:'choose_target' as const,decisionId:d.id,selectedIds:[d.candidates[0]!]};
 expect(restored.dispatchPlayerCommand('p3',select).ok).toBe(false);
 const result=restored.dispatchPlayerCommand('p1',select);
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(restored.state.cards.filter(c=>hidden.some(x=>x.instanceId===c.instanceId)&&c.ownerPlayerId==='p1')).toHaveLength(1);
 expect(restored.dispatchPlayerCommand('p1',select).ok).toBe(false);
});


it('probe: the live Grail allows standard paid movement without deducting mana',async()=>{
 const room=await activatedDraftChalice(),s=room.state;
 const {movePlayer}=await import('../../src/core/movement');
 const p=s.players.find(p=>p.id==='p1')!;
 p.mana=0;p.locationId='miyama_town';s.round.activePhase='action';s.round.prioritySeat=1;
 const to='shinto' as const;
 const baseline=structuredClone(s);
 baseline.abilityRuntime!.cardState['p1-'+CORRUPTED_GRAIL]!.active=false;
 baseline.players.find(p=>p.id==='p1')!.mana=12;
 const paid=movePlayer(baseline,{playerId:'p1',to,movementKind:'normal'});
 expect(paid.moved).toBe(true);
 if(paid.moved)expect(paid.manaSpent).toBeGreaterThan(0);
 const quote=movePlayer(s,{playerId:'p1',to,movementKind:'normal'});
 expect(quote.moved).toBe(true);
 if(quote.moved){expect(quote.manaSpent).toBe(0);expect(quote.nextState.players.find(v=>v.id==='p1')).toMatchObject({mana:0,locationId:to});}
});

it('probe: three ordinary attack slots allow real paid basics and an owned skill at zero actual mana spend',async()=>{
 const room=await activatedDraftChalice(),s=room.state;
 const owner=s.players.find(p=>p.id==='p1')!;
 owner.mana=0;owner.locationId='miyama_town';
 s.round.activePhase='action';s.round.prioritySeat=1;s.eventPlacements=[];s.currentSituationModifiers=[];
 s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],terrainAssignments:{},
  actionTurns:{version:1,round:8,byPlayer:{p1:{movement:'skipped',regularPlay:'pending'}}}};
 const np=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-3')!;
 const positive=s.cards.filter(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&
  s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost)>0).slice(0,2);
 expect(positive).toHaveLength(2);
 for(const c of positive){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 const before=s.abilityRuntime!.events.length;
 for(const c of [...positive,np]){
  const result=room.dispatchPlayerCommand('p1',{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 }
 const confirmed=room.dispatchPlayerCommand('p1',{type:'confirm_staged_attack'});
 expect(confirmed.ok,JSON.stringify(confirmed.rejection)).toBe(true);
 expect(s.players.find(p=>p.id==='p1')?.mana).toBe(0);
 for(const c of [...positive,np]){
  expect(s.cards.find(x=>x.instanceId===c.instanceId)?.zone).toBe('attack_area');
  expect(s.abilityRuntime!.cardState[c.instanceId]?.paidManaOnPlay).toBe(0);
 }
 expect(s.abilityRuntime!.events.slice(before).some(e=>e.playerId==='p1'&&e.resource==='mana'&&e.delta!==0)).toBe(false);
});



it.each([-2,2])('probe: an already active Grail refuses external balance change %s from the shared resolver',async(amount)=>{
 const room=await activatedDraftChalice(),s=room.state;
 const {resolveEffectsForWindow}=await import('../../src/core/effect-resolver');
 const p=s.players.find(p=>p.id==='p1')!;p.mana=4;
 s.effectStack=[{sourceCardId:'p2-servant.sasaki.skill.sc-sasaki-2',controllerPlayerId:p.id,
   effect:{id:'tested-resource-delta',timing:'round_end',handler:'gain_mana',payload:{amount}}}];
 const eventStart=s.abilityRuntime!.events.length;
 const next=resolveEffectsForWindow(s,'round_end').nextState;
 expect(next.players.find(p=>p.id==='p1')?.mana).toBe(4);
 expect(next.abilityRuntime!.events.slice(eventStart).some(e=>e.playerId==='p1'&&e.before===4&&e.after===4+amount&&e.resource==='mana')).toBe(false);
 expect(next.log.some(e=>e.payload?.effectId==='tested-resource-delta')).toBe(false);
 const normal=s.players.find(p=>p.id==='p2')!;normal.mana=4;
 s.effectStack=[{...s.effectStack[0],controllerPlayerId:normal.id}];
 const ordinary=resolveEffectsForWindow(s,'round_end').nextState;
 expect(ordinary.players.find(p=>p.id===normal.id)?.mana).toBe(4+amount);
 expect(ordinary.log).toEqual(expect.arrayContaining([expect.objectContaining({payload:expect.objectContaining({effectId:'tested-resource-delta',amount})})]));
});

it.each([true,false])('probe: formal Carmilla against a same-field winner with active Chalice=%s',async(cup)=>{
 const other=[...servantRoster];other[1]='servant.carmilla';
 const room=await activatedDraftChalice(other),s=room.state;
 const p1=s.players.find(p=>p.id==='p1')!,p2=s.players.find(p=>p.id==='p2')!;
 const skill=s.cards.find(c=>c.ownerPlayerId===p2.id&&c.definitionId==='servant.carmilla.skill.sc-carmilla-1')!;
 const attack=s.cards.filter(c=>c.ownerPlayerId===p1.id&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')
  .sort((a,b)=>Number(s.abilityRuntime!.pack.cards[b.definitionId]?.cardFace.basePower)-Number(s.abilityRuntime!.pack.cards[a.definitionId]?.cardFace.basePower))[0]!;
 for(const c of [skill,attack]){c.zone='attack_area';c.visibility={scope:'public'};
  s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:8};}
 p1.mana=6;p2.mana=3;p1.locationId=p2.locationId='shinto';
 if(!cup)s.abilityRuntime!.cardState['p1-'+CORRUPTED_GRAIL]!.active=false;
 s.round.activePhase='battle';s.round.prioritySeat=2;s.eventPlacements=[];s.currentSituationModifiers=[];
 (room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 expect(room.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toContain('p1');
 const offer=room.getPlayerView('p2').legalActions.find(a=>a.type==='resolve_response'&&a.abilityId==='servant.carmilla.skill.sc-carmilla-1.vampirism');
 const balance=()=>s.players.filter(p=>p.id==='p1'||p.id==='p2').map(p=>p.mana);
 const before=balance(),beforeSpend=structuredClone(s.abilityRuntime!.manaSpentThisRound);
 if(cup){
  expect(offer).toBeUndefined();
  expect(balance()).toEqual(before);
  expect(s.abilityRuntime!.events.filter(e=>e.type==='carmilla_vampirism_mana_transferred')).toHaveLength(0);
 }else{
  expect(offer).toBeDefined();
  expect(room.dispatchPlayerCommand('p2',offer!).ok).toBe(true);
  const d=s.abilityRuntime!.pendingDecision!;
  expect(room.dispatchPlayerCommand('p2',{type:'choose_target',decisionId:d.id,selectedIds:['p1']}).ok).toBe(true);
  expect(balance()).toEqual([before[0]!-2,before[1]!+2]);
  expect(s.abilityRuntime!.events.filter(e=>e.type==='carmilla_vampirism_mana_transferred')).toHaveLength(1);
 }
 expect(s.abilityRuntime!.manaSpentThisRound).toEqual(beforeSpend);
});


it('probe: only the live Grail projects the public mana-status token, not a numeric Infinity',async()=>{
 const before=await formalRoom(),after=await activatedDraftChalice();
 const id='sakura.corrupted-grail.infinite-mana';
 for(const viewer of ['p1','p2','spectator:official-sakura']){
  const player=(room:typeof before)=>room.getClientProjection(viewer).view.players.find(p=>p.id==='p1')!;
  expect(player(before).tokens?.some(t=>t.id===id)??false).toBe(false);
  expect(player(after).tokens?.filter(t=>t.id===id)).toEqual([expect.objectContaining({id,visibility:'public',stacks:1})]);
  expect(Number.isSafeInteger(player(after).mana)).toBe(true);
 }
});



it('probe: a true paid Hijikata advance ability still grants +4 but cannot mint an actual mana payment',async()=>{
 const roster=[...servantRoster];roster[0]='servant.hijikata';
 const room=await activatedDraftChalice(roster),s=room.state;
 const {getTotalPowerBreakdowns}=await import('../../src/core/combat-resolver');
 s.round.activePhase='advance';s.round.prioritySeat=1;
 const owner=s.players.find(p=>p.id==='p1')!;owner.mana=0;
 const src=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.hijikata.skill.sc-hijikata-1')!;
 const command={type:'activate_ability' as const,cardInstanceId:src.instanceId,abilityId:'sc-hijikata-1.outpost-power'};
 const before=s.abilityRuntime!.events.length;
 const result=room.dispatchPlayerCommand('p1',command);
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(s.players.find(p=>p.id==='p1')?.mana).toBe(0);
 expect(getTotalPowerBreakdowns(s,{playerId:'p1',totalPower:2}).map(x=>x.value)).toContain(4);
 expect(s.abilityRuntime!.events.slice(before).some(e=>e.resource==='mana'&&e.delta!==0)).toBe(false);
 expect(s.abilityRuntime!.manaSpentThisRound?.p1).toBeUndefined();
});

it('probe: native Ozymandias field entry never deducts magical power from the active Sakura',async()=>{
 const roster=[...servantRoster];roster[1]='servant.ozymandias';
 const room=await activatedDraftChalice(roster),s=room.state;
 const sakura=s.players.find(p=>p.id==='p1')!,o=s.players.find(p=>p.id==='p2')!;
 sakura.mana=4;sakura.locationId='miyama_town';o.locationId='shinto';
 s.round.activePhase='action';s.round.prioritySeat=1;s.eventPlacements=[];s.currentSituationModifiers=[];
 s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],terrainAssignments:{},
  actionTurns:{version:1,round:8,byPlayer:{p1:{movement:'pending',regularPlay:'pending'}}}};
 const sphinx=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.ozymandias.skill.sc-ozymandias-2')!;
 expect(sphinx).toBeDefined();
 sphinx.zone='attack_area';sphinx.visibility={scope:'public'};
 s.abilityRuntime!.cardState[sphinx.instanceId]={active:true,faceDown:false,playedRound:8};
 const before=s.abilityRuntime!.events.length;
 const move=room.dispatchPlayerCommand('p1',{type:'normal_move',locationId:'shinto'});
 expect(move.ok,JSON.stringify(move.rejection)).toBe(true);
 expect(s.players.find(p=>p.id==='p1')).toMatchObject({mana:4,locationId:'shinto'});
 expect(s.abilityRuntime!.events.slice(before).some(e=>e.playerId==='p1'&&e.resource==='mana'&&e.delta!==0)).toBe(false);
});


it('probe: formal Land of Shadows consumes actual nonpayment loss, independently of the mana lock',async()=>{
 const roster=[...servantRoster];roster[1]='servant.scathach';
 const room=await activatedDraftChalice(roster),s=room.state;
 s.round.activePhase='battle';s.round.prioritySeat=2;
 const p=s.players.find(x=>x.id==='p1')!,owner=s.players.find(x=>x.id==='p2')!;
 p.mana=10;p.locationId='shinto';owner.locationId='shinto';
 const src=s.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId==='servant.scathach.skill.sc-scathach-3')!;
 expect(src).toBeDefined();
 src.zone='attack_area';src.visibility={scope:'public'};
 s.abilityRuntime!.cardState[src.instanceId]={active:true,faceDown:false,playedRound:8,revealedByFaceUpPlay:true};
 const abilityId=src.definitionId+'.land-of-shadows';
 const before=s.abilityRuntime!.events.length;
 const result=room.dispatchPlayerAction(owner.id,{type:'activate_ability',cardInstanceId:src.instanceId,abilityId});
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(room.state.players.find(x=>x.id===p.id)?.mana).toBe(10);
 expect((s.abilityRuntime!.effectDefeats??[]).flatMap(row=>row.targetPlayerIds)).toContain(p.id);
 expect(s.abilityRuntime!.events.slice(before).some(e=>e.playerId===p.id&&e.resource==='mana'&&e.delta!==0)).toBe(false);
});

it.each(['adjust_mana','set_mana','pay_mana'] as const)('probe: typed mana primitive %s respects the live Chalice',async(type)=>{
 const room=await activatedDraftChalice(),s=room.state;
 const {executeResolution}=await import('../../src/ability/resolution-dataflow');
 const p=s.players.find(p=>p.id==='p1')!;
 p.mana=type==='pay_mana'?0:4;
 const effect={id:'mana-check',type,player:'controller' as const,amount:type==='adjust_mana'?-2:type==='set_mana'?1:2};
 const out=executeResolution({state:s,controllerId:p.id,sourceCardId:'p1-master.sakura.skill.s4',abilityId:'direct-primitive-contract',effects:[effect]});
 expect(out.nextState.players.find(x=>x.id===p.id)?.mana).toBe(p.mana);
 expect(out.results[0]).toMatchObject({status:'no_op',emittedEventIds:[]});
 expect(out.emittedEvents).toEqual([]);
});

it.each([true,false])('probe: native Zouken transfer when selected donor is under the Chalice=%s',async(cup)=>{
 const masters=[...masterRoster];masters[1]='master.zouken';
 const room=await activatedDraftChalice(servantRoster,masters),s=room.state,r=s.abilityRuntime!;
 s.round.activePhase='battle';s.round.prioritySeat=2;s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const p of s.players)p.locationId=['p1','p2','p3'].includes(p.id)?'miyama_town':'recon';
 const donorId=cup?'p1':'p3';
 const mana=(id:string)=>room.state.players.find(p=>p.id===id)!.mana;
 s.players.find(p=>p.id===donorId)!.mana=7;s.players.find(p=>p.id==='p2')!.mana=6;
 const attack=s.cards.find(c=>c.ownerPlayerId==='p2'&&['hand','deck'].includes(c.zone)&&r.pack.cards[c.definitionId]?.cardType==='basic_attack');
 expect(attack).toBeDefined();
 attack!.definitionId='card.cardb5';attack!.zone='attack_area';attack!.visibility={scope:'public'};
 r.cardState[attack!.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 (room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 const offer=room.getPlayerView('p2').legalActions.find(a=>a.type==='resolve_response'&&a.abilityId==='zouken.pseudo-vampire.battle-end');
 expect(offer).toBeDefined();
 const accept=room.dispatchPlayerAction('p2',offer!);
 expect(accept.ok,JSON.stringify(accept.rejection)).toBe(true);
 const d=room.state.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toContain(donorId);
 const before=room.state.abilityRuntime!.events.length;
 const select={type:'choose_target' as const,decisionId:d.id,selectedIds:[donorId]};
 const result=room.dispatchPlayerAction('p2',select);
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect([mana(donorId),mana('p2')]).toEqual(cup?[7,6]:[4,9]);
 const deltas=room.state.abilityRuntime!.events.slice(before).filter(e=>e.type==='affected_mana_committed'&&e.abilityId==='zouken.pseudo-vampire.battle-end');
 expect(deltas.map(e=>e.delta)).toEqual(cup?[]:[-3,3]);
 expect(room.dispatchPlayerAction('p2',select).ok).toBe(false);
});

it.each([true,false])('probe: formal Shuten Banquet surcharge on the real play path while Chalice=%s',async(cup)=>{
 const roster=[...servantRoster];roster[1]='servant.shuten';
 const room=await activatedDraftChalice(roster),s=room.state,r=s.abilityRuntime!;
 const {cardManaCost}=await import('../../src/ability/interpreter');
 s.players.find(p=>p.id==='p2')!.mana=4;
 s.players.find(p=>p.id==='p1')!.locationId='shinto';
 r.cardState['p1-'+CORRUPTED_GRAIL]!.active=cup;
 s.round.activePhase='preparation';s.round.prioritySeat=2;s.eventPlacements=[];s.currentSituationModifiers=[];
 const source=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.shuten.skill.sc-shuten-1')!;
 const cards=s.cards.filter(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&r.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
 expect(cards).toHaveLength(2);
 for(const c of cards){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 const quotes=cards.map(c=>cardManaCost(s,c.instanceId));
 const initiate=room.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-shuten-1.place-banquet'});
 expect(initiate.ok,JSON.stringify(initiate.rejection)).toBe(true);
 const d=room.state.abilityRuntime!.pendingDecision!;
 expect(d,JSON.stringify({windows:room.state.abilityRuntime!.responseWindows,source:room.state.abilityRuntime!.cardState[source.instanceId]})).toBeDefined();
 const place=room.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:['shinto']});
 expect(place.ok,JSON.stringify(place.rejection)).toBe(true);
 expect(s.players.find(p=>p.id==='p2')!.mana).toBe(2);
 if(!cup)expect(cards.map(c=>cardManaCost(s,c.instanceId))).toEqual(quotes.map(n=>n+2));
 s.round.activePhase='action';s.round.prioritySeat=1;
 s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],terrainAssignments:{},actionTurns:{version:1,round:8,byPlayer:{p1:{movement:'skipped',regularPlay:'pending'}}}};
 const own=s.players.find(p=>p.id==='p1')!;own.mana=cup?0:12;
 const before=r.events.length;
 for(const c of cards){
  const stage=room.dispatchPlayerCommand('p1',{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
  expect(stage.ok,JSON.stringify(stage.rejection)).toBe(true);
 }
 const confirm=room.dispatchPlayerCommand('p1',{type:'confirm_staged_attack'});
 expect(confirm.ok,JSON.stringify(confirm.rejection)).toBe(true);
 expect(s.players.find(p=>p.id==='p1')!.mana).toBe(cup?0:12-quotes.reduce((a,b)=>a+b+2,0));
 expect(cards.map(c=>room.state.abilityRuntime!.cardState[c.instanceId]?.paidManaOnPlay)).toEqual(quotes.map(n=>cup?0:n+2));
 if(cup)expect(r.events.slice(before).some(e=>e.playerId==='p1'&&e.resource==='mana'&&e.delta!==0)).toBe(false);
});

it.each([true,false])('probe: native Akiha payer quote excludes an otherwise eligible Chalice holder=%s',async(cup)=>{
 const masters=[...masterRoster];masters[1]='master.akiha';
 const room=await activatedDraftChalice(servantRoster,masters),s=room.state;
 s.abilityRuntime!.cardState['p1-'+CORRUPTED_GRAIL]!.active=cup;
 for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'shinto';p.mana=8;}
 s.round.activePhase='action';s.round.prioritySeat=2;s.eventPlacements=[];s.currentSituationModifiers=[];
 s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],terrainAssignments:{},actionTurns:{version:1,round:8,byPlayer:{p2:{movement:'skipped',regularPlay:'pending'}}}};
 const cardPool=s.cards.filter(c=>c.ownerPlayerId==='p2'&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
 expect(cardPool).toHaveLength(2);
 for(const c of cardPool){
  c.definitionId='card.carda4';
  c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p2'};
  const stage=room.dispatchPlayerAction('p2',{type:'stage_attack_card',cardInstanceId:c.instanceId});
  expect(stage.ok,JSON.stringify(stage.rejection)).toBe(true);
 }
 const result=room.dispatchPlayerAction('p2',{type:'confirm_staged_attack'});
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 const authority=room.state.abilityRuntime!;
 const d=authority.pendingDecision;
 if(cup){
  expect(d?.target.id).not.toBe('akiha-mana-payment');
  expect(room.state.players.find(p=>p.id==='p1')?.mana).toBe(8);
  expect(authority.events.some(e=>e.type==='akiha_mana_contributed'&&e.playerId==='p1')).toBe(false);
 }else{
  expect(d?.target.id).toBe('akiha-mana-payment');
  expect(d?.candidates).toContain('p1');
  const paid=room.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d!.id,selectedIds:['p1']});
  expect(paid.ok,JSON.stringify(paid.rejection)).toBe(true);
  expect(room.state.players.find(p=>p.id==='p1')?.mana).toBe(7);
 }
});

it.each([true,false])('probe: Astolfo volunteer window does not solicit a Chalice holder=%s',async(cup)=>{
 const roster=[...servantRoster];roster[1]='servant.astolfo';
 const room=await activatedDraftChalice(roster),s=room.state,r=s.abilityRuntime!;
 r.cardState['p1-'+CORRUPTED_GRAIL]!.active=cup;
 for(const p of s.players){p.mana=0;p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'shinto';}
 s.players.find(p=>p.id==='p1')!.mana=7;
 s.players.find(p=>p.id==='p2')!.mana=12;
 s.round.activePhase='battle';s.round.prioritySeat=2;s.eventPlacements=[];s.currentSituationModifiers=[];
 const source=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.astolfo.skill.sc-astolfo-3')!;
 const target=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-3')!;
 for(const c of [source,target]){
  c.zone='attack_area';c.visibility={scope:'public'};
  r.cardState[c.instanceId]={active:true,faceDown:false,playedRound:8,revealedByFaceUpPlay:true};
 }
 const start=room.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'servant.astolfo.skill.sc-astolfo-3.casseur-de-logistille'});
 expect(start.ok,JSON.stringify(start.rejection)).toBe(true);
 const decision=()=>room.state.abilityRuntime!.pendingDecision;
 expect(decision()?.candidates).toContain(target.instanceId);
 const selected=room.dispatchPlayerAction('p2',{type:'choose_target',decisionId:decision()!.id,selectedIds:[target.instanceId]});
 expect(selected.ok,JSON.stringify(selected.rejection)).toBe(true);
 if(cup){
  expect(decision()).toBeUndefined();
  expect(room.state.players.find(p=>p.id==='p1')?.mana).toBe(7);
  expect(room.state.cards.find(c=>c.instanceId===target.instanceId)?.zone).toBe('skill');
 }else{
  expect(decision()?.controllerId).toBe('p2');
  expect(room.dispatchPlayerAction('p2',{type:'choose_target',decisionId:decision()!.id,selectedIds:['ask_volunteers']}).ok).toBe(true);
  expect(decision()?.controllerId).toBe('p1');
  expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:decision()!.id,selectedIds:['pay_1']}).ok).toBe(true);
  expect(room.state.players.find(p=>p.id==='p1')?.mana).toBe(6);
  expect(room.state.cards.find(c=>c.instanceId===target.instanceId)?.zone).toBe('skill');
 }
});

it.each([true,false])('probe: Tesla forced own loss converts only actual mana under the Chalice=%s',async(cup)=>{
 const roster=[...servantRoster];roster[0]='servant.tesla';
 const room=await activatedDraftChalice(roster),s=room.state;
 const {roundTotalPowerAdjustment}=await import('../../src/ability/outer-god-life');
 s.abilityRuntime!.cardState['p1-'+CORRUPTED_GRAIL]!.active=cup;
 s.players.find(p=>p.id==='p1')!.mana=8;
 s.players.find(p=>p.id==='p1')!.locationId='miyama_town';
 s.round.activePhase='action';s.round.prioritySeat=1;s.eventPlacements=[];s.currentSituationModifiers=[];
 s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],terrainAssignments:{},actionTurns:{version:1,round:8,byPlayer:{p1:{movement:'skipped',regularPlay:'pending'}}}};
 const tesla=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.tesla.skill.sc-tesla-2')!;
 const basic=s.cards.find(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost===0)!;
 expect(basic).toBeDefined();basic.zone='hand';
 for(const c of [tesla,basic]){
  const stage=room.dispatchPlayerCommand('p1',{type:'stage_attack_card',cardInstanceId:c.instanceId});
  expect(stage.ok,JSON.stringify(stage.rejection)).toBe(true);
 }
 const before=s.abilityRuntime!.events.length;
 const result=room.dispatchPlayerCommand('p1',{type:'confirm_staged_attack'});
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(room.state.players.find(p=>p.id==='p1')?.mana).toBe(cup?8:0);
 const facts=room.state.abilityRuntime!.events.slice(before).filter(e=>e.type==='controller_mana_lost_for_round_power');
 expect(facts.map(e=>e.delta)).toEqual(cup?[]:[-8]);
 expect(roundTotalPowerAdjustment(s,'p1')).toBe(cup?0:8);
});

it.each([true,false])('probe: own Banquet fixed two-mana preparation cost is logically payable when Chalice=%s',async(cup)=>{
 const roster=[...servantRoster];roster[0]='servant.shuten';
 const room=await activatedDraftChalice(roster),s=room.state;
 const card=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shuten.skill.sc-shuten-1')!;
 const source={type:'activate_ability' as const,cardInstanceId:card.instanceId,abilityId:'sc-shuten-1.place-banquet'};
 s.abilityRuntime!.cardState['p1-'+CORRUPTED_GRAIL]!.active=cup;
 s.round.activePhase='preparation';s.round.prioritySeat=1;
 s.players.find(p=>p.id==='p1')!.mana=cup?0:2;
 const before=s.abilityRuntime!.events.length;
 expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(source));
 const open=room.dispatchPlayerAction('p1',source);
 expect(open.ok,JSON.stringify(open.rejection)).toBe(true);
 const d=room.state.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toContain('shinto');
 const settle=room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['shinto']});
 expect(settle.ok,JSON.stringify(settle.rejection)).toBe(true);
 expect(room.state.players.find(p=>p.id==='p1')?.mana).toBe(0);
 expect(room.state.abilityRuntime!.cardState[card.instanceId]?.boardLocationId).toBe('shinto');
 const spend=room.state.abilityRuntime!.manaSpentThisRound?.p1??0;
 expect(spend).toBe(cup?0:2);
 if(cup)expect(room.state.abilityRuntime!.events.slice(before).some(e=>e.resource==='mana'&&e.playerId==='p1'&&e.delta!==0)).toBe(false);
});

it.each([[true,false],[false,false],[true,true]] as const)('probe: Carmilla earned R8 deployment redirection after the Chalice=%s and native cold=%s',async(cup,cold)=>{
 const roster=[...servantRoster];roster[0]='servant.carmilla';
 const room=await formalRoom(roster),s=room.state;
 const {advanceAbilityPhase}=await import('../../src/ability/interpreter');
 const {CARMILLA_DEPLOYMENT_ABILITY,CARMILLA_DEPLOYMENT_OPTION,hasCarmillaVampirismReceipt}=await import('../../src/ability/carmilla-deployment-choice');
 const {hasSakuraCorruptedChalice}=await import('../../src/ability/sakura-master');
 for(const p of s.players){p.mana=5;p.vp=cold?([22,30,26,16,12,8,2][p.seat-1]??0):(p.id==='p1'?1:15);p.locationId=['p1','p2'].includes(p.id)?'shinto':'recon';}
 const first=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.carmilla.skill.sc-carmilla-1')!;
 const second=s.cards.filter(c=>c.ownerPlayerId==='p2'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')
  .sort((a,b)=>Number(s.abilityRuntime!.pack.cards[b.definitionId]?.cardFace.basePower)-Number(s.abilityRuntime!.pack.cards[a.definitionId]?.cardFace.basePower))[0]!;
 s.round={...s.round,roundNumber:8,activePhase:'battle',prioritySeat:1,startingSeat:1};s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const c of [first,second]){c.zone='attack_area';c.visibility={scope:'public'};
  s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:8};}
 (room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 const offer=room.getPlayerView('p1').legalActions.find(a=>a.type==='resolve_response'&&a.abilityId==='servant.carmilla.skill.sc-carmilla-1.vampirism');
 expect(offer).toBeDefined();
 expect(room.dispatchPlayerAction('p1',offer!).ok).toBe(true);
 const vamp=room.state.abilityRuntime!.pendingDecision!;
 expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:vamp.id,selectedIds:['p2']}).ok).toBe(true);
 if(cold){
  const native=room as unknown as {resolveBattlePhase():void;startNextRound():boolean;finalizeStandardRoundEnd():void};
  for(let i=0;i<6&&room.state.round.activePhase!=='round_end';i++)native.resolveBattlePhase();
  expect(room.state.round.activePhase).toBe('round_end');
  native.finalizeStandardRoundEnd();
  expect(hasSakuraCorruptedChalice(room.state,'p1')).toBe(true);
  expect(native.startNextRound(),JSON.stringify({players:room.state.players.map(p=>[p.id,p.status,p.vp]),pending:room.state.abilityRuntime!.pendingDecision?.target.id,logs:room.logs.slice(-3).map(x=>[x.type,x.round])})).toBe(true);
  for(let i=0;i<15&&room.state.round.activePhase!=='advance';i++)room.advanceToNextDecision();
  expect(room.state.round).toMatchObject({roundNumber:9,activePhase:'advance',prioritySeat:2});
 }else{
  room.state.round.activePhase='cleanup';
  advanceAbilityPhase(room.state,'round_end',8);
  expect(hasSakuraCorruptedChalice(room.state,'p1')).toBe(true);
  if(!cup)room.state.abilityRuntime!.cardState['p1-'+CORRUPTED_GRAIL]!.active=false;
  s.round={...s.round,roundNumber:9,activePhase:'advance',prioritySeat:2,startingSeat:2};
  for(const p of s.players)delete p.locationId;
  s.abilityRuntime!.responseWindows=[];s.abilityRuntime!.hostRequests=[];s.eventPlacements=[];s.ruleOverrides={};
 }
 room.state.players.find(p=>p.id==='p1')!.mana=cup?0:4;
 expect(hasCarmillaVampirismReceipt(room.state,'p1','p2')).toBe(true);
 const deploy=room.dispatchPlayerCommand('p2',{type:'deploy_player',locationId:'shinto'});
 expect(deploy.ok,JSON.stringify(deploy.rejection)).toBe(true);
 const pending=room.getClientProjection('p1').view.pendingDecision;
 expect(pending?.abilityId).toBe(CARMILLA_DEPLOYMENT_ABILITY);
 expect(pending?.candidates).toContain(CARMILLA_DEPLOYMENT_OPTION+'miyama_town');
 const {restoreMatchSession}=await import('../../src/match-session');
 const resumed=cold?restoreMatchSession(room.serializeSession(),authentication):room;
 expect(resumed.getClientProjection('p1').view.pendingDecision?.id).toBe(pending?.id);
 expect(resumed.getClientProjection('p2').view.pendingDecision).toBeUndefined();
 const close=resumed.dispatchPlayerCommand('p1',{type:'choose_target',decisionId:pending!.id,selectedIds:[CARMILLA_DEPLOYMENT_OPTION+'miyama_town']});
 expect(close.ok,JSON.stringify(close.rejection)).toBe(true);
 expect(resumed.state.players.find(p=>p.id==='p1')!.mana).toBe(cup?0:2);
 expect(resumed.state.players.find(p=>p.id==='p2')!.locationId).toBeUndefined();
 const destination=resumed.getPlayerView('p2').legalActions.find(a=>a.type==='deploy_player'&&a.locationId==='miyama_town');
 expect(destination).toBeDefined();
 expect(resumed.dispatchPlayerCommand('p2',destination!).ok).toBe(true);
 expect(resumed.state.players.find(p=>p.id==='p2')!.locationId).toBe('miyama_town');
});

it.each([
 ['magic_bullet','magecraft'],['seam_rip','strength'],['side_kick','agility'],
] as const)('probe: formal Witch fixed one-mana upgrade %s is payable from zero under the Chalice',async(slug,attribute)=>{
 const room=await activatedDraftChalice(),s=room.state;
 const {WITCH_EVENT_UPGRADE,witchPaidPowerSpec}=await import('../../src/ability/witch-paid-event-power');
 const {neutralEventPowerAdds}=await import('../../src/ability/event-rule');
 const id='event.witch_on_the_holy_night.'+slug;
 const source=s.abilityRuntime!.pack.eventRules?.[id];
 expect(source).toBeDefined();
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.eventDeck=[id,...(s.eventDeck??[]).filter(x=>x!==id)];
 (room as unknown as {placeEvent(state:typeof s, location:'miyama_town', visibility:'public'):void}).placeEvent(s,'miyama_town','public');
 const plac=s.eventPlacements.find(x=>x.eventCardId===id)!;
 expect(plac?.ruleInstanceId).toBeDefined();
 const spec=witchPaidPowerSpec(source!)!;
 s.players.find(p=>p.id==='p1')!.locationId='miyama_town';
 s.players.find(p=>p.id==='p1')!.mana=0;
 s.round.activePhase='action';s.round.prioritySeat=1;
 s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],terrainAssignments:{},actionTurns:{version:1,round:8,byPlayer:{p1:{movement:'skipped',regularPlay:'pending'}}}};
 const cards=s.cards.filter(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
 expect(cards).toHaveLength(2);
 for(const [index,c] of cards.entries()){
  c.definitionId='basic.'+attribute+'.'+(index+2);c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  const staged=room.dispatchPlayerCommand('p1',{type:'stage_attack_card',cardInstanceId:c.instanceId});
  expect(staged.ok,JSON.stringify(staged.rejection)).toBe(true);
 }
 const ready=room.dispatchPlayerCommand('p1',{type:'confirm_staged_attack'});
 expect(ready.ok,JSON.stringify(ready.rejection)).toBe(true);
 const preview=()=>neutralEventPowerAdds(s,s.eventPlacements.find(x=>x.eventCardId===id)!,'p1',
   cards.map(c=>({instanceId:c.instanceId,tags:[spec.attribute]})),true,()=>0)
   .filter(row=>row.modifierId===spec.modifierId).map(row=>row.amount);
 expect(preview()).toEqual([1,1]);
 const action=room.getPlayerView('p1').legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===WITCH_EVENT_UPGRADE&&a.eventSource?.attackInstanceId===cards[0]!.instanceId);
 expect(action).toBeDefined();
 const before=s.abilityRuntime!.events.length;
 expect(room.dispatchPlayerAction('p1',action!).ok).toBe(true);
 expect(s.players.find(p=>p.id==='p1')!.mana).toBe(0);
 expect(preview()).toEqual([3,1]);
 expect(s.abilityRuntime!.events.slice(before).some(e=>e.type==='mana_spent'&&e.playerId==='p1')).toBe(false);
 expect(room.dispatchPlayerAction('p1',action!).ok).toBe(false);
});

it.each([true,false])('probe: formal Skadi rune quotes fixed three mana with active Chalice=%s',async(cup)=>{
 const roster=[...servantRoster];roster[0]='servant.skadi';
 const room=await activatedDraftChalice(roster),s=room.state;
 const {availableSkadiRunes,hasSkadiRuneUse}=await import('../../src/ability/skadi-rune-use');
 const {getEffectiveCardAttributes}=await import('../../src/ability/card-instance-state');
 s.abilityRuntime!.cardState['p1-'+CORRUPTED_GRAIL]!.active=cup;
 for(const p of s.players)p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';
 s.round.activePhase='action';s.round.prioritySeat=1;s.eventPlacements=[];s.currentSituationModifiers=[];
 s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],terrainAssignments:{},actionTurns:{version:1,round:8,byPlayer:{p1:{movement:'skipped',regularPlay:'pending'}}}};
 s.players.find(p=>p.id==='p1')!.mana=cup?0:12;
 s.players.find(p=>p.id==='p2')!.mana=4;
 const attacks=s.cards.filter(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
 expect(attacks).toHaveLength(2);
 for(const [i,c] of attacks.entries()){
  c.definitionId='card.carda'+(i+1);c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  const staged=room.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:c.instanceId});
  expect(staged.ok,JSON.stringify(staged.rejection)).toBe(true);
 }
 expect(room.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}).ok).toBe(true);
 const p=()=>room.state.players.find(p=>p.id==='p1')!;
 const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.skadi.skill.sc-skadi-1')!;
 const action={type:'activate_ability' as const,cardInstanceId:source.instanceId,abilityId:'sc-skadi-1.staged-rune-choice'};
 expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(action));
 const before=p().mana;
 const open=room.dispatchPlayerAction('p1',action);
 expect(open.ok,JSON.stringify(open.rejection)).toBe(true);
 const choose=(selectedIds:string[])=>room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:room.state.abilityRuntime!.pendingDecision!.id,selectedIds});
 const attackIds=attacks.map(c=>c.instanceId);
 const attributes=new Map(attackIds.map(id=>[id,getEffectiveCardAttributes(room.state,id)]));
 const routes=availableSkadiRunes(attributes,attackIds);
 expect(routes).toHaveLength(1);
 const pair=choose(attackIds);expect(pair.ok,JSON.stringify(pair.rejection)).toBe(true);
 expect(p().mana).toBe(before-(cup?0:3));
 const live=room.state;
 expect(hasSkadiRuneUse(live.abilityRuntime!.abilityUsage,live.round.roundNumber,'p1',routes[0]!),JSON.stringify([...attributes])).toBe(true);
 expect(room.dispatchPlayerAction('p1',action).ok).toBe(false);
});

it.each(['chalice','ordinary-funded','ordinary-empty'] as const)('probe: formal Nobunaga upkeep quote while %s',async(mode)=>{
 const roster=[...servantRoster];roster[0]='servant.nobunaga';
 const room=await activatedDraftChalice(roster),s=room.state,r=s.abilityRuntime!;
 const {processAbilityEvent}=await import('../../src/ability/interpreter');
 const cup=mode==='chalice';
 r.cardState['p1-'+CORRUPTED_GRAIL]!.active=cup;
 const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.nobunaga.skill.sc-nobunaga-1')!;
 expect(source).toBeDefined();
 source.zone='attack_area';source.visibility={scope:'public'};
 r.cardState[source.instanceId]={active:true,faceDown:false,playedRound:8,revealedByFaceUpPlay:true};
 s.round.activePhase='preparation';s.round.roundNumber=9;s.round.prioritySeat=1;
 s.players.find(p=>p.id==='p1')!.mana=mode==='ordinary-funded'?2:0;
 processAbilityEvent(s,{id:'round-start:9',type:'round_start'});
 const d=room.state.abilityRuntime!.pendingDecision;
 if(mode==='ordinary-empty'){
  expect(d).toBeUndefined();expect(room.state.abilityRuntime!.cardState[source.instanceId]?.active).toBe(false);
 }else{
  expect(d?.candidates).toEqual(['pay','close']);
  const paid=room.dispatchPlayerCommand('p1',{type:'choose_target',decisionId:d!.id,selectedIds:['pay']});
  expect(paid.ok,JSON.stringify(paid.rejection)).toBe(true);
  expect(room.state.abilityRuntime!.cardState[source.instanceId]?.active).toBe(true);
  expect(room.state.abilityRuntime!.manaSpentThisRound?.p1??0).toBe(cup?0:2);
 }
});

it.each([true,false])('probe: formal Orion second Luck use is a fixed four-mana payment with Chalice=%s',async(cup)=>{
 const roster=[...servantRoster];roster[0]='servant.orion';
 let room=await activatedDraftChalice(roster);const s=room.state,r=s.abilityRuntime!;
 r.cardState['p1-'+CORRUPTED_GRAIL]!.active=cup;
 s.players.find(p=>p.id==='p1')!.mana=cup?0:4;
 s.players.find(p=>p.id==='p1')!.locationId='miyama_town';
 s.round.activePhase='action';s.round.prioritySeat=1;s.eventPlacements=[];s.currentSituationModifiers=[];
 s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],terrainAssignments:{},actionTurns:{version:1,round:8,byPlayer:{p1:{movement:'skipped',regularPlay:'complete'}}}};
 const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.orion.skill.sc-orion-2')!;
 source.zone='attack_area';source.visibility={scope:'public'};
 r.cardState[source.instanceId]={active:true,faceDown:false,playedRound:8,revealedByFaceUpPlay:true};
 const cards=s.cards.filter(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&r.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
 expect(cards).toHaveLength(2);
 for(const [i,c] of cards.entries()){c.definitionId=i===0?'basic.luck':'card.luck';c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 const action={type:'activate_ability' as const,cardInstanceId:source.instanceId,abilityId:source.definitionId+'.unconditional-love'};
 if(cup)cards.reverse();
 for(const c of cards){
  expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(action));
  const open=room.dispatchPlayerAction('p1',action);expect(open.ok,JSON.stringify(open.rejection)).toBe(true);
  const d=room.state.abilityRuntime!.pendingDecision!;
  expect(d?.candidates).toContain(c.instanceId);
  const result=room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[c.instanceId]});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(room.state.cards.find(x=>x.instanceId===c.instanceId)?.zone).toBe('attack_area');
 }
 expect(room.state.players.find(p=>p.id==='p1')?.mana).toBe(0);
 for(const c of cards)for(const viewer of ['p1','p2','spectator'])expect(room.getPlayerView(viewer).cards.find(x=>x.instanceId===c.instanceId)?.residual).toMatchObject({isResidual:true,cleanupPolicy:'remain_active',bindingTarget:{kind:'player',playerId:'p1'}});
 expect(room.state.abilityRuntime!.manaSpentThisRound?.p1??0).toBe(cup?0:4);
 const {restoreMatchSession}=await import('../../src/match-session');
 if(cup)room=restoreMatchSession(room.serializeSession(),authentication);
 for(const p of room.state.players)p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'magic_workshop';
 room.state.players.find(p=>p.id==='p1')!.vp=30;
 const live=room.state.abilityRuntime!;
 for(const c of room.state.cards.filter(c=>c.ownerPlayerId==='p2'&&live.pack.cards[c.definitionId]?.cardType==='basic_attack')){
  c.zone='attack_area';c.visibility={scope:'public'};live.cardState[c.instanceId]={active:true,faceDown:false,playedRound:8};
 }
 room.state.round.activePhase='battle';room.state.round.prioritySeat=1;
 (room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 expect(room.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toContain('p2');
 expect(cards.map(c=>room.state.cards.find(x=>x.instanceId===c.instanceId)?.zone)).toEqual(['discard','attack_area']);
 const restored=restoreMatchSession(room.serializeSession(),authentication);
 const remaining=cards[1]!.instanceId;
 expect(restored.state.abilityRuntime!.cardState[remaining]?.residualUntilBattleLoss).toBe(true);
 const native=restored as unknown as {resolveBattlePhase():void;finishBattleRound():void;startRound(round:number,state:typeof s,startingSeat:number):void};
 native.finishBattleRound();native.startRound(9,restored.state,1);
 expect(restored.state.cards.find(c=>c.instanceId===remaining)?.zone).toBe('attack_area');
 for(const p of restored.state.players)p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'magic_workshop';
 const later=restored.state.abilityRuntime!;
 for(const c of restored.state.cards.filter(c=>c.ownerPlayerId==='p2'&&later.pack.cards[c.definitionId]?.cardType==='basic_attack')){
  c.zone='attack_area';c.visibility={scope:'public'};later.cardState[c.instanceId]={active:true,faceDown:false,playedRound:9};
 }
 restored.state.round.activePhase='battle';restored.state.round.prioritySeat=1;
 native.resolveBattlePhase();
 expect(restored.state.cards.find(c=>c.instanceId===remaining)?.zone).toBe('discard');
});

it.each([true,false])('probe: Astolfo S2 prevent-close costs three, logically payable by the Chalice=%s',async(cup)=>{
 const roster=[...servantRoster];roster[1]='servant.astolfo';
 const room=await activatedDraftChalice(roster),s=room.state,r=s.abilityRuntime!;
 r.cardState['p1-'+CORRUPTED_GRAIL]!.active=cup;
 for(const p of s.players)p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'shinto';
 s.players.find(p=>p.id==='p1')!.mana=cup?0:3;
 s.round.activePhase='battle';s.round.prioritySeat=2;s.eventPlacements=[];s.currentSituationModifiers=[];
 const source=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.astolfo.skill.sc-astolfo-2')!;
 const target=s.cards.find(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&r.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 target.definitionId='card.cardb1';
 for(const c of [source,target]){
  c.zone='attack_area';c.visibility={scope:'public'};
  r.cardState[c.instanceId]={active:true,faceDown:false,playedRound:8,revealedByFaceUpPlay:true};
 }
 const start=room.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:source.definitionId+'.combat-close-or-pay'});
 expect(start.ok,JSON.stringify(start.rejection)).toBe(true);
 const d=room.state.abilityRuntime!.pendingDecision!;
 expect(d?.controllerId).toBe('p1');
 expect(d?.candidates).toEqual(['close_and_refund','pay_to_prevent']);
 const pay=room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['pay_to_prevent']});
 expect(pay.ok,JSON.stringify(pay.rejection)).toBe(true);
 expect(room.state.abilityRuntime!.cardState[target.instanceId]?.active).toBe(true);
 expect(room.state.players.find(p=>p.id==='p1')?.mana).toBe(0);
 expect(room.state.abilityRuntime!.manaSpentThisRound?.p1??0).toBe(cup?0:3);
});

it.each([
  { cup: true, location: 'miyama_town', vp: 4 },
  { cup: true, location: 'magic_workshop', vp: 5 },
  { cup: false, location: 'miyama_town', vp: 6 },
] as const)('Ibaraki applies actual VP loss at a positive holdings threshold ($cup, $location)', async ({ cup, location, vp }) => {
  const roster = [...servantRoster];
  roster[1] = 'servant.ibaraki';
  const room = cup ? await activatedDraftChalice(roster) : await formalRoom(roster);
  const s = room.state;
  const source = s.cards.find(c => c.ownerPlayerId === 'p2' && c.definitionId === 'servant.ibaraki.skill.sc-ibaraki-2')!;
  s.round.activePhase = 'action';
  s.round.roundNumber = 9;
  s.round.prioritySeat = 2;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  s.modeState = { ...s.modeState, cardPlayForbids: [], closedLocations: [], terrainAssignments: {},
    actionTurns: { version: 1, round: 9, byPlayer: { p2: { movement: 'skipped', regularPlay: 'pending' } } } };
  for (const p of s.players) {
    p.vp = 6;
    p.mana = p.id === 'p2' ? 7 : p.id === 'p3' ? 8 : 0;
    p.locationId = p.id === 'p1' ? location : p.id === 'p3' ? 'shinto' : 'miyama_town';
  }
  const basic = s.cards.find(c => c.ownerPlayerId === 'p2' && ['hand', 'deck'].includes(c.zone) &&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack' &&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost === 0)!;
  basic.zone = 'hand';
  basic.visibility = { scope: 'owner_only', ownerPlayerId: 'p2' };
  for (const cardInstanceId of [source.instanceId, basic.instanceId]) {
    expect(room.dispatchPlayerCommand('p2', { type: 'stage_attack_card', cardInstanceId, faceDown: false })).toMatchObject({ ok: true });
  }
  expect(room.dispatchPlayerCommand('p2', { type: 'confirm_staged_attack' })).toMatchObject({ ok: true });
  s.round.activePhase = 'battle';
  s.round.prioritySeat = 2;
  const command = { type: 'activate_ability', cardInstanceId: source.instanceId, abilityId: 'sc-ibaraki-2.mana-burn' } as const;
  expect(room.getClientProjection('p2').view.legalActions).toContainEqual(expect.objectContaining(command));
  const eventStart = s.abilityRuntime!.events.length;
  expect(room.dispatchPlayerCommand('p2', command)).toMatchObject({ ok: true });
  expect(s.players.find(p => p.id === 'p1')).toMatchObject({ mana: 0, vp });
  expect(s.players.find(p => p.id === 'p3')).toMatchObject({ mana: 8, vp: 5 });
  expect(s.abilityRuntime!.events.slice(eventStart).some(e => e.playerId === 'p1' && e.resource === 'mana' && e.delta !== 0)).toBe(false);
});
