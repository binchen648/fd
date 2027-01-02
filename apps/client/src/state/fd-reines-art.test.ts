import {expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {resolveEntityImageUrl,resolveCardImageUrl} from './fd-asset-registry';
it('uses the six exact reviewed Reines images',()=>{
 const root='/assets/fd/real/chm-used/masters/master-reines/';
 const rows=[["master.reines.skill.s1","00","98d3eccdff27d72b3c3697533d73a232b4d3da2a28445921da3601d643c98f3e"],["master.reines.skill.trimmau-slash","01","56bbd3f331eec0e85e718b3d69571036acca1fd6e7a2af2a34ec1d399593edcc"],["master.reines.skill.trimmau-confession","02","763b2c3a33026c3485fc1acb8801780296c6c6cf4102a706e971380b53405118"],["master.reines.skill.trimmau-wings","03","7a49fe4c562c81bf3796c9f7d9e8fd7b59cf3c4e751d38c055d8c39dbce45202"],["master.reines.command-spell","04","ae16dc1e5491bc2aa92572af5d8b79268ff37bb3bd2535f0351de61386578611"],["master.reines.skill.ascension","05","dc40bb224d4f6bf5516284e4566cbff6ae82790290ddfcfcd8339e50179be7ef"]];
 expect(resolveEntityImageUrl('master','master.reines')).toBe(root+'00.png');
 for(const [definitionId,index,hash] of rows){const url=resolveCardImageUrl({definitionId:definitionId!});expect(url).toBe(root+index+'.png');expect(createHash('sha256').update(readFileSync(resolve(__dirname,'../../public','.'+url))).digest('hex')).toBe(hash);}
});
