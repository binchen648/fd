import {expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {resolveEntityImageUrl,resolveCardImageUrl} from './fd-asset-registry';
it('uses all five exact reviewed Arcueid original card images',()=>{
 const root='/assets/fd/real/chm-used/masters/master-arcueid/';
 const rows=[["master.arcueid.skill.s1","00","2a97765d2a3a66f94e2bf37c1ab503b4f17c43e7791f84c51cd4cf6edba5f769"],["master.arcueid.skill.s1a","00","2a97765d2a3a66f94e2bf37c1ab503b4f17c43e7791f84c51cd4cf6edba5f769"],["master.arcueid.skill.s2","01","e77d6b9fa17aa4e79fe6bad2ed27f6e4493bb31c6f260024db5f1146d68b5448"],["master.arcueid.skill.s3","02","791ac0501477a151233f82bd8ecce7768a7d675ac441b04f5dfa26dc0e2deab2"],["master.arcueid.command-spell","03","309e041286b259655a0ef532ba0d1cdadd43a4d04386b09dc25a903ec824cc8b"],["master.arcueid.skill.ascension","04","04dbca7dcc7cc02fd8cc5d83ecb83b9c8b2fce66ea17f206b4ab6bd178503742"]] as const;
 expect(resolveEntityImageUrl('master','master.arcueid')).toBe(root+'00.png');
 for(const [definitionId,index,hash] of rows){const url=resolveCardImageUrl({definitionId});expect(url).toBe(root+index+'.png');expect(createHash('sha256').update(readFileSync(resolve(__dirname,'../../public','.'+url))).digest('hex')).toBe(hash);}
});
