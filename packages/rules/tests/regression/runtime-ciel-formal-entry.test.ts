import {expect,it} from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import {isRedSkillCard} from '../../src/ability/skill-copy-stance';
import {getMasterSaintQuartz,MASTER_SAINT_QUARTZ_RATING} from '../../src/core/saint-quartz';
import {timingById} from '../../src/ai/roster';
import {createMatchSession} from '../../src/match-session';
import {draftOfferingMaster,finishOpening,humans,referenceSevenServants} from '../acceptance/seven-roster-test-helpers';
const CIEL='master.ciel';
it('admits exactly six real Ciel cards as one production master with authentic classification, ordinary seals and explicit rating',()=>{
  const master=library.masters.filter(row=>row.id===CIEL);expect(master).toHaveLength(1);
  const character=library.rules.characters[CIEL as keyof typeof library.rules.characters];
  expect(character).toMatchObject({id:CIEL,kind:'master',publicInformation:{initialMana:4}});
  const ids=['s1','s1a','s1b','s2','s3','ascension'].map(id=>CIEL+'.skill.'+id);
  expect(character?.cardIds.slice().sort()).toEqual(ids.slice().sort());
  expect(Object.prototype.hasOwnProperty.call(MASTER_SAINT_QUARTZ_RATING,CIEL)).toBe(true);
  expect(getMasterSaintQuartz(CIEL)).toBe(4);
  const room=createMatchSession({seed:73,preserveRosterOrder:true,humanPlayerIds:humans,startingMasterIds:['master.ciel','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:referenceSevenServants});
  expect(room.state.players.find(p=>p.id==='p1')).toMatchObject({masterCardId:CIEL,mana:4});
  finishOpening(room);
  const s=room.state,r=s.abilityRuntime!;
  for(const suffix of ['s1','s1a','s1b','ascension'])expect(isRedSkillCard(r.pack.cards[CIEL+'.skill.'+suffix])).toBe(false);
  for(const suffix of ['s2','s3'])expect(isRedSkillCard(r.pack.cards[CIEL+'.skill.'+suffix])).toBe(true);
  expect(s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId===CIEL+'.skill.s2'&&c.zone==='skill')).toHaveLength(1);
  expect(s.cards.filter(c=>c.ownerPlayerId==='p1'&&[CIEL+'.skill.s3',CIEL+'.skill.ascension'].includes(c.definitionId))).toEqual([]);
  expect(r.pack.cards[CIEL+'.command-spell']?.abilities.map(a=>a.id)).toEqual(['command-spell.gain-mana','command-spell.power-victory','command-spell.free-move']);
  expect(ids.every(id=>Object.prototype.hasOwnProperty.call(timingById,id))).toBe(true);
});

it('awards four stones to authentic Ciel pick and prices the first purchase with actual 3X draft state',()=>{
  const room=draftOfferingMaster(CIEL);
  expect(room.getProjection('host').draft?.myDraft?.masterChoices).toContain(CIEL);
  room.pickDraftMaster('host',CIEL);
  expect(room.getProjection('host').draft?.myDraft).toMatchObject({lockedMasterId:CIEL,saintQuartz:4});
  room.buySaintQuartzOption('host','extra_mana');
  expect(room.getProjection('host').draft?.myDraft?.saintQuartz).toBe(3);
});