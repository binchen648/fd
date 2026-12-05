import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {isPrivateOptionalHandPlayInteractionSemantic} from '../packages/rules/src/ability/interaction-gateway';
it.each(['boudica','iskandar','medusa'])('%s authoring uses the existing private mount gateway and rejects drift',key=>{
 const src=JSON.parse(readFileSync('batch3-evidence/riding-servant.'+key+'.json','utf8'));
 const card=src.cards.find((c:any)=>c.abilities.some((a:any)=>a.id.endsWith('summon-mount')));
 const isolated={...src,cards:[card]};
 const good=loadAuthoringJson(isolated);
 expect(good.report).toEqual([]);
 const a=good.cards[card.id]!.abilities.find(a=>a.id.endsWith('summon-mount'))!;
 expect(isPrivateOptionalHandPlayInteractionSemantic(a)).toBe(true);
 const bad=structuredClone(a);bad.targets[0]!.visibility='public';
 expect(isPrivateOptionalHandPlayInteractionSemantic(bad)).toBe(false);
 const over=structuredClone(a);(over.targets[0]!.count as {max:number}).max=4;
 expect(isPrivateOptionalHandPlayInteractionSemantic(over)).toBe(false);
});
