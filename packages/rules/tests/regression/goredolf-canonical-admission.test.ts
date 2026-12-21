import { expect, it } from 'vitest';
import content from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

const id='master.goredolf', fist=id+'.deck.fist';
const admissionTimeout=20000;
const auth={persistenceSecret:'goredolf-canonical-admission',persistenceScope:'goredolf-canonical-admission-test'};

async function canonicalPack() {
  const pack=content.rules as unknown as NonNullable<ReturnType<typeof createMatchSession>['state']['abilityRuntime']>['pack'] &
    Pick<typeof content.rules,'characters'|'decks'>;
  const officers=[id,'master.kiritsugu',...Object.values(pack.characters).filter(c=>c.kind==='master'&&
    c.id!==id&&c.id!=='master.kiritsugu').slice(0,5).map(c=>c.id)];
  const create=(servant:string,reverse=false)=>{
    const other='servant.jaguarman';
    const servants=[servant,other,...Object.values(pack.characters).filter(c=>c.kind==='servant'&&
      c.id!==servant&&c.id!==other&&pack.decks[c.id]?.length===12).slice(0,5).map(c=>c.id)];
    const masters=[...officers];
    if(reverse) {
      [servants[0],servants[1]]=[servants[1]!,servants[0]!];
      [masters[0],masters[1]]=[masters[1]!,masters[0]!];
    }
    return createMatchSession({...auth,seed:17,preserveRosterOrder:true,startingMasterIds:masters,startingServantIds:servants,
      humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  };
  const restore=(room:ReturnType<typeof create>)=>restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth);
  return {pack,create,restore};
}

it.each([false,true])('uses the complete archive with native mandatory openings, reverse=%s',async reverse=>{
  const {create,restore}=await canonicalPack();
  let room=create('servant.medea',reverse);
  const owner=room.state.players.find(p=>p.masterCardId===id)!;
  expect(owner.servantCardId).toBe('servant.medea');
  expect(owner.mana).toBe(4);
  const expected=reverse?['magus-killer.setup','goredolf.opening']:['goredolf.opening','magus-killer.setup'];
  for(const abilityId of expected) {
    const opening=room.state.abilityRuntime!.pendingDecision!;
    expect(opening.context.abilityId).toBe(abilityId);
    expect(opening.min).toBe(1);
    expect(room.state.cards.filter(c=>c.zone==='hand')).toHaveLength(0);
    for(const viewer of ['p1','p2','spectator']) {
      expect(room.getClientProjection(viewer).interactionWindows.some(w=>w.id===opening.id)).toBe(viewer===opening.controllerId);
    }
    if(abilityId==='goredolf.opening') {
      const projected=room.getClientProjection(opening.controllerId).interactionWindows.find(w=>w.id===opening.id)!;
      expect(projected.abilityId).toBe(abilityId);
      expect(projected.candidates?.map(c=>c.id)).toEqual([...opening.candidates].sort());
      expect(projected.candidates?.every(c=>c.kind==='card'&&c.zone==='deck'&&c.label!==c.id&&c.label.length>0)).toBe(true);
      for(const c of projected.candidates??[]) {
        expect(c.label).toBe(room.state.abilityRuntime!.pack.cards[room.state.cards.find(x=>x.instanceId===c.id)!.definitionId]!.name);
        for(const other of ['p1','p2','spectator'].filter(v=>v!==opening.controllerId)) {
          expect(JSON.stringify(room.getClientProjection(other).interactionWindows)).not.toContain(c.id);
        }
      }
    }
    room=restore(room);
    const choice={type:'choose_target' as const,decisionId:opening.id,selectedIds:[opening.candidates[0]!]};
    const selected=room.dispatchPlayerAction(opening.controllerId,choice);
    expect(selected.ok,JSON.stringify(selected.rejection)).toBe(true);
    expect(room.dispatchPlayerAction(opening.controllerId,choice).ok).toBe(false);
  }
  expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(room.state.cards.filter(c=>c.zone==='hand'&&c.ownerPlayerId===owner.id)).not.toHaveLength(0);
  room=restore(room);
  expect(room.state.cards.filter(c=>c.definitionId===fist&&c.ownerPlayerId===owner.id)).toHaveLength(2);
  expect(room.state.cards.filter(c=>c.definitionId==='master.kiritsugu.deck.origin-bullet')).toHaveLength(1);
},admissionTimeout);

it('uses a native untied servant deck without an opening choice, preserving exact replacements',async()=>{
  const {create,restore,pack}=await canonicalPack();
  const rank=(defId:string)=>pack.cards[defId]?.cardType==='basic_attack'?pack.cards[defId]?.cardFace.basePower??-1:-1;
  const servant=Object.values(pack.characters).find(c=>{
    if(c.kind!=='servant'||c.id==='servant.jaguarman'||pack.decks[c.id]?.length!==12) return false;
    const powers=pack.decks[c.id]!.map(rank).sort((a,b)=>b-a);
    return powers[1]!>powers[2]!&&powers[1]!>=0;
  })!;
  expect(servant).toBeDefined();
  let room=create(servant.id);
  const d=room.state.abilityRuntime!.pendingDecision!;
  expect(d.context.abilityId).toBe('magus-killer.setup');
  expect(room.state.cards.filter(c=>c.zone==='hand')).toHaveLength(0);
  const original=room.state.cards.filter(c=>c.definitionId===fist);
  expect(original).toHaveLength(2);
  expect(original.map(c=>rank(c.instanceId.replace(/^p1-/,'').replace(/-\d+$/,''))).sort()).toEqual(pack.decks[servant.id]!.map(rank).sort((a,b)=>b-a).slice(0,2).sort());
  room=restore(room);
  expect(room.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:[d.candidates[0]!]}).ok).toBe(true);
  expect(room.state.cards.filter(c=>c.definitionId===fist).map(c=>c.instanceId)).toEqual(original.map(c=>c.instanceId));
  expect(room.state.cards.filter(c=>c.zone==='hand'&&c.ownerPlayerId==='p1')).not.toHaveLength(0);
},admissionTimeout);
it('keeps a signed Resolve commitment but accepts a formal Jaguarman pull',async()=>{
  const {create,restore}=await canonicalPack();
  let room=create('servant.medea');
  const proceed=()=>{
    for(let attempt=0;attempt<12&&room.state.abilityRuntime!.pendingDecision;attempt++){
      const d=room.state.abilityRuntime!.pendingDecision!;
      const chosen=room.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
      expect(chosen.ok,JSON.stringify(chosen.rejection)).toBe(true);
    }
  };
  proceed();
  expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
  const { advanceAbilityPhase }=await import('../../src/ability/interpreter');
  for(const p of room.state.players) p.locationId='recon';
  room.state.players[0]!.locationId='miyama_town';
  room.state.players[1]!.locationId='shinto';
  room.state.eventPlacements=[];room.state.currentSituationModifiers=[];
  room.state.modeState={...room.state.modeState,closedLocations:[],currentSituationIsClimax:false};
  const source=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===id+'.skill.s2')!;
  advanceAbilityPhase(room.state,'advance',1);
  room.state.round.prioritySeat=1;
  const declared=room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'goredolf.resolve'});
  expect(declared.ok,JSON.stringify(declared.rejection)).toBe(true);
  room=restore(room);
  const s=room.state;
  advanceAbilityPhase(s,'action',1);
  s.round.prioritySeat=1;
  expect(room.dispatchPlayerAction('p1',{type:'normal_move',locationId:'shinto'}).ok).toBe(false);
  expect(s.players[0]!.locationId).toBe('miyama_town');
  s.round.prioritySeat=2;
  const claw=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.jaguarman.skill.sc-jaguarman-3')!;
  expect(claw).toBeDefined();
  claw.zone='attack_area';claw.visibility={scope:'public'};
  s.abilityRuntime!.cardState[claw.instanceId]={active:true,faceDown:false,playedRound:1};
  const command={type:'activate_ability' as const,cardInstanceId:claw.instanceId,abilityId:'sc-jaguarman-3.pull'};
  expect(room.getClientProjection('p2').view.legalActions).toContainEqual(expect.objectContaining(command));
  const opened=room.dispatchPlayerAction('p2',command);
  expect(opened.ok,JSON.stringify(opened.rejection)).toBe(true);
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toContain('p1');
  for(const viewer of ['p1','p2','spectator']) {
    expect(room.getClientProjection(viewer).interactionWindows.some(w=>w.id===d.id)).toBe(viewer==='p2');
  }
  room=restore(room);
  const move={type:'choose_target' as const,decisionId:d.id,selectedIds:['p1']};
  const moved=room.dispatchPlayerAction('p2',move);
  expect(moved.ok,JSON.stringify(moved.rejection)).toBe(true);
  expect(room.state.players[0]!.locationId).toBe('shinto');
  expect(room.dispatchPlayerAction('p2',move).ok).toBe(false);
},admissionTimeout);


it('grants the archived ascension with the actual Shakespeare skill and restores its permanent bonus',async()=>{
  const {create,restore}=await canonicalPack();
  let room=create('servant.shakespeare');
  for(let attempt=0;attempt<12&&room.state.abilityRuntime!.pendingDecision;attempt++){
    const d=room.state.abilityRuntime!.pendingDecision!;
    expect(room.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}).ok).toBe(true);
  }
  expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
  const {advanceAbilityPhase,calculateCardPower}=await import('../../src/ability/interpreter');
  const s=room.state;
  advanceAbilityPhase(s,'action',1);
  s.round.prioritySeat=1;
  const provider=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  const ascension=id+'.skill.ascension';
  expect(s.cards.some(c=>c.definitionId===ascension)).toBe(false);
  const cmd={type:'activate_ability' as const,cardInstanceId:provider.instanceId,abilityId:'sc-shakespeare-2.role-reversal'};
  const granted=room.dispatchPlayerAction('p1',cmd);
  expect(granted.ok,JSON.stringify(granted.rejection)).toBe(true);
  expect(s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId===ascension)).toHaveLength(1);
  const physical=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===fist)!;
  physical.zone='attack_area';physical.visibility={scope:'public'};
  s.abilityRuntime!.cardState[physical.instanceId]={active:true,faceDown:false,playedRound:1};
  room=restore(room);
  expect(calculateCardPower(room.state,physical.instanceId,0).value).toBe(8);
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='goredolf_resolve_committed')).toBe(false);
  expect(room.dispatchPlayerAction('p1',cmd).ok).toBe(false);
},admissionTimeout);

it('deals Goredolf through the real seven-player room draft and starts exactly one opening',async()=>{
  const {createMatchRoom,restoreMatchRoom}=await import('../../src/match-room');
  const clients=['host','guest-2','guest-3','guest-4','guest-5','guest-6','guest-7'];
  for(let seed=1;seed<=40;seed++){
    const room=createMatchRoom({roomId:'goredolf-draft-'+seed,seed,emptySeats:true,hostClientId:'host'});
    for(let i=1;i<clients.length;i++){
      const clientId=clients[i]!;
      room.joinRoom({clientId,displayName:clientId});
      room.selectSeat(clientId,i+1);
      room.setSeatReady(clientId,true);
    }
    room.startDraft('host',{masterChoiceCount:4});
    const clientId=clients.find(c=>room.getProjection(c).draft!.myDraft!.masterChoices.includes(id));
    if(!clientId) continue;
    for(const actor of clients){
      const offer=room.getProjection(actor).draft!.myDraft!;
      room.pickDraftMaster(actor,actor===clientId?id:offer.masterChoices.find(m=>m!=='master.kiritsugu'&&m!=='master.sion')??offer.masterChoices[0]!);
      room.pickDraftServant(actor,offer.servantChoices[0]!);
    }
    const resumed=restoreMatchRoom(room.serializeRoom(),room.getPersistenceContext());
    const session=resumed.session!;
    const owner=session.state.players.find(p=>p.masterCardId===id)!;
    expect(owner.id).toBe('p'+(clients.indexOf(clientId)+1));
    for(let attempt=0;attempt<15&&session.state.abilityRuntime!.pendingDecision;attempt++){
      const d=session.state.abilityRuntime!.pendingDecision!;
      const result=session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
      expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
    }
    expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(session.state.cards.filter(c=>c.definitionId===fist&&c.ownerPlayerId===owner.id)).toHaveLength(2);
    return;
  }
  throw new Error('Could not draft Goredolf through the production roster');
},admissionTimeout);
