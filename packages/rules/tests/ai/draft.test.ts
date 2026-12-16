import { expect, it } from 'vitest';
import { createMatchRoom, restoreMatchRoom } from '../../src/match-room';
import { chooseAiStartingPair } from '../../src/match-session';

const standard={difficulty:'standard'} as const;
const masters=['master.kayneth','master.waver'];

it('evaluates fit rather than a fixed master tier: Drake wants access, Kintoki already bypasses the gate',()=>{
  expect(chooseAiStartingPair(masters,['servant.drake'],standard)).toEqual({
    masterId:'master.kayneth',servantId:'servant.drake',
  });
  expect(chooseAiStartingPair(masters,['servant.kintoki'],standard)).toEqual({
    masterId:'master.waver',servantId:'servant.kintoki',
  });
  expect(chooseAiStartingPair(masters,['servant.kintoki'],{difficulty:'novice'})).toEqual({
    masterId:'master.kayneth',servantId:'servant.kintoki',
  });
});

function draft() {
  const room=createMatchRoom({roomId:'fd-ai-pair-draft-test',seed:73,emptySeats:true,hostClientId:'host',manualAiSteps:true});
  room.manageBotSeat('host','fill_all');
  room.setAiSeatConfig('host',2,{difficulty:'novice'});
  room.setAiSeatConfig('host',3,{difficulty:'advanced',archetype:'builder'});
  room.startDraft('host');
  return room;
}
const choices=(room:ReturnType<typeof draft>)=>room.serializeRoom().draft!.seats.map(row=>({seat:row.seat,
  masterChoices:row.masterChoices,servantChoices:row.servantChoices,lockedMasterId:row.lockedMasterId,lockedServantId:row.lockedServantId,
}));

it('autopicks only from the dealt seat, preserves draft privacy, and restores the exact pairing',()=>{
  const room=draft();
  const rows=choices(room);
  expect(choices(draft())).toEqual(rows);
  expect(rows.slice(1).every(x=>x.masterChoices.includes(x.lockedMasterId!)&&x.servantChoices.includes(x.lockedServantId!))).toBe(true);
  expect(rows.slice(2).some(x=>x.lockedMasterId!==x.masterChoices[0]||x.lockedServantId!==x.servantChoices[0])).toBe(true);
  expect(rows[1]).toMatchObject({lockedMasterId:rows[1]!.masterChoices[0],lockedServantId:rows[1]!.servantChoices[0]});
  const my=room.getProjection('host').draft!;
  const encoded=JSON.stringify(my);
  expect(my.lockedCount).toBe(6);
  for(const seat of rows.slice(1)){
    expect(encoded).not.toContain(seat.lockedServantId!);
    expect(seat.servantChoices.every(id=>!encoded.includes(id))).toBe(true);
  }
  const restored=restoreMatchRoom(room.serializeRoom(),room.getPersistenceContext());
  expect(choices(restored)).toEqual(rows);
  const selectedMaster=my.myDraft!.masterChoices[1]!;
  const selectedServant=my.myDraft!.servantChoices[1]!;
  restored.pickDraftMaster('host',selectedMaster);
  restored.pickDraftServant('host',selectedServant);
  expect(restored.session?.pairings).toHaveLength(7);
  expect(restored.session?.pairings[0]).toMatchObject({master:{id:selectedMaster},servant:{id:selectedServant}});
  for(const seat of rows.slice(1)){
    expect(restored.session?.pairings.find(p=>p.seat===seat.seat)).toMatchObject({
      master:{id:seat.lockedMasterId},servant:{id:seat.lockedServantId},
    });
  }
});

it('does not use bots\' draft strategy for a human seat at the deadline',()=>{
  const room=draft();
  const my=room.getProjection('host').draft!;
  const chosen=my.myDraft!.masterChoices[1]!;
  room.pickDraftMaster('host',chosen);
  expect(room.autoLockExpiredDraft(my.deadlineAt)).toBe(true);
  expect(room.session?.pairings[0]).toMatchObject({master:{id:chosen},servant:{id:my.myDraft!.servantChoices[0]}});
});
