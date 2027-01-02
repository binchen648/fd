import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {activate,choose,dispatch,finishOpening,humans} from '../acceptance/seven-roster-test-helpers';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {getMasterSaintQuartz} from '../../src/core/saint-quartz';
import {SHIKI_MASTER,SHIKI_EYE,SHIKI_FLASH_STOCK,shikiDamage,shikiCapturedPlayers,shikiRemainingStock,shikiTopCards,validShikiCaptureHistory,validShikiOpeningHistory} from '../../src/ability/shiki-nanaya-native';
function opening(){return createMatchSession({seed:20270102,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
  startingMasterIds:['master.shiki-nanaya','master.shinji','master.dan','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
  startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});}
function begin(count=4){
 const m=opening(),s=m.state,actor=s.players.find(p=>p.masterCardId===SHIKI_MASTER)!.id;
 const d=m.getPlayerView(actor).pendingDecision!;
 expect(d.candidates).toHaveLength(6);expect(d.min).toBe(0);expect(d.max).toBe(4);
 const stock=shikiRemainingStock(s,actor),selected=count===0?[]:[...stock.filter(id=>id.includes(SHIKI_FLASH_STOCK[0])).slice(0,2),...stock.filter(id=>id.includes(SHIKI_FLASH_STOCK[1])).slice(0,2)].slice(0,count);
 const initialDeck=s.cards.filter(c=>c.ownerPlayerId===actor&&c.zone==='deck').length;
 choose(m,actor,selected);
 let old:string[]=[];
 if(selected.length){const d=m.getPlayerView(actor).pendingDecision!;expect(d.min).toBe(selected.length);expect(d.max).toBe(selected.length);old=d.candidates.slice(0,selected.length);choose(m,actor,old);}
 finishOpening(m);
 expect(s.abilityRuntime!.openingDeckMembership?.status).toBe('finalized');
 expect(s.cards.filter(c=>c.ownerPlayerId===actor&&['hand','deck'].includes(c.zone))).toHaveLength(initialDeck);
 return {m,s,actor,selected,old};
}
it('real opening allows 0..4 exact equal replacements, six finite stock and deferred Mystic Eyes',()=>{
 const f=begin(),s=f.s,r=s.abilityRuntime!;
 expect(getMasterSaintQuartz(SHIKI_MASTER)).toBe(1);
 expect(shikiRemainingStock(s,f.actor)).toHaveLength(2);
 expect(s.cards.filter(c=>c.ownerPlayerId===f.actor&&c.definitionId===SHIKI_EYE&&c.zone==='skill')).toHaveLength(1);
 expect(f.old.every(id=>s.cards.find(c=>c.instanceId===id)?.zone==='removed_from_game')).toBe(true);
 expect(f.selected.every(id=>s.cards.find(c=>c.instanceId===id)?.zone!=='outside_game')).toBe(true);
 expect(validShikiOpeningHistory(s)).toBe(true);
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(f.m.serializeSession())));
 expect(validShikiOpeningHistory(restored.state)).toBe(true);
 const forged=structuredClone(restored.state);forged.abilityRuntime!.events=forged.abilityRuntime!.events.filter(e=>e.type!=='shiki_opening_committed');expect(validShikiOpeningHistory(forged)).toBe(false);
 expect(r.events.filter(e=>e.type==='shiki_opening_committed')).toHaveLength(1);
},20000);
it('zero is a legal original opening choice and never repeats the mandatory window',()=>{
 const f=begin(0);expect(shikiRemainingStock(f.s,f.actor)).toHaveLength(6);expect(f.s.abilityRuntime!.events.filter(e=>e.type==='shiki_opening_committed')).toHaveLength(1);
 expect(validShikiOpeningHistory(f.s)).toBe(true);
},20000);
function capture(f:ReturnType<typeof begin>,target='p2'){
 const {m,s,actor}=f;const p=s.players.find(p=>p.id===actor)!;
 const source=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===SHIKI_EYE)!;
 s.round.prioritySeat=p.seat;
 advanceAbilityPhase(s,'advance',s.round.roundNumber);s.round.prioritySeat=p.seat;
 activate(m,actor,source.instanceId,'shiki.mystic-eyes.capture');
 const options=m.getPlayerView(actor).pendingDecision!.candidates;
 expect(options).toContain(target);expect(options).toContain(actor);
 choose(m,actor,[target]);
 const top=shikiTopCards(s,target),d=m.getPlayerView(actor).pendingDecision!;
 expect(d.candidates).toEqual(top);
 expect(m.getPlayerView(actor).cards.filter(c=>top.includes(c.instanceId)&&c.definitionId)).toHaveLength(top.length);
 for(const viewer of s.players.filter(p=>p.id!==actor))expect(m.getPlayerView(viewer.id).cards.filter(c=>top.includes(c.instanceId))).toHaveLength(0);
 const keep=top.slice(1).reverse();choose(m,actor,[top[0]!]);if(keep.length)choose(m,actor,keep);
 expect(shikiTopCards(s,target).slice(0,keep.length)).toEqual(keep);
 expect(s.cards.find(c=>c.instanceId===top[0])?.zone).toBe('discard');
 expect(shikiDamage(s,actor)).toBe(1);expect(shikiCapturedPlayers(s,actor,true)).toContain(target);
 expect(validShikiCaptureHistory(s)).toBe(true);
 return {source:source.instanceId,target};
}
it('capture privately inspects the actual opponent top, discards one and orders the surviving physical cards',()=>{
 const f=begin();capture(f);
 expect(validShikiCaptureHistory(restoreMatchSession(JSON.parse(JSON.stringify(f.m.serializeSession()))).state)).toBe(true);
 const bad=structuredClone(f.s);bad.abilityRuntime!.events=bad.abilityRuntime!.events.filter(e=>e.type!=='shiki_damage_received');expect(validShikiCaptureHistory(bad)).toBe(false);
},20000);
it('only real incurred damage is deducted at actual round 9 and 11 opening',()=>{
 const f=begin();capture(f);const p=f.s.players.find(p=>p.id===f.actor)!;p.vp=20;
 advanceAbilityPhase(f.s,'round_start',9);expect(f.s.players.find(p=>p.id===f.actor)?.vp).toBe(19);
 advanceAbilityPhase(f.s,'round_start',10);expect(f.s.players.find(p=>p.id===f.actor)?.vp).toBe(19);
 advanceAbilityPhase(f.s,'round_start',11);expect(f.s.players.find(p=>p.id===f.actor)?.vp).toBe(18);
 expect(validShikiCaptureHistory(f.s)).toBe(true);
},20000);
it('same actual captured entrant compels only one of two legal physical Flash Sheath cards',()=>{
 const f=begin(),{m,s,actor}=f;capture(f,'p2');const p=s.players.find(p=>p.id===actor)!,other=s.players.find(p=>p.id==='p2')!;
 p.locationId='miyama_town';other.locationId='magic_workshop';other.mana=16;p.mana=16;
 for(const q of s.players.filter(q=>q.id!==p.id&&q.id!==other.id))q.locationId='recon';
 s.eventPlacements=[];s.currentSituationModifiers=[];
 const ids=f.selected.filter(id=>id.includes(SHIKI_FLASH_STOCK[0]));expect(ids).toHaveLength(2);
 for(const id of ids){const c=s.cards.find(c=>c.instanceId===id)!;c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:actor};}
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=other.seat;
 dispatch(m,other.id,{type:'normal_move',locationId:'miyama_town'});
 const d=m.getPlayerView(actor).pendingDecision!;expect(d.min).toBe(1);expect(d.max).toBe(1);expect(d.candidates.sort()).toEqual(ids.sort());
 expect(m.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[]}).ok).toBe(false);
 choose(m,actor,[ids[1]!]);expect(s.cards.find(c=>c.instanceId===ids[1])?.zone).toBe('attack_area');expect(s.cards.find(c=>c.instanceId===ids[0])?.zone).toBe('hand');
},20000);
