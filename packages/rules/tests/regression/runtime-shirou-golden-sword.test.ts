import { expect,it } from 'vitest';
import { advanceAbilityPhase, calculateCardPower } from '../../src/index';
import { restoreMatchSession } from '../../src/match-session';
import type { CardInstance } from '../../src/schema/card';
import { activate, createPostOpeningSession, dispatch, humans, player, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const master='master.shirou-emiya', sword=master+'.skill.ascension';
const provider='servant.shakespeare.skill.sc-shakespeare-2', combat='shirou.golden-sword.climax';
const persist={persistenceSecret:'shirou-ascension-candidate',persistenceScope:'shirou-ascension-candidate'};
function setup() {
 const session=createPostOpeningSession({eventPoolId:'event-set.moon_holy_grail',...persist,humanPlayerIds:humans,preserveRosterOrder:true,
  startingMasterIds:[master,...referenceSevenMasters.slice(1)],startingServantIds:['servant.shakespeare',...referenceSevenServants.slice(1)]});
 const s=session.state, r=s.abilityRuntime!;
 s.round.activePhase='action'; s.round.prioritySeat=player(session,'p1').seat; s.eventPlacements=[]; s.currentSituationModifiers=[];
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],currentSituationIsClimax:false});
 for(const p of s.players)p.locationId=p.id==='p1'||p.id==='p2'?'shinto':'miyama_town';
 player(session,'p1').mana=16;
 const grant=s.cards.find(c=>c.definitionId===provider&&c.ownerPlayerId==='p1')!.instanceId;
 function add(instanceId:string,definitionId:string,ownerPlayerId:string,zone:CardInstance['zone']){
  s.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId}});
  if(zone==='attack_area')r.cardState[instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 add('red','basic.strength.2','p1','attack_area');
 add('green','basic.magecraft.2','p1','attack_area');
 add('quick','basic.agility.2','p1','attack_area');
 add('opponent','basic.strength.2','p2','attack_area');
 add('ordinary','basic.agility.2','p1','hand');
 dispatch(session,'p1',{type:'skip_normal_move'});
 const unlock=r.pack.cards[provider]!.abilities.find(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension'))!;
 return {session,s,unlock,grant};
}
it('unlocks and reveals the sword before play and gives only its controller’s strength and agility basics +2',()=>{
 const {session,s,unlock,grant}=setup();
 const ids=['red','green','quick','opponent'];
 const old=ids.map(id=>calculateCardPower(s,id).value);
 activate(session,'p1',grant,unlock.id);
 const row=s.cards.find(c=>c.definitionId===sword)!;
 expect(row).toMatchObject({zone:'skill',visibility:{scope:'public'},generatedBy:grant});
 expect(ids.map(id=>calculateCardPower(s,id).value)).toEqual(old.map((v,i)=>i===0||i===2?v+2:v));
 expect(session.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining({abilityId:combat}));
});
it.each([false,true] as const)('uses the real combat window for sword power (climax %s)',(climax)=>{
 const {session,s,unlock,grant}=setup();
 activate(session,'p1',grant,unlock.id);
 const id=s.cards.find(c=>c.definitionId===sword)!.instanceId;
 const staged=session.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId===id&&!a.faceDown);
 expect(staged).toBeDefined(); dispatch(session,'p1',staged!);
 dispatch(session,'p1',{type:'stage_attack_card',cardInstanceId:'ordinary'});
 dispatch(session,'p1',{type:'confirm_staged_attack'});
 expect(s.cards.find(c=>c.instanceId===id)?.zone).toBe('attack_area');
 Object.assign(s.modeState!,{currentSituationIsClimax:climax});
 advanceAbilityPhase(s,'battle');
 expect(calculateCardPower(s,id).value).toBe(8);
 const action=session.getPlayerView('p1').legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===combat);
 if(!climax){expect(action).toBeUndefined(); return;}
 expect(action).toBeDefined();
 const resumed=restoreMatchSession(session.serializeSession(),persist);
 dispatch(resumed,'p1',action!);
 expect(calculateCardPower(resumed.state,id).value).toBe(12);
 expect(resumed.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining({abilityId:combat}));
 const restored=restoreMatchSession(resumed.serializeSession(),persist);
 expect(calculateCardPower(restored.state,id).value).toBe(12);
});

it.each(['not-played','wrong-round','face-down','no-grant','no-receipt','no-cost-record'] as const)('does not authorize climax on an invalid physical sword (%s)', (mode)=>{
 const {session,s,unlock,grant}=setup();
 activate(session,'p1',grant,unlock.id);
 const row=s.cards.find(c=>c.definitionId===sword)!;
 const id=row.instanceId;
 Object.assign(s.modeState!,{currentSituationIsClimax:true});
 row.zone='attack_area';
 s.abilityRuntime!.cardState[id]={active:true,faceDown:mode==='face-down',
  playedRound:mode==='wrong-round'?0:s.round.roundNumber,
  ...(mode==='not-played'?{}:{playedAtSequence:1,paidManaOnPlay:6})};
 if(mode==='no-grant') delete row.generatedBy;
 if(mode==='no-receipt') s.abilityRuntime!.events=s.abilityRuntime!.events.filter(e=>e.type!=='card_created'||e.cardInstanceId!==id);
 if(mode==='no-cost-record') delete s.abilityRuntime!.cardState[id]!.paidManaOnPlay;
 advanceAbilityPhase(s,'battle');
 const legal=session.getPlayerView('p1').legalActions;
 const rejected=session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:id,abilityId:combat});
 expect({offered:legal.some(a=>a.type==='activate_ability'&&a.abilityId===combat),accepted:rejected.ok}).toEqual({offered:false,accepted:false});
});


it('rejects dark staging and does not treat a historical dark fact as face-up after restore',()=>{
 const {session,s,unlock,grant}=setup();
 activate(session,'p1',grant,unlock.id);
 const row=s.cards.find(c=>c.definitionId===sword)!;
 const id=row.instanceId;
 const dark=session.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId===id&&a.faceDown);
 expect(dark).toBeUndefined();
 const before=JSON.stringify(s.abilityRuntime!.attackPlayFacts);
 expect(session.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:id,faceDown:true}).ok).toBe(false);
 expect(JSON.stringify(s.abilityRuntime!.attackPlayFacts)).toBe(before);
 dispatch(session,'p1',{type:'stage_attack_card',cardInstanceId:id});
 dispatch(session,'p1',{type:'stage_attack_card',cardInstanceId:'ordinary'});
 dispatch(session,'p1',{type:'confirm_staged_attack'});
 const r=s.abilityRuntime!, facts=r.attackPlayFacts!;
 const play=facts.slice().reverse().find(f=>f.instanceId===id)!;
 expect(play).toMatchObject({round:s.round.roundNumber,playerId:'p1',definitionId:sword,faceDown:false});
 // Bounded signed historical fixture: current rules prohibit dark staging. An older dark play fact
 // must nevertheless never become a face-up play merely because the current card was exposed.
 play.faceDown=true;
 r.cardState[id]!.faceDown=false;
 r.cardState[id]!.active=true;
 s.cards.find(c=>c.instanceId===id)!.visibility={scope:'public'};
 Object.assign(s.modeState!,{currentSituationIsClimax:true});
 advanceAbilityPhase(s,'battle');
 const resumed=restoreMatchSession(session.serializeSession(),persist);
 expect(calculateCardPower(resumed.state,id).value).toBe(8);
 const action={type:'activate_ability' as const,cardInstanceId:id,abilityId:combat};
 const offered=resumed.getPlayerView('p1').legalActions.some(a=>a.type===action.type&&a.abilityId===combat);
 expect({offered,accepted:resumed.dispatchPlayerAction('p1',action).ok}).toEqual({offered:false,accepted:false});
});
