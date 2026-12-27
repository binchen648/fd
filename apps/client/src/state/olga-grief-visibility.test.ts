import { it, expect } from 'vitest';
import { createMatchRoom } from '@fd/rules/match-room';
import { advanceAbilityPhase, processAbilityEvent } from '../../../../packages/rules/src/ability/interpreter';
import { projectRemoteRoomFixture } from './remote-room-fixture';
import { projectSevenAuthoringSessionFixture } from './seven-authoring-smoke-fixture';
import { referenceOpeningMasterIds } from '../test/reference-opening-masters';
import { afterRoomKiritsuguSetup } from '../../../../packages/rules/src/__tests__/kiritsugu-fixture-opening';

const referenceOpeningServantIds = [
  'servant.artoriac',
  'servant.drake',
  'servant.achilles',
  'servant.artoria-alt',
  'servant.ereshkigal',
  'servant.tomoe',
  'servant.kintoki',
];

it('keeps only the real native Grief inspectable by every seat throughout its public lifecycle', () => {
 const room = createMatchRoom({seed:20260907,hostClientId:'seat-1',startingMasterIds:referenceOpeningMasterIds,startingServantIds:referenceOpeningServantIds});
 for(let i=1;i<=7;i++){const c='seat-'+i;if(i>1)room.joinRoom({clientId:c,displayName:c});room.selectSeat(c,i);}
 room.joinRoom({clientId:'watcher',displayName:'watcher',role:'spectator'});room.startMatch('seat-1');afterRoomKiritsuguSetup(room);
 const s=room.session!, p=s.state.players.find(p=>p.masterCardId==='master.olga-marie')!;
 const card=s.state.cards.find(c=>c.ownerPlayerId===p.id && c.definitionId==='master.olga-marie.skill.trismegistus-grief')!;
 const other=s.state.players.find(q=>q.id!==p.id)!;
 const check=(stage:'opening'|'activated'|'removed')=>{
  for(const [client,pid] of [['seat-'+p.seat,p.id],['seat-'+other.seat,other.id],['watcher','spectator:watcher']]){
   for(const f of [projectRemoteRoomFixture(room.getProjection(client))!,projectSevenAuthoringSessionFixture(s,pid)]){
    const info=f.players.find(q=>q.id===p.id)!;
    const publicCopies=(info.publicMasterSkillIds??[]).filter(id=>f.cards.find(c=>c.instanceId===id)?.definitionId===card.definitionId);
    expect(publicCopies).toEqual(stage==='removed'?[]:[card.instanceId]);
    expect(f.self.masterSkills?.includes(card.instanceId)).toBe(stage!=='removed'&&pid===p.id);
    if(stage!=='removed'){
      const face=f.cards.find(c=>c.instanceId===card.instanceId)!;
      expect(face.name).toBe('特里斯墨吉斯忒斯之殇'); expect(face.imageUrl).toMatch(/master-olga-marie\/02.png$/);
      expect(face.rulesSummaryZh).toContain('归寂');expect(face.rulesSummaryZh).toContain(stage==='opening'?'未激活':'已激活');
      expect(f.availableActions.some(a=>'cardInstanceId' in a && a.cardInstanceId===card.instanceId)).toBe(false);
    }
    if(stage==='activated') expect(info.tokens).toContainEqual(expect.objectContaining({summaryZh:expect.stringContaining('魂离神引 +1')}));
    else expect(info.tokens?.some(t=>t.summaryZh?.includes('魂离神引'))??false).toBe(false);
    if(stage==='removed') expect(info.tokens).toContainEqual(expect.objectContaining({summaryZh:expect.stringContaining('归寂')}));
   }
  }
 };
 check('opening');
 // Changing either identity must not publish an old master's face. A private hand or copied skill remains opaque.
 const peerView=()=>s.getPlayerView(other.id).cards;
 const privateCard=s.state.cards.find(c=>c.ownerPlayerId===p.id&&c.zone==='hand')!;
 expect(peerView().some(c=>c.instanceId===privateCard.instanceId)).toBe(false);
 const clone={...card,instanceId:'copied-grief-probe'};
 s.state.cards.push(clone);
 expect(peerView().some(c=>c.instanceId===clone.instanceId)).toBe(false);
 s.state.cards.pop();
 const original=p.masterCardId; p.masterCardId='master.u-olga-marie';
 expect(peerView().some(c=>c.instanceId===card.instanceId)).toBe(false);
 p.masterCardId=original;

 for(let i=0;i<32;i++){
   const rt=s.state.abilityRuntime!, d=rt.pendingDecision,w=rt.responseWindows[0];
   if(!d && !w)break;
   const result=d ? s.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)})
     : s.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id});
   if(!result.ok)throw Error('Opening response failed: '+JSON.stringify(result.rejection));
 }
 // Isolate the formal card chain from unrelated room events.
 s.state.eventPlacements=[];s.state.currentSituationModifiers=[];
 const round=s.state.round.roundNumber;
 processAbilityEvent(s.state,{id:'first-loss:olga',type:'after_controller_first_loses_battle',playerId:p.id,battlefieldId:'miyama_town',lossOrdinal:1});
 advanceAbilityPhase(s.state,'round_end',round);
 expect(s.state.cards.find(c=>c.instanceId===card.instanceId)?.zone).toBe('field');
 processAbilityEvent(s.state,{id:'live:olga',type:'while_active'});check('activated');
 for(const q of s.state.players)q.locationId=[p.id,other.id].includes(q.id)?'miyama_town':'magic_workshop';
 processAbilityEvent(s.state,{id:'loss:olga',type:'after_controller_loses_battle',playerId:p.id,battlePhaseResolutionId:'battle-phase:'+round,battleId:'battle:'+round+':miyama_town',resultId:'battle-result:'+round+':miyama_town',battlefieldId:'miyama_town',battleParticipantIds:[p.id,other.id],battleResult:{winners:[other.id],loserIds:[p.id]}});
 s.state.round.prioritySeat=p.seat;s.state.round.startingSeat=p.seat;advanceAbilityPhase(s.state,'battle',round+1);
 expect(s.state.cards.find(c=>c.instanceId===card.instanceId)?.zone).toBe('removed_from_game');check('removed');
});
