import {fdRealAssetManifest} from '../../../../apps/client/src/state/fd-asset-manifest';
import {afterEach,expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as deckOrder from '../../src/ability/deterministic-deck-order';
import type {GameState} from '../../src/schema/game';
import {compileLoadedPlaytestPack,loadPlaytestContentPack,validateLoadedPlaytestPack} from '../../../content/src/playtest-pack-loader';
import {compileExecutableCardPack} from '../../src/ability/executable-card-pack';

const master='master.kuzuki', snake=master+'.deck.snake', otherMaster='master.gatou';
const source=master+'.skill.assassination', abilityId='kuzuki.assassination.opening-deck';
const auth={persistenceSecret:'test-kuzuki-isolated',persistenceScope:'test-kuzuki-isolated'};
afterEach(()=>{vi.restoreAllMocks();});

async function fixture(malformed?:(ability:Record<string,unknown>)=>void, secondMaster='master.waver', shakespeare=false, malformedSource=master+'.skill.assassination'){
  if(malformed) {
    const loaded=loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()});
    const problems=validateLoadedPlaytestPack(loaded,{workspaceRoot:process.cwd(),sourceAssetValidation:'metadata_only'});
    expect(problems.filter(x=>x.blocking)).toEqual([]);
    const {library}=compileLoadedPlaytestPack(loaded,problems);
    const ability=library.rules.archives.find(a=>a.id===master)!.cards.find(c=>c.id===malformedSource)!.abilities![0]!;
    malformed(ability as unknown as Record<string,unknown>);
    compileExecutableCardPack(library);
    throw new Error('Malformed fixture was accepted');
  }
  const rt=await import('../../src/match-session');
  // The comparison uses peers whose own start effects do not shuffle.
  const startingMasterIds=[master,secondMaster,'master.celenike','master.dan','master.caren','master.bazett','master.fujino'];
  const startingServantIds=['servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea'];
  if(shakespeare){const old=startingServantIds.indexOf('servant.shakespeare');if(old>0)startingServantIds[old]=startingServantIds[0]!;startingServantIds[0]='servant.shakespeare';}
  const create=(head=master)=>rt.createMatchSession({...auth,seed:1216,startingMasterIds:[head,...startingMasterIds.slice(1)],startingServantIds,preserveRosterOrder:true,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  const room=create();
  const rules=room.state.abilityRuntime!.pack;
  const restore=()=>rt.restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth);
  return {room,restore,rules,create};
}

it('adds exactly two physical dual-attribute Snakes via the native opening and restores without duplicates',async()=>{
  const shuffle=deckOrder.shuffleOwnedDeckDeterministically;
  const orders:Array<{owner:string; before:string[]; after:string[]; snakeCount:number; handCount:number}>=[];
  const physical=(s:GameState,owner:string)=>s.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='deck').map(c=>c.instanceId);
  vi.spyOn(deckOrder,'shuffleOwnedDeckDeterministically').mockImplementation((s,owner,matches)=>{
    const before=physical(s,owner);
    const handCount=s.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='hand').length;
    const snakeCount=s.cards.filter(c=>c.ownerPlayerId===owner&&c.definitionId===snake&&c.zone==='deck').length;
    shuffle(s,owner,matches);
    orders.push({owner,before,after:physical(s,owner),snakeCount,handCount});
  });
  const {room,restore,rules,create}=await fixture();
  expect(room.state.players[0]!.masterCardId).toBe(master);
  expect(rules.cards[snake]).toMatchObject({ownerId:master,cardType:'master_deck_card',cardFace:{cost:0,basePower:5}});
  expect(rules.cards[snake]!.cardFace.attributes).toEqual(['力量','迅捷']);
  const ids=(s:typeof room)=>s.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId===snake).map(c=>c.instanceId).sort();
  expect(ids(room)).toHaveLength(2);
  expect(new Set(ids(room)).size).toBe(2);
  const control=create(otherMaster);
  const liveDeck=(s:typeof room.state,owner:string)=>s.cards.filter(c=>c.ownerPlayerId===owner&&(c.zone==='deck'||c.zone==='hand'));
  const receipts=room.state.abilityRuntime!.events.filter(e=>e.abilityId===abilityId && e.type==='visual_card_transition_committed');
  expect(receipts).toHaveLength(2);
  expect(receipts.every(e=>e.visibility==='p1'&&e.fromZone==='outside_game'&&e.toZone==='deck')).toBe(true);
  expect(orders.map(o=>[o.owner,o.snakeCount,o.handCount])).toEqual([['p1',2,0]]);
  const order=orders[0]!;
  expect(order.before).toHaveLength(14);
  expect(order.before.slice(-2)).toEqual(receipts.map(e=>e.cardInstanceId));
  const drawn=room.logs.find(e=>e.type==='cards_drawn'&&e.payload?.playerId==='p1')!.payload?.drawn;
  expect(drawn).toEqual(order.after.slice(0,3));
  expect(liveDeck(room.state,'p1').map(c=>c.instanceId)).toEqual(order.after);
  const repeated=create();
  expect(orders[1]).toEqual(order);
  expect(liveDeck(repeated.state,'p1')).toEqual(liveDeck(room.state,'p1'));
  expect(repeated.state.abilityRuntime!.randomState).toBe(room.state.abilityRuntime!.randomState);
  for(const p of room.state.players.filter(p=>p.id!=='p1')) {
    expect(liveDeck(room.state,p.id).map(c=>c.instanceId)).toEqual(liveDeck(control.state,p.id).map(c=>c.instanceId));
  }
  const resumed=restore();
  expect(ids(resumed)).toEqual(ids(room));
  expect(liveDeck(resumed.state,'p1')).toEqual(liveDeck(room.state,'p1'));
  const {advanceAbilityPhase,executeAbility,processAbilityEvent}=await import('../../src/ability/interpreter');
  const boot={type:'game_start' as const,id:'match-session-game-start'};
  const sourceCardId='p1-'+source;
  processAbilityEvent(resumed.state,boot);
  expect(ids(resumed)).toEqual(ids(room));
  expect(resumed.state.abilityRuntime!.randomState).toBe(room.state.abilityRuntime!.randomState);
  expect(orders).toHaveLength(2);
  advanceAbilityPhase(resumed.state,'action',1);
  expect(resumed.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:sourceCardId,abilityId}).ok).toBe(false);
  expect(()=>executeAbility(resumed.state,{controllerId:'p2',sourceCardId,abilityId,variables:{},selections:{},event:boot})).toThrow();
  expect(ids(resumed)).toEqual(ids(room));
  const ownerZones=room.state.cards.filter(c=>c.ownerPlayerId==='p1'&&['deck','hand'].includes(c.zone));
  expect(ownerZones).toHaveLength(14);
  for(const viewer of ['p2','spectator']){
    const rendered=JSON.stringify(room.getClientProjection(viewer).view);
    for(const id of ids(room))expect(rendered).not.toContain(id);
  }
},20000);

it.each([
  ['third copy', (a:any)=>{a.effects[0].count=3;}],
  ['another player', (a:any)=>{a.effects[0].owner='opponent';}],
  ['skill area', (a:any)=>{a.effects[0].to.zone='skill';}],
  ['no shuffle', (a:any)=>{a.effects.pop();}],
  ['extra shuffle', (a:any)=>{a.effects.push({type:'shuffle_deck'});}],
  ['wrong order', (a:any)=>{a.effects.reverse();}],
  ['replacement card', (a:any)=>{a.effects[0].cardId='basic.luck';}],
])('rejects malformed opening provisioning: %s',async(_label,mutate)=>{
  await expect(fixture(mutate as (a:Record<string,unknown>)=>void)).rejects.toThrow(/Kuzuki opening deck provisioning|Only controller ownership is supported/);
},20000);
it('rejects the reserved opening ability when moved to another native master skill in both compiler and runtime',async()=>{
  const loaded=loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()});
  const {library}=compileLoadedPlaytestPack(loaded,validateLoadedPlaytestPack(loaded,{workspaceRoot:process.cwd(),sourceAssetValidation:'metadata_only'}));
  const cards=library.rules.archives.find(a=>a.id===master)!.cards;
  const authentic=cards.find(c=>c.id===source)!;
  const outsider=cards.find(c=>c.id===master+'.skill.outsider')!;
  outsider.abilities!.push(authentic.abilities!.shift()!);
  expect(()=>compileExecutableCardPack(library)).toThrow(/Invalid Kuzuki opening deck provisioning/);
  const {room}=await fixture();
  const s=structuredClone(room.state);
  const r=s.abilityRuntime!;
  const a=r.pack.cards[source]!.abilities.find(a=>a.id===abilityId)!;
  r.pack.cards[outsider.id]!.abilities.push(a);
  // Deliberately reconstruct the pre-draw conditions only to isolate the malformed source.
  // The real game_start ID is already processed; no new external event is fabricated.
  s.round.activePhase='preparation';
  s.cards=s.cards.filter(c=>c.definitionId!==snake);
  for(const c of s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'))c.zone='deck';
  const event={id:'match-session-game-start',type:'game_start'} as const;
  const {trustedOpeningDeckProvision}=await import('../../src/ability/kuzuki-opening-deck');
  const ctx={controllerId:'p1',sourceCardId:'p1-'+source,abilityId,selections:{},variables:{},event};
  expect(trustedOpeningDeckProvision(s,ctx,a)).toBe(true);
  expect(trustedOpeningDeckProvision(s,{...ctx,sourceCardId:'p1-'+outsider.id},a)).toBe(false);
  const before=structuredClone(s);
  const {executeAbility}=await import('../../src/ability/interpreter');
  expect(()=>executeAbility(s,{...ctx,sourceCardId:'p1-'+outsider.id})).toThrow(/Invalid opening deck provisioning/);
  expect(s).toEqual(before);
},30000);

it('retains the authentic overview and Snake bytes without relying on a private CHM root',()=>{
  const folder='apps/client/public/assets/fd/real/chm-used/masters/master-kuzuki/';
  const raw=JSON.parse(readFileSync('data/authoring/masters/master.kuzuki.playtest.json','utf8'));
  expect(raw.cards.slice(0,2).map((c:any)=>c.id)).toEqual([source,snake]);
  for(const c of raw.cards.slice(0,2)){
    const file=c.source.imagePath.split('/').at(-1);
    expect(createHash('sha256').update(readFileSync(folder+file)).digest('hex')).toBe(c.source.imageSha256);
  }
});

it('excludes the authentic Outsider from the native workshop deployment award only',async()=>{
  const {room,restore,create}=await fixture();
  const {finishOpening}=await import('../acceptance/seven-roster-test-helpers');
  const {grantMana,previewDeploymentMana}=await import('../../src/core/rule-overrides');
  const setup=(s:typeof room)=>{finishOpening(s);Object.assign(s.state.round,{activePhase:'advance',startingSeat:1,prioritySeat:1});for(const p of s.state.players)delete p.locationId;};
  const workshop=(s:typeof room)=>{
    const a=s.legalDeploymentActions('p1').find(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop');
    expect(a).toBeDefined();
    return s.dispatchPlayerAction('p1',a!);
  };
  setup(room);
  const preview={...room.state,players:room.state.players.map(p=>p.id==='p1'?{...p,locationId:'magic_workshop' as const}:p)};
  expect(previewDeploymentMana(preview,'p1',2)).toBe(0);
  const before=room.state.players[0]!.mana;
  expect(workshop(room).ok).toBe(true);
  expect(room.state.players[0]!.mana).toBe(before);
  const award=room.logs.findLast(e=>e.type==='workshop_deployment_mana_awarded'&&e.payload?.playerId==='p1');
  expect(award?.payload).toMatchObject({appliedManaReward:0,automaticReceipts:[]});
  const resumed=restore();
  expect(resumed.state.players[0]!.mana).toBe(before);
  const control=create(otherMaster);setup(control);
  const controlBefore=control.state.players[0]!.mana;
  expect(workshop(control).ok).toBe(true);
  expect(control.state.players[0]!.mana).toBeGreaterThan(controlBefore);
  for(const source of ['event','generic','situation'] as const)expect(grantMana(resumed.state,'p1',1,{source}).actualAmount).toBe(1);
  expect(resumed.state.players[0]!.mana).toBe(before+3);
},30000);

it('rechecks the authentic Outsider on the owner normal arrow but not on effect movement',async()=>{
  const {room,restore}=await fixture();
  const {finishOpening}=await import('../acceptance/seven-roster-test-helpers');
  const {initializeActionTurns}=await import('../../src/ability/interpreter');
  const {movePlayer}=await import('../../src/core/movement');
  finishOpening(room);
  Object.assign(room.state.round,{activePhase:'advance',startingSeat:1,prioritySeat:1});
  for(const p of room.state.players)delete p.locationId;
  const a=room.legalDeploymentActions('p1').find(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop');
  expect(a).toBeDefined();
  const deployed=room.dispatchPlayerAction('p1',a!);
  expect(deployed.ok,JSON.stringify(deployed.rejection)).toBe(true);
  const resumed=restore();
  Object.assign(resumed.state.round,{activePhase:'action',prioritySeat:1,startingSeat:1});
  resumed.state.currentSituationModifiers=[];
  resumed.state.eventPlacements=[];
  initializeActionTurns(resumed.state);
  for(const p of resumed.state.players.slice(1))p.locationId='shinto';
  const owner=resumed.state.players[0]!;
  const source=resumed.state.cards.find(c=>c.definitionId===master+'.skill.outsider'&&c.ownerPlayerId==='p1')!;
  owner.mana=0;
  const command={type:'normal_move',locationId:'miyama_town'} as const;
  const quote=()=>resumed.getPlayerView('p1').legalActions.some(a=>a.type===command.type&&a.locationId===command.locationId);
  expect(quote(),JSON.stringify({seat:owner.seat,round:resumed.state.round,location:owner.locationId,actions:resumed.getPlayerView('p1').legalActions,reason:movePlayer(resumed.state,{playerId:'p1',to:'miyama_town',movementKind:'normal'}).reason})).toBe(true);
  source.zone='removed_from_game';
  expect(quote()).toBe(false);
  expect(resumed.dispatchPlayerAction('p1',command).ok).toBe(false);
  expect(owner.locationId).toBe('magic_workshop');
  source.zone='skill';
  const state=resumed.state;
  const normal=(playerId:string,to:'miyama_town'|'magic_workshop')=>movePlayer(state,{playerId,to,movementKind:'normal'});
  const outsiderState=state.abilityRuntime!.cardState[source.instanceId] ??= {active:false,faceDown:false};
  outsiderState.faceDown=true;
  expect(normal('p1','miyama_town')).toMatchObject({moved:false,reason:'insufficient_mana'});
  outsiderState.faceDown=false;
  const other=state.players[1]!;
  other.locationId='magic_workshop';other.mana=3;
  expect(normal('p2','miyama_town')).toMatchObject({moved:true,manaSpent:1});
  other.locationId='shinto';
  owner.locationId='miyama_town';owner.mana=3;
  const inWorkshop=normal('p1','magic_workshop');
  source.zone='removed_from_game';
  expect(normal('p1','magic_workshop')).toMatchObject({moved:inWorkshop.moved,manaSpent:inWorkshop.manaSpent});
  source.zone='skill';
  owner.locationId='magic_workshop';owner.mana=0;
  const {INTIMIDATION}=await import('../../src/ability/event-movement-effects');
  const {listEventRuleCandidates,moveEventRuleCandidates}=await import('../../src/ability/event-rule');
  const pack=state.abilityRuntime!.pack;
  if(!state.eventDeck.includes(INTIMIDATION))state.eventDeck.unshift(INTIMIDATION);
  const intimidation=listEventRuleCandidates(state,pack,['event_deck']).find(c=>c.eventCardId===INTIMIDATION)!;
  moveEventRuleCandidates(state,pack,[intimidation.token],'event_battlefield',{locationId:'miyama_town',visibility:'public'});
  other.locationId='miyama_town';owner.mana=1;
  expect(quote()).toBe(false);
  owner.mana=2;
  expect(normal('p1','miyama_town')).toMatchObject({moved:true,manaSpent:2,eventEntryManaSpent:2});
  expect(movePlayer(state,{playerId:'p1',to:'miyama_town',movementKind:'effect'})).toMatchObject({moved:true,manaSpent:2});
  state.eventPlacements=[];other.locationId='shinto';owner.mana=0;
  const effect=movePlayer(resumed.state,{playerId:'p1',to:'miyama_town',movementKind:'effect'});
  expect(effect).toMatchObject({moved:true,manaSpent:0});
  expect(resumed.dispatchPlayerAction('p1',command).ok).toBe(true);
  expect(resumed.state.players[0]).toMatchObject({mana:0,locationId:'miyama_town'});
},30000);

it.each([['isolated workshop',2],['another occupant',1],['Alice phantom',1],['previous gain and loss',0],['previous gain and ordinary balance correction',0],['other player grants twice',0],['converted gain',0],['refund and correction only',2],['converted before receipt',1],['ordinary battle received VP',0],['inactive source',0]] as const)(
  'settles Outsider once at the whole battle terminal: %s',async(scenario,award)=>{
    const {room,restore}=await fixture(undefined,scenario==='Alice phantom'?'master.alice':undefined);
    const {finishOpening}=await import('../acceptance/seven-roster-test-helpers');
    const {commitVictoryPoints}=await import('../../src/core/victory-point-transaction');
    finishOpening(room);
    const s=room.state;
    Object.assign(s.round,{roundNumber:2,activePhase:'battle',startingSeat:1,prioritySeat:1});
    s.eventPlacements=[];s.currentSituationModifiers=[];
    if(s.modeState)s.modeState.closedLocations=[];
    const p=s.players[0]!;
    for(const q of s.players){
      q.vp=10;q.mana=6;
      q.locationId=q.id==='p1'?(scenario==='ordinary battle received VP'?'miyama_town':'magic_workshop'):
        scenario==='another occupant'&&q.id==='p2'?'magic_workshop':'shinto';
    }
    const awardCount=()=>s.abilityRuntime!.events.filter(e=>e.abilityId==='kuzuki.outsider.battle-end-vp').length;
    if(scenario==='previous gain and loss'){
      commitVictoryPoints(s,{playerId:p.id,after:p.vp+2,semantic:'rule'});
      commitVictoryPoints(s,{playerId:p.id,after:p.vp-2,semantic:'ability'});
    }
    if(scenario==='previous gain and ordinary balance correction'){
      const prior=p.vp;
      commitVictoryPoints(s,{playerId:p.id,after:prior+2,semantic:'rule'});
      const receipt=commitVictoryPoints(s,{playerId:p.id,after:prior,semantic:'correction'});
      expect(receipt.delta).toBe(-2);
      expect(receipt.event?.details?.vpSemantic).toBe('correction');
      expect(s.roundVpCredits!.filter(c=>c.playerId===p.id)).toEqual([{playerId:p.id,amount:2}]);
    }
    if(scenario==='other player grants twice'){
      const sameField=s.players.find(q=>q.masterCardId==='master.caren')!.id;
      for(let i=0;i<2;i++)commitVictoryPoints(s,{playerId:p.id,controllerId:sameField,after:p.vp+1,semantic:'ability'});
      expect(s.roundVpCredits!.filter(row=>row.playerId===p.id)).toEqual([{playerId:p.id,amount:1},{playerId:p.id,amount:1}]);
    }
    if(scenario==='converted gain'){
      // The actual conversion receipt stays a correction; only its authoritative credit classification differs.
      const receipt=commitVictoryPoints(s,{playerId:p.id,after:p.vp+1,semantic:'correction',correctionCredit:'earned_from_conversion'});
      expect(receipt.event?.details?.vpSemantic).toBe('correction');
      expect(receipt.event).not.toHaveProperty('correctionCredit');
      expect(restore().state.roundVpCredits).toEqual(s.roundVpCredits);
    }
    if(scenario==='refund and correction only'){
      commitVictoryPoints(s,{playerId:p.id,after:p.vp+1,semantic:'refund'});
      commitVictoryPoints(s,{playerId:p.id,after:p.vp+1,semantic:'correction'});
      commitVictoryPoints(s,{playerId:p.id,after:p.vp,semantic:'score',emitZero:true});
    }
    if(scenario==='ordinary battle received VP'){
      s.players[1]!.locationId='miyama_town';
      const stack=s.cards.filter(c=>c.controllerPlayerId==='p1' && c.zone==='hand' &&
        s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack');
      expect(stack.length).toBeGreaterThan(0);
      const attack=stack[0]!;
      attack.zone='attack_area';attack.visibility={scope:'public'};
      s.abilityRuntime!.cardState[attack.instanceId]={active:true,faceDown:false,playedRound:2};
    }
    if(scenario==='Alice phantom'){
      const {SOURCE,presentInExactField}=await import('../../src/ability/alice-play-and-loss');
      const aliceSource=s.cards.find(c=>c.definitionId===SOURCE&&c.controllerPlayerId==='p2')!;
      Object.assign(s.modeState!,{alicePhantoms:{p2:{location:'magic_workshop',source:aliceSource.instanceId,round:2}}});
      expect(presentInExactField(s,'p2',s.players[1]!.locationId,'magic_workshop')).toBe(true);
    }
    if(scenario==='converted before receipt'){
      const {commitObservedAbilityVictoryPoints}=await import('../../src/ability/definition-resource-binding-capability');
      const caren=s.players.find(q=>q.masterCardId==='master.caren')!;
      caren.locationId='magic_workshop';
      const media=s.cards.find(c=>c.definitionId==='master.caren.skill.s2'&&c.controllerPlayerId===caren.id)!;
      media.zone='skill';
      const spell=s.cards.find(c=>c.definitionId===master+'.command-spell'&&c.controllerPlayerId==='p1')!;
      const prior=p.vp;
      const commit=commitObservedAbilityVictoryPoints(s,{playerId:p.id,after:prior+1,
        sourceCardId:spell.instanceId,abilityId:'command-spell.power-victory',controllerId:p.id});
      expect(commit.event?.details?.vpVisibleDelta).toBe('0');
      expect(p.vp).toBe(prior);
      expect(s.roundVpCredits!.filter(row=>row.playerId===caren.id)).toContainEqual({playerId:caren.id,amount:1});
      expect(s.abilityRuntime!.events).toContainEqual(expect.objectContaining({playerId:caren.id,delta:1,details:expect.objectContaining({vpSemantic:'correction'})}));
    }
    if(scenario==='inactive source'){
      const outsider=s.cards.find(c=>c.definitionId===master+'.skill.outsider'&&c.controllerPlayerId==='p1')!;
      outsider.zone='removed_from_game';
    }
    const before=p.vp;
    for(let step=0;step<32&&s.round.activePhase!=='round_end';step++){
      const rt=s.abilityRuntime!;
      const id=rt.pendingDecision?.controllerId??rt.responseWindows[0]?.controllerId??room.projectToClientState('p1').priorityPlayerId!;
      const actions=room.getPlayerView(id).legalActions;
      if (!rt.pendingDecision && !rt.responseWindows.length && !actions.length && room.runUntilHumanInputOrRoundEnd()==='round_end') break;
      const target=actions.find(a=>a.type==='choose_target');
      const decline=actions.find(a=>a.type==='decline_this_window');
      const result=target?room.dispatchPlayerAction(id,{type:'choose_target',decisionId:target.decisionId,selectedIds:target.candidates.slice(0,target.min)})
        :decline?room.dispatchPlayerAction(id,decline):room.passPriority(id);
      expect(result.ok,JSON.stringify({rejection:result.rejection,id,actions,request:s.abilityRuntime!.hostRequests[0]?.id})).toBe(true);
    }
    expect(s.round.activePhase).toBe('round_end');
    if(scenario==='ordinary battle received VP'){
      expect(s.players[0]!.vp).toBeGreaterThan(before);
      const battle=room.logs.find(e=>e.type==='battle_scored'&&e.payload?.battlefieldId==='miyama_town');
      expect(battle?.payload?.winAwards).toContainEqual(expect.objectContaining({playerId:'p1',amount:expect.any(Number)}));
    }else expect(s.players[0]!.vp-before).toBe(award);
    expect(awardCount()).toBe(award?1:0);
    if(award)expect(s.abilityRuntime!.events.find(e=>e.abilityId==='kuzuki.outsider.battle-end-vp')?.delta).toBe(award);
    expect(room.runUntilHumanInputOrRoundEnd()).toBe('round_end');
    expect(awardCount()).toBe(award?1:0);
    if(scenario==='isolated workshop'){
      const resumed=restore();
      expect(resumed.state.players[0]!.vp).toBe(before+award);
      expect(resumed.runUntilHumanInputOrRoundEnd()).toBe('round_end');
      expect(resumed.state.abilityRuntime!.events.filter(e=>e.abilityId==='kuzuki.outsider.battle-end-vp')).toHaveLength(1);
    }
  },30000);

it('registers the formal Perfect Breathing outside game and leaves acquisition to the shared Shakespeare gate',async()=>{
  const {room,rules}=await fixture();
  const id='master.kuzuki.skill.ascension';
  expect(rules.cards[id]).toMatchObject({id,ownerId:master,cardType:'master_skill',initialPlacement:'outside_game'});
  expect(room.state.cards.filter(c=>c.definitionId===id&&c.zone==='skill')).toHaveLength(0);
},30000);

it('purges only the owning Master’s magic in deck/discard/hand immediately on the real Shakespeare grant',async()=>{
  const {room,restore}=await fixture(undefined,undefined,true);
  const {finishOpening}=await import('../acceptance/seven-roster-test-helpers');finishOpening(room);
  const {initializeActionTurns}=await import('../../src/ability/interpreter');
  const s=room.state;Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});initializeActionTurns(s);
  const ownerMage=s.cards.filter(c=>c.ownerPlayerId==='p1'&&['deck','hand','discard'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.attributes?.includes('魔术'));
  expect(ownerMage.length).toBeGreaterThanOrEqual(4);
  const zones=['deck','discard','hand','attack_area'] as const;
  for(let i=0;i<4;i++)ownerMage[i]!.zone=zones[i]!;
  const other=s.cards.find(c=>c.ownerPlayerId!=='p1'&&['deck','hand','discard'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.attributes?.includes('魔术'))!;
  expect(other).toBeDefined();const otherZone=other.zone;
  const unlock=s.cards.find(c=>c.controllerPlayerId==='p1'&&c.zone==='skill'&&s.abilityRuntime!.pack.cards[c.definitionId]?.abilities.some(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension')))!;
  const abilityId=s.abilityRuntime!.pack.cards[unlock.definitionId]!.abilities.find(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension'))!.id;
  const {calculateCardPower}=await import('../../src/ability/interpreter');
  const quick=s.cards.find(c=>c.ownerPlayerId==='p1'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.attributes?.includes('迅捷')&&!s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.attributes?.includes('魔术'))!;
  expect(quick).toBeDefined();quick.zone='attack_area';quick.visibility={scope:'public'};s.abilityRuntime!.cardState[quick.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  const power=()=>calculateCardPower(s,quick.instanceId).value, base=power();
  const result=room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:unlock.instanceId,abilityId});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  for(const c of ownerMage.slice(0,3)) expect(s.cards.find(row=>row.instanceId===c.instanceId)?.zone).toBe('removed_from_game');
  expect(s.cards.find(c=>c.instanceId===ownerMage[3]!.instanceId)?.zone).toBe('attack_area');
  expect(s.cards.find(c=>c.instanceId===other.instanceId)?.zone).toBe(otherZone);
  expect(restore().state.cards.filter(c=>c.definitionId===master+'.skill.ascension'&&c.zone==='skill')).toHaveLength(1);
  expect(power()).toBe(base+3);
  const host=s.cards.find(c=>c.definitionId===master+'.skill.ascension')!;
  const ownSnake=s.cards.find(c=>c.definitionId===snake&&c.ownerPlayerId==='p1')!;
  ownSnake.zone='attack_area';ownSnake.visibility={scope:'public'};
  s.abilityRuntime!.cardState[ownSnake.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  expect(calculateCardPower(s,ownSnake.instanceId).value).toBe(5);
  const powerRow=s.abilityRuntime!.cardState[quick.instanceId]!;
  powerRow.colorTokenAttribute='力量';powerRow.colorTokenExpiresAtRound=s.round.roundNumber;
  expect(power()).toBe(base);
  s.abilityRuntime!.cardState[host.instanceId]!.colorTokenAttribute='力量';
  expect(power()).toBe(base+3);
  delete s.abilityRuntime!.cardState[host.instanceId]!.colorTokenAttribute;
  delete powerRow.colorTokenAttribute;delete powerRow.colorTokenExpiresAtRound;
  host.zone='removed_from_game';
  expect(power()).toBe(base);

},30000);

it('offers each owned hand Snake after Shakespeare unlock and charges six per distinct combat join',async()=>{
  const {room,restore}=await fixture(undefined,undefined,true);const {finishOpening}=await import('../acceptance/seven-roster-test-helpers');finishOpening(room);
  const {initializeActionTurns}=await import('../../src/ability/interpreter');const s=room.state;
  Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});initializeActionTurns(s);
  const unlock=s.cards.find(c=>c.controllerPlayerId==='p1'&&c.zone==='skill'&&s.abilityRuntime!.pack.cards[c.definitionId]?.abilities.some(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension')))!;
  const abilityId=s.abilityRuntime!.pack.cards[unlock.definitionId]!.abilities.find(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension'))!.id;
  const originals=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId===snake);
  expect(originals).toHaveLength(2);
  for(const c of originals){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
  Object.assign(s.round,{activePhase:'battle',prioritySeat:1});
  expect(room.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.abilityId==='kuzuki.perfect-breathing.snake-join')).toBe(false);
  expect(room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:originals[0]!.instanceId,abilityId:'kuzuki.perfect-breathing.snake-join'}).ok).toBe(false);
  Object.assign(s.round,{activePhase:'action',prioritySeat:1});initializeActionTurns(s);
  expect(room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:unlock.instanceId,abilityId}).ok).toBe(true);
  Object.assign(s.round,{activePhase:'battle',prioritySeat:1});s.players[0]!.locationId='miyama_town';s.players[1]!.locationId='miyama_town';s.players[0]!.mana=12;
  const snakes=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId===snake);expect(snakes).toHaveLength(2);
  for(const c of snakes){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
  const offered=()=>room.getPlayerView('p1').legalActions.filter(a=>a.type==='activate_ability'&&a.abilityId==='kuzuki.perfect-breathing.snake-join');
  expect(offered().map(a=>'cardInstanceId' in a?a.cardInstanceId:'').sort()).toEqual(snakes.map(c=>c.instanceId).sort());
  const command=(id:string)=>({type:'activate_ability' as const,cardInstanceId:id,abilityId:'kuzuki.perfect-breathing.snake-join'});
  const first=snakes[0]!, host=s.cards.find(c=>c.definitionId===master+'.skill.ascension')!;
  const failed=()=>{const before=s.players[0]!.mana;expect(room.dispatchPlayerAction('p1',command(first.instanceId)).ok).toBe(false);expect(s.players[0]!.mana).toBe(before);};
  expect(room.getPlayerView('p2').legalActions.some(a=>a.type==='activate_ability'&&a.abilityId===command('').abilityId)).toBe(false);
  for(const zone of ['deck','discard','attack_area'] as const){first.zone=zone;expect(offered()).toHaveLength(1);failed();}
  first.zone='hand';first.visibility={scope:'owner_only',ownerPlayerId:'p2'};expect(offered()).toHaveLength(1);failed();
  first.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  const hostState=s.abilityRuntime!.cardState[host.instanceId]!;
  const authentic=first.generatedBy;first.generatedBy='forged-opening';expect(offered()).toHaveLength(1);failed();first.generatedBy=authentic;
  const fake={...first,instanceId:'forged-third-snake'};
  s.cards.push(fake);expect(offered()).toHaveLength(2);
  expect(room.dispatchPlayerAction('p1',command(fake.instanceId)).ok).toBe(false);expect(s.players[0]!.mana).toBe(12);
  s.cards.splice(s.cards.indexOf(fake),1);
  const realGrant=host.generatedBy;host.generatedBy='forged-provider';expect(offered()).toHaveLength(0);failed();host.generatedBy=realGrant;
  const events=s.abilityRuntime!.events;
  const receipt=events.find(e=>e.type==='card_created'&&e.cardInstanceId===host.instanceId)!;
  expect(receipt).toMatchObject({playerId:'p1',sourceCardId:realGrant,toZone:'skill',movedCount:1});
  receipt.movedCount=2;expect(offered()).toHaveLength(0);failed();receipt.movedCount=1;
  events.push({...receipt});expect(offered()).toHaveLength(0);failed();events.pop();
  events.push({...receipt,playerId:'p2',toZone:'deck'});expect(offered()).toHaveLength(0);failed();events.pop();
  const counterfeit={...unlock,instanceId:'counterfeit-role-reversal'};
  s.cards.push(counterfeit);host.generatedBy=counterfeit.instanceId;receipt.sourceCardId=counterfeit.instanceId;
  expect(offered()).toHaveLength(0);failed();
  host.generatedBy=realGrant;receipt.sourceCardId=realGrant;s.cards.splice(s.cards.indexOf(counterfeit),1);
  // The historical native unlock remains valid even after its producer leaves skill.
  unlock.zone='removed_from_game';expect(offered()).toHaveLength(2);
  hostState.faceDown=true;expect(offered()).toHaveLength(0);failed();hostState.faceDown=false;
  s.players[0]!.mana=0;expect(offered()).toHaveLength(0);failed();s.players[0]!.mana=12;
  const sealed=restore();const {addPhaseSeal}=await import('./phase-gate-fixture');addPhaseSeal(sealed.state,'p1');
  expect(sealed.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.abilityId===command('').abilityId)).toBe(false);
  expect(sealed.dispatchPlayerAction('p1',command(first.instanceId)).ok).toBe(false);expect(sealed.state.players[0]!.mana).toBe(12);
  // A bounded structure-boundary test, not a claim that a production ability
  // transfers or changes this Snake. The other original must never govern this
  // original's current qualification.
  for (const change of ['other-owner','other-definition'] as const) {
    const altered=restore();
    const second=altered.state.cards.find(c=>c.instanceId===snakes[1]!.instanceId)!;
    if(change==='other-owner'){
      second.ownerPlayerId='p2';second.controllerPlayerId='p2';second.visibility={scope:'owner_only',ownerPlayerId:'p2'};
    }else second.definitionId='basic.luck';
    expect(altered.getPlayerView('p1').legalActions.filter(a=>a.type==='activate_ability'&&a.abilityId===command('').abilityId))
      .toEqual([{type:'activate_ability',cardInstanceId:first.instanceId,abilityId:command('').abilityId}]);
    expect(altered.dispatchPlayerAction('p1',command(first.instanceId)).ok).toBe(true);
    expect(altered.state.players[0]!.mana).toBe(6);
  }
  const start=s.abilityRuntime!.events.length;
  for(const [i,c] of snakes.entries()){
    const cmd={type:'activate_ability' as const,cardInstanceId:c.instanceId,abilityId:'kuzuki.perfect-breathing.snake-join'};
    const join=room.dispatchPlayerAction('p1',cmd);expect(join.ok,JSON.stringify(join.rejection)).toBe(true);
    expect(s.players[0]!.mana).toBe(6-i*6);expect(s.cards.find(row=>row.instanceId===c.instanceId)?.zone).toBe('attack_area');
    expect(room.dispatchPlayerAction('p1',cmd).ok).toBe(false);expect(s.players[0]!.mana).toBe(6-i*6);
    const {hasCurrentRoundAttackEntry}=await import('../../src/ability/attack-entry-facts');
    expect(hasCurrentRoundAttackEntry(s,c,false)).toBe(true);
    expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===c.instanceId)??false).toBe(false);
    const restored=restore();
    expect(restored.dispatchPlayerAction('p1',cmd).ok).toBe(false);expect(restored.state.players[0]!.mana).toBe(6-i*6);
    expect(restored.getPlayerView('p1').legalActions.filter(a=>a.type==='activate_ability'&&a.abilityId===cmd.abilityId)).toHaveLength(1-i);
  }
  expect(s.abilityRuntime!.events.slice(start).filter(e=>e.type==='card_played')).toHaveLength(0);
},30000);

it.each([
  ['ascension', 'unrelated'], ['ascension', 'missing_creation'],
  ['snake', 'unrelated'], ['snake', 'missing_creation'],
] as const)('binds %s receipt to its exact event type (%s)',async(kind,variant)=>{
  const {room,restore}=await fixture(undefined,undefined,true);
  const {finishOpening}=await import('../acceptance/seven-roster-test-helpers');finishOpening(room);
  const {initializeActionTurns}=await import('../../src/ability/interpreter');const s=room.state;
  const unlock=s.cards.find(c=>c.controllerPlayerId==='p1'&&c.zone==='skill'&&
    s.abilityRuntime!.pack.cards[c.definitionId]?.abilities.some(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension')))!;
  const unlockAbility=s.abilityRuntime!.pack.cards[unlock.definitionId]!.abilities.find(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension'))!;
  Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});initializeActionTurns(s);
  expect(room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:unlock.instanceId,abilityId:unlockAbility.id}).ok).toBe(true);
  Object.assign(s.round,{activePhase:'battle',prioritySeat:1});s.players[0]!.locationId='miyama_town';s.players[1]!.locationId='miyama_town';s.players[0]!.mana=12;
  const snakes=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId===snake);expect(snakes).toHaveLength(2);
  for(const c of snakes){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
  const cmd={type:'activate_ability' as const,cardInstanceId:snakes[0]!.instanceId,abilityId:'kuzuki.perfect-breathing.snake-join'};
  const offers=(session:typeof room)=>session.getPlayerView('p1').legalActions.filter(a=>a.type==='activate_ability'&&a.abilityId===cmd.abilityId);
  expect(offers(room)).toHaveLength(2);
  const events=s.abilityRuntime!.events;
  const receipt=kind==='ascension' ? events.find(e=>e.type==='card_created'&&e.cardInstanceId==='master-ascension:p1:'+master+'.skill.ascension')
    : events.find(e=>e.type==='visual_card_transition_committed'&&e.abilityId===abilityId&&e.cardInstanceId===cmd.cardInstanceId);
  expect(receipt).toBeDefined();
  // Legacy Node reads the entire history from doEventsOfType. Only the actual
  // creation event can witness a grant, but another event can name the same card.
  if(variant==='unrelated') events.push({...receipt!,type:'ability_resolution_feedback'});
  else receipt!.type='ability_resolution_feedback';
  const expected=variant==='unrelated'?2:0;
  expect(offers(room)).toHaveLength(expected);
  const resumed=restore();
  expect(offers(resumed)).toHaveLength(expected);
  expect(resumed.dispatchPlayerAction('p1',cmd).ok).toBe(variant==='unrelated');
  expect(resumed.state.players[0]!.mana).toBe(variant==='unrelated'?6:12);
},30000);
it.each([['deck','controller',master+'.skill.ascension'],['hand','opponent',master+'.skill.ascension'],
  ['hand','controller','master.shirou-emiya.skill.ascension']])('rejects invalid hand grant scope %s/%s/%s',async(zone,owner,provider)=>{
  await expect(fixture(a=>{a.conditions=[{type:'requires_provider',zone,owner,providerDefinitionId:provider,providerAbilityId:'kuzuki.perfect-breathing.snake-access'}];},
    undefined,false,snake)).rejects.toThrow(/Granted hand ability requires/);
},30000);

it.each([['力量'],['力量','魔术'],['迅捷','迅捷'],['力量','迅捷','魔术']])(
  'rejects a mutated original Snake definition %j',(...args)=>{
    // Vitest spreads each attribute row. Accept its leading attribute strings only.
    const attrs=args.filter((a):a is string=>typeof a==='string');
    const loaded=loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()});
    const {library}=compileLoadedPlaytestPack(loaded,validateLoadedPlaytestPack(loaded,{workspaceRoot:process.cwd(),sourceAssetValidation:'metadata_only'}));
    const raw=library.rules.archives.find(a=>a.id===master)!.cards.find(c=>c.id===snake)!;
    raw.cardFace!.attributes=attrs;
    expect(()=>compileExecutableCardPack(library)).toThrow(/Granted hand ability requires|Invalid Kuzuki opening deck provisioning/);
});
it('accepts exactly the original dual attribute set regardless of tag order',async()=>{
  const {isPrintedKuzukiSnake}=await import('../../src/ability/kuzuki-contracts');
  const {room}=await fixture();const d=room.state.abilityRuntime!.pack.cards[snake]! as import('../../src/ability/types').ExecutableCardDefinition;
  expect(isPrintedKuzukiSnake(d)).toBe(true);
  expect(isPrintedKuzukiSnake({...d,cardFace:{...d.cardFace,attributes:['迅捷','力量']}})).toBe(true);
  expect(isPrintedKuzukiSnake({...d,cardFace:{...d.cardFace,cost:1}})).toBe(false);
  expect(isPrintedKuzukiSnake({...d,cardFace:{...d.cardFace,basePower:4}})).toBe(false);
});
it('mounts Kuzuki exactly once in the production master manifest, not in a support or candidate-only lane',()=>{
  const manifest=JSON.parse(readFileSync('data/packs/fd-playtest-v1/pack.json','utf8'));
  const mounted=(manifest.authoringMasterFiles as string[]).filter(path=>JSON.parse(readFileSync(path,'utf8')).id===master);
  expect(mounted).toEqual(['data/authoring/masters/master.kuzuki.playtest.json']);
  const images=fdRealAssetManifest as {entities:Record<string,string>,cards:Record<string,string>};
  const originals=[
    [master,'214201_649','cba3021186a84c8e592c8f3c472387eb76bf7b68aaecca1ec2f4e2f9dc5174a8'],
    [snake,'214208_537','b4ee486e3c244a32fd17260918fc9cfe0d37e1002d1fb9bf2782f6bbe9b33326'],
    [master+'.command-spell','214212_936','b50c4ff4c71f8fa658d38f7c909621c849883c00f40afa236befb6f8824e6432'],
    [master+'.skill.ascension','214217_432','c8dd8382869b57eb5dd26b213c3fc2fef6cac57851d71f608fd92f8179bee4ee'],
  ] as const;
  for(const [id,stamp,sha] of originals){
    const path=(id===master?images.entities:images.cards)[id]!;
    expect(path).toContain(stamp);expect(createHash('sha256').update(readFileSync('apps/client/public'+path)).digest('hex')).toBe(sha);
  }
});
it('uses the production seven-seat session and ordinary seal writer without archive injection',async()=>{
  const {createMatchSession}=await import('../../src/match-session');
  const {finishOpening}=await import('../acceptance/seven-roster-test-helpers');
  const {initializeActionTurns}=await import('../../src/ability/interpreter');
  const ids=['p1','p2','p3','p4','p5','p6','p7'];
  const room=createMatchSession({seed:1216,preserveRosterOrder:true,humanPlayerIds:ids,startingMasterIds:[master,'master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
  finishOpening(room);const s=room.state,me=s.players[0]!;
  expect(s.players).toHaveLength(7);expect(me.masterCardId).toBe(master);
  expect(s.cards.filter(c=>c.ownerPlayerId===me.id&&c.definitionId===snake)).toHaveLength(2);
  const seal=s.cards.find(c=>c.ownerPlayerId===me.id&&c.definitionId===master+'.command-spell')!;
  const shared=s.abilityRuntime!.pack.cards[seal.definitionId]!.abilities.map(a=>a.id);
  expect(shared).toEqual(['command-spell.gain-mana','command-spell.power-victory','command-spell.free-move']);
  Object.assign(s.round,{activePhase:'action',prioritySeat:me.seat,startingSeat:me.seat});initializeActionTurns(s);
  const previous=me.commandSpells, mana=me.mana;
  expect(room.dispatchPlayerAction(me.id,{type:'activate_ability',cardInstanceId:seal.instanceId,abilityId:'command-spell.gain-mana'}).ok).toBe(true);
  const after=room.state.players.find(p=>p.id===me.id)!;expect(after.commandSpells).toBe(previous-1);expect(after.mana).toBe(mana+4);
},30000);

it.each([1,3])('opens exactly two Snakes at seat %i while the other native opening choices are pending and resumes them',async(seat)=>{
  const {createMatchSession,restoreMatchSession}=await import('../../src/match-session');
  const {finishOpening}=await import('../acceptance/seven-roster-test-helpers');
  const seatId='p'+seat;
  const ordered=[master,'master.goredolf','master.kiritsugu','master.dan','master.caren','master.bazett','master.fujino'];
  if(seat===3){ordered.splice(0,1);ordered.splice(2,0,master);}
  const room=createMatchSession({...auth,seed:1216,preserveRosterOrder:true,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],startingMasterIds:ordered,
    startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
  const ids=(r:typeof room)=>r.state.cards.filter(c=>c.ownerPlayerId===seatId&&c.definitionId===snake).map(c=>c.instanceId).sort();
  expect(ids(room)).toHaveLength(2);
  expect(room.state.abilityRuntime!.initialDeckSizeByPlayer?.[seatId]).toBe(14);
  const resumed=restoreMatchSession(room.serializeSession(),auth);
  expect(ids(resumed)).toEqual(ids(room));
  finishOpening(resumed);
  expect(ids(resumed)).toEqual(ids(room));
  expect(resumed.state.abilityRuntime!.events.filter(e=>e.abilityId===abilityId&&e.type==='visual_card_transition_committed')).toHaveLength(2);
},30000);
