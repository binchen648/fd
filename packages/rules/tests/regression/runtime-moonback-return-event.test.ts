import {createMatchSession as create,restoreMatchSession as restore} from '../../src/match-session';
import {expect,it} from 'vitest';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import type { MatchSession } from '../../src/match-session';

const id='event.moon_holy_grail.moonback_return';
const npId='servant.artoriac.skill.sc-artoriac-3';
const auth={persistenceSecret:'moonback-real-stage',persistenceScope:'moonback-real-stage'};
let attributes:string[]|undefined;

function game(scope:string){
 const session=create({...auth,persistenceScope:scope,seed:73,
  startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
  startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
  humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=session.state;
 for(let i=0;i<12;i++){
  const rt=s.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];if(!d&&!w)break;
  const x=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
   session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  expect(x.ok,JSON.stringify(x.rejection)).toBe(true);
 }
 const np=s.cards.find(c=>c.definitionId===npId)!;
 expect(np).toBeDefined();
 const actor=np.controllerPlayerId;
 s.eventPlacements=[];
 s.round.activePhase='action';s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
 for(const p of s.players){p.locationId=p.id===actor?'shinto':'magic_workshop';p.mana=2;}
 Object.assign(s.modeState!,{cardPlayForbids:[{sourceId:'situation.angra_mainyu_shadow',sourceType:'situation',attribute:'宝具'}],closedLocations:[]});
 expect(session.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
 const rt=s.abilityRuntime!;
 if(!s.eventDeck.includes(id))s.eventDeck.unshift(id);
 const row=listEventRuleCandidates(s,rt.pack,['event_deck']).find(x=>x.eventCardId===id)!;
 moveEventRuleCandidates(s,rt.pack,[row.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 return {session,actor,cardInstanceId:np.instanceId};
}

const choices=(s:MatchSession,actor:string)=>s.getPlayerView(actor).legalActions.flatMap(a=>
 a.type==='activate_ability' && a.abilityId.startsWith('command-spell.moonback-pair:')?[a]:[]);
it('spends only one physical seal for two distinct abilities and never offers a second pair in the round',()=>{
 const {session,actor}=game('moonback-pair');
 const current=()=>session.state.players.find(p=>p.id===actor)!;
 const before=current().commandSpells, mana=current().mana;
 const option=choices(session,actor).find(a=>a.abilityId.endsWith('gain-mana+command-spell.power-victory'));
 expect(option).toBeDefined();
 const result=session.dispatchPlayerAction(actor,option!);
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(current().commandSpells).toBe(before-1);
 expect(current().mana).toBe(mana+4);
 expect(session.state.abilityRuntime!.ongoingEffects.some(effect=>effect.controllerId===actor&&effect.abilityId==='command-spell.power-victory')).toBe(true);
 expect(choices(session,actor)).toEqual([]);
});
it('validates the movement selection before debiting the one seal',()=>{
 const {session: live,actor}=game('moonback-movement');
 let session=live;
 const current=()=>session.state.players.find(p=>p.id===actor)!;
 const before=current().commandSpells, mana=current().mana;
 const option=choices(session,actor).find(a=>a.abilityId.endsWith('gain-mana+command-spell.free-move'));
 expect(option).toBeDefined();
 expect(session.dispatchPlayerAction(actor,option!).ok).toBe(true);
 expect(current().commandSpells).toBe(before);
 session=restore(session.serializeSession(),{...auth,persistenceScope:'moonback-movement'});
 const d=session.state.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toContain('miyama_town');
 expect(session.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:['forged']}).ok).toBe(false);
 expect(current().commandSpells).toBe(before);
 const valid=session.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:['miyama_town']});
 expect(valid.ok,JSON.stringify(valid.rejection)).toBe(true);
 expect(current().locationId).toBe('miyama_town');
 expect(current().commandSpells).toBe(before-1);
 expect(current().mana).toBe(mana+5); // +4 seal and the existing entry gain.
});
