import {expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {resolveEntityImageUrl,resolveCardImageUrl} from './fd-asset-registry';
it('uses seven exact original Kadoc and Russian event faces, not the U-Olga event face',()=>{
 const root='/assets/fd/real/chm-used/';
 const rows=[
 ['master.kadoc.skill.s1','masters/master-kadoc/00.png','a8b0b31a6c298783d2d67787fb2018ed7bd5d70352bd349ffee0a90a7cfd5bc7'],
 ['master.kadoc.skill.s2','masters/master-kadoc/01.png','32e24fe6f444630b635b0c966e03249921712ae172d367d283d1e6b48f93adc9'],
 ['master.kadoc.command-spell','masters/master-kadoc/02.png','b45b3602634ed45cbe94dcf46997cc6144573d58724e7ff4ff7297787dce51d5'],
 ['master.kadoc.skill.ascension','masters/master-kadoc/03.png','09429ce73286e5999a1fbd144121d8b44c5aba635b34d77bc33f892747698030'],
 ['event.russia.frozen_land','events/russia/frozen_land.png','1d222410fa73fb2fe7055caee2543a1693cbb87f29dbd2e940485caf86bf462f'],
 ['event.russia.survival_of_fittest','events/russia/survival_of_fittest.png','6363c7e19d6e8352177c347ec575bc442fdf4a0401a2413a6af63f9aa606f3b6'],
 ['event.russia.imperial_edict','events/russia/imperial_edict.png','b5298137adae8e0053e181dae724db1336c2a758d651e8cf610da2392af24651'],
 ];
 expect(resolveEntityImageUrl('master','master.kadoc')).toBe(root+'masters/master-kadoc/00.png');
 for(const [definitionId,file,hash] of rows){const url=resolveCardImageUrl({definitionId:definitionId!});expect(url).toBe(root+file);expect(createHash('sha256').update(readFileSync(resolve(__dirname,'../../public','.'+url))).digest('hex')).toBe(hash);}
});
