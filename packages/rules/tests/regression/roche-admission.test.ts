import {expect,it} from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import {draftOfferingMaster} from '../acceptance/seven-roster-test-helpers';
import {getMasterSaintQuartz} from '../../src/core/saint-quartz';
import {restoreMatchRoom} from '../../src/match-room';
import {timingById} from '../../src/ai/roster';
it('includes the authentic candidate definition and awards five actual Saint Quartz in a real offered 3X draft',()=>{
 expect(library.masters.some(m=>m.id==='master.roche')).toBe(true);expect(getMasterSaintQuartz('master.roche')).toBe(5);
 const room=draftOfferingMaster('master.roche');expect(room.getProjection('host').draft!.myDraft!.masterChoices).toContain('master.roche');room.pickDraftMaster('host','master.roche');
 expect(room.getProjection('host').draft!.myDraft).toMatchObject({lockedMasterId:'master.roche',saintQuartz:5});room.buySaintQuartzOption('host','extra_mana');expect(room.getProjection('host').draft!.myDraft!.saintQuartz).toBe(4);
 const restored=restoreMatchRoom(room.serializeRoom());expect(restored.getProjection('host').draft!.myDraft).toMatchObject({lockedMasterId:'master.roche',saintQuartz:4});
 expect(Object.keys(timingById).filter(id=>id.startsWith('master.roche.')).sort()).toEqual(library.cards.filter(c=>c.id.startsWith('master.roche.')&&['master_skill','command_spell'].includes(c.cardType)).map(c=>c.id).sort());
});