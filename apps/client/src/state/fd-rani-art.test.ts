import {expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {resolveEntityImageUrl,resolveCardImageUrl} from './fd-asset-registry';
it('uses the exact five reviewed Rani source images without fallback',()=>{
 const root='/assets/fd/real/chm-used/masters/master-rani/';
 const library=JSON.parse(readFileSync(resolve(__dirname,'../../../../data/generated/fd-playtest-v1.content-library.json'),'utf8'));
 const rows=[
 ['master.rani.skill.s1','00','81b4974b10cfdfc6747d4c78781b8ebd7038f58b4b86c238d3ea21333be5f5e2'],
 ['master.rani.skill.s2','01','ddf14aa981f74f09a27148dd4c93192db673424da62d6178a99ec18237e35425'],
 ['master.rani.skill.s3','02','3e0735460f8a59f2190bd8bf1cc87edf4db4a4e44e96812c9b40a03c460078fc'],
 ['master.rani.command-spell','03','1526d031a5c1341ce6ba92d574aa034bb8cf30d1227dd2f1fd26bba71cc683e4'],
 ['master.rani.skill.ascension','04','a9ae660ea2e2eae4c53252ac4954fe726f135add7758d6d602324e5bdd247344'],
 ];
 expect(resolveEntityImageUrl('master','master.rani')).toBe(root+'00.png');
 const originals=['173622_563','173627_475','173632_642','173639_218','173645_786'];
 for(const [definitionId,index,hash] of rows){
  const compiled=library.cards.find((c:{id:string})=>c.id===definitionId);
  expect(compiled.source).toMatchObject({imageIndex:Number(index),reviewedAgainstImage:true,imagePath:'chm-extract/图包/ScreenShot_2025-10-29_'+originals[Number(index)]+'.png'});
  const url=resolveCardImageUrl({definitionId:definitionId!});
  expect(url).toBe(root+index+'.png');
  expect(createHash('sha256').update(readFileSync(resolve(__dirname,'../../public','.'+url))).digest('hex')).toBe(hash);
 }
});
