import { readFileSync } from 'node:fs';
import path from 'node:path';
export const root=path.resolve(import.meta.dirname,'../../../../..');
export const absolute={
 'fd-playtest-v1.content-library.json':path.join(root,'data/generated/fd-playtest-v1.content-library.json'),
 'fd-production-servant-art.json':path.join(root,'apps/client/src/state/fd-production-servant-art.json')
};
export const aliases=Object.fromEntries(['rules','content','game-contracts','contracts','providers','pipeline'].flatMap(pkg=>{
 const dir=path.join(root,'packages',pkg), p=JSON.parse(readFileSync(path.join(dir,'package.json'),'utf8'));
 const exp=typeof p.exports==='object' ? p.exports : {'.':p.exports??p.module??p.main??'./src/index.ts'};
 return Object.entries(exp).filter(([,v])=>typeof v==='string').map(([s,v])=>['@fd/'+pkg+(s==='.'?'':s.slice(1)),path.join(dir,v)]);
}));

for (const [key,file] of Object.entries({'@fd/content':'index','@fd/content/rules':'rules-api','@fd/content/types':'chm-card-types','@fd/content/schema':'library-index-schema','@fd/content/playtest-pack':'playtest-content-pack'})) aliases[key]=path.join(root,'packages/content/src',file+'.ts');
