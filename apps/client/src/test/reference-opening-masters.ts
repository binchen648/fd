// Historical production fixture order before the pool expanded beyond seven masters.
// Explicitly select it only in tests that assert a particular opening master or action.
export const referenceOpeningMasterIds = [
  'master.kayneth',
  'master.shinji',
  'master.kiritsugu',
  'master.maiya',
  'master.gatou',
  'master.irisviel',
  'master.olga-marie',
] as const;
