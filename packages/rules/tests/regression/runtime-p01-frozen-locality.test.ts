import { expect, it } from 'vitest';
import { MatchSession } from '../../src/match-session';
import { advanceAbilityPhase, cardManaCost, cardTextSuppressionSource, dispatchAbilityCommand } from '../../src/ability/interpreter';
import { deriveBattleParticipantsFromState } from '../../src/core/combat-resolver';
import { immuneToEffectDefeat } from '../../src/ability/effect-defeat';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import { stageBattleTerminalEvent, flushBattleTerminalEvent } from '../../src/ability/battle-terminal';
import { groupLocation, type MoonMerge } from '../../src/ability/moon-merge';
import type { LocationId } from '../../src/schema/location';

const shuten='servant.shuten', euryale='servant.euryale', anastasia='servant.anastasia';
const shinto='shinto', miyama='miyama_town';
function setup(servant:string, aliceServant='servant.ozymandias') {
  const m=new MatchSession({seed:17,preserveRosterOrder:true,
    startingMasterIds:['master.alice','master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:[aliceServant,servant,'servant.drake','servant.gil','servant.izou','servant.kagetora','servant.arthur'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  for(let i=0;i<24;i++) {
    const r=m.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
    if(!d&&!w)break;
    const result=d ? m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)})
      : m.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  const s=m.state,r=s.abilityRuntime!, alice=s.players[0]!, source=s.players[1]!;
  expect([alice.masterCardId,source.servantCardId]).toEqual(['master.alice',servant]);
  s.round={...s.round,roundNumber:2,activePhase:'advance',prioritySeat:alice.seat};
  s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const p of s.players){ p.locationId=p.id===alice.id?miyama:p.id===source.id?shinto:'magic_workshop';p.mana=10;p.vp=0; }
  const find=(owner:string,definition:string)=> s.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===definition)!;
  const deployment=find(alice.id,'master.alice.skill.s1');
  const activate=(actor:string,instance:string,abilityId:string)=>{
    const result=m.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:instance,abilityId});
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  const choose=(actor:string,value:string)=>{
    const d=s.abilityRuntime!.pendingDecision!;
    expect(d.candidates).toContain(value);
    const result=m.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[value]});
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  activate(alice.id,deployment.instanceId,'alice.s1.deploy');choose(alice.id,shinto);
  const live=(owner:string,def:string,field?:LocationId)=>{
    const c=find(owner,def);expect(c).toBeDefined();
    c.zone='attack_area';c.visibility={scope:'public'};
    s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:2,...(field?{boardLocationId:field}:{})};
    return c;
  };
  const piece=(owner:string,def:string,zone:'attack_area'|'hand'|'skill',field?:LocationId)=>{
    const existing=find(owner,def);
    const c=existing??{instanceId:`fixture:${owner}:${def}`,definitionId:def,ownerPlayerId:owner,controllerPlayerId:owner,zone,visibility:{scope:'public'} as const};
    expect(r.pack.cards[def]).toBeDefined();
    if(!existing)s.cards.push(c);
    c.zone=zone;c.visibility=zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId:owner};
    s.abilityRuntime!.cardState[c.instanceId]={active:zone==='attack_area',faceDown:false,playedRound:2,...(field?{boardLocationId:field}:{})};
    return c;
  };
  return {m,s,alice,source,find,live,piece,activate,choose};
}

it('P01-01 charges a single Banquet surcharge and pays a single VP to a phantom-only Alice seat',()=>{
  const {s,alice,source,find,piece,activate,choose}=setup(shuten);
  const banquet=find(source.id,'servant.shuten.skill.sc-shuten-1');
  const attack=piece(alice.id,'card.cardb1','hand');
  expect(cardManaCost(s,attack.instanceId)).toBe(0);
  s.round.activePhase='preparation';s.round.prioritySeat=source.seat;
  activate(source.id,banquet.instanceId,'sc-shuten-1.place-banquet');choose(source.id,shinto);
  expect(s.players.find(p=>p.id===source.id)?.mana).toBe(8);
  expect(s.abilityRuntime!.cardState[banquet.instanceId]?.boardLocationId).toBe(shinto);
  expect.soft(cardManaCost(s,attack.instanceId)).toBe(2);
  const currentAlice=s.players.find(p=>p.id===alice.id)!;
  const body=currentAlice.locationId;
  currentAlice.locationId=shinto;
  expect(cardManaCost(s,attack.instanceId)).toBe(2);
  currentAlice.locationId=body;
  advanceAbilityPhase(s,'battle');
  const phase='battle-phase:2';
  const terminal=stageBattleTerminalEvent(s,{battlePhaseResolutionId:phase,battleIds:[],resultIds:[],scoringReceiptIds:[],
    battleParticipantIds:[source.id,alice.id],battleOutcomes:[]})!;
  expect(flushBattleTerminalEvent(s)?.id).toBe(terminal.id);
  expect.soft(s.players.find(p=>p.id===alice.id)?.vp).toBe(1);
  expect.soft(s.abilityRuntime!.events.filter(e=>e.playerId===alice.id&&e.abilityId==='sc-shuten-1.battle-end-vp'&&e.resource==='victory_points').map(e=>e.delta)).toEqual([1]);
});

it('P01-04 quotes Euryale only against the exact attack anchor and never from remote phantom presence alone',()=>{
  const {s,alice,source,live,piece}=setup(euryale);
  live(source.id,'servant.euryale.skill.sc-euryale-2',shinto);
  const ordinary=piece(alice.id,'basic.surveil','hand');
  const here=piece(alice.id,'basic.preparation','hand',shinto);
  const there=piece(alice.id,'card.cardb4','hand',miyama);
  expect(cardManaCost(s,ordinary.instanceId)).toBe(1);
  expect.soft(cardManaCost(s,here.instanceId)).toBe(0);
  s.players.find(p=>p.id===alice.id)!.locationId=shinto;
  expect.soft(cardManaCost(s,there.instanceId)).toBe(1);
});

it('P01-06 passive text loss stays local when an opponent has an attack at the other field',()=>{
  const {s,alice,source,live,piece}=setup(anastasia);
  live(source.id,'servant.anastasia.skill.sc-anastasia-1',shinto);
  const obscurer=live(source.id,'servant.anastasia.skill.sc-anastasia-2',shinto);
  const here=piece(alice.id,'basic.luck','attack_area',shinto);
  const there=piece(alice.id,'basic.preparation','attack_area',miyama);
  const attributes=getEffectiveCardAttributes(s,here.instanceId);
  expect(attributes).toContain('\u7279\u6b8a');
  expect.soft(cardTextSuppressionSource(s,here.instanceId)?.card.instanceId).toBe(obscurer.instanceId);
  s.players.find(p=>p.id===alice.id)!.locationId=shinto;
  expect.soft(cardTextSuppressionSource(s,there.instanceId)).toBeUndefined();
  // The same shared Luck attack protects the other field, but its text is suppressed here.
  s.players.find(p=>p.id===alice.id)!.locationId=miyama;
  delete s.abilityRuntime!.cardState[here.instanceId]!.boardLocationId;
  s.round.activePhase='battle';
  s.round.prioritySeat=alice.seat;
  expect(dispatchAbilityCommand(s, alice.id, {
    type: 'activate_ability', cardInstanceId: here.instanceId, abilityId: 'basic.luck.immune-to-defeat',
  }).ok).toBe(true);
  const fieldChoice=s.abilityRuntime!.pendingDecision!;
  expect(fieldChoice.controllerId).toBe(alice.id);
  expect(fieldChoice.candidates).toContain(miyama);
  expect(dispatchAbilityCommand(s,alice.id,{
    type:'choose_target',decisionId:fieldChoice.id,selectedIds:[miyama],
  }).ok).toBe(true);
  expect(immuneToEffectDefeat(s,alice.id,miyama)).toBe(true);
  expect(immuneToEffectDefeat(s,alice.id,shinto)).toBe(false);
});

it('P01-06 combat attribute suppression applies to the shared attack in the joint battlefield only',()=>{
  const {s,alice,source,live,piece,activate}=setup(anastasia);
  const obscurer=live(source.id,'servant.anastasia.skill.sc-anastasia-2',shinto);
  const here=piece(alice.id,'card.cardb1','attack_area',shinto);
  const there=piece(alice.id,'card.cardb2','attack_area',miyama);
  const shared=piece(alice.id,'card.cardb3','attack_area');
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=source.seat;
  activate(source.id,obscurer.instanceId,'sc-anastasia-2.retain-attributes');
  expect.soft(getEffectiveCardAttributes(s,here.instanceId)).toEqual([]);
  expect.soft(getEffectiveCardAttributes(s,there.instanceId)).toEqual(['\u529b\u91cf']);
  const tagsIn=(field:LocationId)=>deriveBattleParticipantsFromState(s,field).find(p=>p.playerId===alice.id)
    ?.attackCards?.find(a=>a.instanceId===shared.instanceId)?.tags;
  expect(tagsIn(shinto)).toEqual([]);
  expect(tagsIn(miyama)).toEqual(['\u529b\u91cf']);
});
it('projects Siren attack discount only at the source card location, matching hand quotes',()=>{
  const {m,s,source,piece,live}=setup(euryale);
  const aura=live(source.id,'servant.euryale.skill.sc-euryale-2',shinto);
  // A detached source discounts its physical card field, not its controller's location.
  source.locationId=miyama;
  const target=s.players[2]!;
  const attack=piece(target.id,'card.cardb4','hand');
  const projected=()=>m.getClientProjection(target.id).view.players
    .find(p=>p.id===target.id)?.tokens?.some(t=>t.id==='aura.euryale.siren_cost') ?? false;
  (s as typeof s & { modeState?: { moonMerge?: MoonMerge } }).modeState = { moonMerge: { round: 2, other: shinto, source: aura.instanceId } };
  expect(groupLocation(s,'moon_holy_grail')).toBe(groupLocation(s,shinto));
  for(const [place,cost,buff] of [[shinto,0,true],['magic_workshop',1,false],[miyama,1,false],['moon_holy_grail',1,false]] as const){
    target.locationId=place;
    expect(cardManaCost(s,attack.instanceId)).toBe(cost);
    expect.soft(projected(),place).toBe(buff);
  }
  target.locationId=shinto;
  s.abilityRuntime!.cardState[aura.instanceId]!.active=false;
  expect(cardManaCost(s,attack.instanceId)).toBe(1);
  expect(projected()).toBe(false);
});

it('reads text-loss source and companion from the current state on every projection',()=>{
  const {m,s,alice,source,live}=setup(anastasia);
  const companion=live(source.id,'servant.anastasia.skill.sc-anastasia-1',shinto);
  const obscurer=live(source.id,'servant.anastasia.skill.sc-anastasia-2',shinto);
  // Use an existing physical non-skill special attack from the official deck.
  const target=s.cards.find(c=>c.ownerPlayerId===alice.id &&
    ['basic_attack','servant_deck_card','servant_attack','master_deck_card'].includes(s.abilityRuntime!.pack.cards[c.definitionId]?.cardType ?? '') &&
    getEffectiveCardAttributes(s,c.instanceId).includes('特殊'))!;
  expect(target).toBeDefined();
  live(alice.id,target.definitionId,shinto);
  const read=()=>cardTextSuppressionSource(s,target.instanceId,shinto)?.card.instanceId;
  expect(read()).toBe(obscurer.instanceId);
  m.getClientProjection(alice.id);
  s.abilityRuntime!.cardState[companion.instanceId]!.active=false;
  expect(read()).toBeUndefined();
  m.getClientProjection(source.id);
  s.abilityRuntime!.cardState[companion.instanceId]!.active=true;
  expect(read()).toBe(obscurer.instanceId);
  s.abilityRuntime!.cardState[obscurer.instanceId]!.faceDown=true;
  expect(read()).toBeUndefined();
  m.getClientProjection('spectator:perf');
  s.abilityRuntime!.cardState[obscurer.instanceId]!.faceDown=false;
  expect(read()).toBe(obscurer.instanceId);
  expect(cardTextSuppressionSource(s,target.instanceId,miyama)).toBeUndefined();
});
