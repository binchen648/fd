import {readFileSync} from 'node:fs';
type MasterLists = {authoringMasterFiles:string[];masterFiles?:string[];authoringMasterRuleFiles?:string[];authoringMasterSupportFiles?:string[]};

// Test-only: never promote rule/support definitions, mutate the official manifest, or discard a peer.
export function withPlayableMasterArchive<M extends MasterLists>(manifest:M, owner:string, candidate:string):M {
  const archive=(path:string)=>JSON.parse(readFileSync(path,'utf8')) as {id:string;archiveType?:string};
  const incoming=archive(candidate);
  if(incoming.id!==owner || (incoming.archiveType && incoming.archiveType!=='master_skill_card_archive')) throw Error('Invalid playable archive identity/type');
  const peers=[...(manifest.masterFiles??[]),...(manifest.authoringMasterRuleFiles??[]),...(manifest.authoringMasterSupportFiles??[])];
  if(peers.some(path=>archive(path).id===owner)) throw Error('Owner already registered outside playable authoring');
  const ids=manifest.authoringMasterFiles.map(path=>archive(path).id);
  if(new Set(ids).size!==ids.length) throw Error('Duplicate playable owner');
  const authoringMasterFiles=manifest.authoringMasterFiles.slice(), index=ids.indexOf(owner);
  if(index<0) authoringMasterFiles.push(candidate); else authoringMasterFiles[index]=candidate;
  return {...manifest,authoringMasterFiles};
}
