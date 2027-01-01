import {expect,it} from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import {projectCurrentPlayerPowers} from '../../src/core/combat-resolver';
import {advanceAbilityPhase,getLegalActions,processAbilityEvent} from '../../src/ability/interpreter';
import type {AbilityCommand} from '../../src/ability/types';
import {MatchSession,restoreMatchSession} from '../../src/match-session';
import {cloneDoExecutionState,commitDoExecutionLedger,doHasProcessedEvent} from '../../src/do-incremental-capture';

const auth={persistenceSecret:'amor-caren-receipt',persistenceScope:'amor-caren-receipt'};
const sourceLove='servant.amor.skill.sc-amor-3';
const sourceCaren='master.caren.skill.s3';
const clients=[...Array(7)].map((_,i)=>'p'+(i+1));
function setup(roles:string[],secondMaster='master.bazett',seed=17) {
  const extra=Object.entries(pack.rules.decks).filter(([id,d])=>d.length===12&&!roles.includes(id)).slice(0,7-roles.length).map(([id])=>id);
  const m=new MatchSession({...auth, seed,preserveRosterOrder:true,humanPlayerIds:clients,
    startingMasterIds:['master.alice',secondMaster,'master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:[...roles,...extra]});
  for (let i=0;i<24;i++) {
    const {pendingDecision:d,responseWindows:[w]}=m.state.abilityRuntime!;
    if(!d&&!w)break;
    if(d)send(m,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else send(m,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  }
  for (const p of m.state.players) {p.locationId='miyama_town';p.mana=12;p.vp=20;}
  m.state.eventPlacements=[];
  m.state.currentSituationModifiers=[];
  m.state.modeState={...m.state.modeState,closedLocations:[],cardPlayForbids:[]};
  return m;
}
function send(m:MatchSession,id:string,c:AbilityCommand) {
  const out=m.dispatchPlayerAction(id,c); expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
}
function lead(m:MatchSession,id:string,phase:'action'|'battle'='action') {
  m.state.round.activePhase=phase; m.state.round.prioritySeat=m.state.players.find(p=>p.id===id)!.seat;
}
const card=(m:MatchSession,p:string,def:string)=>m.state.cards.find(c=>c.ownerPlayerId===p&&c.definitionId===def)!.instanceId;
function play(m:MatchSession,p:string,defs:string[]) {
  lead(m,p);
  send(m,p,{type:'skip_normal_move'});
  for(const def of defs) {
    const a=getLegalActions(m.state,p).find(a=>a.type==='stage_attack_card'&&(def===':dark'?a.faceDown:a.cardInstanceId===card(m,p,def)));
    expect(a).toBeDefined();
    send(m,p,a!);
  }
  send(m,p,{type:'confirm_staged_attack'});
}
function use(m:MatchSession,p:string,abilityId:string) {
  const a=getLegalActions(m.state,p).find(a=>a.type==='activate_ability'&&a.abilityId===abilityId);
  expect(a).toBeDefined();send(m,p,a!);
}
function issuer(m:MatchSession,p:string,def:string,abilityId?:string) {
  const a=getLegalActions(m.state,p).find(a=>a.type==='activate_ability'&&a.cardInstanceId===card(m,p,def)&&(!abilityId||a.abilityId===abilityId));
  expect(a).toBeDefined();send(m,p,a!);
  const d=m.state.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toContain('p3');
  send(m,p,{type:'choose_target',decisionId:d.id,selectedIds:['p3',...d.candidates.filter(id=>id!=='p3').slice(0,d.min-1)]});
}
function rows(m:MatchSession,who:string) {
  return m.projectToClientState(who).logs.flatMap(log=>Array.isArray(log.payload?.tableJournal)?log.payload.tableJournal:[]);
}
it.each(['eligible','other-field','workshop','two-seals','immunity','already-zero'])('Total Surrender factual result: %s',mode=>{
  const m=setup(['servant.ozymandias','servant.amor',mode==='immunity'?'servant.siegfried':'servant.leonidas','servant.jeanne','servant.amakusa']);
  const s=m.state;
  play(m,'p2',['servant.amor.skill.sc-amor-1',sourceLove]);
  issuer(m,'p2','servant.amor.skill.sc-amor-1');
  play(m,'p4',['servant.jeanne.skill.sc-jeanne-1',':dark']);
  issuer(m,'p4','servant.jeanne.skill.sc-jeanne-1');
  if(mode!=='two-seals') {
    play(m,'p5',['servant.amakusa.skill.sc-amakusa-3',':dark']);
    issuer(m,'p5','servant.amakusa.skill.sc-amakusa-3');
  }
  if(mode==='immunity') {
    play(m,'p3',['servant.siegfried.skill.sc-siegfried-1',':dark']);
    use(m,'p3','sc-siegfried-1.invisibility-cloak');
  } else if(mode!=='already-zero') play(m,'p3',['servant.leonidas.skill.sc-leonidas-1',':dark']);
  if(mode==='other-field') s.players.find(p=>p.id==='p3')!.locationId='shinto';
  if(mode==='workshop') {
    for(const p of s.players)p.locationId='magic_workshop';
    s.abilityRuntime!.roundTotalPowerAdjustments.byPlayer.p3=7;
  }
  if(mode==='already-zero'){
    const previous=projectCurrentPlayerPowers(s,['p3']).p3!;
    s.abilityRuntime!.roundTotalPowerAdjustments.byPlayer.p3=(s.abilityRuntime!.roundTotalPowerAdjustments.byPlayer.p3??0)-previous;
  }
  lead(m,'p2');
  const action={type:'activate_ability',cardInstanceId:card(m,'p2',sourceLove),abilityId:'sc-amor-3.total-surrender'} as const;
  expect(m.dispatchPlayerAction('p2',action).ok).toBe(false);
  lead(m,'p2','battle');
  const before=projectCurrentPlayerPowers(s,['p3']).p3!;
  send(m,'p2',action);
  const relevant=rows(m,'spectator:amor').filter(row=>row.source===action.cardInstanceId&&row.abilityNumber===2).at(-1);
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  if (mode==='eligible') {
    expect(before).toBeGreaterThan(0);
    expect(projectCurrentPlayerPowers(s,['p3']).p3).toBe(0);
    expect(relevant).toMatchObject({outcome:'applied',locations:['miyama_town'],zeroedPlayers:['p3']});
    expect(relevant).not.toHaveProperty('deltas');
  } else {
    expect(projectCurrentPlayerPowers(s,['p3']).p3).toBe(before);
    expect(relevant).toMatchObject({outcome:'no_change'});
    expect(relevant).not.toHaveProperty('zeroedPlayers');
  }
});

it('Caren owner keeps one factual private receipt through signed restore, even with over eighty later raw rows',()=>{
  const m=setup(['servant.ozymandias','servant.medusa','servant.leonidas'],'master.caren');
  play(m,'p2',['servant.medusa.skill.sc-medusa-2',':dark']);
  use(m,'p2','caren.s3.bind-opponent');
  const d=m.state.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toContain('p1::penalty:4');
  expect(m.getPlayerView('p1').pendingDecision).toBeUndefined();
  send(m,'p2',{type:'choose_target',decisionId:d.id,selectedIds:['p1::penalty:4']});
  expect(m.state.abilityRuntime!.roundTotalPowerAdjustments.byPlayer.p1).toBe(-4);

  // These backend operations are not a new card action, and must not eject the receipt.
  for(let i=0;i<100;i++){
    const command={type:'activate_ability',cardInstanceId:'absent-card',abilityId:'not-an-action'} as const;
    expect(m.dispatchPlayerAction('p2',command).ok).toBe(false);
  }
  const restored=restoreMatchSession(m.serializeSession(),auth);
  expect(rows(restored,'p2').filter(f=>f.privateAbility==='caren_cloth')).toEqual([
    expect.objectContaining({players:['p1'],deltas:[{player:'p1',amount:-4,resource:'power'}]}),
  ]);
  for(const p of ['p1','p3','spectator:caren']) {
    const projected=JSON.stringify(restored.projectToClientState(p).logs);
    for(const token of ['caren_cloth',sourceCaren,'p1::penalty:4','bound_opponent_round_rule_applied','ownerTableJournal'])
      expect(projected).not.toContain(token);
  }
  expect(restored.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:['p1::penalty:4']}).ok).toBe(false);
  expect(restored.state.abilityRuntime!.roundTotalPowerAdjustments.byPlayer.p1).toBe(-4);
});

it('Alice only can recover a private confirmed Tesla mana receipt, with no place and no capped grant',()=>{
  const m=setup(['servant.tesla','servant.achilles','servant.leonidas']);
  const s=m.state;
  for(const p of s.players) {
    p.locationId=['p1','p3'].includes(p.id)?'miyama_town':p.id==='p2'?'shinto':'magic_workshop';
    p.mana=p.id==='p1'||p.id==='p3'?12:4;
  }
  s.round.activePhase='advance';s.round.prioritySeat=1;
  use(m,'p1','alice.s1.deploy');
  send(m,'p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['shinto']});
  const sc3='servant.tesla.skill.sc-tesla-3';
  play(m,'p1',[sc3,':dark']);
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toEqual(['miyama_town','shinto']);
  send(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['shinto']});
  expect(s.players.find(p=>p.id==='p2')!.mana).toBe(6);
  const privateMana=(live:MatchSession,viewer:string)=>rows(live,viewer).filter(f=>f.privateAbility==='alice_tesla_mana');
  expect(privateMana(m,'p1')).toEqual([
    {kind:'resolution',actor:'p1',players:['p2'],privateAbility:'alice_tesla_mana',
      deltas:[{player:'p2',amount:2,resource:'mana'}]},
  ]);
  for(const viewer of ['p2','p3','spectator:alice-mana']){
    expect(privateMana(m,viewer)).toEqual([]);
    expect(JSON.stringify(m.projectToClientState(viewer).logs.at(-1)?.payload)).not.toContain('shinto');
  }
  advanceAbilityPhase(s,'battle',s.round.roundNumber);
  lead(m,'p1','battle');
  use(m,'p1','sc-tesla-3.combat-grant');
  const next=s.abilityRuntime!.pendingDecision!;
  send(m,'p1',{type:'choose_target',decisionId:next.id,selectedIds:['miyama_town']});
  expect(s.players.find(p=>p.id==='p3')!.mana).toBe(12);
  expect(privateMana(m,'p1')).toHaveLength(1);
  const resumed=restoreMatchSession(m.serializeSession(),auth);
  expect(privateMana(resumed,'p1')).toEqual(privateMana(m,'p1'));
});

const arrow='servant.amor.skill.sc-amor-2';
const reward='sc-amor-2.reward-at-end';
function arrowMatch(seed=17, declared=true, spent=true, fixedRoom?:MatchSession) {
  const m=fixedRoom??setup(['servant.astolfo','servant.amor','servant.diarmuid'],'master.bazett',seed);
  for(const p of m.state.players){p.mana=25;p.locationId=['p1','p2','p3'].includes(p.id)?'miyama_town':'recon';}
  play(m,'p2',['servant.amor.skill.sc-amor-1',arrow]);
  issuer(m,'p2','servant.amor.skill.sc-amor-1');
  if(spent){
    const seal=m.state.abilityRuntime!.rulerSealBindings.find(b=>b.boundPlayerId==='p3')!;
    send(m,'p2',{type:'use_ruler_seal_binding',bindingId:seal.id});
    const d=m.state.abilityRuntime!.pendingDecision!;
    send(m,'p2',{type:'choose_target',decisionId:d.id,selectedIds:['lock_movement']});
  }
  play(m,'p1',['servant.astolfo.skill.sc-astolfo-3',':dark']);
  play(m,'p3',['servant.diarmuid.skill.sc-diarmuid-1',':dark']);
  lead(m,'p2','battle');
  if(declared)use(m,'p2','sc-amor-2.arm-round-end');
  lead(m,'p1','battle');
  use(m,'p1','servant.astolfo.skill.sc-astolfo-3.casseur-de-logistille');
  const d=m.state.abilityRuntime!.pendingDecision!;
  const id=card(m,'p2',arrow);
  send(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[id]});
  while(m.state.abilityRuntime!.pendingDecision){
    const x=m.state.abilityRuntime!.pendingDecision!;
    const pick=x.candidates.includes('pay_alone')?'pay_alone':x.candidates.includes('decline')?'decline':x.candidates[0];
    expect(pick).toBeDefined();send(m,x.controllerId,{type:'choose_target',decisionId:x.id,selectedIds:[pick!]});
  }
  expect(m.state.cards.find(c=>c.instanceId===id)?.zone).toBe('skill');
  lead(m,'p3','battle'); use(m,'p3','sc-diarmuid-1.set-aside');
  return {m,id};
}
function settleArrow(m:MatchSession) { (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase(); }

it.each([17,18])('committed Golden Arrow grants one qualifying winner after battle (seed %s)',seed=>{
  const {m,id}=arrowMatch(seed); settleArrow(m);
  expect(m.state.cards.find(c=>c.instanceId===id)?.zone).toBe(seed===17?'removed_from_game':'skill');
  const d=m.state.abilityRuntime!.pendingDecision!;
  expect(d?.context.abilityId).toBe(reward);
  expect(d.candidates).toEqual(['p3']);
  expect(m.getPlayerView('p2').pendingDecision?.candidates).toEqual(['p3']);
  for(const viewer of ['p1','p3','spectator:arrow'])expect(m.getPlayerView(viewer).pendingDecision).toBeUndefined();
  const restored=restoreMatchSession(m.serializeSession(),auth);
  const cmd={type:'choose_target',decisionId:d.id,selectedIds:['p3']} as const satisfies AbilityCommand;
  expect(restored.dispatchPlayerAction('p2',{...cmd,selectedIds:['p1']}).ok).toBe(false);
  expect(restored.dispatchPlayerAction('p1',{...cmd}).ok).toBe(false);
  send(restored,'p2',{...cmd});
  expect(restored.state.abilityRuntime!.rulerSealBindings.filter(b=>b.abilityId===reward)).toEqual([
    expect.objectContaining({issuerPlayerId:'p2',boundPlayerId:'p3',sourceCardId:id,spent:false})]);
  expect(restored.dispatchPlayerAction('p2',{...cmd}).ok).toBe(false);
});
it.each(['not-declared','no-seal','forged-arm','outside-game'] as const)('Golden Arrow never starts a new reward from retirement (%s)', mode=>{
  const {m,id}=arrowMatch(17,mode!=='not-declared'&&mode!=='forged-arm',mode!=='no-seal');
  const r=m.state.abilityRuntime!;
  if(mode==='forged-arm')r.usedAbilities[JSON.stringify(['ruler_reward_at_end',id,'p2'])]=m.state.round.roundNumber;
  if(mode==='outside-game')m.state.cards.find(c=>c.instanceId===id)!.zone='outside_game';
  settleArrow(m);
  expect(m.state.abilityRuntime!.pendingDecision?.context.abilityId).not.toBe(reward);
  expect(m.state.abilityRuntime!.rulerSealBindings.some(b=>b.abilityId===reward)).toBe(false);
  const fresh={type:'activate_ability',cardInstanceId:id,abilityId:'sc-amor-2.arm-round-end'} as const;
  expect(getLegalActions(m.state,'p2')).not.toContainEqual(fresh);
  expect(m.dispatchPlayerAction('p2',fresh).ok).toBe(false);
  processAbilityEvent(m.state,{id:'forged-round-end',type:'round_end'});
  expect(m.state.abilityRuntime!.pendingDecision?.context.abilityId).not.toBe(reward);
});
it.each(['outside','arm-missing','declaration-missing','phase-event-forged','earlier-processed-phase','winner-missing','past-round'] as const)('Golden Arrow rejects an invalid historical pending decision atomically (%s)', mode=>{
  const {m,id}=arrowMatch(); settleArrow(m);
  const r=m.state.abilityRuntime!, d=r.pendingDecision!;
  expect(d.context.abilityId).toBe(reward);
  if(mode==='outside')m.state.cards.find(c=>c.instanceId===id)!.zone='outside_game';
  if(mode==='arm-missing')delete r.usedAbilities[JSON.stringify(['ruler_reward_at_end',id,'p2'])];
  if(mode==='declaration-missing')delete r.usedAbilities[`${id}:sc-amor-2.arm-round-end`];
  if(mode==='phase-event-forged')d.context.event={id:'phase-999999',type:'round_end'};
  if(mode==='earlier-processed-phase'){
    expect(d.context.event?.id).toBe('phase-34');
    expect(doHasProcessedEvent(r.processedEvents,'phase-7')).toBe(true);
    d.context.event={id:'phase-7',type:'round_end'};
  }
  if(mode==='winner-missing')r.trustedBattleResultSnapshots={};
  if(mode==='past-round')m.state.round.roundNumber++;
  const before=structuredClone({seals:r.rulerSealBindings,players:m.state.players,decision:d});
  expect(m.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:['p3']}).ok).toBe(false);
  expect({seals:m.state.abilityRuntime!.rulerSealBindings,players:m.state.players,decision:m.state.abilityRuntime!.pendingDecision}).toEqual(before);
  expect(()=>restoreMatchSession(m.serializeSession(),auth)).toThrow();
});
it('consumes a native Golden Arrow reward using its actual awarded binding after signed restore',()=>{
  const {m,id}=arrowMatch(); settleArrow(m);
  const d=m.state.abilityRuntime!.pendingDecision!;
  expect(d.context.abilityId).toBe(reward);
  send(m,'p2',{type:'choose_target',decisionId:d.id,selectedIds:['p3']});
  const b=m.state.abilityRuntime!.rulerSealBindings.find(b=>b.abilityId===reward&&b.sourceCardId===id)!;
  expect(b).toBeDefined();
  const resumed=restoreMatchSession(m.serializeSession(),auth);
  lead(resumed,'p2','action');
  expect(resumed.getPlayerView('p2').legalActions).toContainEqual(expect.objectContaining({type:'use_ruler_seal_binding',bindingId:b.id}));
  expect(resumed.dispatchPlayerAction('p3',{type:'use_ruler_seal_binding',bindingId:b.id}).ok).toBe(false);
  send(resumed,'p2',{type:'use_ruler_seal_binding',bindingId:b.id});
  send(resumed,'p2',{type:'choose_target',decisionId:resumed.state.abilityRuntime!.pendingDecision!.id,selectedIds:['lock_movement']});
  expect(resumed.state.abilityRuntime!.rulerSealBindings.find(x=>x.id===b.id)?.spent).toBe(true);
});
it('Golden Arrow native grant cannot be witnessed by a different event with the same receipt fields in ordinary or DO reads',()=>{
  const fixed=new MatchSession({...auth, seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.alice','master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:['servant.astolfo','servant.amor','servant.diarmuid','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt']});
  for(let i=0;i<24;i++){
    const {pendingDecision:d,responseWindows:[w]}=fixed.state.abilityRuntime!;
    if(!d&&!w)break;
    if(d)send(fixed,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else send(fixed,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  }
  for(const p of fixed.state.players){p.locationId='miyama_town';p.mana=12;p.vp=20;}
  fixed.state.eventPlacements=[];fixed.state.currentSituationModifiers=[];
  fixed.state.modeState={...fixed.state.modeState,closedLocations:[],cardPlayForbids:[]};
  const {m,id}=arrowMatch(17,true,true,fixed);settleArrow(m);
  const d=m.state.abilityRuntime!.pendingDecision!;
  expect(d.context.abilityId).toBe(reward);
  send(m,'p2',{type:'choose_target',decisionId:d.id,selectedIds:['p3']});
  const r=m.state.abilityRuntime!,binding=r.rulerSealBindings.find(b=>b.abilityId===reward&&b.sourceCardId===id)!;
  const trueReceipt=r.events.find(e=>e.type==='ruler_seal_granted'&&e.abilityId===reward&&e.sourceCardId===id)!;
  expect(binding).toBeDefined();expect(trueReceipt.triggerEventId).toBeDefined();
  expect(doHasProcessedEvent(r.processedEvents,trueReceipt.triggerEventId!)).toBe(true);
  // The exact native receipt is still present. An unrelated event with identical fields is harmless.
  r.events.push({...structuredClone(trueReceipt),type:'ability_resolution_feedback'});
  const snapshot=m.serializeSession();
  const command={type:'use_ruler_seal_binding',bindingId:binding.id} as const;
  const genuine=restoreMatchSession(snapshot,auth);lead(genuine,'p2','action');
  const indexed=cloneDoExecutionState(genuine.state,true)!;commitDoExecutionLedger(indexed);
  expect(getLegalActions(genuine.state,'p2')).toContainEqual(expect.objectContaining(command));
  expect(getLegalActions(indexed,'p2')).toContainEqual(expect.objectContaining(command));
  send(genuine,'p2',command);
  send(genuine,'p2',{type:'choose_target',decisionId:genuine.state.abilityRuntime!.pendingDecision!.id,selectedIds:['lock_movement']});
  expect(genuine.state.abilityRuntime!.rulerSealBindings.find(b=>b.id===binding.id)?.spent).toBe(true);

  // Bounded negative provenance test, not a claim of a reachable invalid signed game.
  const wrong=restoreMatchSession(snapshot,auth);
  const receipt=wrong.state.abilityRuntime!.events.find(e=>e.type==='ruler_seal_granted'&&e.abilityId===reward&&e.sourceCardId===id)!;
  receipt.type='ability_resolution_feedback';
  expect(()=>restoreMatchSession(wrong.serializeSession(),auth)).toThrow();
  lead(wrong,'p2','action');const before=structuredClone(wrong.getState());
  const wrongIndexed=cloneDoExecutionState(wrong.state,true)!;commitDoExecutionLedger(wrongIndexed);
  expect(getLegalActions(wrong.state,'p2')).not.toContainEqual(expect.objectContaining(command));
  expect(getLegalActions(wrongIndexed,'p2')).not.toContainEqual(expect.objectContaining(command));
  expect(wrong.dispatchPlayerAction('p2',command).ok).toBe(false);
  expect(wrong.getState()).toEqual(before);
},30000);