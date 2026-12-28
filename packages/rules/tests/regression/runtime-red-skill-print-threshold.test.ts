import {expect,it} from 'vitest';
import {advanceAbilityPhase,cardManaCost,initializeActionTurns} from '../../src/ability/interpreter';
import {hasSakuraCorruptedChalice} from '../../src/ability/sakura-master';
import {createPostOpeningSession,dispatch,humans,player,rejectAtomically} from '../acceptance/seven-roster-test-helpers';

function native(variant:'servant.bb'|'servant.sigurd'){
  const room=variant==='servant.bb'
    ? createPostOpeningSession({seed:67,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.sakura','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.bb','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],randomizeInitialSeats:false})
    : createPostOpeningSession({seed:67,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.sakura','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.sigurd','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],randomizeInitialSeats:false});
  const s=room.state,owner=()=>player(room,'p1');
  advanceAbilityPhase(s,'action',6);
  s.eventPlacements=[];s.currentSituationModifiers=[];s.round.prioritySeat=owner().seat;
  owner().locationId='miyama_town';owner().mana=8;initializeActionTurns(s);
  dispatch(room,'p1',{type:'skip_normal_move'});
  expect(hasSakuraCorruptedChalice(s,'p1')).toBe(false);
  return room;
}
type Room=ReturnType<typeof native>;
const stage=(cardInstanceId:string)=>({type:'stage_attack_card' as const,cardInstanceId,faceDown:false});
function offered(room:Room,id:string){
  return room.getPlayerView('p1').legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===id&&!a.faceDown);
}
function stageDarkHand(room:Room){
  const a=room.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&room.state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));
  expect(a).toBeDefined();dispatch(room,'p1',a!);
}

it('native B.B. Slot Machine is a regular eight-mana skill, still costing five',()=>{
  const room=native('servant.bb'),s=room.state,owner=()=>player(room,'p1');
  const def='servant.bb.skill.sc-bb-2',id='p1-'+def;
  expect(s.cards.find(c=>c.instanceId===id)).toMatchObject({definitionId:def,zone:'skill'});
  expect(s.abilityRuntime!.pack.cards[def]?.cardFace).toMatchObject({cost:5,basePower:5});
  for(const mana of [6,7]){
    owner().mana=mana;
    const visible=offered(room,id),before=structuredClone(s);
    const attempt=room.dispatchPlayerAction('p1',stage(id));
    if(attempt.ok){stageDarkHand(room);dispatch(room,'p1',{type:'confirm_staged_attack'});}
    expect(attempt.ok,JSON.stringify({initial:mana,offered:visible,remaining:owner().mana,paid:s.abilityRuntime!.cardState[id]?.paidManaOnPlay})).toBe(false);
    expect(s).toEqual(before);expect(visible).toBe(false);
  }
  expect(s.abilityRuntime!.pack.cards[def]?.playRequirements).toContainEqual(expect.objectContaining({type:'skill_zone_mana_at_least',value:8}));
  owner().mana=8;expect(offered(room,id)).toBe(true);
  dispatch(room,'p1',stage(id));stageDarkHand(room);dispatch(room,'p1',{type:'confirm_staged_attack'});
  expect(owner().mana).toBe(3);expect(s.abilityRuntime!.cardState[id]?.paidManaOnPlay).toBe(5);
},30000);

it('native Sigurd Ridill still requires actual additional-play context and eight mana, then pays three',()=>{
  const room=native('servant.sigurd'),s=room.state,owner=()=>player(room,'p1');
  const def='servant.sigurd.skill.sc-sigurd-3',id='p1-'+def;
  expect(s.cards.find(c=>c.instanceId===id)).toMatchObject({definitionId:def,zone:'skill'});
  expect(s.abilityRuntime!.pack.cards[def]?.cardFace).toMatchObject({cost:3,basePower:5});
  expect(offered(room,id)).toBe(false);
  rejectAtomically(room,'p1',stage(id));rejectAtomically(room,'p1',{type:'play_card',cardInstanceId:id,faceDown:false});

  // Bounded hand premise uses a real owned basic from this servant's formal deck.
  // All ordinary and appended play facts below are committed through actual commands.
  const zero=s.cards.find(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&cardManaCost(s,c.instanceId)===0)!;
  expect(zero).toBeDefined();
  if(zero.zone==='deck'){zero.zone='hand';zero.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
  owner().mana=6;dispatch(room,'p1',stage(zero.instanceId));stageDarkHand(room);
  for(const mana of [6,7]){
    owner().mana=mana;
    const visible=offered(room,id),before=structuredClone(s);
    const attempt=room.dispatchPlayerAction('p1',stage(id));
    if(attempt.ok)dispatch(room,'p1',{type:'confirm_staged_attack'});
    expect(attempt.ok,JSON.stringify({initial:mana,offered:visible,remaining:owner().mana,paid:s.abilityRuntime!.cardState[id]?.paidManaOnPlay})).toBe(false);
    expect(s).toEqual(before);expect(visible).toBe(false);
  }
  expect(s.abilityRuntime!.pack.cards[def]?.playRequirements).toContainEqual(expect.objectContaining({type:'skill_zone_mana_at_least',value:8}));
  owner().mana=8;expect(offered(room,id)).toBe(true);
  dispatch(room,'p1',stage(id));dispatch(room,'p1',{type:'confirm_staged_attack'});
  expect(s.abilityRuntime!.cardState[id]?.paidManaOnPlay).toBe(3);
  expect(owner().mana).toBe(5);
  expect(s.abilityRuntime!.attackPlayFacts?.filter(f=>f.playerId==='p1'&&f.round===6)).toHaveLength(3);
  expect(s.abilityRuntime!.playCounters?.attacksDeclaredByPlayer.p1).toBe(2);
},30000);
