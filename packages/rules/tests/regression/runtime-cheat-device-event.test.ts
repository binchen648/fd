import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import contentLibrary from '../../../../data/generated/fd-playtest-v1.content-library.json';
import {createMatchSession as create,restoreMatchSession as restore} from '../../src/match-session';
import {expect,it} from 'vitest';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import type { MatchSession } from '../../src/match-session';

const id='event.moon_holy_grail.cheat_device';
const npId='servant.artoriac.skill.sc-artoriac-3';
const auth={persistenceSecret:'cheat-device-real-stage',persistenceScope:'cheat-device-real-stage'};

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
 for(const p of s.players){p.locationId=p.id===actor?'shinto':'magic_workshop';p.mana=12;}
 // Use the authoritative situation, not a cache entry that refresh would discard.
 s.currentSituationCardId='situation.angra_mainyu_shadow';delete s.currentSituationColorToken;
 s.currentSituationModifiers=[{sourceId:s.currentSituationCardId,targetTag:'敏捷',value:1}];
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
 refreshDerivedCardPlayForbids(s);
 expect(session.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
 expect(listed(session,actor,np.instanceId)).toBe(false);
 const rt=s.abilityRuntime!;
 if(!s.eventDeck.includes(id))s.eventDeck.unshift(id);
 const row=listEventRuleCandidates(s,rt.pack,['event_deck']).find(x=>x.eventCardId===id)!;
 moveEventRuleCandidates(s,rt.pack,[row.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 return {session,actor,cardInstanceId:np.instanceId};
}
const listed=(s:MatchSession, actor:string, cardInstanceId:string)=>s.getPlayerView(actor).legalActions.some(a=>
 (a.type==='stage_attack_card'||a.type==='play_card')&&a.cardInstanceId===cardInstanceId&&!a.faceDown);
it('retains the same-ID printed-attribute index without enabling another modifier layer',()=>{
 const card=contentLibrary.cards.find(c=>c.id===id);
 expect(card?.printedText).toBe('\u5c40\u52bf\u724c\u4e0d\u4f1a\u7981\u6b62\u6b64\u6218\u573a\u5b9d\u5177\u7684\u4f7f\u7528\u3002');
 const entry=contentLibrary.rules.eventCatalog[id];
 expect(entry?.mentionedAttackAttributes).toContain('\u5b9d\u5177');
 expect(entry).not.toHaveProperty('battleModifiers');
});
it('cancels only a situation ban while the neutral event is live in this battlefield, including after signed restore',()=>{
 const scope='cheat-device-restore';const {session,actor,cardInstanceId}=game(scope);
 expect(listed(session,actor,cardInstanceId)).toBe(true);
 const restored=restore(session.serializeSession(),{...auth,persistenceScope:scope});
 expect(listed(restored,actor,cardInstanceId)).toBe(true);
 const s=restored.state,p=s.players.find(p=>p.id===actor)!;
 p.locationId='miyama_town';expect(listed(restored,actor,cardInstanceId)).toBe(false);
 p.locationId='shinto';
 const event=s.eventPlacements[0]!;
 event.visibility={scope:'hidden_until_trigger'};expect(listed(restored,actor,cardInstanceId)).toBe(false);
 event.visibility={scope:'public'};expect(listed(restored,actor,cardInstanceId)).toBe(true);
 // A real neutral-event restriction, with an already-assigned color token, is not a situation ban.
 const otherBanId='event.waxing_moon_ritual.vengeful_spirit_barrier';
 if(!s.eventDeck.includes(otherBanId))s.eventDeck.unshift(otherBanId);
 const pack=s.abilityRuntime!.pack;
 const otherRow=listEventRuleCandidates(s,pack,['event_deck']).find(x=>x.eventCardId===otherBanId)!;
 moveEventRuleCandidates(s,pack,[otherRow.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 const otherBan=s.eventPlacements.find(x=>x.eventCardId===otherBanId)!;
 expect(pack.eventCatalog?.[otherBanId]?.forbiddenAttributes).toContain('特殊');
 otherBan.colorTokenAttribute='宝具';
 refreshDerivedCardPlayForbids(s);
 expect(listed(restored,actor,cardInstanceId)).toBe(false);
 otherBan.visibility={scope:'hidden_until_trigger'};refreshDerivedCardPlayForbids(s);
 expect(listed(restored,actor,cardInstanceId)).toBe(true);
 expect(restored.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId}).ok).toBe(true);
});
