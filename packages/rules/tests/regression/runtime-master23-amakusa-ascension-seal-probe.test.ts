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
afterEach(()=>{vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();});

it.each([false,true])('uses a real seven-seat Shakespeare unlock; existing seal adjustment applies only on the actual unlock event (%s)',async(corrected)=>{
  const seal={"id":"amakusa.ascension.seals","kind":"forced_trigger","printedClause":"解锁此牌后所有对手立即失去2枚令咒。","activation":{"trigger":"on_card_enters_skill_zone"},"conditions":[],"targets":[{"id":"opponents","type":"player","selector":"all_opponents","selection":"all","count":{"min":0,"max":100}}],"cost":[],"creates":[],"ruleModifiers":[],"lifecycle":{},"responseWindow":{"order":"turn_order","passBehavior":"decline_this_window"},"limit":{"type":"per_game","uses":1,"scope":"this_card"},"visibility":{},"effects":[{"type":"adjust_command_seals","targetRef":"opponents","amount":-2}],"execution":{"mode":"automatic","allowedOperations":[]}};
  const a=JSON.parse(readFileSync('data/authoring/masters/master.amakusa.playtest.json','utf8'));
  const student=a.cards.find((c:{id:string})=>c.id===ASC);
  if(!corrected)student.abilities=[seal,student.abilities[1]];
  expect(loadAuthoringJson(a).report).toEqual([]);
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


  s.round.activePhase='action';s.round.prioritySeat=p.seat;
  p.locationId='miyama_town';p.mana=18;s.eventPlacements=[];s.currentSituationModifiers=[];
  s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{[p.id]:{movement:'skipped',regularPlay:'pending'}}}};
  const activation={type:'activate_ability' as const,cardInstanceId:s2.instanceId,abilityId:ABILITY};
  expect(s.cards.some(x=>x.definitionId===ASC)).toBe(false);
  const before=new Map(s.players.map((player,i)=>{
    const seals=player.id===p.id?3:i%4;
    Object.assign(player,{commandSpells:seals});
    return [player.id,seals];
  }));
  const unlock=session!.dispatchPlayerAction(p.id,activation);expect(unlock.ok,JSON.stringify(unlock.rejection)).toBe(true);
  const created=s.cards.find(x=>x.definitionId===ASC)!;
  expect(created).toMatchObject({generatedBy:s2.instanceId,zone:'skill',ownerPlayerId:p.id});
  const events=s.abilityRuntime!.events;
  expect(events.findIndex(e=>e.type==='source_card_revealed'&&e.sourceCardId===s2.instanceId)).toBeLessThan(events.findIndex(e=>e.type==='card_created'&&e.cardInstanceId===created.instanceId));
  expect(s.abilityRuntime!.processedEvents.some(e=>e.includes('master-ascension-unlocked'))).toBe(true);

  for(const target of s.players){
    const expected=!corrected||target.id===p.id?before.get(target.id)!:Math.max(0,before.get(target.id)!-2);
    expect((target as {commandSpells?:number}).commandSpells).toBe(expected);
  }
  expect(s.cards.find(c=>c.instanceId===created.instanceId)?.visibility.scope).toBe('public');
  const sealReceipt=s.abilityRuntime!.events.filter(e=>e.type==='effect_resolved'&&e.sourceCardId===created.instanceId&&e.abilityId===seal.id&&e.playerId===p.id);
    expect(sealReceipt).toHaveLength(corrected?2:0); // Native reveal clause + actual forced seal adjustment.
  expect(s.abilityRuntime!.abilityUsage[created.instanceId+':'+seal.id]??0).toBe(corrected?1:0);
  const after=s.players.map(p=>(p as {commandSpells?:number}).commandSpells);
  expect(session!.dispatchPlayerAction(p.id,activation).ok).toBe(false);
  expect(s.players.map(p=>(p as {commandSpells?:number}).commandSpells)).toEqual(after);
  expect(rt.restoreMatchSession(session!.serializeSession()).state.players.map(p=>(p as {commandSpells?:number}).commandSpells)).toEqual(after);
  if(corrected){
    const s3=s.cards.find(x=>x.ownerPlayerId===p.id&&x.definitionId===PLAY)!;
    const basics=s.cards.filter(x=>x.ownerPlayerId===p.id&&pack.cards[x.definitionId]?.cardType==='basic_attack').slice(0,2);
    for(const x of basics)x.zone='hand';
    const base=calculateCardPower(s,basics[0]!.instanceId).value;
    for(const x of [...basics,s3]){
      const result=session!.dispatchPlayerAction(p.id,{type:'stage_attack_card',cardInstanceId:x.instanceId});
      expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
    }
    const played=session!.dispatchPlayerAction(p.id,{type:'confirm_staged_attack'});
    expect(played.ok,JSON.stringify(played.rejection)).toBe(true);
    expect(calculateCardPower(s,basics[0]!.instanceId).value).toBe(base+4);
    expect(s.players.map(p=>(p as {commandSpells?:number}).commandSpells)).toEqual(after);
  }
});