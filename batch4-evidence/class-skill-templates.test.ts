import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
const {families}=JSON.parse(readFileSync(new URL('./class-skill-templates.json',import.meta.url),'utf8')) as {families:Array<{
 name:string;type:string;folder:string;reference:string;members:string[];sourceImage:string;sha256:string;status:string;
}>};
const read=(folder:string,slug:string)=>JSON.parse(readFileSync(new URL('./'+folder+'/servant.'+slug+'.json',import.meta.url),'utf8'));
function mechanics(c:ReturnType<typeof read>['cards'][number]){
 const {cardType,printedText,cardFace,playTiming,playRequirements,abilities}=c;
 return {cardType,printedText,cardFace,playTiming,playRequirements,
   abilities:abilities.map(({id:_,...value}:Record<string,unknown>)=>value)};
}
it.each(families)('$name reuses its exact template mechanics and keeps distinct source IDs',family=>{
 const base=read(family.folder,family.reference).cards[0];
 const seen=new Set<string>(),abilities=new Set<string>();
 for(const slug of family.members){
  const raw=read(family.folder,slug);
  const [c]=raw.cards;
  expect(raw.cards).toHaveLength(1);
  expect(raw.id).toBe('servant.'+slug);
  expect(c.owner).toEqual({type:'servant',id:raw.id});
  expect(c.id.startsWith(raw.id+'.skill.')).toBe(true);
  expect(seen.has(c.id)).toBe(false);seen.add(c.id);
  for(const a of c.abilities){expect(abilities.has(a.id)).toBe(false);abilities.add(a.id);}
  expect(c.source.reviewedAgainstImage).toBe(true);
  expect(c.source.imagePath.split('/').pop()).toBe(family.sourceImage);
  expect(c.source.imageSha256).toBe(family.sha256);
  expect(mechanics(c)).toEqual(mechanics(base));
  expect(loadAuthoringJson(raw).report).toEqual([]);
 }
});
it('does not register the three partial Independent Action servants as full candidates',()=>{
 const family=families.find(f=>f.type==='independent-action')!;
 expect(family.status).toBe('verified-template');
 const pack=JSON.parse(readFileSync(new URL('./diarmuid-pilot.pack.json',import.meta.url),'utf8'));
 for(const slug of family.members){
  expect(pack.authoringServantFiles.some((name:string)=>name.includes('servant.'+slug+'.'))).toBe(false);
 }
 const pilot=readFileSync(new URL('./servant.diarmuid.pilot.json',import.meta.url),'utf8');
 const compiledCard=JSON.parse(pilot).cards.find((c:{id:string})=>c.id.endsWith('sc-diarmuid-3'));
 expect(mechanics(compiledCard)).toEqual(mechanics(read('verified-common-skills','diarmuid').cards[0]));
});
