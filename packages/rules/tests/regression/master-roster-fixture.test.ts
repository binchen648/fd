import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {withPlayableMasterArchive} from './master-roster-fixture';

const read=(p:string)=>JSON.parse(readFileSync(p,'utf8'));
const base=()=>read('data/packs/fd-playtest-v1/pack.json');
const paths=(m:ReturnType<typeof base>)=>m.authoringMasterFiles as string[];
it('an isolated archive replaces only its own entry; independent owners and ordering survive',()=>{
  const m=base(), original=paths(m).slice(), own=original.find(p=>read(p).id==='master.kayneth')!;
  const alias='./'+own;
  const result=withPlayableMasterArchive(m,'master.kayneth',alias);
  expect(paths(result)).toEqual(original.map(p=>p===own?alias:p));
  expect(paths(withPlayableMasterArchive(result,'master.kayneth',alias))).toEqual(paths(result));
  expect(paths(m)).toEqual(original);
  expect(result.authoringMasterRuleFiles).toEqual(base().authoringMasterRuleFiles);
  const without={...m,authoringMasterFiles:original.filter(p=>p!==own)};
  expect(paths(withPlayableMasterArchive(without,'master.kayneth',own))).toEqual([...without.authoringMasterFiles,own]);
  expect(()=>withPlayableMasterArchive(m,'master.waver',alias)).toThrow();
  expect(()=>withPlayableMasterArchive({...m,authoringMasterFiles:[...original,own]},'master.kayneth',alias)).toThrow();
  expect(()=>withPlayableMasterArchive(m,'master.ciel',m.authoringMasterRuleFiles.find((p:string)=>read(p).id==='master.ciel'))).toThrow();
});
it('compiles the identities named by the independent formal manifest, not just the same headcount',()=>{
  const m=base(), lib=read('data/generated/fd-playtest-v1.content-library.json');
  const expected=[...m.masterFiles,...m.authoringMasterFiles].map((p:string)=>read(p).id).sort();
  expect(new Set(expected).size).toBe(expected.length);
  expect(lib.masters.map((entry:{id:string})=>entry.id).sort()).toEqual(expected);
  for(const entry of lib.masters){
    expect(lib.rules.characters[entry.id]?.kind).toBe('master');
    for(const id of [...entry.skillCardIds,...entry.commandSpellCardIds]) expect(lib.rules.cards[id]?.id).toBe(id);
  }
});
