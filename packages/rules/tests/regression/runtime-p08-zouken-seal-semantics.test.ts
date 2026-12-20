import { expect, it } from 'vitest';
import { restoreMatchSession } from '../../src/match-session';
import { activate, createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'p08-zouken-test',persistenceScope:'p08-zouken-seal-semantics'};
const viewers=['p1','p2','spectator:p08'];

it.each([true,false])('distinguishes native Zouken seal loss from actual ordinary seal use (%s)', remove=>{
  const m=createPostOpeningSession({seed:20260907,humanPlayerIds:humans,preserveRosterOrder:true,...auth,
    startingMasterIds:['master.zouken',...referenceSevenMasters.slice(1)],
    startingServantIds:['servant.shakespeare',...referenceSevenServants.slice(1)]});
  const s=m.state;
  const owner=s.players.find(p=>p.id==='p1')!, victim=s.players.find(p=>p.id==='p2')!;
  expect(owner.masterCardId).toBe('master.zouken');
  expect(owner.servantCardId).toBe('servant.shakespeare');
  s.round.activePhase='action';s.round.prioritySeat=remove?owner.seat:victim.seat;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  s.modeState={...s.modeState,closedLocations:[],terrainAssignments:{},
    actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{[remove?'p1':'p2']:{movement:'skipped',regularPlay:'complete'}}}};
  for (const p of s.players) p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';
  owner.mana=10;
  victim.mana=4;
  expect(victim.commandSpells).toBe(3);
  if(remove) {
    const reverse=s.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
    activate(m,owner.id,reverse.instanceId,'sc-shakespeare-2.role-reversal');
    const asc=s.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId==='master.zouken.skill.ascension')!;
    expect(asc).toBeDefined();
    const drain=activate(m,owner.id,asc.instanceId,'zouken.ascension.drain-seals');
    expect.soft(drain.events).toContainEqual(expect.objectContaining({type:'command_seals_adjusted',playerId:victim.id,before:3,after:2,delta:-1}));
    expect(s.players.find(p=>p.id==='p1')?.mana).toBe(4);
  } else {
    const seal=s.cards.find(c=>c.ownerPlayerId===victim.id&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='command_spell')!;
    activate(m,victim.id,seal.instanceId,'command-spell.gain-mana');
  }
  expect(s.players.find(p=>p.id==='p2')?.commandSpells).toBe(2);
  const restored=restoreMatchSession(m.serializeSession(),auth);
  expect(restored.state.players.find(p=>p.id==='p2')?.commandSpells).toBe(2);
  for(const viewer of viewers){
    const view=m.projectToClientState(viewer);
    if(remove){
      const deltas=view.logs.flatMap(log=>(log.payload?.tableJournal??[]) as Array<{deltas?:Array<Record<string,unknown>>}>).flatMap(row=>row.deltas??[]);
      expect.soft(deltas,viewer).toContainEqual({player:'p2',resource:'command_seals',amount:-1});
    }
    expect.soft(view.recentVisualEvents.filter(e=>e.kind==='command_spell_used'&&e.actorPlayerId==='p2'),viewer).toHaveLength(remove?0:1);
  }
});
