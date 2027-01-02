import {expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {resolveEntityImageUrl,resolveCardImageUrl} from './fd-asset-registry';
it('uses the six exact reviewed Shiki Nanaya images',()=>{
 const root='/assets/fd/real/chm-used/masters/master-shiki-nanaya/';
 const rows=[["master.shiki-nanaya.skill.s1","00","9a608bf97332633ed76f475e7de7b7f45c0be0f9568bdc8927086e1a0742b675"],["master.shiki-nanaya.skill.s1a","00","9a608bf97332633ed76f475e7de7b7f45c0be0f9568bdc8927086e1a0742b675"],["master.shiki-nanaya.skill.s1b","00","9a608bf97332633ed76f475e7de7b7f45c0be0f9568bdc8927086e1a0742b675"],["master.shiki-nanaya.skill.s2","01","8af05341dc75b0b7a96e6431b9342a2985208418ec2c2c971d45d12f7e3a1d43"],["master.shiki-nanaya.deck.flash-sheath","02","2c20359ea2e6ac9afbad22b763f6f26fefbe99d68bc1e61272d5edd70746819f"],["master.shiki-nanaya.deck.flash-step","03","b10fa84855175a1a9d10260f0220350fc665de6c1acb9d63a97b671a51683d72"],["master.shiki-nanaya.command-spell","04","a71fedd1b3ababbab71c8fd74b8ab9577a3162d254739a652a15f13aac598bd1"],["master.shiki-nanaya.skill.ascension","05","4bb3322af2202ae52580ccd3dc82a63e03085eb901aacbcdf8634a6cd6ca2d9e"]];
 expect(resolveEntityImageUrl('master','master.shiki-nanaya')).toBe(root+'00.png');
 for(const [definitionId,index,hash] of rows){const url=resolveCardImageUrl({definitionId:definitionId!});expect(url).toBe(root+index+'.png');expect(createHash('sha256').update(readFileSync(resolve(__dirname,'../../public','.'+url))).digest('hex')).toBe(hash);}
});
