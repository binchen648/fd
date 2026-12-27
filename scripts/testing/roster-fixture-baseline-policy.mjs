// Pure debt comparison; a trusted base can run this without TypeScript or candidate code.
export const fixtureRoots = ['packages/rules/tests', 'packages/rules/src/__tests__', 'e2e', 'apps/client/src', 'apps/server/src'];
export const fixtureKey = x => JSON.stringify([x.file, x.scope, x.category, x.expression]);
const key=fixtureKey, roots=fixtureRoots;
export function indexFixtureBaseline(rows) {
  if (!Array.isArray(rows)) throw Error('Fixture baseline must be an array');
  const map = new Map();
  for (const row of rows) {
    if (!row || !Object.keys(row).every(k=>['file','scope','category','expression','count','baselineLine'].includes(k)) ||
        !['file','scope','expression'].every(k=>typeof row[k]==='string' && row[k].trim()) ||
        !roots.some(p=>row.file.startsWith(p+'/')) || row.file.split('/').some(p=>['.','..'].includes(p)) ||
        !['unfixed-roster','partial-opening'].includes(row.category) ||
        !Number.isSafeInteger(row.count) || row.count < 1 || !Number.isSafeInteger(row.baselineLine) || row.baselineLine < 1 ||
        map.has(key(row))) throw Error('Invalid or duplicate fixture baseline entry: '+JSON.stringify(row));
    map.set(key(row),row);
  }
  return map;
}
export function compareFixtureBaseline(before,after) {
  const prior=indexFixtureBaseline(before), next=indexFixtureBaseline(after), errors=[];
  for (const row of next.values()) {
    const old=prior.get(key(row));
    if (!old || row.count>old.count) errors.push('Fixture debt must only decrease: '+row.file+' / '+row.scope+' / '+row.category);
  }
  return errors;
}
