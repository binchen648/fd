import {expect,it} from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import {projectCurrentPlayerPowers} from '../../src/core/combat-resolver';
import {advanceAbilityPhase,getLegalActions} from '../../src/ability/interpreter';
import type {AbilityCommand} from '../../src/ability/types';
import {MatchSession,restoreMatchSession} from '../../src/match-session';

const auth={persistenceSecret:'amor-caren-receipt',persistenceScope:'amor-caren-receipt'};
const sourceLove='servant.amor.skill.sc-amor-3';
const sourceCaren='master.caren.skill.s3';
const clients=[...Array(7)].map((_,i)=>'p'+(i+1));
function setup(roles:string[],secondMaster='master.bazett') {
  const extra=Object.entries(pack.rules.decks).filter(([id,d])=>d.length===12&&!roles.includes(id)).slice(0,7-roles.length).map(([id])=>id);
  const m=new MatchSession({...auth, seed:17,preserveRosterOrder:true,humanPlayerIds:clients,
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
