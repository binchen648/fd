import {describe,expect,it} from 'vitest';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {resolveCardImageUrl,resolvePublicAssetPath} from './fd-asset-registry';
const cards=JSON.parse(readFileSync(resolve(__dirname,'../../../../docs/agents/evidence/A-SITUATION-EFFECT-CLOSURE-20261212/CARD-CONTRACTS.json'),'utf8')).cards as Array<{id:string,name:string,sourceSha256:string}>;
describe('all13 source-authentic situation faces',()=>{
 it.each(cards)('$name resolves its own original image, not a placeholder',card=>{
  const url=resolveCardImageUrl({definitionId:card.id,cardType:'situation'});
  expect(url).toContain('/assets/fd/situations/');
  const file=resolve(__dirname,'../../public',resolvePublicAssetPath(url)!);
  expect(existsSync(file)).toBe(true);
  expect(createHash('sha256').update(readFileSync(file)).digest('hex')).toBe(card.sourceSha256);
 });
});
