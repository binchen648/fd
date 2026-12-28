import {expect,it} from 'vitest';
import {advanceAbilityPhase,cardManaCost,initializeActionTurns} from '../../src/ability/interpreter';
import {restoreMatchSession} from '../../src/match-session';
import {createPostOpeningSession,dispatch,humans,player,rejectAtomically} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'native-skill-possession-gate',persistenceScope:'native-skill-possession-gate'};
function native(servant:'servant.amor'|'servant.medusa'|'servant.skadi'|'servant.sigurd'|'servant.sasaki',akiha:boolean){
  expect(akiha).toBe(servant!=='servant.sasaki');
  const room=(()=>{
    switch(servant){
      case 'servant.amor': return createPostOpeningSession({...auth,seed:67,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.akiha','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.amor','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],randomizeInitialSeats:false});
      case 'servant.medusa': return createPostOpeningSession({...auth,seed:67,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.akiha','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.medusa','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],randomizeInitialSeats:false});
      case 'servant.skadi': return createPostOpeningSession({...auth,seed:67,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.akiha','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.skadi','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],randomizeInitialSeats:false});
      case 'servant.sigurd': return createPostOpeningSession({...auth,seed:67,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.akiha','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.sigurd','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],randomizeInitialSeats:false});
      case 'servant.sasaki': return createPostOpeningSession({...auth,seed:67,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.shinji','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.sasaki','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],randomizeInitialSeats:false});
    }
  })();
  const s=room.state;
  advanceAbilityPhase(s,'action',6);
  for(const p of s.players){p.locationId=akiha&&['p1','p2','p3','p4','p5'].includes(p.id)?'miyama_town':p.id==='p1'?'miyama_town':'magic_workshop';p.mana=12;}
  s.eventPlacements=[];s.currentSituationModifiers=[];s.round.prioritySeat=player(room,'p1').seat;
  initializeActionTurns(s);dispatch(room,'p1',{type:'skip_normal_move'});
  return room;
}
type Room=ReturnType<typeof native>;
const stage=(cardInstanceId:string)=>({type:'stage_attack_card' as const,cardInstanceId,faceDown:false});
function offered(room:Room,id:string){return room.getPlayerView('p1').legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===id&&!a.faceDown);}
function stageDarkHand(room:Room){
  const a=room.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&room.state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));
  expect(a).toBeDefined();dispatch(room,'p1',a!);
}
function finishAkihaPayment(room:Room,share:number){
  dispatch(room,'p1',{type:'confirm_staged_attack'});
  for(let i=0;i<share;i++){
    const d=room.state.abilityRuntime!.pendingDecision!;
    expect(d?.target.id).toBe('akiha-mana-payment');expect(d.controllerId).toBe('p1');
    const donor='p'+(i+2);expect(d.candidates).toContain(donor);
    dispatch(room,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[donor]});
  }
  const d=room.state.abilityRuntime!.pendingDecision!;
  expect(d?.target.id).toBe('akiha-mana-payment');expect(d.candidates).toContain('akiha-pay-own-mana');
  dispatch(room,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['akiha-pay-own-mana']});
}

it.each([
  ['servant.amor','servant.amor.skill.sc-amor-3',9],
  ['servant.medusa','servant.medusa.skill.sc-medusa-np',9],
  ['servant.skadi','servant.skadi.skill.sc-skadi-3',10],
  ['servant.sigurd','servant.sigurd.skill.sc-sigurd-1',11],
] as const)('%s %s must personally hold eight, but actual native Akiha payment credit covers the printed price %i', (servant,definitionId,cost)=>{
  const room=native(servant,true),s=room.state,owner=()=>player(room,'p1'),id='p1-'+definitionId;
  expect(s.cards.find(c=>c.instanceId===id)).toMatchObject({zone:'skill',definitionId,ownerPlayerId:'p1'});
  expect(cardManaCost(s,id)).toBe(cost);expect(s.abilityRuntime!.pack.cards[definitionId]!.cardFace.cost).toBe(cost);
  owner().mana=7;const visible=offered(room,id);const before=structuredClone(s);
  const attempt=room.dispatchPlayerAction('p1',stage(id));
  // On the old missing-gate candidate this is an actual illegal staged AND paid play,
  // not merely a reported diagnostic. Every donor is a real eligible native peer.
  if(attempt.ok){stageDarkHand(room);finishAkihaPayment(room,cost-7);}
  expect(attempt.ok,JSON.stringify({visible,mana:owner().mana,paid:s.abilityRuntime!.cardState[id]?.paidManaOnPlay})).toBe(false);
  expect(visible).toBe(false);expect(s).toEqual(before);
  owner().mana=8;expect(offered(room,id)).toBe(true);
  dispatch(room,'p1',stage(id));stageDarkHand(room);
  finishAkihaPayment(room,cost-8);
  expect(owner().mana).toBe(0);expect(s.cards.find(c=>c.instanceId===id)?.zone).toBe('attack_area');
  expect(s.abilityRuntime!.cardState[id]?.paidManaOnPlay).toBe(8);
  const spent=s.abilityRuntime!.manaSpentThisRound!;
  expect(spent.p1).toBe(8);
  for(let i=0;i<cost-8;i++){const donor='p'+(i+2);expect(player(room,donor).mana).toBe(11);expect(spent[donor]).toBe(1);}
},30000);

it('native Sasaki Triple Blade retains two distinct face-up Agility companions, cost 2 and eight possession even after staged restore',()=>{
  let room=native('servant.sasaki',false);const s=room.state,id='p1-servant.sasaki.skill.sc-sasaki-3';
  // Existing real deck has two different zero-cost Agility definitions; this
  // bounded later-action hand premise does not mint cards or bypass actual play.
  const pair=['card.cardq1','card.cardq2'].map(definitionId=>s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===definitionId&&['deck','hand'].includes(c.zone))!);
  for(const c of pair){expect(c).toBeDefined();c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};expect(cardManaCost(s,c.instanceId)).toBe(0);}
  player(room,'p1').mana=7;rejectAtomically(room,'p1',stage(id));
  dispatch(room,'p1',stage(pair[0]!.instanceId));rejectAtomically(room,'p1',stage(id));
  dispatch(room,'p1',stage(pair[1]!.instanceId));
  const visible=offered(room,id),before=structuredClone(s);const attempt=room.dispatchPlayerAction('p1',stage(id));
  if(attempt.ok)dispatch(room,'p1',{type:'confirm_staged_attack'});
  expect(attempt.ok,JSON.stringify({visible,mana:player(room,'p1').mana,paid:s.abilityRuntime!.cardState[id]?.paidManaOnPlay})).toBe(false);
  expect(visible).toBe(false);expect(s).toEqual(before);
  player(room,'p1').mana=8;expect(offered(room,id)).toBe(true);dispatch(room,'p1',stage(id));
  room=restoreMatchSession(room.serializeSession(),auth);
  // Bounded change of current funds after restoring the genuine staged command.
  // Confirmation must perform the same live possession check, not trust the old preview.
  player(room,'p1').mana=7;rejectAtomically(room,'p1',{type:'confirm_staged_attack'});
  player(room,'p1').mana=8;dispatch(room,'p1',{type:'confirm_staged_attack'});
  expect(player(room,'p1').mana).toBe(6);expect(room.state.abilityRuntime!.cardState[id]?.paidManaOnPlay).toBe(2);
  expect(room.state.abilityRuntime!.attackPlayFacts?.filter(f=>f.playerId==='p1'&&f.round===6)).toHaveLength(3);
},30000);
