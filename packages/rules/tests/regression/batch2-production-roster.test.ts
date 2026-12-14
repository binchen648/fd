import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import art from '../../../../apps/client/src/state/fd-production-servant-art.json';
import {advanceAbilityPhase,initializeActionTurns,projectAbilityState} from '../../src/ability/interpreter';
const ids=['orion','hassanser','leonidas','scathach','nobunaga','edison','kotarou','nursery','ryouma','molay'];
it('all ten compile into a real seven-seat startup and restore with the exact three printed skills and original 12-card deck',async()=>{
 const {createMatchSession,restoreMatchSession}=await import('../../src/match-session');
 const rooms=[ids.slice(0,7),[...ids.slice(7),...ids.slice(0,4)]];
 const humans=Array.from({length:7},(_,i)=>'p'+(i+1));
 const run=(players:string[])=>{
   const m=createMatchSession({seed:20261205,startingMasterIds:referenceSevenMasters,startingServantIds:players.map(id=>'servant.'+id),humanPlayerIds:humans});
   const before=new Map(m.state.cards.filter(c=>c.zone==='deck').map(c=>[c.instanceId,c.definitionId]));
   afterKiritsuguSetup(m);
   for(let i=0;i<12&&m.state.round.activePhase==='round_start';i++){
     const w=m.state.abilityRuntime!.responseWindows[0]!;
     expect(w).toBeDefined();
     expect(m.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
   }
   expect(m.state.players).toHaveLength(7);
   return {m,before};
 };
 for(const group of rooms){
   const {m,before}=run(group);
   for(const slug of group){
     const key='servant.'+slug;
     const p=m.state.players.find(p=>p.servantCardId===key)!;
     expect(p).toBeDefined();
     const owned=m.state.cards.filter(c=>c.ownerPlayerId===p.id);
     const exact=[] as string[];
     for(const card of library.rules.characters[key as keyof typeof library.rules.characters].cardIds)if(library.rules.cards[card as keyof typeof library.rules.cards]?.initialZone==='skill')exact.push(card);
     expect(exact.length).toBe(3);
     expect(owned.filter(c=>c.zone==='skill'&&c.definitionId.startsWith(key+'.')).map(c=>c.definitionId).sort()).toEqual(exact.sort());
     const deck=owned.filter(c=>['deck','hand'].includes(c.zone));
     expect(deck.map(c=>before.get(c.instanceId)).sort()).toEqual([...library.rules.decks[key as keyof typeof library.rules.decks]].sort());
     const changed=deck.filter(c=>c.definitionId!==before.get(c.instanceId));
     expect(changed.map(c=>c.definitionId)).toEqual(p.masterCardId==='master.kiritsugu'?['master.kiritsugu.deck.origin-bullet']:[]);
     const other=humans.find(x=>x!==p.id)!;
     expect(projectAbilityState(m.state,other).players.find(x=>x.id===p.id)?.servantPackage).toBeUndefined();
   }
   const restored=restoreMatchSession(m.serializeSession());
   expect(restored.state.cards).toEqual(m.state.cards);
 }
 // Real Molay command gate and signed persistence for a cross-round effect.
 const {m}=run(rooms[1]!);
 const s=m.state, me=s.players.find(p=>p.servantCardId==='servant.molay')!,peer=s.players.find(p=>p.id!==me.id)!;
 advanceAbilityPhase(s,'action');s.round.prioritySeat=me.seat;s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const p of s.players){p.locationId=p.id===me.id||p.id===peer.id?'shinto':'miyama_town';p.mana=20;}
 initializeActionTurns(s);
 const send=(a:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const result=m.dispatchPlayerAction(me.id,a);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 };
 send({type:'skip_normal_move'});
 const ord=s.cards.find(c=>c.ownerPlayerId===me.id&&c.definitionId==='servant.molay.skill.sc-molay-3')!;
 const partner=s.cards.find(c=>c.ownerPlayerId===me.id&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 partner.zone='hand';partner.visibility={scope:'owner_only',ownerPlayerId:me.id};
 for(const card of [ord,partner])send({type:'stage_attack_card',cardInstanceId:card.instanceId});
 send({type:'confirm_staged_attack'});
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=me.seat;
 send({type:'activate_ability',cardInstanceId:ord.instanceId,abilityId:'sc-molay-3.temptation'});
 const saved=restoreMatchSession(m.serializeSession());
 advanceAbilityPhase(saved.state,'round_end');
 advanceAbilityPhase(saved.state,'round_start',2);
 expect(saved.state.cards.filter(c=>c.definitionId==='servant.molay.skill.sc-molay-4').map(c=>c.controllerPlayerId).sort()).toEqual([me.id,peer.id].sort());
 expect(restoreMatchSession(saved.serializeSession()).state.cards).toEqual(saved.state.cards);
});
it('registers all ten production entries and the exact 41 locally shipped art images',()=>{
 const manifest=JSON.parse(readFileSync('data/packs/fd-playtest-v1/pack.json','utf8'));
 const portraits=art.entities as Record<string,string>, faces=art.cards as Record<string,string>;
 let count=0;
 for(const slug of ids){
  const id='servant.'+slug, source='data/authoring/servants/'+id+'.playtest.json';
  expect(manifest.authoringServantFiles.filter((path:string)=>path===source)).toHaveLength(1);
  const a=JSON.parse(readFileSync(source,'utf8'));
  expect(a.id).toBe(id);
  const portrait='apps/client/public'+portraits[id];
  expect(portrait).toBe(a.imageOrder[0]);expect(faces[id+'.overview']).toBe(portraits[id]);
  expect(readFileSync(portrait).subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
  count++;
  for(const [i,c] of a.cards.entries()){
   const f='apps/client/public'+faces[c.id];
   expect(f).toBe(a.imageOrder[i+1]);expect(f).toBe(c.source.imagePath);
   expect(createHash('sha256').update(readFileSync(f)).digest('hex')).toBe(c.source.imageSha256);
   count++;
  }
 }
 expect(count).toBe(41);
});
