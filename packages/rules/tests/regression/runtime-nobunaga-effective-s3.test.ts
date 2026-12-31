import { expect,it } from 'vitest';
import { advanceAbilityPhase,initializeActionTurns,processAbilityEvent } from '../../src/ability/interpreter';
import { hasEffectDefeat } from '../../src/ability/effect-defeat';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { restoreMatchSession } from '../../src/match-session';
import { createPostOpeningSession,dispatch,humans,playPair } from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'nobu-effective-s3-native',persistenceScope:'nobu-effective-s3-native'};
const NOB='p2-servant.nobunaga.skill.sc-nobunaga-3',GATE='p1-servant.scathach.skill.sc-scathach-3',SASAKI='p3-servant.sasaki.skill.sc-sasaki-1';
const reward='fool-defeat-reward';
function room(){return createPostOpeningSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,seed:63,preserveRosterOrder:true,humanPlayerIds:humans,
  startingMasterIds:['master.kayneth','master.artoira','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.scathach','servant.nobunaga','servant.sasaki','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});}
type Room=ReturnType<typeof room>;
function clear(m:Room){for(let i=0;i<20;i++){
 const r=m.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
 if(d){dispatch(m,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});continue;}
 if(w){dispatch(m,w.controllerId,{type:'decline_this_window',windowId:w.id});continue;}
 return;
 }throw new Error('Unsettled windows');}
function action(m:Room,actor:string){const s=m.state;advanceAbilityPhase(s,'action',s.round.roundNumber);s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
 initializeActionTurns(s);dispatch(m,actor,{type:'skip_normal_move'});}
function setup(masked:boolean){const m=room(),s=m.state;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 s.modeState={...s.modeState,closedLocations:[],terrainAssignments:{},cardPlayForbids:[]};refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.locationId=['p1','p2','p3'].includes(p.id)?'shinto':'magic_workshop';p.mana=20;}
 action(m,'p1');playPair(m,'p1',GATE);clear(m);
 action(m,'p2');
 const luck=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='basic.luck'&&c.generatedBy==='p2-master.artoira.skill.s1')!;
 expect(luck).toBeDefined();
 if(masked){
   // A bounded pre-play hand fixture uses the actual production physical card; no fabricated active or immunity state.
   luck.zone='hand';luck.visibility={scope:'owner_only',ownerPlayerId:'p2'};
   dispatch(m,'p2',{type:'stage_attack_card',cardInstanceId:NOB});
   dispatch(m,'p2',{type:'stage_attack_card',cardInstanceId:luck.instanceId});
   dispatch(m,'p2',{type:'confirm_staged_attack'});clear(m);
 }else{playPair(m,'p2',NOB);clear(m);}
 action(m,'p3');playPair(m,'p3',SASAKI);clear(m);
 // Keep the actual target below the printed 8-mana loss threshold before Gate of Skye.
 s.players.find(p=>p.id==='p2')!.mana=4;
 s.players.find(p=>p.id==='p3')!.mana=10;
 advanceAbilityPhase(s,'battle',s.round.roundNumber);
 if(masked){s.round.prioritySeat=s.players.find(p=>p.id==='p2')!.seat;dispatch(m,'p2',{type:'activate_ability',cardInstanceId:luck.instanceId,abilityId:'basic.luck.immune-to-defeat'});clear(m);}
 s.round.prioritySeat=s.players.find(p=>p.id==='p1')!.seat;
 return {m,s,luck};
}
function apply(m:Room){dispatch(m,'p1',{type:'activate_ability',cardInstanceId:GATE,abilityId:GATE.slice(3)+'.land-of-shadows'});clear(m);}
function credits(m:Room){return m.state.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&e.sourceCardId===NOB&&e.abilityId===reward);}
it('actual Gate of Skye effective defeat rewards the native Nobunaga source once; signed restore cannot duplicate it',()=>{
 let {m}=setup(false);const before=m.state.players.find(p=>p.id==='p2')!.vp;
 apply(m);expect(hasEffectDefeat(m.state,'p2')).toBe(true);
 expect(m.state.players.find(p=>p.id==='p2')!.vp).toBe(before+3);expect(credits(m)).toHaveLength(1);
 m=restoreMatchSession(m.serializeSession(),auth);expect(credits(m)).toHaveLength(1);
 const repeat={id:'effective-defeat:'+m.state.round.roundNumber+':p2',type:'after_controller_defeated' as const,playerId:'p2'};
 processAbilityEvent(m.state,repeat);processAbilityEvent(m.state,repeat);
 expect(credits(m)).toHaveLength(1);expect(m.state.players.find(p=>p.id==='p2')!.vp).toBe(before+3);
},20000);
it('an assigned but masked defeat grants nothing until a real Sasaki exchange ends the existing active Luck protection',()=>{
 let {m,luck}=setup(true);const before=m.state.players.find(p=>p.id==='p2')!.vp;
 apply(m);expect(hasEffectDefeat(m.state,'p2')).toBe(false);expect(credits(m)).toHaveLength(0);
 expect(m.state.players.find(p=>p.id==='p2')!.vp).toBe(before);
 m=restoreMatchSession(m.serializeSession(),auth);
 m.state.round.prioritySeat=m.state.players.find(p=>p.id==='p3')!.seat;
 const s=m.state, strength=s.cards.find(c=>c.ownerPlayerId==='p3'&&['deck','hand'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost===0&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.attributes?.includes('\u529b\u91cf'))!;
 expect(strength).toBeDefined();strength.zone='hand';strength.visibility={scope:'owner_only',ownerPlayerId:'p3'};
 dispatch(m,'p3',{type:'activate_ability',cardInstanceId:SASAKI,abilityId:'sc-sasaki-1.combat-exchange'});
 const play=m.state.abilityRuntime!.pendingDecision!;expect(play.candidates).toContain(strength.instanceId);
 dispatch(m,'p3',{type:'choose_target',decisionId:play.id,selectedIds:[strength.instanceId]});
 const d=m.state.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(luck.instanceId);
 dispatch(m,'p3',{type:'choose_target',decisionId:d.id,selectedIds:[luck.instanceId]});clear(m);
 expect(hasEffectDefeat(m.state,'p2')).toBe(true);expect(credits(m)).toHaveLength(1);
 expect(m.state.players.find(p=>p.id==='p2')!.vp).toBe(before+3);
 m=restoreMatchSession(m.serializeSession(),auth);expect(credits(m)).toHaveLength(1);
},20000);
