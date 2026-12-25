import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../content/src/playtest-pack-loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { loadAuthoringJson } from '../../src/ability/loader';
import { calculateCardPower } from '../../src/ability/interpreter';

const MASTER = 'master.amakusa';
const ASC = MASTER + '.skill.ascension';
const SHAKESPEARE = 'servant.shakespeare';
const PLAY = SHAKESPEARE + '.skill.sc-shakespeare-3';
const UNLOCK = SHAKESPEARE + '.skill.sc-shakespeare-2';
const ABILITY = 'sc-shakespeare-2.role-reversal';
const load = () => compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', {workspaceRoot:process.cwd()})).library;
function exactPowerCard() {
  return {id:ASC,name:'过去的裁定者',cardType:'master_skill',owner:{type:'master',id:MASTER},ascensionSkill:true,initialPlacement:'outside_game',printedText:'【开演之时已至，此处应有雷鸣般的喝彩】激活时，你的基础牌获得威力+4。',cardFace:{typeLabel:'被动',attributes:[]},playTiming:{mode:'ability_only'},playRequirements:[],abilities:[{id:'amakusa.ascension.applause',kind:'forced_trigger',printedClause:'【开演之时已至，此处应有雷鸣般的喝彩】激活时，你的基础牌获得威力+4。',activation:{trigger:'on_card_played',sourceDefinitionId:PLAY},conditions:[],targets:[],effects:[{type:'source_definition_basic_attack_power_bonus',amount:4,duration:'while_source_active'}],cost:[],creates:[],ruleModifiers:[],lifecycle:{},responseWindow:{order:'turn_order',passBehavior:'decline_this_window'},limit:{},visibility:{},execution:{mode:'automatic',allowedOperations:[]}}]};
}
function archive(card:ReturnType<typeof exactPowerCard>) {
  const a=JSON.parse(readFileSync('data/authoring/masters/master.amakusa.playtest.json','utf8'));
  return {...a,publicInformation:{type:"master_package",initialMana:8},cards:[...a.cards.filter((entry:{id:string})=>entry.id!==ASC),card]};
}
afterEach(()=>{vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();});

it('accepts only the authorized fixed source-definition bonus',()=>{
  const candidate=exactPowerCard();
  const report=loadAuthoringJson(archive(candidate)).report.filter(i=>i.abilityId==='amakusa.ascension.applause');
  expect(report).toEqual([]);
  expect(report.every(i=>i.path!=='activation.trigger')).toBe(true);
  expect(candidate.abilities[0]?.activation.sourceDefinitionId).toBe(PLAY);
  candidate.abilities[0]!.effects[0]!.amount=8;
  expect(loadAuthoringJson(archive(candidate)).report.some(i=>i.abilityId==='amakusa.ascension.applause' && i.path==='effects[0]')).toBe(true);
});

it('reuses real unlock, then actual public Shakespeare S3 play; applies exactly +4 while the legal source remains active',async()=>{
  const {abilities:_intentionallyUnsupported,...physicalAscension}=exactPowerCard();
  const a=archive({...physicalAscension,abilities:exactPowerCard().abilities});
  const l=load(); const old=l.rules.archives.find(x=>x.id===SHAKESPEARE);
  expect(old).toBeDefined();
  l.rules.archives=l.rules.archives.filter(x=>x.id!==MASTER);
  l.rules.archives.push(a);
  const pack=compileExecutableCardPack(l);
  vi.resetModules();vi.doMock('../../../../data/generated/fd-playtest-v1.content-library.json',()=>({default:{...l,rules:pack}}));
  const rt=await import('../../src/match-session');
  const chars=Object.values(pack.characters);
  const mids=[MASTER,...chars.filter(x=>x.kind==='master'&&x.id!==MASTER).slice(0,6).map(x=>x.id)];
  const sids=[SHAKESPEARE,...chars.filter(x=>x.kind==='servant'&&x.id!==SHAKESPEARE&&pack.decks[x.id]?.length===12).slice(0,6).map(x=>x.id)];
  let session;
  for(let offset=0;offset<7;offset++){
    const next=rt.createMatchSession({seed:72,startingMasterIds:mids,startingServantIds:[...sids.slice(offset),...sids.slice(0,offset)],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
    if(next.state.players.some(p=>p.masterCardId===MASTER&&p.servantCardId===SHAKESPEARE)){session=next;break;}
  }
  expect(session).toBeDefined();
  for(let i=0;i<24;i++){
    const s=session!.state,d=s.abilityRuntime!.pendingDecision,w=s.abilityRuntime!.responseWindows[0];
    if(!d&&!w)break;
    const r=d?session!.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):session!.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  }
  const s=session!.state,p=s.players.find(x=>x.masterCardId===MASTER)!;
  const s2=s.cards.find(x=>x.ownerPlayerId===p.id&&x.definitionId===UNLOCK)!;
  const s3=s.cards.find(x=>x.ownerPlayerId===p.id&&x.definitionId===PLAY)!;
  const basic=s.cards.find(x=>x.ownerPlayerId===p.id&&pack.cards[x.definitionId]?.cardType==='basic_attack')!;
  s.round.activePhase='action';s.round.prioritySeat=p.seat;
  p.locationId='miyama_town';p.mana=18;s.eventPlacements=[];s.currentSituationModifiers=[];
  s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{[p.id]:{movement:'skipped',regularPlay:'pending'}}}};
  const activation={type:'activate_ability' as const,cardInstanceId:s2.instanceId,abilityId:ABILITY};
  expect(s.cards.some(x=>x.definitionId===ASC)).toBe(false);
  const unlock=session!.dispatchPlayerAction(p.id,activation);expect(unlock.ok,JSON.stringify(unlock.rejection)).toBe(true);
  const created=s.cards.find(x=>x.definitionId===ASC)!;
  expect(created).toMatchObject({generatedBy:s2.instanceId,zone:'skill',ownerPlayerId:p.id});
  const events=s.abilityRuntime!.events;
  expect(events.findIndex(e=>e.type==='source_card_revealed'&&e.sourceCardId===s2.instanceId)).toBeLessThan(events.findIndex(e=>e.type==='card_created'&&e.cardInstanceId===created.instanceId));
  expect(s.abilityRuntime!.processedEvents.some(e=>e.includes('master-ascension-unlocked'))).toBe(true);
  expect(s3.visibility.scope).not.toBe('public');
  expect(created.visibility.scope).toBe('public');
  for(const viewer of [s.players.find(q=>q.id!==p.id)!.id,'spectator:ascension'])expect(session!.getClientProjection(viewer).view.cards.some(c=>c.instanceId===created.instanceId)).toBe(true);
  const before=calculateCardPower(s,basic.instanceId).value;
  expect(calculateCardPower(s,basic.instanceId).lines.some(l=>l.label==='amakusa.ascension.applause')).toBe(false);
  const cheap=s.cards.filter(x=>x.ownerPlayerId===p.id&&pack.cards[x.definitionId]?.cardType==='basic_attack').slice(0,2);
  expect(cheap).toHaveLength(2);for(const x of cheap)x.zone='hand';
  const second=session!.dispatchPlayerAction(p.id,{type:'stage_attack_card',cardInstanceId:cheap[1]!.instanceId});expect(second.ok,JSON.stringify(second.rejection)).toBe(true);
  const stagedBasic=session!.dispatchPlayerAction(p.id,{type:'stage_attack_card',cardInstanceId:basic.instanceId});expect(stagedBasic.ok,JSON.stringify(stagedBasic.rejection)).toBe(true);
  const staged=session!.dispatchPlayerAction(p.id,{type:'stage_attack_card',cardInstanceId:s3.instanceId});expect(staged.ok,JSON.stringify(staged.rejection)).toBe(true);
  const play=session!.dispatchPlayerAction(p.id,{type:'confirm_staged_attack'});expect(play.ok,JSON.stringify(play.rejection)).toBe(true);
  expect(s.cards.find(x=>x.instanceId===s3.instanceId)?.zone).toBe('attack_area');
  expect(s.abilityRuntime!.cardState[s3.instanceId]).toMatchObject({active:true,faceDown:false,paidManaOnPlay:6});
  const applause = 'amakusa.ascension.applause';
  expect(s.cards.find(c=>c.instanceId===created.instanceId)?.visibility.scope).toBe('public');
  // Visibility was granted already. The actual face-up Shakespeare S3 play,
  // not a redundant reveal receipt, is the authoritative bonus condition.
  expect(s.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({
    instanceId:s3.instanceId,definitionId:s3.definitionId,playerId:p.id,round:s.round.roundNumber,faceDown:false
  }));
  expect(calculateCardPower(s,basic.instanceId).lines.some(l=>l.label===applause)).toBe(true);
  expect(calculateCardPower(s,basic.instanceId).value).toBe(before+4);
  expect(calculateCardPower(s,s3.instanceId).lines.some(l=>l.label===applause)).toBe(false);
  const opponentBasic=s.cards.find(x=>x.ownerPlayerId!==p.id&&pack.cards[x.definitionId]?.cardType==='basic_attack')!;
  expect(calculateCardPower(s,opponentBasic.instanceId).lines.some(l=>l.label===applause)).toBe(false);

  // Source-lifetime variants on a fork of the real settled match; no invented command.
  type Scenario = typeof s;
  const fork = (mutation:(copy:Scenario)=>void) => {
    const copy=structuredClone(s);
    mutation(copy);
    return calculateCardPower(copy,basic.instanceId);
  };
  expect(fork(copy=>{copy.abilityRuntime!.cardState[s3.instanceId]!.active=false;}).value).toBe(before);
  expect(fork(copy=>{copy.abilityRuntime!.cardState[s3.instanceId]!.faceDown=true;}).value).toBe(before);
  expect(fork(copy=>{copy.cards.find(c=>c.instanceId===s3.instanceId)!.zone='discard';}).value).toBe(before);
  expect(fork(copy=>{copy.abilityRuntime!.attackPlayFacts=[];}).value).toBe(before);
  expect(fork(copy=>{copy.cards.find(c=>c.instanceId===created.instanceId)!.visibility={scope:'owner_only',ownerPlayerId:p.id};}).value).toBe(before);
  expect(fork(copy=>{
    const fact=copy.abilityRuntime!.attackPlayFacts!.find(f=>f.instanceId===s3.instanceId)!;
    const otherId=s3.instanceId+'-second-public-source';
    copy.cards.push({...copy.cards.find(c=>c.instanceId===s3.instanceId)!, instanceId:otherId});
    copy.abilityRuntime!.cardState[otherId]={...copy.abilityRuntime!.cardState[s3.instanceId]!};
    copy.abilityRuntime!.attackPlayFacts!.push({...fact,instanceId:otherId});
  }).value).toBe(before+4);
  const saved=session!.serializeSession();
  const restored=rt.restoreMatchSession(saved);
  expect(restored.dispatchPlayerAction(p.id,activation).ok).toBe(false);
  expect(restored.state.cards.filter(x=>x.definitionId===ASC)).toHaveLength(1);
  expect(calculateCardPower(restored.state,basic.instanceId).value).toBe(before+4);
});
