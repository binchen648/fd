import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const checkoutRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const legacyEvidence = 'workspaces/fate-domination-ui-redesign/src/content/generated/legacy-content.json';

// Historical authoring metadata keeps its original path. Resolve evidence only at
// the point of I/O, under the supplied bundle; never probe another checkout.
export function sourceAssetPath(reference: string, root = process.env.FD_SOURCE_ASSET_ROOT || checkoutRoot): string {
  const name = reference.replaceAll('\\', '/').replace(/^D:\/fd\//i, '');
  if ((!name.startsWith('chm-extract/') && name !== legacyEvidence)
      || name.split('/').some(part => !part || part === '.' || part === '..' || part.includes(':'))) {
    throw new Error('Unexpected external evidence path: ' + reference);
  }
  return resolve(root, name);
}
