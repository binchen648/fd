import {expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {resolveEntityImageUrl,resolveCardImageUrl} from './fd-asset-registry';
it('uses all six exact reviewed Tohno Shiki original card images',()=>{
 const root='/assets/fd/real/chm-used/masters/master-shiki-tohno/';
 const rows=[
  ['skill.s1','00','e98b4a7e935b2423d773476c25dd57ad1e21c96e66fbef008342e3d359dc2924'],
  ['skill.invasion','01','85069792f0a7f0114f67b7329097b209d94ce80f0f6ca2715e737a7772617c80'],
  ['skill.demon','02','3e50504ef0b1b699b17689b076b21928b5396d5d3956f84b6c7c18575deb3220'],
  ['skill.serpent','03','4b813e0946a87c676d26d17e5eac1704587be76a08c574871f438cf78aae6b2f'],
  ['command-spell','04','b0918d6539b22f6682c716ec550bd532fb9ea6ed2e52111434e3bd1efca6042b'],
  ['skill.ascension','05','2560a859db482c063e8f992a32bddd2c23e5dcd0aee8d07985273313d54914ee']
 ] as const;
 expect(resolveEntityImageUrl('master','master.shiki-tohno')).toBe(root+'00.png');
 for(const [suffix,index,hash] of rows){
   const url=resolveCardImageUrl({definitionId:'master.shiki-tohno.'+suffix});
   expect(url).toBe(root+index+'.png');
   expect(createHash('sha256').update(readFileSync(resolve(__dirname,'../../public','.'+url))).digest('hex')).toBe(hash);
 }
});
