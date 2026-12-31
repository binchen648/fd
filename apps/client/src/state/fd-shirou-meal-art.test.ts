import {expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {resolveEntityImageUrl,resolveCardImageUrl} from './fd-asset-registry';
it('uses all four exact reviewed Shirou Meal source images without fallback',()=>{
 const root='/assets/fd/real/chm-used/masters/master-shirou-meal/';
 const rows=[
 ['master.shirou-meal.skill.s1','00','43e66cc9e31c043206834736b5bd42c42706fe0b3d621f6fbc31fb710f60d3b8'],
 ['master.shirou-meal.command-spell','01','6415a1420d776c0d8e5d22ec68e51a6d63a56d1184cb2abefa6fb829546f824a'],
 ['master.shirou-meal.skill.s2','02','679b0d071c839d639cbec78d2c866e2f168ab2cbdbce1119e67170fabb9f0f4b'],
 ['master.shirou-meal.skill.ascension','03','3ce3dd27816d9e0b53fb68b57d9f1a8864328b4f5c412da59d6ecb487b6208a8'],
 ];
 expect(resolveEntityImageUrl('master','master.shirou-meal')).toBe(root+'00.png');
 for(const [definitionId,index,hash] of rows){const url=resolveCardImageUrl({definitionId:definitionId!});expect(url).toBe(root+index+'.png');expect(createHash('sha256').update(readFileSync(resolve(__dirname,'../../public','.'+url))).digest('hex')).toBe(hash);}
});
