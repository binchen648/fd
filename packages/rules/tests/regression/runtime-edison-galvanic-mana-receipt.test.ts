import { expect, it } from 'vitest';
import { advanceAbilityPhase, cardManaCost, getLegalActions, resolveEffect } from '../../src/ability/interpreter';
import { projectCurrentPlayerPowers } from '../../src/core/combat-resolver';
import { createPostOpeningSession, dispatch, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const definition = 'servant.edison.skill.sc-edison-1';
// 伽伐尼电池: committed effects are not revoked when the source closes.
const ability = 'sc-edison-1.galvanic-battery';

it.each([{ mana:11, blocked:false },{ mana:12, blocked:false },{ mana:6, blocked:true }])(
  'reports only the actual Galvanic Battery mana at $mana (blocked: $blocked)', ({mana,blocked}) => {
    const session = createPostOpeningSession({seed:23122,humanPlayerIds:humans,preserveRosterOrder:true,
      startingServantIds:['servant.edison','servant.drake',...referenceSevenServants.filter(id=>id!=='servant.edison'&&id!=='servant.drake').slice(0,5)]});
    const s=session.state;
    const [actor,opponent]=s.players;
    for(const p of s.players) p.locationId=p.id===actor!.id||p.id===opponent!.id?'shinto':'miyama_town';
    s.eventPlacements=[]; s.currentSituationModifiers=[];
    advanceAbilityPhase(s,'action',2);
    const source=s.cards.find(c=>c.ownerPlayerId===actor!.id&&c.definitionId===definition)!;
    const priced=s.cards.find(c=>c.ownerPlayerId===opponent!.id&&c.definitionId==='servant.drake.skill.sc-drake-2')!;
    function playPair(id:string, first:string) {
      const p=session.state.players.find(row=>row.id===id)!;
      session.state.round.prioritySeat=p.seat; p.mana=12;
      dispatch(session,id,{type:'skip_normal_move'});
      dispatch(session,id,{type:'stage_attack_card',cardInstanceId:first});
      const second=getLegalActions(session.state,id).find(a=>a.type==='stage_attack_card'&&!a.faceDown&&a.cardInstanceId!==first&&
        session.state.cards.some(c=>c.zone==='hand'&&c.instanceId===a.cardInstanceId));
      expect(second).toBeDefined();
      dispatch(session,id,{type:'stage_attack_card',cardInstanceId:second!.cardInstanceId!});
      dispatch(session,id,{type:'confirm_staged_attack'});
    }
    playPair(actor!.id,source.instanceId);
    playPair(opponent!.id,priced.instanceId);
    const live=session.state;
    advanceAbilityPhase(live,'battle',2);
    live.round.prioritySeat=actor!.seat;
    live.players.find(p=>p.id===actor!.id)!.mana=mana;
    if(blocked) live.abilityRuntime!.manaGainBlocked.push(actor!.id);
    const count=live.cards.filter(c=>c.controllerPlayerId===opponent!.id&&c.zone==='attack_area'&&
      live.abilityRuntime!.cardState[c.instanceId]?.active&&!live.abilityRuntime!.cardState[c.instanceId]?.faceDown&&cardManaCost(live,c.instanceId)>=1).length;
    expect(count).toBeGreaterThan(0);
    const power=projectCurrentPlayerPowers(live,[actor!.id])[actor!.id]!;
    const offset=live.abilityRuntime!.events.length;
    dispatch(session,actor!.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:ability});
    const settled=session.state;
    const after=settled.players.find(p=>p.id===actor!.id)!.mana;
    const applied=blocked?0:Math.min(12-mana,count);
    expect(after).toBe(mana+applied);
    expect(projectCurrentPlayerPowers(settled,[actor!.id])[actor!.id]).toBe(power+count*2);
    const ledgers=settled.abilityRuntime!.events.slice(offset).filter(e=>
      e.type==='mana_adjusted'&&e.sourceCardId===source.instanceId&&e.abilityId===ability);
    expect(ledgers).toEqual(applied?[expect.objectContaining({playerId:actor!.id,before:mana,after,delta:applied})]:[]);
    for(const who of [actor!.id,opponent!.id,'spectator:p02']){
      const facts=session.projectToClientState(who).logs.flatMap(log=>Array.isArray(log.payload?.tableJournal)?log.payload.tableJournal:[]);
      const appliedAmounts=facts.filter(row=>row.source===source.instanceId)
        .flatMap(row=>row.deltas??[]).filter(row=>row.player===actor!.id&&row.resource==='mana').map(row=>row.amount);
      expect(appliedAmounts).toEqual(applied?[applied]:[]);
    }

    if (mana === 11 && !blocked) {
      const sourcePower = settled.abilityRuntime!.pack.cards[definition]!.cardFace.basePower;
      expect(sourcePower).toBe(1);
      resolveEffect(settled, {
        controllerId: actor!.id, sourceCardId: source.instanceId, abilityId: ability, variables: {}, selections: {},
      }, { type: 'close_cards', selection: 'all', cardIds: [definition] });
      expect(settled.abilityRuntime!.cardState[source.instanceId]?.active).toBe(false);
      expect(settled.cards.find(c => c.instanceId === source.instanceId)?.zone).toBe('skill');
      expect(settled.players.find(p => p.id === actor!.id)?.mana).toBe(after);
      expect(projectCurrentPlayerPowers(settled, [actor!.id])[actor!.id]).toBe(power + count * 2 - 1);
    }
  },
);
