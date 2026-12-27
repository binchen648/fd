import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';

import { createMatchRoom } from '@fd/rules/match-room';
import type { MatchSession } from '@fd/rules/match-session';
import { createOpponentCloseToOnePersistenceSecret } from '../../../../packages/rules/src/ability/opponent-close-to-one-authority';
import { DoIncrementalRoomAdapter } from './do-incremental-room-adapter';
import { DoArchiveReader } from './do-execution-seal';
import { DurableRoomStore } from './durable-room-store';
import { sqliteStorage } from './sqlite-test-storage';

type Room = ReturnType<typeof createMatchRoom>;
type Command = Parameters<MatchSession['dispatchPlayerCommand']>[1];
type Action = Parameters<DoIncrementalRoomAdapter['submit']>[0]['action'];
const tool = 'public-tokiomi:p1:master.tokiomi.tool.grimoire';
const ability = 'tokiomi.tool.grimoire.use';
const actor = 'p6', teacher = 'p1';
const wire = (value: unknown) => JSON.parse(JSON.stringify(value));

it('cold reopens paid Grimoire in SQLite; exact private original membership and later owner discard settle only once', () => {
  const seats = Array.from({length:7},(_,i)=>'tokiomi-seat-'+(i+1));
  const host=seats[0]!, actorClient=seats[5]!;
  const roomId='tokiomi-grimoire-do', generation='tokiomi-grimoire-generation';
  const config={
    roomId,hostClientId:host,seed:17,preserveRosterOrder:true,manualAiSteps:true,emptySeats:true,
    autoSkipAiHostDirectives:true,soloDefaultAiConfig:{difficulty:'standard' as const},
    persistenceSecret:createOpponentCloseToOnePersistenceSecret(),
    startingMasterIds:['master.tokiomi','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea'],
  };
  const room=createMatchRoom({ ...config, startingMasterIds: config.startingMasterIds, startingServantIds: config.startingServantIds });
  for(const [index,id] of seats.entries()){
    if(index>0)room.joinRoom({clientId:id,displayName:id,role:'player'});
    room.selectSeat(id,index+1);
  }
  const watcher=room.joinRoom({clientId:'tokiomi-watcher',displayName:'Watcher',role:'spectator'});
  room.startMatch(host);
  expect(room.getProjection(actorClient).viewer.playerId).toBe(actor);
  expect(room.getProjection(host).viewer.playerId).toBe(teacher);
  const db=new DatabaseSync(':memory:');
  try {
    const storage=sqliteStorage(db),key=new Uint8Array(32).fill(29);
    const initialStore=new DurableRoomStore(storage,key,roomId);
    const adapter=DoIncrementalRoomAdapter.initialize(room,initialStore,generation);
    const request=(live:Room,who:string,action:Action,requestId:string)=>({
      generation,clientId:who,reconnectToken:live.getIssuedCredential(who),expectedRevision:live.session!.state.abilityRuntime!.revision,
      requestId,action,
    });
    const use=(live:Room)=>live.getProjection(actorClient).match!.view.legalActions.find(
      a=>a.type==='activate_ability'&&a.cardInstanceId===tool&&a.abilityId===ability);
    const commit=(live:Room)=>live.session!.state.abilityRuntime!.events.filter(e=>e.type==='public_tool_v1_commit'&&e.abilityId===ability);
    const card=(live:Room,id:string)=>live.session!.state.cards.find(c=>c.instanceId===id)!;
    const vp=(live:Room)=>live.session!.state.players.find(p=>p.id===teacher)!.vp;
    const hands=(live:Room,id:string)=>live.session!.state.cards.filter(c=>c.ownerPlayerId===id&&c.zone==='hand');
    const view=(live:Room,client:string)=>live.getProjection(client).match!.view;
    const pick=(live:Room,who:string)=>{
      const choice=view(live,who).legalActions.find(a=>a.type==='choose_target');
      if(choice?.type!=='choose_target')throw Error('Missing native Grimoire target');
      return choice;
    };
    const reopen=()=>{
      const cold=createMatchRoom({ ...config, startingMasterIds: config.startingMasterIds, startingServantIds: config.startingServantIds });
      const coldStore=new DurableRoomStore(storage,key,roomId);
      const service=DoIncrementalRoomAdapter.open(cold,coldStore,generation,new DoArchiveReader(storage,key,roomId));
      return {cold,service};
    };

    // Real seven-seat opening and normal first-round turns, no fixture phase,
    // hand, source state, receipt, deck membership or archive mutation.
    for(let index=0;index<100&&!use(room);index++){
      const projections=seats.map(id=>room.getProjection(id));
      const pending=projections.find(p=>p.match!.view.legalActions.some(a=>
        ['choose_target','decline_this_window','resolve_response'].includes(a.type)));
      const match=projections[0]!.match!;
      if(match.directives.some(d=>d.status==='pending'))throw Error('Host directive during native Grimoire setup');
      const turn=pending??projections.find(p=>p.viewer.playerId===match.priorityPlayerId);
      if(!turn)throw Error('Missing current native priority seat');
      const who=turn.viewer.clientId,{phase,view:{legalActions}}=turn.match!;
      const choice=legalActions.find(a=>a.type==='choose_target');
      let command:Command|undefined;
      if(choice?.type==='choose_target')command={type:'choose_target',decisionId:choice.decisionId,selectedIds:choice.candidates.slice(0,choice.min)};
      else command=(legalActions.find(a=>a.type==='decline_this_window')??legalActions.find(a=>a.type==='resolve_response')??
        (phase==='advance'?(legalActions.find(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop')??legalActions.find(a=>a.type==='deploy_player')):
        phase==='action'?(legalActions.find(a=>a.type==='skip_normal_move')??legalActions.find(a=>a.type==='normal_move')??
          legalActions.find(a=>a.type==='confirm_staged_attack')??legalActions.find(a=>a.type==='complete_empty_regular_play')??
          legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&card(room,a.cardInstanceId).zone==='hand')??
          legalActions.find(a=>a.type==='stage_attack_card'&&card(room,a.cardInstanceId).zone==='hand')??
          legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown)??legalActions.find(a=>a.type==='stage_attack_card')):undefined)) as Command|undefined;
      adapter.submit(request(room,who,command?{kind:'command',command}:{kind:'end_turn'},'native-turn-'+index));
      if(room.session!.state.round.roundNumber!==1)throw Error('Grimoire not offered before first battle');
    }
    const offer=use(room);
    expect(offer).toBeDefined();
    expect(room.session!.state.round).toMatchObject({activePhase:'action',prioritySeat:6,roundNumber:1});
    const membership=room.session!.state.abilityRuntime!.openingDeckMembership;
    expect(membership?.status).toBe('finalized');
    if(membership?.status!=='finalized')throw Error('No authentic opening membership');
    const oldHand=hands(room,actor).length,oldOwnerHand=hands(room,teacher).length,oldVp=vp(room);
    expect(oldHand).toBeGreaterThanOrEqual(2);expect(oldOwnerHand).toBeGreaterThan(0);
    expect(commit(room)).toHaveLength(0);

    adapter.submit(request(room,actorClient,{kind:'command',command:offer! as Command},'open-grimoire'));
    const chooseFirst=pick(room,actorClient),first=chooseFirst.candidates[0]!;
    expect(card(room,first).zone).toBe('hand');expect(membership.membersByPlayer[actor]).toContain(first);
    adapter.submit(request(room,actorClient,{kind:'command',command:{type:'choose_target',decisionId:chooseFirst.decisionId,selectedIds:[first]}},'first-hand-cost'));
    const chooseSecond=pick(room,actorClient),second=chooseSecond.candidates.find(id=>id!==first)!;
    expect(second).toBeDefined();expect(card(room,second).zone).toBe('hand');expect(membership.membersByPlayer[actor]).toContain(second);
    const pay=request(room,actorClient,{kind:'command',command:{type:'choose_target',decisionId:chooseSecond.decisionId,selectedIds:[second]}},'second-hand-cost');
    const paid=adapter.submit(pay);
    expect([card(room,first).zone,card(room,second).zone]).toEqual(['discard','discard']);
    expect(hands(room,actor)).toHaveLength(oldHand-2);
    expect(vp(room)).toBe(oldVp+1);
    expect(commit(room)).toHaveLength(1);
    expect(commit(room)[0]).toMatchObject({playerId:teacher,controllerId:actor,sourceCardId:tool});
    const search=pick(room,actorClient),target=search.candidates.find(id=>card(room,id).zone==='deck')!;
    expect(search.decisionId).toMatch(/^public-tool-book-search-/);
    expect(search.min).toBe(1);expect(search.max).toBe(1);
    expect(search.candidates).toEqual(expect.arrayContaining([first,second]));
    expect(target).toBeDefined();expect(membership.membersByPlayer[actor]).toContain(target);
    expect(search.candidates.every(id=>membership.membersByPlayer[actor]!.includes(id)&&
      card(room,id).ownerPlayerId===actor&&['deck','discard'].includes(card(room,id).zone))).toBe(true);
    expect(view(room,actorClient).pendingDecision?.candidates).toEqual(search.candidates);

    const viewers=[actorClient,host,watcher.id];
    const credentials=viewers.map(id=>room.getIssuedCredential(id));
    const snapshots=viewers.map(id=>wire(room.getProjection(id)));
    const privateDeckIds=search.candidates.filter(id=>card(room,id).zone==='deck');
    expect(privateDeckIds.length).toBeGreaterThan(0);
    for(const projection of snapshots.slice(1)){
      expect(projection.match.view.pendingDecision).toBeUndefined();
      expect(projection.match.interactionWindows).toEqual([]);
      const raw=JSON.stringify(projection);
      for(const id of privateDeckIds)expect(raw).not.toContain(JSON.stringify(id));
      expect(raw).not.toContain('membersByPlayer');
    }
    const history=(live:Room)=>wire({events:live.session!.state.abilityRuntime!.events,processed:live.session!.state.abilityRuntime!.processedEvents,
      log:live.session!.state.log,logs:live.session!.logs});
    const paidHistory=history(room);
    const noDrawCount=(live:Room)=>live.session!.state.abilityRuntime!.events.filter(e=>e.type==='cards_drawn'||e.type==='card_drawn').length;
    const draws=noDrawCount(room);
    const {cold,service}=reopen(); // new room, store, archive reader, HMAC-authenticated execution boundary
    expect(history(cold)).toEqual(paidHistory);
    expect(viewers.map((id,i)=>wire(service.project(generation,id,credentials[i]!)))).toEqual(snapshots);
    expect(service.submit(pay)).toEqual({...paid,duplicate:true});
    expect(history(cold)).toEqual(paidHistory);
    expect(() => service.submit(request(cold,host,{kind:'command',command:{type:'choose_target',decisionId:search.decisionId,selectedIds:[target]}},'wrong-seat'))).toThrow();
    expect(() => service.submit(request(cold,watcher.id,{kind:'command',command:{type:'choose_target',decisionId:search.decisionId,selectedIds:[target]}},'wrong-role'))).toThrow();
    expect(history(cold)).toEqual(paidHistory);
    const selection=request(cold,actorClient,{kind:'command',command:{type:'choose_target',decisionId:search.decisionId,selectedIds:[target]}},'search-original');
    const selected=service.submit(selection);
    expect(service.submit(selection)).toEqual({...selected,duplicate:true});
    expect(card(cold,target).zone).toBe('hand');
    expect(hands(cold,actor)).toHaveLength(oldHand-1);
    expect(noDrawCount(cold)).toBe(draws);
    expect(vp(cold)).toBe(oldVp+1);expect(commit(cold)).toHaveLength(1);

    const last=pick(cold,host),discard=last.candidates[0]!;
    expect(last.decisionId).toMatch(/^public-tool-book-owner-discard-/);
    expect(hands(cold,teacher)).toHaveLength(oldOwnerHand);
    expect(card(cold,discard)).toMatchObject({ownerPlayerId:teacher,zone:'hand'});
    expect(view(cold,actorClient).pendingDecision).toBeUndefined();
    expect(view(cold,watcher.id).pendingDecision).toBeUndefined();
    const ownerHistory=history(cold),ownerSnapshots=viewers.map(id=>wire(cold.getProjection(id)));
    for(const projection of [ownerSnapshots[0],ownerSnapshots[2]]){
      expect(projection.match.interactionWindows).toEqual([]);
      expect(JSON.stringify(projection)).not.toContain(JSON.stringify(discard));
    }
    const secondCold=reopen();
    expect(history(secondCold.cold)).toEqual(ownerHistory);
    expect(viewers.map((id,i)=>wire(secondCold.service.project(generation,id,credentials[i]!)))).toEqual(ownerSnapshots);
    const finalRequest=request(secondCold.cold,host,{kind:'command',command:{type:'choose_target',decisionId:last.decisionId,selectedIds:[discard]}},'owner-discard');
    const completed=secondCold.service.submit(finalRequest);
    expect(secondCold.service.submit(finalRequest)).toEqual({...completed,duplicate:true});
    expect(secondCold.cold.session!.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(card(secondCold.cold,discard).zone).toBe('discard');
    expect(hands(secondCold.cold,teacher)).toHaveLength(oldOwnerHand-1);
    expect(hands(secondCold.cold,actor)).toHaveLength(oldHand-1);
    expect(vp(secondCold.cold)).toBe(oldVp+1);expect(commit(secondCold.cold)).toHaveLength(1);
    const completedHistory=history(secondCold.cold);
    const final=reopen();
    expect(history(final.cold)).toEqual(completedHistory);
    expect(final.service.submit(finalRequest)).toEqual({...completed,duplicate:true});
    expect(final.service.submit(selection)).toEqual({...selected,duplicate:true});
    expect(history(final.cold)).toEqual(completedHistory);
    expect(vp(final.cold)).toBe(oldVp+1);expect(commit(final.cold)).toHaveLength(1);
  } finally { db.close(); }
},90000);

import { initializeActionTurns } from '@fd/rules/ability-interpreter';
import { readPhysicalEventDeck, writePhysicalEventDeck } from '../../../../packages/rules/src/ability/borrowed-event-identity';
import { IDLE_REST } from '../../../../packages/rules/src/ability/event-reward-routing';

it('persists an actual committed double-dark Burn opportunity through SQLite cold recovery and consumes the current Crest cost once',()=>{
  const seats=Array.from({length:7},(_,i)=>'burn-seat-'+(i+1)),host=seats[0]!,burned=seats[1]!;
  const roomId='tokiomi-burn-do',generation='tokiomi-burn-generation';
  const config={roomId,hostClientId:host,seed:17,preserveRosterOrder:true,manualAiSteps:true,emptySeats:true,
    eventPoolId:'event-set.midsummer',autoSkipAiHostDirectives:true,persistenceSecret:createOpponentCloseToOnePersistenceSecret(),
    startingMasterIds:['master.tokiomi','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
    startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']};
  const room=createMatchRoom({ ...config, startingMasterIds: config.startingMasterIds, startingServantIds: config.startingServantIds });
  for(const [i,id] of seats.entries()){if(i)room.joinRoom({clientId:id,displayName:id,role:'player'});room.selectSeat(id,i+1);}
  const observer=room.joinRoom({clientId:'burn-observer',displayName:'Observer',role:'spectator'});
  room.startMatch(host);
  const s=room.session!;
  expect(s.replay).toHaveLength(2);expect(s.state.round.activePhase).toBe('preparation');
  expect(s.state.abilityRuntime!.openingDeckMembership?.status).toBe('finalized');
  // Bounded genesis fixture. All persisted Fire, grant, battle, round transition,
  // ordinary dark-play and removal receipts below are genuine adapter commands.
  Object.assign(s.state.round,{activePhase:'action',prioritySeat:1,startingSeat:1});initializeActionTurns(s.state);
  for(const player of s.state.players){player.locationId=player.id==='p1'||player.id==='p2'?'miyama_town':player.seat<=5?'shinto':'magic_workshop';player.mana=12;}
  const physicalDeck=readPhysicalEventDeck(s.state),idleIndex=physicalDeck.findIndex(e=>e.eventCardId===IDLE_REST);
  expect(idleIndex).toBeGreaterThanOrEqual(0);
  const [idle]=physicalDeck.splice(idleIndex,1);writePhysicalEventDeck(s.state,[idle!,...physicalDeck]);
  const ownerPair=s.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&s.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
  expect(ownerPair).toHaveLength(2);
  const shakespeare=s.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  const fire=s.state.cards.find(c=>c.definitionId==='master.tokiomi.skill.fire-blast')!;
  expect(fire).toBeDefined();
  const marks=(live:Room)=>live.session!.getPlayerView('p2').players.find(p=>p.id==='p2')?.tokens?.find(t=>t.id==='tokiomi.burn')?.stacks??0;
  const db=new DatabaseSync(':memory:');
  try{
    const storage=sqliteStorage(db),key=new Uint8Array(32).fill(30),store=new DurableRoomStore(storage,key,roomId);
    const service=DoIncrementalRoomAdapter.initialize(room,store,generation);
    const request=(live:Room,who:string,command:Command,requestId:string)=>({
      generation,clientId:who,reconnectToken:live.getIssuedCredential(who),requestId,
      expectedRevision:live.session!.state.abilityRuntime!.revision,action:{kind:'command' as const,command},
    });
    const submit=(who:string,command:Command,id:string)=>service.submit(request(room,who,command,id));
    submit(host,{type:'skip_normal_move'},'owner-move');
    submit(host,{type:'activate_ability',cardInstanceId:shakespeare.instanceId,abilityId:'sc-shakespeare-2.role-reversal'},'owner-crest');
    submit(host,{type:'stage_attack_card',cardInstanceId:ownerPair[0]!.instanceId,faceDown:false},'owner-first');
    submit(host,{type:'stage_attack_card',cardInstanceId:ownerPair[1]!.instanceId,faceDown:true},'owner-second');
    submit(host,{type:'stage_attack_card',cardInstanceId:fire.instanceId,faceDown:false},'owner-fire');
    submit(host,{type:'confirm_staged_attack'},'owner-confirm');
    let fired=false;let reached=false;
    for(let i=0;i<150;i++){
      const projections=seats.map(id=>room.getProjection(id)),match=projections[0]!.match!;
      if(room.session!.state.round.roundNumber>2)throw Error('Round 2 reached no Burn removal opportunity');
      const pending=projections.find(p=>p.match!.view.legalActions.some(a=>['choose_target','decline_this_window','resolve_response'].includes(a.type)));
      if(match.directives.some(d=>d.status==='pending'))throw Error('Host directive during Burn setup');
      if(!pending&&!['preparation','advance','action','battle'].includes(match.phase)){
        expect(service.stepAi({generation,expectedRevision:room.session!.state.abilityRuntime!.revision,requestId:'burn-scheduler-'+i})).toBeDefined();
        continue;
      }
      const turn=pending??projections.find(p=>p.viewer.playerId===match.priorityPlayerId);
      if(!turn)throw Error('Missing native priority');
      const who=turn.viewer.clientId,{phase,view:{legalActions}}=turn.match!;
      const trigger=legalActions.find(a=>a.type==='activate_ability'&&a.cardInstanceId===fire.instanceId&&a.abilityId==='tokiomi.fire-blast.burn');
      if(trigger?.type==='activate_ability'&&!fired){submit(who,trigger,'owner-burn');fired=true;expect(marks(room)).toBe(1);continue;}
      if(room.session!.state.round.roundNumber===2&&phase==='action'&&who===burned&&!pending){
        const move=legalActions.find(a=>a.type==='skip_normal_move');if(move)submit(who,move,'burned-move');
        expect(marks(room)).toBe(1);expect(room.session!.state.eventPlacements).toContainEqual(expect.objectContaining({eventCardId:IDLE_REST,locationId:'miyama_town'}));
        reached=true;break;
      }
      const choice=legalActions.find(a=>a.type==='choose_target');let command:Command|undefined;
      const inHand=(id:string)=>room.session!.state.cards.some(c=>c.instanceId===id&&c.zone==='hand');
      if(choice?.type==='choose_target')command={type:'choose_target',decisionId:choice.decisionId,selectedIds:choice.candidates.slice(0,choice.min)};
      else command=(legalActions.find(a=>a.type==='decline_this_window')??legalActions.find(a=>a.type==='resolve_response')??
        (phase==='advance'?(legalActions.find(a=>a.type==='deploy_player'&&a.locationId===(who===host||who===burned?'miyama_town':'magic_workshop'))??legalActions.find(a=>a.type==='deploy_player')):
        phase==='action'?(legalActions.find(a=>a.type==='skip_normal_move')??legalActions.find(a=>a.type==='normal_move')??
          legalActions.find(a=>a.type==='confirm_staged_attack')??legalActions.find(a=>a.type==='complete_empty_regular_play')??
          legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&inHand(a.cardInstanceId))??
          legalActions.find(a=>a.type==='stage_attack_card'&&inHand(a.cardInstanceId))??legalActions.find(a=>a.type==='stage_attack_card')):undefined)) as Command|undefined;
      if(command)submit(who,command,'burn-setup-'+i);
      else service.submit({generation,clientId:who,reconnectToken:room.getIssuedCredential(who),expectedRevision:room.session!.state.abilityRuntime!.revision,requestId:'burn-setup-'+i,action:{kind:'end_turn'}});
    }
    expect(fired).toBe(true);expect(reached).toBe(true);
    const pair=room.session!.state.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone==='hand'&&room.session!.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
    expect(pair).toHaveLength(2);expect(room.session!.state.players.find(p=>p.id==='p2')!.mana).toBeGreaterThanOrEqual(2);
    for(const [i,c] of pair.entries())submit(burned,{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:true},'burn-stage-'+i);
    expect(room.session!.state.abilityRuntime!.pendingDecision).toBeUndefined();
    const confirm=request(room,burned,{type:'confirm_staged_attack'},'burn-commit');
    const committed=service.submit(confirm);
    const pending=room.session!.state.abilityRuntime!.pendingDecision!;
    expect(pending.context.sourceCardId).toBe('');expect(pending.candidates).toEqual(['remove','keep']);
    expect(pending.tokiomiBurnRemoval?.version).toBe(1);
    const ids=[burned,host,observer.id],credentials=ids.map(id=>room.getIssuedCredential(id));
    const before=ids.map(id=>wire(room.getProjection(id)));
    for(const other of before.slice(1)){
      expect(other.match.view.pendingDecision).toBeUndefined();expect(other.match.interactionWindows).toEqual([]);
      for(const c of pair)expect(JSON.stringify(other)).not.toContain(JSON.stringify(c.instanceId));
    }
    const cold=createMatchRoom({ ...config, startingMasterIds: config.startingMasterIds, startingServantIds: config.startingServantIds }),reopened=DoIncrementalRoomAdapter.open(cold,new DurableRoomStore(storage,key,roomId),
      generation,new DoArchiveReader(storage,key,roomId));
    expect(ids.map((id,i)=>wire(reopened.project(generation,id,credentials[i]!)))).toEqual(before);
    expect(reopened.submit(confirm)).toEqual({...committed,duplicate:true});
    const payment=request(cold,burned,{type:'choose_target',decisionId:pending.id,selectedIds:['remove']},'burn-pay');
    const priorMana=cold.session!.state.players.find(p=>p.id==='p2')!.mana;
    expect(()=>reopened.submit(request(cold,host,{type:'choose_target',decisionId:pending.id,selectedIds:['remove']},'burn-wrong-seat'))).toThrow();
    const completed=reopened.submit(payment);
    expect(reopened.submit(payment)).toEqual({...completed,duplicate:true});
    expect(cold.session!.state.players.find(p=>p.id==='p2')!.mana).toBe(priorMana-2);expect(marks(cold)).toBe(0);
    expect(cold.session!.state.abilityRuntime!.events.filter(e=>e.type==='tokiomi_burn_v1_settled')).toHaveLength(1);
    const final=createMatchRoom({ ...config, startingMasterIds: config.startingMasterIds, startingServantIds: config.startingServantIds }),again=DoIncrementalRoomAdapter.open(final,new DurableRoomStore(storage,key,roomId),
      generation,new DoArchiveReader(storage,key,roomId));
    expect(again.submit(payment)).toEqual({...completed,duplicate:true});
    expect(final.session!.state.abilityRuntime!.events).toEqual(cold.session!.state.abilityRuntime!.events);
    expect(marks(final)).toBe(0);expect(final.session!.state.abilityRuntime!.pendingDecision).toBeUndefined();
  }finally{db.close();}
},90000);
