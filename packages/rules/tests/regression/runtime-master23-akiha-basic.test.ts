import { seedPaidRulerPlay } from '../acceptance/ruler-paid-play-fixture';
import shakespeareFixture from './legacy-master-ascension-shakespeare.fixture.json';
import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../content/src/playtest-pack-loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { loadAuthoringJson } from '../../src/ability/loader';

const MASTER='master.akiha', TOKEN='akiha.bloodlust';
const HIDDEN=MASTER+'.skill.s1a', ACTION=MASTER+'.skill.s3';
const fixturePath='packages/rules/tests/regression/runtime-master23-akiha-basic.fixture.json';
const auth={persistenceSecret:'akiha-bloodlust-seven-seat-tests',persistenceScope:'isolated-akiha-bloodlust'};
const archive=()=>JSON.parse(readFileSync(fixturePath,'utf8'));
afterEach(()=>{vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();});

async function fixture(ruler=false, nero=false, loan=false, responseProbe=false, ascend=false, carmilla=false, spartacus=false) {
  const l=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()})).library;
  const a=archive();
  l.rules.archives=l.rules.archives.filter(x=>x.id!==MASTER);
  // A probe on the original phase source exercises real payment/loss branches without adding another card.
  const common={kind:'phase_action',printedClause:'Isolated cost-path probe',activation:{phase:'action',opens:'controller_action_window'},
    conditions:[],targets:[],creates:[],ruleModifiers:[],lifecycle:{},responseWindow:{},limit:{},visibility:{},
    execution:{mode:'automatic',allowedOperations:[]}};
  a.cards[1].abilities.push(
    {...common,id:'probe.real-pay',cost:[{type:'pay_mana',amount:2}],effects:[{type:'adjust_mana',amount:0}]},
    {...common,id:'probe.zero-pay',cost:[{type:'pay_mana',amount:0}],effects:[{type:'adjust_mana',amount:0}]},
    {...common,id:'probe.mana-loss',cost:[],effects:[{type:'adjust_mana',amount:-2}]}
  );
  if (!loan) a.cards.find((c:{id:string})=>c.id===MASTER+'.skill.s1').abilities=[];
  if (responseProbe) {
    const card=l.rules.archives.find(x=>x.id==='servant.cu')!.cards.find(x=>x.id==='servant.cu.skill.sc-cu-2')!;
    (card.abilities as Array<Record<string,unknown>>).push({id:'probe.akiha.paid-response',kind:'optional_trigger',
      printedClause:'Isolated paid response probe',activation:{trigger:'on_card_played'},conditions:[],targets:[],
      cost:[{type:'pay_mana',amount:1}],creates:[],effects:[{type:'adjust_mana',amount:0}],ruleModifiers:[],lifecycle:{},
      responseWindow:{opens:'on_card_played',order:'turn_order',passBehavior:'decline_this_window'},limit:{},visibility:{},
      execution:{mode:'automatic',allowedOperations:[]}});
  }
  if (ascend && !l.rules.archives.some(x => x.id === 'servant.shakespeare')) {
    l.rules.archives.push(structuredClone(shakespeareFixture) as typeof l.rules.archives[number]);
  }
  if (spartacus && !l.rules.archives.some(x => x.id === 'servant.spartacus')) {
    l.rules.archives.push(JSON.parse(readFileSync('batch5-evidence/servant.spartacus.candidate.json','utf8')));
  }
  l.rules.archives.push(a);
  const pack=compileExecutableCardPack(l);
  vi.resetModules();vi.doMock('../../../../data/generated/fd-playtest-v1.content-library.json',()=>({default:{...l,rules:pack}}));
  const rt=await import('../../src/match-session');
  const interpreter=await import('../../src/ability/interpreter');
  const chars=Object.values(pack.characters);
  const mids=[MASTER,'master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'];
  let sids=['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'];
  if (spartacus) sids=['servant.spartacus',...sids.filter(id=>id!=='servant.spartacus').slice(0,6)];
  if (carmilla) sids=['servant.carmilla',...sids.filter(id=>id!=='servant.carmilla').slice(0,6)];
  if (ascend) sids=['servant.shakespeare',...sids.filter(id=>id!=='servant.shakespeare').slice(0,6)];
  if (responseProbe) sids=['servant.cu',...sids.filter(id=>id!=='servant.cu').slice(0,6)];
  if (nero) sids=['servant.nero',...sids.filter(id=>id!=='servant.nero').slice(0,6)];
  if (ruler && !sids.includes('servant.morgan')) sids=[...sids.slice(0,6),'servant.morgan'];
  const start=(servants:string[])=>rt.createMatchSession({...auth,seed:72,startingMasterIds:mids,startingServantIds:servants,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  let session=start(sids);
  const paired=ascend?'servant.shakespeare':carmilla?'servant.carmilla':spartacus?'servant.spartacus':undefined;
  if (paired) for(let i=1;i<7&&!session.state.players.some(p=>p.masterCardId===MASTER&&p.servantCardId===paired);i++){
    session=start([...sids.slice(i),...sids.slice(0,i)]);
  }
  for(let i=0;i<24;i++){
    const r=session.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
    if(!d&&!w)break;
    const action=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(action.ok,JSON.stringify(action.rejection)).toBe(true);
  }
  const s=session.state, id=s.players.find(p=>p.masterCardId===MASTER)!.id;
  const owner=()=>s.players.find(p=>p.id===id)!;
  const source=(definitionId:string)=>s.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===definitionId)!;
  s.round.activePhase='action';s.round.prioritySeat=owner().seat;
  owner().locationId='miyama_town';owner().mana=8;
  s.currentSituationModifiers=[];s.eventPlacements=[];
  s.modeState={...s.modeState,currentSituationIsClimax:false,closedLocations:[],actionTurns:{version:1,round:s.round.roundNumber,
    byPlayer:{[id]:{movement:'pending',regularPlay:'pending'}}},terrainStateVersion:1,terrainAssignments:{miyama_town:[id,null]}};
  const token=(viewer=id,state=s)=>interpreter.projectAbilityState(state,viewer).players.find(p=>p.id===id)?.tokens?.find(t=>t.id===TOKEN);
  const set=(n:number)=>((s.abilityRuntime!.structuredPlayerFlagsByPlayer??={})[id]??={})[TOKEN]=n;
  const command=(abilityId='akiha.s3.low-action')=>({type:'activate_ability' as const,cardInstanceId:source(ACTION).instanceId,abilityId});
  const use=(name?:string)=>session.dispatchPlayerAction(id,command(name));
  return {session,rt,interpreter,s,id,owner,source,token,set,command,use};
}

it('admits original ability-only bloodline cards and rejects a forged threshold/effect/source',()=>{
  const a=archive();
  expect(loadAuthoringJson(a).report).toEqual([]);
  expect(a.cards.filter((c:any)=>c.id!==MASTER+'.skill.ascension').every((c:any)=>c.cardFace.cost===undefined&&c.cardFace.basePower===undefined&&c.playTiming?.mode==='ability_only')).toBe(true);
  a.cards[1].abilities[0].effects[0].maximumResourceExclusive=6;
  expect(loadAuthoringJson(a).report.some(x=>x.abilityId==='akiha.s3.low-action')).toBe(true);
  const b=archive();b.cards[0].owner.id='master.kayneth';
  expect(loadAuthoringJson(b).report.some(x=>x.abilityId==='akiha.s1a.spend')).toBe(true);
  const c=archive();c.cards[0].abilities[1].effects.push({type:'adjust_mana',amount:1});
  expect(loadAuthoringJson(c).report.some(x=>x.abilityId==='akiha.s1a.spend')).toBe(true);
});

it('shows the one public token balance only from settled payments and preserves it through signed restore',async()=>{
  const {session,rt,s,id,owner,source,token,command,use}=await fixture();
  const other=s.players.find(p=>p.id!==id)!.id;
  expect(token(other)).toBeUndefined();
  expect(session.dispatchPlayerAction(other,command('probe.real-pay')).ok).toBe(false);
  expect(use('probe.zero-pay').ok).toBe(true);
  expect(use('probe.mana-loss').ok).toBe(true);
  expect(owner().mana).toBe(6);expect(token()).toBeUndefined();
  const original=source(HIDDEN);
  original.visibility={scope:'owner_only',ownerPlayerId:id};
  expect(use('probe.real-pay').ok).toBe(true);
  expect(owner().mana).toBe(4);
  expect(source(HIDDEN).visibility.scope).toBe('public');
  expect(token(other)).toMatchObject({id:TOKEN,labelZh:'杀戮冲动',stacks:2,visibility:'public'});
  expect(token(other)).not.toHaveProperty('sourceCardInstanceId');
  const saved=session.serializeSession();expect(saved.deferredRuntimeStateSeal?.mac).toEqual(expect.any(String));
  expect(token(other,rt.restoreMatchSession(saved,auth).state)?.stacks).toBe(2);
});

it('uses the low action once below five and blocks genuine terminal decay even after restore',async()=>{
  const {session,rt,s,id,owner,source,token,set,command,use}=await fixture();
  set(4); const action=source(ACTION);
  action.visibility={scope:'owner_only',ownerPlayerId:id};
  const activation=use();expect(activation.ok,JSON.stringify(activation.rejection)).toBe(true);
  expect(owner().mana).toBe(9);
  expect(s.abilityRuntime!.roundTotalPowerAdjustments.byPlayer[id]).toBe(2);
  expect(source(ACTION).visibility.scope).toBe('public');
  expect(token()?.stacks).toBe(7);expect(use().ok).toBe(false);
  const restored=rt.restoreMatchSession(session.serializeSession(),auth);
  expect(restored.dispatchPlayerAction(id,command()).ok).toBe(false);
  resolveNativeBattle(restored,id,'magic_workshop');
  expect(token(id,restored.state)?.stacks).toBe(7);
});

function resolveNativeBattle(session: Awaited<ReturnType<typeof fixture>>['session'], akiha:string, location:'shinto'|'magic_workshop') {
  const s=session.state;
  s.round.activePhase='battle';s.battleResults=[];s.eventPlacements=[];s.currentSituationModifiers=[];
  const r=s.abilityRuntime!;r.hostRequests=[];r.responseWindows=[];r.pendingPostBattleEvents=[];delete r.pendingDecision;
  const team=s.players.filter(p=>p.id!==akiha).slice(0,2);
  for(const p of s.players){
    p.locationId=p.id===akiha?location:team.includes(p)?'shinto':'recon';
    p.vp=0;p.militaryResult=0;
  }
  for(const c of s.cards){
    if(!['field','attack_area'].includes(c.zone))continue;
    c.zone='discard';c.visibility={scope:'owner_only',ownerPlayerId:c.ownerPlayerId};
    if(r.cardState[c.instanceId])r.cardState[c.instanceId]!.active=false;
  }
  (session as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
}

it.each(['shinto','magic_workshop'] as const)('applies only a native terminal decay (%s); retains balances above 15 and never replays',async(location)=>{
  const {session,rt,interpreter,s,id,token,set,use}=await fixture();
  set(16);expect(use().ok).toBe(false);
  expect(token(id,rt.restoreMatchSession(session.serializeSession(),auth).state)?.stacks).toBe(16);
  const phaseId='battle-phase:'+s.round.roundNumber;
  expect(()=>interpreter.processAbilityEvent(s,{type:'after_battle_ended',id:'fake-terminal',battlePhaseResolutionId:phaseId})).toThrow();
  expect(token()?.stacks).toBe(16);
  resolveNativeBattle(session,id,location);
  const after=token()?.stacks;
  expect(location==='magic_workshop'?[10,12,14]:[13,14,15]).toContain(after);
  const r=rt.restoreMatchSession(session.serializeSession(),auth);
  expect(token(id,r.state)?.stacks).toBe(after);
  interpreter.processAbilityEvent(r.state,{type:'after_battle_ended',id:phaseId+':after_battle_ended',battlePhaseResolutionId:phaseId});
  expect(token(id,r.state)?.stacks).toBe(after);
});

it('reads actual movement and staged payment; an unaffordable or rejected transaction does not add stacks',async()=>{
  const {session,s,id,owner,token}=await fixture();
  owner().mana=0;
  expect(session.dispatchPlayerAction(id,{type:'normal_move',locationId:'shinto'}).ok).toBe(false);
  expect(token()).toBeUndefined();
  owner().mana=8;
  const move=session.dispatchPlayerAction(id,{type:'normal_move',locationId:'shinto'});
  expect(move.ok,JSON.stringify(move.rejection)).toBe(true);
  const postMove=owner().mana;
  expect(postMove).toBeLessThan(8);expect(token()?.stacks).toBe(8-postMove);
  const r=s.abilityRuntime!;
  const attacks=s.cards.filter(c=>c.ownerPlayerId===id&&r.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
  expect(attacks).toHaveLength(2);
  for (const c of attacks) {
    c.zone='hand';
    const stage=session.dispatchPlayerAction(id,{type:'stage_attack_card',cardInstanceId:c.instanceId});
    expect(stage.ok,JSON.stringify(stage.rejection)).toBe(true);
  }
  const confirm=session.dispatchPlayerAction(id,{type:'confirm_staged_attack'});
  expect(confirm.ok,JSON.stringify(confirm.rejection)).toBe(true);
  expect(owner().mana).toBeLessThan(postMove);expect(token()?.stacks).toBe(8-owner().mana);
  expect(session.dispatchPlayerAction(id,{type:'confirm_staged_attack'}).ok).toBe(false);
  expect(token()?.stacks).toBe(8-owner().mana);
});

it('does not grant from genuinely face-down original sources and does not make them usable',async()=>{
  const {s,id,source,token,use,owner}=await fixture();
  const always=source(HIDDEN), action=source(ACTION);
  for (const c of [always,action]) {
    c.visibility={scope:'owner_only',ownerPlayerId:id};
    s.abilityRuntime!.cardState[c.instanceId]={active:false,faceDown:true,playedRound:0};
  }
  expect(use().ok).toBe(false);
  // The real payment comes from a distinct face-up source, but the bloodline provider remains face down.
  delete s.abilityRuntime!.cardState[action.instanceId];
  const paid=use('probe.real-pay');
  expect(paid.ok,JSON.stringify(paid.rejection)).toBe(true);
  expect(owner().mana).toBe(6);
  expect(token()).toBeUndefined();
  expect(source(HIDDEN).visibility.scope).toBe('owner_only');
});

it('adds +1 only to an active skill attack once the shared stacks reach five',async()=>{
  const {session,interpreter,s,id,source,token,set,use}=await fixture();
  set(3);
  const thresholds=source(ACTION);
  thresholds.visibility={scope:'owner_only',ownerPlayerId:id};
  const r=s.abilityRuntime!;
  const skill=s.cards.find(c=>c.controllerPlayerId===id&&c.zone==='skill'&&
    r.pack.cards[c.definitionId]?.cardType==='servant_skill'&&typeof r.pack.cards[c.definitionId]?.cardFace.basePower==='number')!;
  const basic=s.cards.find(c=>c.controllerPlayerId===id&&r.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  for(const c of [skill,basic]){
    c.zone='attack_area';c.visibility={scope:'public'};
    r.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  }
  const beforeSkill=interpreter.calculateCardPower(s,skill.instanceId).value, beforeBasic=interpreter.calculateCardPower(s,basic.instanceId).value;
  expect(use('probe.real-pay').ok).toBe(true);expect(token()?.stacks).toBe(5);
  expect(source(ACTION).visibility.scope).toBe('public');
  expect(interpreter.calculateCardPower(s,skill.instanceId).value).toBe(beforeSkill+1);
  expect(interpreter.calculateCardPower(s,basic.instanceId).value).toBe(beforeBasic);
  s.abilityRuntime!.cardState[skill.instanceId]!.active=false;
  expect(interpreter.calculateCardPower(s,skill.instanceId).value).toBe(beforeSkill);
});

it('waives only the ordinary 8-mana qualification at ten stacks, and still charges the actual cost on real confirm',async()=>{
  const {session,s,id,owner,token,set,use}=await fixture();
  owner().mana=7;set(9);
  const r=s.abilityRuntime!;
  s.modeState.actionTurns={version:1,round:s.round.roundNumber,byPlayer:{[id]:{movement:'skipped',regularPlay:'pending'}}};
  const skill=s.cards.find(c=>{
    const d=r.pack.cards[c.definitionId];
    return c.controllerPlayerId===id&&c.zone==='skill'&&d?.cardType==='servant_skill'&&
      d.playRequirements.some(q=>q.type==='skill_zone_mana_at_least'&&q.value===8&&Object.keys(q).length===2)&&
      typeof d.cardFace.cost==='number'&&d.cardFace.cost>=1&&d.cardFace.cost<=5;
  })!;
  expect(skill).toBeDefined();
  const stage={type:'stage_attack_card' as const,cardInstanceId:skill.instanceId};
  // Site only a real quote; the skill is not yet eligible at nine.
  expect(session.dispatchPlayerAction(id,stage).ok).toBe(false);
  set(8);
  const charge=use('probe.real-pay');expect(charge.ok,JSON.stringify(charge.rejection)).toBe(true);
  expect(owner().mana).toBe(5);expect(token()?.stacks).toBe(10);
  const first=session.dispatchPlayerAction(id,stage);expect(first.ok,JSON.stringify(first.rejection)).toBe(true);
  const filler=s.cards.find(c=>c.controllerPlayerId===id&&r.pack.cards[c.definitionId]?.cardType==='basic_attack'&&r.pack.cards[c.definitionId]?.cardFace.cost===0)!;
  expect(filler).toBeDefined();filler.zone='hand';
  const second=session.dispatchPlayerAction(id,{type:'stage_attack_card',cardInstanceId:filler.instanceId});
  expect(second.ok,JSON.stringify(second.rejection)).toBe(true);
  const confirm=session.dispatchPlayerAction(id,{type:'confirm_staged_attack'});
  expect(confirm.ok,JSON.stringify(confirm.rejection)).toBe(true);
  const cost=Number(s.abilityRuntime!.pack.cards[skill.definitionId]!.cardFace.cost);
  expect(owner().mana).toBe(5-cost);expect(token()?.stacks).toBe(10+cost);
});

const RED='akiha.bloodlust:transformed-at';
const RED_TOKEN='akiha.red-vermilion';
const RED_CARD=MASTER+'.skill.s2';

it('transforms the original identity at the real round-end boundary, loses held ordinary and Ruler seals and retains 5/10 through signed restore',async()=>{
  const {session,rt,interpreter,s,id,owner,source,token,set,use}=await fixture(true);
  const morgan=s.players.find(p=>p.servantCardId==='servant.morgan')!, other=s.players.find(p=>p.id!==id&&p.id!==morgan.id)!;
  s.round.prioritySeat=morgan.seat;
  for(const player of s.players) player.locationId='magic_workshop';
  owner().locationId=other.locationId='shinto';
  seedPaidRulerPlay(s, morgan.id, 'servant.morgan.skill.sc-morgan-3');
  const option=session.getPlayerView(morgan.id).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId==='sc-morgan-3.ruler-binding')!;
  expect(option).toBeDefined();
  const grant=session.dispatchPlayerAction(morgan.id,option);expect(grant.ok,JSON.stringify(grant.rejection)).toBe(true);
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toContain(id);expect(d.candidates).toContain(other.id);
  expect(session.dispatchPlayerAction(morgan.id,{type:'choose_target',decisionId:d.id,selectedIds:[id,other.id]}).ok).toBe(true);
  const ruler=s.abilityRuntime!.rulerSealBindings.find(b=>b.boundPlayerId===id)!;expect(ruler.spent).toBe(false);
  const otherRuler=s.abilityRuntime!.rulerSealBindings.find(b=>b.boundPlayerId===other.id)!;expect(otherRuler.spent).toBe(false);
  const grantedHistory=structuredClone(s.abilityRuntime!.rulerSealBindingHistory);
  Object.assign(owner(),{commandSpells:2});set(14);
  interpreter.advanceAbilityPhase(s,'round_end');
  expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.[id]?.[RED]).toBeUndefined();
  expect(owner()).toMatchObject({commandSpells:2});
  interpreter.advanceAbilityPhase(s,'round_start',s.round.roundNumber+1);
  interpreter.advanceAbilityPhase(s,'action');
  s.round.prioritySeat=owner().seat;
  set(14);owner().mana=8;
  const paid=use('probe.real-pay');expect(paid.ok,JSON.stringify(paid.rejection)).toBe(true);
  expect(token()?.stacks).toBe(16);expect(source(RED_CARD).visibility.scope).not.toBe('public');
  const round=s.round.roundNumber;
  interpreter.advanceAbilityPhase(s,'round_end');
  expect(owner()).toMatchObject({masterCardId:MASTER,commandSpells:0});
  expect(token()?.stacks).toBe(15);
  expect(source(RED_CARD).visibility.scope).toBe('public');
  expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.[id]?.[RED]).toBe(round);
  expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.[id]?.['seal.use.lastRound']).toBeUndefined();
  expect(s.abilityRuntime!.rulerSealBindings.find(b=>b.id===ruler.id)).toBeUndefined();
  expect(s.abilityRuntime!.rulerSealBindings.find(b=>b.id===otherRuler.id)).toEqual(otherRuler);
  expect(s.abilityRuntime!.rulerSealBindingHistory).toEqual(grantedHistory);
  expect(s.abilityRuntime!.events.filter(e=>e.type==='ruler_seal_lost')).toMatchObject([{playerId:id,details:{sealId:ruler.id}}]);
  expect(s.abilityRuntime!.events.filter(e=>e.type==='ruler_seal_spent')).toHaveLength(0);
  expect(interpreter.projectAbilityState(s,other.id).players.find(p=>p.id===id)?.tokens?.find(t=>t.id===RED_TOKEN)?.labelZh).toBe('红赤朱');
  const restored=rt.restoreMatchSession(session.serializeSession(),auth);
  const st=restored.state;
  expect(token(id,st)?.stacks).toBe(15);
  expect(st.abilityRuntime!.rulerSealBindings.find(b=>b.id===ruler.id)).toBeUndefined();
  expect(st.abilityRuntime!.rulerSealBindings.find(b=>b.id===otherRuler.id)).toEqual(otherRuler);
  expect(st.abilityRuntime!.rulerSealBindingHistory).toEqual(grantedHistory);
  expect(st.players.find(p=>p.id===id)).toMatchObject({commandSpells:0});
  interpreter.advanceAbilityPhase(st,'round_end');
  expect(st.abilityRuntime!.events.filter(e=>e.type==='akiha_red_vermilion_transformed')).toHaveLength(1);
  const redRound=st.round.roundNumber;
  const {grantMana,spendMana}=await import('../../src/core/rule-overrides');
  const p=st.players.find(p=>p.id===id)!;p.mana=3;
  expect(grantMana(st,id,2)).toMatchObject({requestedAmount:2,actualAmount:4,overflowAmount:0,before:3,after:7});
  spendMana(st,id,2);expect(p.mana).toBe(5);expect(token(id,st)?.stacks).toBe(15);
  p.mana=11;expect(grantMana(st,id,2)).toMatchObject({actualAmount:1,overflowAmount:3});
  st.abilityRuntime!.manaGainBlocked.push(id);
  expect(grantMana(st,id,1).actualAmount).toBe(0);
  expect(st.abilityRuntime!.structuredPlayerFlagsByPlayer?.[id]?.[RED]).toBe(redRound);
});

it('halves one native battle result after combining event 3 and competition 1',async()=>{
  const {session,interpreter,s,id,owner,source,set,use,token}=await fixture();
  set(14);expect(use('probe.real-pay').ok).toBe(true);
  interpreter.advanceAbilityPhase(s,'round_end');
  interpreter.advanceAbilityPhase(s,'round_start',s.round.roundNumber+1);
  s.eventPlacements=[];s.currentSituationModifiers=[];s.battleResults=[];
  s.round.activePhase='battle';
  const r=s.abilityRuntime!;r.responseWindows=[];r.hostRequests=[];r.pendingPostBattleEvents=[];delete r.pendingDecision;
  const foe=s.players.find(p=>p.id!==id)!;
  for(const p of s.players){p.vp=0;p.locationId=p.id===id||p.id===foe.id?'shinto':'magic_workshop';}
  const site=s.map.locations.find(x=>x.id==='shinto')!;
  const newSite={...site,rewardHooks:['competition_rewards'],vpRewardRules:{...site.vpRewardRules,competition:1}};
  s.map={...s.map,locations:s.map.locations.map(x=>x.id==='shinto'?newSite as typeof site:x)};
  const eventCardId='event.waxing_moon_ritual.banquet';
  s.eventPlacements=[{locationId:'shinto',eventCardId,victoryPoints:3,visibility:{scope:'public'}}];
  const skill=s.cards.find(c=>c.controllerPlayerId===id&&c.zone==='skill'&&r.pack.cards[c.definitionId]?.cardType==='servant_skill'&&
    Number(r.pack.cards[c.definitionId]?.cardFace.basePower)>0)!;
  skill.zone='attack_area';skill.visibility={scope:'public'};
  r.cardState[skill.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  expect(interpreter.calculateCardPower(s,skill.instanceId).lines.some(line=>line.label==='bloodlust_skill_attack_power')).toBe(true);
  (session as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
  const battle=session.battleHistory.find(b=>b.battlefieldId==='shinto')!;
  expect(battle).toMatchObject({winnerPlayerIds:[id],vpReward:3,competitionVpPool:1});
  expect(battle.vpAdjustments).toContainEqual(expect.objectContaining({playerId:id,delta:1,source:'competition_vp'}));
  expect(owner().vp).toBe(2);
  expect(token()?.stacks).toBe(15);

  // The live scoring reducer also supports signed settlement inputs with multiple results.
  // Two independent +1 results must not round as one +2; an intervening penalty is untouched.
  const {applyBattleScoring}=await import('../../src/core/scoring-resolver');
  const state=structuredClone(s);state.players.find(p=>p.id===id)!.vp=5;
  state.battleResults=[
    {...battle,vpReward:1,vpAdjustments:[{playerId:id,delta:-3,source:'battle_vp',label:'fixture.negative'}]},
    {...battle,battlefieldId:'miyama_town',vpReward:1,vpAdjustments:[]},
  ];
  expect(applyBattleScoring(state).nextState.players.find(p=>p.id===id)?.vp).toBe(2);
});

it.each([[2,1],[3,2]])('folds a real Nero Golden Theater reward into exactly its signed battle and never re-awards it after restore (event %i)',async(eventVp,expectedVp)=>{
  const {session,rt,interpreter,s,id,owner,set,use}=await fixture(false,true);
  set(14);expect(use('probe.real-pay').ok).toBe(true);
  interpreter.advanceAbilityPhase(s,'round_end');
  interpreter.advanceAbilityPhase(s,'round_start',s.round.roundNumber+1);
  s.eventPlacements=[];s.currentSituationModifiers=[];s.battleResults=[];s.round.activePhase='battle';
  const r=s.abilityRuntime!;r.responseWindows=[];r.hostRequests=[];r.pendingPostBattleEvents=[];delete r.pendingDecision;
  const foe=s.players.find(p=>p.id!==id)!;
  for(const p of s.players){p.vp=0;p.locationId=p.id===id||p.id===foe.id?'shinto':'magic_workshop';}
  const site=s.map.locations.find(x=>x.id==='shinto')!;
  s.map={...s.map,locations:s.map.locations.map(x=>x.id==='shinto'?
    {...site,rewardHooks:[],vpRewardRules:{...site.vpRewardRules,competition:0}} as typeof site:x)};
  s.eventPlacements=[{locationId:'shinto',eventCardId:'event.waxing_moon_ritual.banquet',victoryPoints:eventVp,visibility:{scope:'public'}}];
  const skill=s.cards.find(c=>c.definitionId==='servant.nero.skill.sc-nero-1')!;
  expect(skill).toBeDefined();
  skill.controllerPlayerId=id;skill.zone='attack_area';skill.visibility={scope:'public'};
  r.cardState[skill.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  (session as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
  const battle=session.battleHistory.find(b=>b.battlefieldId==='shinto')!;
  expect(battle).toMatchObject({winnerPlayerIds:[id],vpReward:eventVp});
  const restored=rt.restoreMatchSession(session.serializeSession(),auth);
  expect([owner().vp,restored.state.players.find(p=>p.id===id)?.vp]).toEqual([expectedVp,expectedVp]);
  const st=restored.state, savedRuntime=st.abilityRuntime!;
  const proof=Object.values(savedRuntime.trustedBattleResultSnapshots!).find(result=>result.battlefieldId==='shinto'&&result.winners.includes(id))!;
  const flags=savedRuntime.structuredPlayerFlagsByPlayer![id]!;
  expect(flags['akiha.red-battle-vp:'+proof.resultId]).toBe((eventVp+1)%2);
  const sameOutcome={...proof,type:'after_controller_wins_battle' as const,id:proof.resultId+':win:'+id,playerId:id};
  interpreter.processAbilityEvent(st,sameOutcome);
  interpreter.processAbilityEvent(st,{...sameOutcome,id:'fabricated-result:win:'+id,resultId:'fabricated-result',battleId:'fabricated-battle'});
  expect(st.players.find(p=>p.id===id)?.vp).toBe(expectedVp);
  expect(st.abilityRuntime!.structuredPlayerFlagsByPlayer![id]!['akiha.red-battle-vp:'+proof.resultId]).toBe((eventVp+1)%2);
});

it('lets only Akiha choose up to one point per eligible payer, then charges the real wallets after the signed cost resumes',async()=>{
  const {session,rt,s,id,owner,source,use,token}=await fixture(false,false,true);
  const [first,second,poor,elsewhere]=s.players.filter(p=>p.id!==id).map(p=>p.id);
  const get=(k:string,state=s)=>state.players.find(p=>p.id===k)!;
  for(const p of s.players){p.locationId=p.id===id||[first,second,poor].includes(p.id)?'shinto':'miyama_town';p.mana=5;}
  get(first!).mana=7;get(second!).mana=6;get(elsewhere!).mana=12;owner().mana=0;
  expect(source(MASTER+'.skill.s1').visibility.scope).not.toBe('public');
  const initial=use('probe.real-pay');
  expect(initial.ok,JSON.stringify(initial.rejection)).toBe(true);
  const pending=s.abilityRuntime!.pendingDecision!;
  expect(pending.controllerId).toBe(id);
  expect(pending.candidates).toEqual(expect.arrayContaining([first,second]));
  expect(pending.candidates).not.toContain(poor);
  expect(pending.candidates).not.toContain(elsewhere);
  expect(session.getPlayerView(first!).legalActions).not.toContainEqual(expect.objectContaining({decisionId:pending.id}));
  const choose=(decisionId:string,pick:string)=>({type:'choose_target' as const,decisionId,selectedIds:[pick]});
  expect(session.dispatchPlayerAction(first!,choose(pending.id,first!)).ok).toBe(false);
  expect(session.dispatchPlayerAction(id,choose(pending.id,first!)).ok).toBe(true);
  expect(get(first!).mana).toBe(7);expect(get(second!).mana).toBe(6);
  expect(source(MASTER+'.skill.s1').visibility.scope).not.toBe('public');
  const resumed=rt.restoreMatchSession(session.serializeSession(),auth), live=resumed.state;
  const next=live.abilityRuntime!.pendingDecision!;
  expect(next.candidates).not.toContain(first);
  expect(next.candidates).toContain(second);
  expect(resumed.dispatchPlayerAction(id,choose(next.id,second!)).ok).toBe(true);
  expect([get(id,live).mana,get(first!,live).mana,get(second!,live).mana]).toEqual([0,6,5]);
  expect(live.cards.find(c=>c.definitionId===MASTER+'.skill.s1')?.visibility.scope).toBe('public');
  expect(token(id,live)).toBeUndefined();
  expect(resumed.dispatchPlayerAction(id,choose(next.id,second!)).ok).toBe(false);
  expect(resumed.dispatchPlayerAction(id,{type:'activate_ability',cardInstanceId:source(ACTION).instanceId,abilityId:'probe.real-pay'}).ok).toBe(false);
  expect([get(first!,live).mana,get(second!,live).mana]).toEqual([6,5]);
});

it('revalidates a stale payer and cancels without touching staged receipts, then assigns one real payer to a card',async()=>{
  const {session,s,id,owner,source,token}=await fixture(false,false,true);
  const peers=s.players.filter(p=>p.id!==id).map(p=>p.id), donor=peers[0]!;
  const get=(k:string)=>s.players.find(p=>p.id===k)!;
  for (const p of s.players){p.locationId=p.id===id||p.id===donor?'shinto':'miyama_town';p.mana=6;}
  s.modeState.actionTurns={version:1,round:s.round.roundNumber,byPlayer:{[id]:{movement:'skipped',regularPlay:'pending'}}};
  owner().mana=10;
  const fromPack=(c:(typeof s.cards)[number])=>s.abilityRuntime!.pack.cards[c.definitionId];
  const left=s.cards.find(c=>c.controllerPlayerId===id&&c.zone==='skill'&&fromPack(c)?.cardType==='servant_skill'&&
    Number(fromPack(c)?.cardFace.cost)>=2&&Number(fromPack(c)?.cardFace.cost)<=5&&Number(fromPack(c)?.cardFace.basePower)>0)!;
  const right=s.cards.find(c=>c.controllerPlayerId===id&&fromPack(c)?.cardType==='basic_attack'&&fromPack(c)?.cardFace.cost===0)!;
  expect(left).toBeDefined();expect(right).toBeDefined();right.zone='hand';
  const cost=Number(fromPack(left)!.cardFace.cost);
  for (const c of [left,right]) {
    const staged=session.dispatchPlayerAction(id,{type:'stage_attack_card',cardInstanceId:c.instanceId});
    expect(staged.ok,JSON.stringify(staged.rejection)).toBe(true);
  }
  const confirm={type:'confirm_staged_attack' as const};
  expect(session.dispatchPlayerAction(id,confirm).ok).toBe(true);
  const decision=()=>s.abilityRuntime!.pendingDecision!;
  const choose=(payer:string)=>session.dispatchPlayerAction(id,{type:'choose_target',decisionId:decision().id,selectedIds:[payer]});
  get(donor).mana=5;
  expect(choose(donor).ok).toBe(false);
  expect([owner().mana,get(donor).mana]).toEqual([10,5]);
  expect(choose('akiha-cancel-payment').ok).toBe(true);
  expect([owner().mana,get(donor).mana]).toEqual([10,5]);
  expect(source(MASTER+'.skill.s1').visibility.scope).not.toBe('public');
  get(donor).mana=6;
  expect(session.dispatchPlayerAction(id,confirm).ok).toBe(true);
  const paid=choose(donor);
  expect(paid.ok,JSON.stringify(paid.rejection)).toBe(true);
  expect([owner().mana,get(donor).mana]).toEqual([11-cost,5]);
  expect(s.cards.find(c=>c.instanceId===left.instanceId)?.zone).toBe('attack_area');
  expect(token()?.stacks).toBe(cost-1);
  const ledger=s.abilityRuntime!.manaSpentThisRound!;
  expect([ledger[id],ledger[donor]]).toEqual([cost-1,1]);
});

it('uses the same private signed payer continuation for an actually opened paid response',async()=>{
  const {session,rt,s,id,owner}=await fixture(false,false,true,true);
  const payer=s.players.find(p=>p.id!==id)!.id;
  for (const p of s.players){p.locationId=p.id===id||p.id===payer?'shinto':'miyama_town';p.mana=8;}
  owner().mana=15;
  s.modeState.actionTurns={version:1,round:s.round.roundNumber,byPlayer:{[id]:{movement:'skipped',regularPlay:'pending'}}};
  const skill=s.cards.find(c=>c.definitionId==='servant.cu.skill.sc-cu-2')!;
  skill.controllerPlayerId=id;skill.zone='skill';
  const basic=s.cards.find(c=>c.controllerPlayerId===id&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost===0)!;
  basic.zone='hand';
  for (const c of [skill,basic]) {
    const staged=session.dispatchPlayerAction(id,{type:'stage_attack_card',cardInstanceId:c.instanceId});
    expect(staged.ok,JSON.stringify(staged.rejection)).toBe(true);
  }
  expect(session.dispatchPlayerAction(id,{type:'confirm_staged_attack'}).ok).toBe(true);
  const selection=s.abilityRuntime!.pendingDecision!;
  const payOwn=session.dispatchPlayerAction(id,{type:'choose_target',decisionId:selection.id,selectedIds:['akiha-pay-own-mana']});
  expect(payOwn.ok,JSON.stringify(payOwn.rejection)).toBe(true);
  const window=s.abilityRuntime!.responseWindows.find(w=>w.controllerId===id&&w.choices.some(c=>c.abilityId==='probe.akiha.paid-response'))!;
  expect(window).toBeDefined();
  const result=session.dispatchPlayerAction(id,{type:'resolve_response',windowId:window.id,cardInstanceId:skill.instanceId,abilityId:'probe.akiha.paid-response'});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  const next=s.abilityRuntime!.pendingDecision!;
  expect(next.target.id).toBe('akiha-mana-payment');
  const restored=rt.restoreMatchSession(session.serializeSession(),auth), live=restored.state, before=owner().mana;
  const settled=restored.dispatchPlayerAction(id,{type:'choose_target',decisionId:next.id,selectedIds:[payer]});
  expect(settled.ok,JSON.stringify(settled.rejection)).toBe(true);
  expect(live.players.find(p=>p.id===payer)?.mana).toBe(7);
  expect(live.players.find(p=>p.id===id)?.mana).toBe(before);
});

it('does not extend Kanpatsu to normal movement when an otherwise eligible same-field payer could cover the gap',async()=>{
  const {session,s,id,owner,source,token,command}=await fixture(false,false,true);
  const donor=s.players.find(p=>p.id!==id)!.id;
  const payer=()=>s.players.find(p=>p.id===donor)!;
  owner().locationId=payer().locationId='miyama_town';
  owner().mana=1;payer().mana=7;
  // Isolate payment from the ordinary engagement lock; use the existing native movement override.
  s.ruleOverrides={...s.ruleOverrides,ignoreEngagementForMovementPlayerIds:[id]};
  // The same co-located 7-mana opponent really is eligible for a paid skill with a 1-point shortfall.
  expect(session.getPlayerView(id).legalActions).toContainEqual(expect.objectContaining(command('probe.real-pay')));
  const move={type:'normal_move' as const,locationId:'shinto'};
  expect(session.getPlayerView(id).legalActions).not.toContainEqual(expect.objectContaining(move));
  expect(session.dispatchPlayerAction(id,move).ok).toBe(false);
  expect([owner().locationId,owner().mana,payer().mana]).toEqual(['miyama_town',1,7]);
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(source(MASTER+'.skill.s1').visibility.scope).not.toBe('public');
  expect(token()).toBeUndefined();
  owner().mana=2;
  const moved=session.dispatchPlayerAction(id,move);
  expect(moved.ok,JSON.stringify(moved.rejection)).toBe(true);
  expect([owner().locationId,owner().mana,payer().mana]).toEqual(['shinto',0,7]);
  expect(s.abilityRuntime!.events.filter(e=>e.type==='akiha_mana_contributed')).toHaveLength(0);
  expect(token()?.stacks).toBe(2);
});

async function unlockAkihaAscension() {
  const x=await fixture(false,false,true,false,true);
  const {session,s,id,owner}=x;
  const poet=s.cards.find(c=>c.ownerPlayerId===id&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  expect(poet).toBeDefined();
  const unlocked=session.dispatchPlayerAction(id,{type:'activate_ability',cardInstanceId:poet.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  expect(unlocked.ok,JSON.stringify(unlocked.rejection)).toBe(true);
  const asc=s.cards.find(c=>c.definitionId===MASTER+'.skill.ascension')!;
  expect(asc).toMatchObject({zone:'skill',ownerPlayerId:id,generatedBy:poet.instanceId});
  expect(owner().servantCardId).toBe('servant.shakespeare');
  return {...x,asc};
}

it('binds Plunder to only a payer of the actual unlocked ascension, not the other attack in the same batch',async()=>{
  const {session,rt,s,id,owner,interpreter,asc}=await unlockAkihaAscension();
  const [first,second]=s.players.filter(p=>p.id!==id).map(p=>p.id);
  const get=(k:string,state=s)=>state.players.find(p=>p.id===k)!;
  for(const p of s.players){p.locationId=p.id===id||p.id===first||p.id===second?'shinto':'miyama_town';p.mana=8;}
  owner().mana=5;
  s.modeState.actionTurns={version:1,round:s.round.roundNumber,byPlayer:{[id]:{movement:'skipped',regularPlay:'pending'}}};
  const other=s.cards.find(c=>c.controllerPlayerId===id&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  other.definitionId='card.carda4';other.zone='hand';
  expect(interpreter.cardManaCost(s,other.instanceId)).toBe(1);
  expect(interpreter.cardManaCost(s,asc.instanceId)).toBe(3);
  expect(interpreter.calculateCardPower(s,asc.instanceId).value).toBe(6);
  for(const c of [other,asc]) {
    const stage=session.dispatchPlayerAction(id,{type:'stage_attack_card',cardInstanceId:c.instanceId});
    expect(stage.ok,JSON.stringify(stage.rejection)).toBe(true);
  }
  expect(session.dispatchPlayerAction(id,{type:'confirm_staged_attack'}).ok).toBe(true);
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d.target.cardInstanceId).toContain(other.instanceId);
  const reply=(decisionId:string,pick:string)=>({type:'choose_target' as const,decisionId,selectedIds:[pick]});
  expect(session.dispatchPlayerAction(id,reply(d.id,first!)).ok).toBe(true);
  const d2=s.abilityRuntime!.pendingDecision!;
  expect(d2.target.cardInstanceId).toContain(asc.instanceId);
  expect(d2.candidates).not.toContain(first);
  expect([get(first!).mana,get(second!).mana]).toEqual([8,8]);
  const saved=session.serializeSession();
  const forged=structuredClone(saved);
  forged.state.abilityRuntime!.pendingDecision!.target.cardInstanceId='akiha-mana:play:'+other.instanceId+':0';
  expect(()=>rt.restoreMatchSession(forged,auth)).toThrow();
  const stopped=rt.restoreMatchSession(saved,auth), stoppedState=stopped.state;
  expect(stopped.dispatchPlayerAction(id,reply(d2.id,'akiha-cancel-payment')).ok).toBe(true);
  expect([get(first!,stoppedState).mana,get(second!,stoppedState).mana]).toEqual([8,8]);
  expect(stoppedState.abilityRuntime!.roundTotalPowerAdjustments.byPlayer[second!]).toBeUndefined();
  const repriced=rt.restoreMatchSession(saved,auth), changed=repriced.state;
  changed.abilityRuntime!.pack.cards[asc.definitionId]!.cardFace.cost=4;
  expect(repriced.dispatchPlayerAction(id,reply(d2.id,second!)).ok).toBe(false);
  expect([get(first!,changed).mana,get(second!,changed).mana]).toEqual([8,8]);
  expect(changed.abilityRuntime!.roundTotalPowerAdjustments.byPlayer[second!]).toBeUndefined();
  const resumed=rt.restoreMatchSession(saved,auth), live=resumed.state;
  const ask=resumed.dispatchPlayerAction(id,reply(d2.id,second!));expect(ask.ok,JSON.stringify(ask.rejection)).toBe(true);
  const d3=live.abilityRuntime!.pendingDecision;
  if(d3) expect(resumed.dispatchPlayerAction(id,reply(d3.id,'akiha-pay-own-mana')).ok).toBe(true);
  expect([get(first!,live).mana,get(second!,live).mana]).toEqual([7,7]);
  const totals=()=>live.abilityRuntime!.roundTotalPowerAdjustments.byPlayer;
  expect(totals()[first!]).toBeUndefined();expect(totals()[second!]).toBe(-3);
  expect(resumed.dispatchPlayerAction(id,reply(d2.id,second!)).ok).toBe(false);
  expect(rt.restoreMatchSession(resumed.serializeSession(),auth).state.abilityRuntime!.roundTotalPowerAdjustments.byPlayer[second!]).toBe(-3);
});

it('uses native red printed cost 6 and base power 10, before the usual +1 active skill threshold',async()=>{
  const {session,s,id,owner,interpreter,asc,set,use}=await unlockAkihaAscension();
  set(14);expect(use('probe.real-pay').ok).toBe(true);
  interpreter.advanceAbilityPhase(s,'round_end');interpreter.advanceAbilityPhase(s,'round_start',s.round.roundNumber+1);
  s.round.activePhase='action';s.round.prioritySeat=owner().seat;owner().mana=10;
  s.modeState.actionTurns={version:1,round:s.round.roundNumber,byPlayer:{[id]:{movement:'skipped',regularPlay:'pending'}}};
  const basic=s.cards.find(c=>c.controllerPlayerId===id&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost===0)!;basic.zone='hand';
  expect(interpreter.cardManaCost(s,asc.instanceId)).toBe(6);
  expect(interpreter.calculateCardPower(s,asc.instanceId).value).toBe(10);
  for(const c of [basic,asc]) {
    const stage=session.dispatchPlayerAction(id,{type:'stage_attack_card',cardInstanceId:c.instanceId});
    expect(stage.ok,JSON.stringify(stage.rejection)).toBe(true);
  }
  const paid=session.dispatchPlayerAction(id,{type:'confirm_staged_attack'});expect(paid.ok,JSON.stringify(paid.rejection)).toBe(true);
  expect(owner().mana).toBe(4);
  expect(interpreter.calculateCardPower(s,asc.instanceId).value).toBe(11);
});

it('halves the independent Shakespeare Workshop deployment gain without creating or consuming a battle remainder',async()=>{
  const {session,rt,s,id,owner,interpreter,set,use}=await unlockAkihaAscension();
  set(14);expect(use('probe.real-pay').ok).toBe(true);
  interpreter.advanceAbilityPhase(s,'round_end');
  interpreter.advanceAbilityPhase(s,'round_start',s.round.roundNumber+1);
  s.round.activePhase='advance';s.round.prioritySeat=owner().seat;
  for(const p of s.players) delete p.locationId;
  owner().vp=2;owner().mana=0;
  const source=s.cards.find(c=>c.ownerPlayerId===id&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-1')!;
  source.zone='attack_area';source.visibility={scope:'public'};
  const r=s.abilityRuntime!;
  r.cardState[source.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber-1};
  r.responseWindows=[];r.hostRequests=[];delete r.pendingDecision;
  const deployed=session.dispatchPlayerAction(id,{type:'deploy_player',locationId:'magic_workshop'});
  expect(deployed.ok,JSON.stringify(deployed.rejection)).toBe(true);
  expect(owner().vp).toBe(3);
  expect(Object.keys(s.abilityRuntime!.structuredPlayerFlagsByPlayer![id]!).filter(k=>k.startsWith('akiha.red-battle-vp:'))).toEqual([]);
  const resumed=rt.restoreMatchSession(session.serializeSession(),auth);
  expect(resumed.state.players.find(p=>p.id===id)?.vp).toBe(3);
});

it('settles Carmilla real one-way theft: victim loses 3, Red Vermilion receives 1 after signed restore',async()=>{
  const {session,rt,interpreter,s,id,owner,set,use}=await fixture(false,false,false,false,false,true);
  set(14);expect(use('probe.real-pay').ok).toBe(true);
  interpreter.advanceAbilityPhase(s,'round_end');interpreter.advanceAbilityPhase(s,'round_start',s.round.roundNumber+1);
  s.round.activePhase='battle';s.battleResults=[];s.eventPlacements=[];s.currentSituationModifiers=[];
  const r=s.abilityRuntime!;r.hostRequests=[];r.responseWindows=[];r.pendingPostBattleEvents=[];delete r.pendingDecision;
  const victim=s.players.find(p=>p.id!==id)!.id;
  for(const p of s.players){p.vp=p.id===victim?5:0;p.locationId=p.id===id||p.id===victim?'shinto':'magic_workshop';}
  const site=s.map.locations.find(x=>x.id==='shinto')!;
  s.map={...s.map,locations:s.map.locations.map(x=>x.id===site.id?
    {...site,rewardHooks:[],vpRewardRules:{...site.vpRewardRules,battle:0,competition:0}} as typeof site:x)};
  const source=s.cards.find(c=>c.definitionId==='servant.carmilla.skill.sc-carmilla-3'&&c.ownerPlayerId===id)!;
  expect(source).toBeDefined();source.zone='attack_area';source.visibility={scope:'public'};
  r.cardState[source.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  const name='servant.carmilla.skill.sc-carmilla-3.steal-weaker-loser';
  const declare=session.getPlayerView(id).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===name);
  if(declare)expect(session.dispatchPlayerAction(id,declare).ok).toBe(true);
  (session as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
  const choice=s.abilityRuntime!.pendingDecision!;
  expect(choice?.candidates).toContain(victim);
  const recovered=rt.restoreMatchSession(session.serializeSession(),auth);
  const live=recovered.state;
  const vp=(actor:string)=>live.players.find(p=>p.id===actor)!.vp;
  const ownBefore=vp(id),victimBefore=vp(victim);
  const pick={type:'choose_target' as const,decisionId:choice.id,selectedIds:[victim]};
  const settled=recovered.dispatchPlayerAction(id,pick);expect(settled.ok,JSON.stringify(settled.rejection)).toBe(true);
  expect(vp(victim)).toBe(victimBefore-3);
  expect(vp(id)).toBe(ownBefore+1);
  const restored=rt.restoreMatchSession(recovered.serializeSession(),auth);
  expect(restored.dispatchPlayerAction(id,pick).ok).toBe(false);
  expect(restored.state.players.find(p=>p.id===id)?.vp).toBe(ownBefore+1);
});

it('counts a signed Spartacus selection as the same battle reward, not an independent full point',async()=>{
  const {session,rt,interpreter,s,id,owner,set,use}=await fixture(false,false,false,false,false,false,true);
  set(14);expect(use('probe.real-pay').ok).toBe(true);
  interpreter.advanceAbilityPhase(s,'round_end');interpreter.advanceAbilityPhase(s,'round_start',s.round.roundNumber+1);
  s.round.activePhase='battle';s.battleResults=[];s.currentSituationModifiers=[];
  const r=s.abilityRuntime!;r.hostRequests=[];r.responseWindows=[];r.pendingPostBattleEvents=[];delete r.pendingDecision;
  const foe=s.players.find(p=>p.id!==id)!.id;
  const foe2=s.players.find(p=>p.id!==id&&p.id!==foe)!.id;
  for(const p of s.players){p.vp=0;p.locationId=[id,foe,foe2].includes(p.id)?'shinto':'magic_workshop';}
  const site=s.map.locations.find(x=>x.id==='shinto')!;
  s.map={...s.map,locations:s.map.locations.map(x=>x.id===site.id?
    {...site,rewardHooks:[],vpRewardRules:{...site.vpRewardRules,battle:0,competition:0}} as typeof site:x)};
  s.eventPlacements=[{locationId:'shinto',eventCardId:'event.waxing_moon_ritual.banquet',victoryPoints:2,visibility:{scope:'public'}}];
  const skill=s.cards.find(c=>c.ownerPlayerId===id&&c.definitionId==='servant.spartacus.skill.sc-spartacus-2')!;
  expect(skill).toBeDefined();skill.zone='attack_area';skill.visibility={scope:'public'};
  r.cardState[skill.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  s.round.prioritySeat=owner().seat;
  r.roundTotalPowerAdjustments.byPlayer[id]=11;r.roundTotalPowerAdjustments.byPlayer[foe]=5;r.roundTotalPowerAdjustments.byPlayer[foe2]=5;
  const declare=session.getPlayerView(id).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId==='wounded-beast-roar-reward');
  if(declare)expect(session.dispatchPlayerAction(id,declare).ok).toBe(true);
  (session as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
  const choice=s.abilityRuntime!.pendingDecision!;
  expect(choice?.interaction?.kind).toBe('combat_opponent_power_vp_reward_v1');
  expect(choice.candidates).toContain(foe);
  const saved=session.serializeSession();
  const forged=structuredClone(saved);
  if(forged.state.abilityRuntime?.pendingDecision?.interaction?.kind==='combat_opponent_power_vp_reward_v1')
    forged.state.abilityRuntime.pendingDecision.interaction.resultId='unrelated-battle-result';
  expect(()=>rt.restoreMatchSession(forged,auth)).toThrow();
  const recovered=rt.restoreMatchSession(saved,auth);
  const act={type:'choose_target' as const,decisionId:choice.id,selectedIds:[foe]};
  const selected=recovered.dispatchPlayerAction(id,act);expect(selected.ok,JSON.stringify(selected.rejection)).toBe(true);
  expect(recovered.state.players.find(p=>p.id===id)?.vp).toBe(1);
  const restored=rt.restoreMatchSession(recovered.serializeSession(),auth);
  expect(restored.dispatchPlayerAction(id,act).ok).toBe(false);
  expect(restored.state.players.find(p=>p.id===id)?.vp).toBe(1);
});

it('formal Akiha first public disclosure of an already face-up skill is not a turn-face-up fact',async()=>{
  const rt=await import('../../src/match-session');
  const rules=await import('../../src/ability/interpreter');
  const session=rt.createMatchSession({...auth,seed:72,startingMasterIds:[MASTER,'master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  const s=session.state;
  for(let i=0;i<24;i++){
    const r=s.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
    if(!d&&!w)break;
    const action=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(action.ok,JSON.stringify(action.rejection)).toBe(true);
  }
  const actor=s.players.find(p=>p.masterCardId===MASTER)!,id=actor.id;
  s.round.activePhase='action';s.round.prioritySeat=actor.seat;
  actor.locationId='miyama_town';actor.mana=8;
  s.currentSituationModifiers=[];s.eventPlacements=[];
  s.modeState={...s.modeState,currentSituationIsClimax:false,closedLocations:[],actionTurns:{version:1,round:s.round.roundNumber,
    byPlayer:{[id]:{movement:'pending',regularPlay:'pending'}}},terrainStateVersion:1,terrainAssignments:{miyama_town:[id,null]}};
  const source=s.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===HIDDEN)!;
  expect(source.visibility.scope).toBe('owner_only');
  expect(rules.skillCurrentlyFaceUp(s,source)).toBe(true);
  const key='skill-last-turned-face-up:'+id, before=s.abilityRuntime!.usedAbilities[key];
  expect(before).not.toBe(s.round.roundNumber);
  rules.notifyAkihaBloodlustManaPaid(s,id,1);
  expect(s.cards.find(c=>c.instanceId===source.instanceId)!.visibility.scope).toBe('public');
  expect(s.abilityRuntime!.usedAbilities[key]).toBe(before);
  expect(s.abilityRuntime!.cardExposureLedger?.some(e=>e.scope==='public'&&e.instanceId===source.instanceId)).toBe(true);
});