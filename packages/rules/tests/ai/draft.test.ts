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

function draft(multiplayer = false, quartzDifficulty?:'standard'|'advanced') {
  const room=createMatchRoom({roomId:'fd-ai-pair-draft-test',seed:73,emptySeats:true,hostClientId:'host',manualAiSteps:true});
  if (multiplayer) {
    room.joinRoom({clientId:'guest',displayName:'Guest'});
    room.selectSeat('guest',2);
    room.setSeatReady('guest',true);
  }
  room.manageBotSeat('host','fill_all');
  if (quartzDifficulty) {
    room.setAiSeatConfig('host',2,{difficulty:quartzDifficulty});
    room.startDraft('host',{mode:'saint_quartz_3x'});
    return room;
  }
  if (!multiplayer) room.setAiSeatConfig('host',2,{difficulty:'novice'});
  room.setAiSeatConfig('host',3,{difficulty:'advanced',archetype:'builder'});
  room.startDraft('host');
  return room;
}
const choices=(room:ReturnType<typeof draft>)=>room.serializeRoom().draft!.seats.map(row=>({seat:row.seat,
  masterChoices:row.masterChoices,servantChoices:row.servantChoices,lockedMasterId:row.lockedMasterId,lockedServantId:row.lockedServantId,
}));

// Draft projections serialize character identities as complete JSON string tokens.
const hasDraftIdentity=(encoded:string,id:string)=>encoded.includes(JSON.stringify(id));

it('distinguishes complete hidden servant identities from legitimate shared prefixes',()=>{
  const hidden='servant.gil';
  expect(hasDraftIdentity(JSON.stringify({myDraft:{servantChoices:['servant.gilles']}}),hidden)).toBe(false);
  expect(hasDraftIdentity(JSON.stringify({seats:[{lockedServantId:hidden}]}),hidden)).toBe(true);
  expect(hasDraftIdentity(JSON.stringify({seats:[{servantChoices:[hidden]}]}),hidden)).toBe(true);
  expect(hasDraftIdentity(JSON.stringify({identities:{[hidden]:true}}),hidden)).toBe(true);
});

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
    expect(hasDraftIdentity(encoded,seat.lockedServantId!)).toBe(false);
    expect(seat.servantChoices.every(id=>!hasDraftIdentity(encoded,id))).toBe(true);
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
  const room=draft(true);
  const my=room.getProjection('host').draft!;
  const chosen=my.myDraft!.masterChoices[1]!;
  room.pickDraftMaster('host',chosen);
  expect(room.autoLockExpiredDraft(my.deadlineAt!)).toBe(true);
  expect(room.session?.pairings[0]).toMatchObject({master:{id:chosen},servant:{id:my.myDraft!.servantChoices[0]}});
});

it('keeps the single human untimed across restore and never auto-locks the draft',()=>{
  const room=draft();
  expect(room.getProjection('host').draft!.deadlineAt).toBeNull();
  const restored=restoreMatchRoom(room.serializeRoom(), room.getPersistenceContext());
  expect(restored.getProjection('host').draft!.deadlineAt).toBeNull();
  expect(restored.autoLockExpiredDraft(Date.now()+360_000)).toBe(false);
});

it('gives multiple humans one existing shared 120-second draft window',()=>{
  const now=Date.now();
  const room=draft(true);
  const until=room.getProjection('host').draft!.deadlineAt!;
  expect(until-now).toBeGreaterThanOrEqual(120_000);
  expect(until-Date.now()).toBeLessThanOrEqual(120_000);
  expect(room.autoLockExpiredDraft(until-1)).toBe(false);
  expect(room.autoLockExpiredDraft(until)).toBe(true);
});

it('filters Musashi before both initial deals and quartz purchases only for advanced tables',()=>{
  function pool(difficulty:'standard'|'advanced'){
    const room=draft(false,difficulty);
    const snapshot=restoreMatchRoom(room.serializeRoom(),room.getPersistenceContext()).serializeRoom().draft!;
    return [...snapshot.seats.flatMap(s=>s.servantChoices),...snapshot.remainingServantPool!];
  }
  expect(pool('standard')).toContain('servant.musashi');
  expect(pool('advanced')).not.toContain('servant.musashi');
});

it('values an extra draw alongside a copy mechanic without relying on a named servant',async()=>{
  const {scoreAiDraftPair}=await import('../../src/ai/draft');
  const {rules}= (await import('../../../../data/generated/fd-playtest-v1.content-library.json')).default;
  const pack=rules as unknown as {characters:Record<string,import('../../src/ability/types').ExecutableCharacterDefinition>,cards:Record<string,import('../../src/ability/types').ExecutableCardDefinition>};
  const pair=(id:string)=>{
    const character=pack.characters[id];
    return {character,skills:character.cardIds.map(key=>pack.cards[key]),deck:[]};
  };
  const servant=pair('servant.musashi');
  const without=structuredClone(servant);
  for (const c of without.skills) for (const a of c.abilities)
    a.effects=a.effects.filter(e=>e.type!=='copy_temporary_attack');
  const delta=(master:string)=>scoreAiDraftPair(pair(master),servant,standard)-scoreAiDraftPair(pair(master),without,standard);
  expect(delta('master.waver')).toBeGreaterThan(delta('master.rin'));
  expect(delta('master.kayneth')).toBeCloseTo(delta('master.rin'));
  expect(delta('master.irisviel')).toBeLessThan(delta('master.rin'));
  expect(delta('master.iliya')).toBeGreaterThan(delta('master.rin'));
});
