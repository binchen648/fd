import {expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {resolveEntityImageUrl,resolveCardImageUrl} from './fd-asset-registry';
it('uses the five reviewed Kariya original images',()=>{
 const root='/assets/fd/real/chm-used/masters/master-kariya/';
 const rows=[["master.kariya.skill.s1", "00", "fcdd57b6d8d121a8d2cb8fb571a462df3e7c1b40c8b2f0c0dbb7d15208d59c1e"], ["master.kariya.skill.s2", "00", "fcdd57b6d8d121a8d2cb8fb571a462df3e7c1b40c8b2f0c0dbb7d15208d59c1e"], ["master.kariya.skill.s3", "01", "5dab0b8e7a0f4f2608fa60dde44bef2fea04694efbadfb27761ca123a2510fce"], ["master.kariya.skill.s4", "02", "63b10d8bd00df29770198762377aa3a5de34f9736c110e96952360e39245ab95"], ["master.kariya.command-spell", "03", "43ffdece04beeb490a9a837ba582e6c38c4a00a0e7e411f9904c7fb85a6fb094"], ["master.kariya.skill.ascension", "04", "df65bba18f0a4eb9eac30b88ed657d0e75aa3391ee62ae1f06fedb271362d5c9"]];
 expect(resolveEntityImageUrl('master','master.kariya')).toBe(root+'00.png');
 for(const [definitionId,index,hash] of rows){const url=resolveCardImageUrl({definitionId:definitionId!});expect(url).toBe(root+index+'.png');expect(createHash('sha256').update(readFileSync(resolve(__dirname,'../../public','.'+url))).digest('hex')).toBe(hash);}
});
