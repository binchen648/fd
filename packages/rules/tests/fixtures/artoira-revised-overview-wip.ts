import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** WIP NOT ADMITTED. The exact production loader/validator/compiler builds the
 * private fixture distribution; the live runtime, rules and signed restore
 * remain unmocked. Remove this fixture injection on full revised Artoira admission. */
export function compileArtoiraRevisedOverviewWip(executable=true){
  const root=fileURLToPath(new URL('../../../../',import.meta.url));
  const json=execFileSync(process.execPath,['--import','tsx','--input-type=module','-e',`
    import {readFileSync,writeFileSync,mkdtempSync,unlinkSync,rmdirSync} from 'node:fs';
    import {tmpdir} from 'node:os'; import {join} from 'node:path';
    import {loadPlaytestContentPack,validateLoadedPlaytestPack,compileLoadedPlaytestPack} from './packages/content/src/playtest-pack-loader.ts';
    import {compileExecutableCardPack} from './packages/rules/src/ability/executable-card-pack.ts';
    const base=JSON.parse(readFileSync('data/packs/fd-playtest-v1/pack.json','utf8'));
    const name='data/authoring-candidates/master-intake-1230/master.artoira/revised-overview-wip.json';
    const directory=mkdtempSync(join(tmpdir(),'fd-artoira-revised-overview-wip-'));
    const path=join(directory,'manifest.json');
    try {
      base.authoringMasterFiles.push(name); writeFileSync(path,JSON.stringify(base));
      const loaded=loadPlaytestContentPack(path,{workspaceRoot:process.cwd()});
      const issues=validateLoadedPlaytestPack(loaded,{workspaceRoot:process.cwd(),sourceAssetValidation:'metadata_only'});
      if(issues.some(x=>x.blocking))throw Error(JSON.stringify(issues.filter(x=>x.blocking)));
      const {library}=compileLoadedPlaytestPack(loaded,issues);
      process.stdout.write(JSON.stringify(${executable ? "{...library,rules:compileExecutableCardPack(library)}" : "library"}));
    } finally { unlinkSync(path);rmdirSync(directory); }
  `],{cwd:root,encoding:'utf8',maxBuffer:50*1024*1024});
  return JSON.parse(json);
}
